import { randomUUID } from 'node:crypto';
import { access, mkdir, open, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { Storage } from '@google-cloud/storage';
import type { StorageDriverEnum } from '@prisma/client';
import type { Env } from '../config/env.js';
import { AppError } from './errors.js';

export interface StorageAdapter {
  readonly driver: StorageDriverEnum;
  putObject(storageKey: string, data: Buffer): Promise<void>;
  getObject(storageKey: string): Promise<Buffer | null>;
  getObjectStream(storageKey: string): Promise<Readable | null>;
  deleteObject(storageKey: string): Promise<void>;
  exists(storageKey: string): Promise<boolean>;
}

const SAFE_STORAGE_KEY_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9/_.-]{0,498}$/;

export function assertSafeStorageKey(storageKey: string): string {
  const normalized = storageKey.replace(/\\/g, '/').trim();
  if (
    !SAFE_STORAGE_KEY_REGEX.test(normalized) ||
    normalized.includes('..') ||
    normalized.startsWith('/') ||
    normalized.endsWith('/') ||
    normalized.includes('//')
  ) {
    throw new AppError(400, 'INVALID_STORAGE_KEY', 'Clave de almacenamiento inválida.');
  }
  return normalized;
}

export class LocalFilesystemStorageAdapter implements StorageAdapter {
  readonly driver: StorageDriverEnum = 'LOCAL';
  private readonly baseDir: string;

  constructor(baseDir: string) {
    this.baseDir = path.resolve(baseDir);
  }

  private resolveSafePath(storageKey: string): string {
    const safeKey = assertSafeStorageKey(storageKey);
    const fullPath = path.resolve(this.baseDir, safeKey);
    const baseWithSep = this.baseDir.endsWith(path.sep)
      ? this.baseDir
      : `${this.baseDir}${path.sep}`;
    if (!fullPath.startsWith(baseWithSep)) {
      throw new AppError(400, 'INVALID_STORAGE_KEY', 'Ruta de almacenamiento fuera de raíz.');
    }
    return fullPath;
  }

  async putObject(storageKey: string, data: Buffer): Promise<void> {
    const fullPath = this.resolveSafePath(storageKey);
    const dir = path.dirname(fullPath);
    await mkdir(dir, { recursive: true });

    const tmpPath = `${fullPath}.${randomUUID()}.tmp`;
    try {
      await writeFile(tmpPath, data);
      await rename(tmpPath, fullPath);
    } catch (error) {
      await rm(tmpPath, { force: true }).catch(() => undefined);
      throw error;
    }
  }

  async getObject(storageKey: string): Promise<Buffer | null> {
    const fullPath = this.resolveSafePath(storageKey);
    try {
      return await readFile(fullPath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') {
        return null;
      }
      throw error;
    }
  }

  async getObjectStream(storageKey: string): Promise<Readable | null> {
    const fullPath = this.resolveSafePath(storageKey);
    try {
      const handle = await open(fullPath, 'r');
      const stream = handle.createReadStream({ autoClose: true });
      stream.once('error', () => {
        void handle.close().catch(() => undefined);
      });
      return stream;
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') {
        return null;
      }
      throw error;
    }
  }

  async deleteObject(storageKey: string): Promise<void> {
    const fullPath = this.resolveSafePath(storageKey);
    await rm(fullPath, { force: true });
  }

  async exists(storageKey: string): Promise<boolean> {
    const fullPath = this.resolveSafePath(storageKey);
    try {
      await access(fullPath);
      return true;
    } catch {
      return false;
    }
  }
}

function isGcsNotFoundError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: unknown; status?: unknown };
  return err.code === 404 || err.code === '404' || err.status === 404;
}

export class GcsStorageAdapter implements StorageAdapter {
  readonly driver: StorageDriverEnum = 'GCS';
  private readonly bucketName: string;
  private readonly client: Storage;

  constructor(bucketName: string, client?: Storage) {
    const trimmed = bucketName.trim();
    if (!trimmed) {
      throw new AppError(
        500,
        'STORAGE_DRIVER_NOT_CONFIGURED',
        'GCS_BUCKET_NAME es obligatoria para el adaptador GCS.',
      );
    }
    this.bucketName = trimmed;
    this.client =
      client ??
      new Storage({
        timeout: 15_000,
        retryOptions: {
          autoRetry: true,
          maxRetries: 2,
          totalTimeout: 20,
          maxRetryDelay: 4,
        },
      });
  }

  private getFile(storageKey: string) {
    const safeKey = assertSafeStorageKey(storageKey);
    return this.client.bucket(this.bucketName).file(safeKey);
  }

  async putObject(storageKey: string, data: Buffer): Promise<void> {
    const file = this.getFile(storageKey);
    await file.save(data, { resumable: false });
  }

  async getObject(storageKey: string): Promise<Buffer | null> {
    const file = this.getFile(storageKey);
    try {
      const [bytes] = await file.download();
      return bytes;
    } catch (error) {
      if (isGcsNotFoundError(error)) {
        return null;
      }
      throw error;
    }
  }

  async getObjectStream(storageKey: string): Promise<Readable | null> {
    const file = this.getFile(storageKey);
    const stream = file.createReadStream();

    return new Promise<Readable | null>((resolve, reject) => {
      let settled = false;

      const cleanup = () => {
        stream.off('response', onReady);
        stream.off('readable', onReady);
        stream.off('end', onReady);
        stream.off('error', onError);
      };

      const onReady = () => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(stream);
      };

      const onError = (error: unknown) => {
        if (settled) return;
        settled = true;
        cleanup();
        stream.destroy();
        if (isGcsNotFoundError(error)) {
          resolve(null);
          return;
        }
        reject(error);
      };

      stream.once('response', onReady);
      stream.once('readable', onReady);
      stream.once('end', onReady);
      stream.once('error', onError);
    });
  }

  async deleteObject(storageKey: string): Promise<void> {
    const file = this.getFile(storageKey);
    await file.delete({ ignoreNotFound: true });
  }

  async exists(storageKey: string): Promise<boolean> {
    const file = this.getFile(storageKey);
    const [found] = await file.exists();
    return found;
  }
}

export function createStorageAdapter(
  env?: Partial<Pick<Env, 'STORAGE_DRIVER' | 'STORAGE_LOCAL_DIR' | 'GCS_BUCKET_NAME'>>,
): StorageAdapter {
  const driver = env?.STORAGE_DRIVER ?? 'LOCAL';
  if (driver === 'LOCAL') {
    const localDir = env?.STORAGE_LOCAL_DIR ?? path.resolve(process.cwd(), 'storage');
    return new LocalFilesystemStorageAdapter(localDir);
  }

  if (driver === 'GCS') {
    if (!env?.GCS_BUCKET_NAME) {
      throw new AppError(
        500,
        'STORAGE_DRIVER_NOT_CONFIGURED',
        'Falta configurar GCS_BUCKET_NAME para usar STORAGE_DRIVER=GCS.',
      );
    }
    return new GcsStorageAdapter(env.GCS_BUCKET_NAME);
  }

  throw new AppError(
    500,
    'STORAGE_DRIVER_NOT_CONFIGURED',
    `El adaptador de almacenamiento "${driver}" aún no está configurado en este entorno.`,
  );
}

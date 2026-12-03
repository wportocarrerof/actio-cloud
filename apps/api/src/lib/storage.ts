import { randomUUID } from 'node:crypto';
import { access, mkdir, open, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';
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
      return handle.createReadStream();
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

export function createStorageAdapter(env?: Partial<Pick<Env, 'STORAGE_DRIVER' | 'STORAGE_LOCAL_DIR'>>): StorageAdapter {
  const driver = env?.STORAGE_DRIVER ?? 'LOCAL';
  if (driver === 'LOCAL') {
    const localDir = env?.STORAGE_LOCAL_DIR ?? path.resolve(process.cwd(), 'storage');
    return new LocalFilesystemStorageAdapter(localDir);
  }

  throw new AppError(
    500,
    'STORAGE_DRIVER_NOT_CONFIGURED',
    `El adaptador de almacenamiento "${driver}" aún no está configurado en este entorno.`,
  );
}

import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { Storage } from '@google-cloud/storage';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadEnv } from '../config/env.js';
import { MOCK_DATABASE_URL } from '../test/fixtures-env.js';
import {
  createStorageAdapter,
  GcsStorageAdapter,
  LocalFilesystemStorageAdapter,
} from './storage.js';

function createFakeGcsClient() {
  const objects = new Map<string, Buffer>();
  const existsSpy = vi.fn(async (fullKey: string) => [objects.has(fullKey)] as [boolean]);

  const client = {
    bucket: vi.fn((bucketName: string) => ({
      file: vi.fn((key: string) => {
        const fullKey = `${bucketName}/${key}`;
        return {
          save: vi.fn(async (data: Buffer) => {
            objects.set(fullKey, Buffer.from(data));
          }),
          download: vi.fn(async () => {
            const found = objects.get(fullKey);
            if (!found) {
              const err = Object.assign(new Error('No such object'), { code: 404 });
              throw err;
            }
            return [found] as [Buffer];
          }),
          delete: vi.fn(async () => {
            objects.delete(fullKey);
          }),
          exists: vi.fn(() => existsSpy(fullKey)),
          createReadStream: vi.fn(() => {
            const found = objects.get(fullKey);
            if (!found) {
              const stream = new Readable({
                read() {
                  const err = Object.assign(new Error('No such object'), { code: 404 });
                  this.destroy(err);
                },
              });
              return stream;
            }
            const stream = Readable.from([found]);
            queueMicrotask(() => stream.emit('response', { statusCode: 200 }));
            return stream;
          }),
        };
      }),
    })),
  };

  return { client: client as unknown as Storage, objects, existsSpy };
}

describe('storage adapters', () => {
  let tempDir: string | null = null;

  afterEach(async () => {
    if (tempDir) {
      await rm(tempDir, { recursive: true, force: true });
      tempDir = null;
    }
  });

  it('persiste, lee, verifica y elimina objetos en LocalFilesystemStorageAdapter', async () => {
    tempDir = await mkdtemp(path.join(tmpdir(), 'actio-storage-'));
    const adapter = new LocalFilesystemStorageAdapter(tempDir);

    const payload = Buffer.from('contenido-de-prueba');
    await adapter.putObject('unidades/test/foto.jpg', payload);

    expect(await adapter.exists('unidades/test/foto.jpg')).toBe(true);
    expect(await adapter.getObject('unidades/test/foto.jpg')).toEqual(payload);

    await adapter.deleteObject('unidades/test/foto.jpg');
    expect(await adapter.exists('unidades/test/foto.jpg')).toBe(false);
    expect(await adapter.getObject('unidades/test/foto.jpg')).toBeNull();
  });

  it('persiste, lee, verifica y elimina objetos en GcsStorageAdapter', async () => {
    const { client, existsSpy } = createFakeGcsClient();
    const adapter = new GcsStorageAdapter('actio-test-bucket', client);

    const payload = Buffer.from('imagen-gcs-binaria');
    await adapter.putObject('unidades/abc/foto-1.webp', payload);

    expect(adapter.driver).toBe('GCS');
    expect(await adapter.exists('unidades/abc/foto-1.webp')).toBe(true);
    expect(await adapter.getObject('unidades/abc/foto-1.webp')).toEqual(payload);

    existsSpy.mockClear();
    const stream = await adapter.getObjectStream('unidades/abc/foto-1.webp');
    expect(existsSpy).not.toHaveBeenCalled();
    expect(stream).not.toBeNull();
    const chunks: Buffer[] = [];
    for await (const chunk of stream!) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    expect(Buffer.concat(chunks)).toEqual(payload);

    await adapter.deleteObject('unidades/abc/foto-1.webp');
    expect(await adapter.exists('unidades/abc/foto-1.webp')).toBe(false);
    expect(await adapter.getObject('unidades/abc/foto-1.webp')).toBeNull();
    existsSpy.mockClear();
    expect(await adapter.getObjectStream('unidades/abc/foto-1.webp')).toBeNull();
    expect(existsSpy).not.toHaveBeenCalled();
  });

  it('rechaza storageKeys inseguros en GcsStorageAdapter', async () => {
    const { client } = createFakeGcsClient();
    const adapter = new GcsStorageAdapter('actio-test-bucket', client);

    await expect(adapter.putObject('../escape.txt', Buffer.from('x'))).rejects.toThrow(
      'Clave de almacenamiento inválida.',
    );
  });

  it('crea el adaptador correcto según STORAGE_DRIVER', () => {
    const local = createStorageAdapter({ STORAGE_DRIVER: 'LOCAL', STORAGE_LOCAL_DIR: '/tmp/a' });
    expect(local).toBeInstanceOf(LocalFilesystemStorageAdapter);

    const gcs = createStorageAdapter({
      STORAGE_DRIVER: 'GCS',
      GCS_BUCKET_NAME: 'actio-demo-uploads',
    });
    expect(gcs).toBeInstanceOf(GcsStorageAdapter);

    expect(() => createStorageAdapter({ STORAGE_DRIVER: 'GCS' })).toThrow(
      'Falta configurar GCS_BUCKET_NAME',
    );
    expect(() => createStorageAdapter({ STORAGE_DRIVER: 'S3' })).toThrow('S3');
  });

  it('valida que GCS_BUCKET_NAME sea obligatoria en env cuando STORAGE_DRIVER=GCS', () => {
    expect(() =>
      loadEnv({
        NODE_ENV: 'development',
        DATABASE_URL: MOCK_DATABASE_URL,
        STORAGE_DRIVER: 'GCS',
      }),
    ).toThrow('GCS_BUCKET_NAME');

    const validEnv = loadEnv({
      NODE_ENV: 'production',
      HOST: '0.0.0.0',
      PORT: '8080',
      TRUST_PROXY: 'true',
      CORS_ORIGIN: 'https://actio-cloud-demo.web.app,https://actio-cloud-demo.firebaseapp.com',
      DATABASE_URL: 'postgresql://test_runner@ep-demo.neon.tech/neondb?sslmode=require',
      STORAGE_DRIVER: 'GCS',
      GCS_BUCKET_NAME: 'actio-cloud-demo-uploads',
    });

    expect(validEnv.TRUST_PROXY).toBe(true);
    expect(validEnv.GCS_BUCKET_NAME).toBe('actio-cloud-demo-uploads');
  });
});

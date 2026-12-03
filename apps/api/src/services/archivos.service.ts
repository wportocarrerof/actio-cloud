import type { ArchivoAdjuntoDto } from '@actio/shared';
import type { Archivo, Prisma } from '@prisma/client';
import {
  buildArchivoDownloadUrl,
  buildArchivoUrl,
  buildStorageKey,
  sanitizeOriginalFileName,
  validateUploadedFile,
  type SupportedBinaryMimeType,
} from '../domain/archivos.js';
import { AppError } from '../lib/errors.js';
import { buildSoftDeleteData, prisma } from '../lib/prisma.js';
import type { StorageAdapter } from '../lib/storage.js';

export type ArchivoSummaryRow = Pick<
  Archivo,
  'idArchivo' | 'nombreOriginal' | 'mimeType' | 'tamanoBytes' | 'sha256' | 'creadoEn'
>;

export const ARCHIVO_SUMMARY_SELECT = {
  idArchivo: true,
  nombreOriginal: true,
  mimeType: true,
  tamanoBytes: true,
  sha256: true,
  creadoEn: true,
} satisfies Prisma.ArchivoSelect;

export function serializeArchivo(row: ArchivoSummaryRow): ArchivoAdjuntoDto {
  return {
    idArchivo: row.idArchivo,
    nombreOriginal: row.nombreOriginal,
    mimeType: row.mimeType,
    tamanoBytes: row.tamanoBytes,
    url: buildArchivoUrl(row.idArchivo, row.sha256),
    urlDescarga: buildArchivoDownloadUrl(row.idArchivo, row.sha256),
    creadoEn: row.creadoEn.toISOString(),
  };
}

export interface StoreUploadedFileParams<T extends SupportedBinaryMimeType> {
  bytes: Buffer;
  fileName: string | undefined;
  namespace: string;
  allowedMimeTypes: readonly T[];
  maxBytes: number;
  label: string;
  actorId: string | null;
  storage: StorageAdapter;
}

export interface PreparedStoredFile {
  storageKey: string;
  nombreOriginal: string;
  mimeType: string;
  tamanoBytes: number;
  sha256: string;
}

export const archivosService = {
  /**
   * Valida y persiste el binario en el StorageAdapter portable antes de grabar metadatos en BD.
   * El llamador debe borrar `storageKey` si la transacción en BD falla.
   */
  async writeToStorage<T extends SupportedBinaryMimeType>(
    params: StoreUploadedFileParams<T>,
  ): Promise<PreparedStoredFile> {
    const validation = validateUploadedFile(params.bytes, {
      allowedMimeTypes: params.allowedMimeTypes,
      maxBytes: params.maxBytes,
      label: params.label,
    });

    if (!validation.ok) {
      throw new AppError(400, 'INVALID_UPLOAD_FILE', validation.message);
    }

    const nombreOriginal = sanitizeOriginalFileName(params.fileName, validation.extension);
    const storageKey = buildStorageKey(params.namespace, validation.extension);

    await params.storage.putObject(storageKey, params.bytes);

    return {
      storageKey,
      nombreOriginal,
      mimeType: validation.mimeType,
      tamanoBytes: params.bytes.length,
      sha256: validation.sha256,
    };
  },

  async getArchivoMeta(idArchivo: string): Promise<{
    idArchivo: string;
    storageKey: string;
    nombreOriginal: string;
    mimeType: string;
    tamanoBytes: number;
    etag: string;
  } | null> {
    const row = await prisma.archivo.findFirst({
      where: { idArchivo },
      select: {
        idArchivo: true,
        storageKey: true,
        nombreOriginal: true,
        mimeType: true,
        tamanoBytes: true,
        sha256: true,
      },
    });

    if (!row) return null;

    return {
      idArchivo: row.idArchivo,
      storageKey: row.storageKey,
      nombreOriginal: row.nombreOriginal,
      mimeType: row.mimeType,
      tamanoBytes: row.tamanoBytes,
      etag: `"archivo-${row.idArchivo}-${row.sha256.slice(0, 16)}"`,
    };
  },

  async getArchivoContenido(
    idArchivo: string,
    storage: StorageAdapter,
  ): Promise<{
    bytes: Buffer;
    nombreOriginal: string;
    mimeType: string;
    etag: string;
  } | null> {
    const meta = await this.getArchivoMeta(idArchivo);
    if (!meta) return null;

    const bytes = await storage.getObject(meta.storageKey);
    if (!bytes) {
      throw new AppError(
        404,
        'ARCHIVO_BINARY_NOT_FOUND',
        'El archivo registrado no se encontró en el almacenamiento.',
      );
    }

    return {
      bytes,
      nombreOriginal: meta.nombreOriginal,
      mimeType: meta.mimeType,
      etag: meta.etag,
    };
  },

  async softDeleteArchivo(idArchivo: string, actorId: string | null): Promise<void> {
    await prisma.archivo.updateMany({
      where: { idArchivo, eliminadoEn: null },
      data: buildSoftDeleteData(actorId, false),
    });
  },

  /**
   * Elimina físicamente objetos binarios en el StorageAdapter tras confirmar su borrado lógico en BD.
   * Opera en modo best-effort para no revertir transacciones ya confirmadas.
   */
  async purgeStorageKeysBestEffort(
    storage: StorageAdapter | undefined,
    storageKeys: readonly string[],
  ): Promise<void> {
    if (!storage || storageKeys.length === 0) return;
    const uniqueKeys = Array.from(new Set(storageKeys.filter(Boolean)));
    await Promise.all(
      uniqueKeys.map((storageKey) =>
        storage.deleteObject(storageKey).catch(() => undefined),
      ),
    );
  },
};

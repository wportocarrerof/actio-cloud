-- CreateEnum
CREATE TYPE "storage_driver_enum" AS ENUM ('LOCAL', 'S3', 'GCS');

-- CreateEnum
CREATE TYPE "categoria_foto_unidad_enum" AS ENUM ('FRONTAL', 'POSTERIOR', 'LATERAL_IZQ', 'LATERAL_DER', 'INTERIOR', 'TABLERO_ODOMETRO', 'MOTOR', 'OTRO');

-- AlterTable
ALTER TABLE "unidad_documentos" ADD COLUMN     "id_archivo" UUID;

-- CreateTable
CREATE TABLE "unidad_fotos" (
    "id_foto_unidad" UUID NOT NULL DEFAULT gen_random_uuid(),
    "id_unidad" UUID NOT NULL,
    "id_archivo" UUID NOT NULL,
    "categoria" "categoria_foto_unidad_enum" NOT NULL DEFAULT 'OTRO',
    "descripcion" VARCHAR(300),
    "fecha_toma" DATE,
    "orden" SMALLINT NOT NULL DEFAULT 0,
    "es_portada" BOOLEAN NOT NULL DEFAULT false,
    "id_creado_por" UUID,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_actualizado_por" UUID,
    "actualizado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_eliminado_por" UUID,
    "eliminado_en" TIMESTAMPTZ,

    CONSTRAINT "unidad_fotos_pkey" PRIMARY KEY ("id_foto_unidad")
);

-- CreateTable
CREATE TABLE "archivos" (
    "id_archivo" UUID NOT NULL DEFAULT gen_random_uuid(),
    "storage_driver" "storage_driver_enum" NOT NULL DEFAULT 'LOCAL',
    "storage_key" VARCHAR(500) NOT NULL,
    "nombre_original" VARCHAR(255) NOT NULL,
    "mime_type" VARCHAR(100) NOT NULL,
    "tamano_bytes" INTEGER NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "id_creado_por" UUID,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_actualizado_por" UUID,
    "actualizado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_eliminado_por" UUID,
    "eliminado_en" TIMESTAMPTZ,

    CONSTRAINT "archivos_pkey" PRIMARY KEY ("id_archivo")
);

-- CreateIndex
CREATE INDEX "idx_unidad_fotos_id_unidad" ON "unidad_fotos"("id_unidad");

-- CreateIndex
CREATE INDEX "idx_unidad_fotos_id_archivo" ON "unidad_fotos"("id_archivo");

-- CreateIndex
CREATE INDEX "idx_archivos_sha256" ON "archivos"("sha256");

-- CreateIndex
CREATE INDEX "idx_unidad_documentos_id_archivo" ON "unidad_documentos"("id_archivo");

-- AddForeignKey
ALTER TABLE "unidad_documentos" ADD CONSTRAINT "unidad_documentos_id_archivo_fkey" FOREIGN KEY ("id_archivo") REFERENCES "archivos"("id_archivo") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "unidad_fotos" ADD CONSTRAINT "unidad_fotos_id_unidad_fkey" FOREIGN KEY ("id_unidad") REFERENCES "unidades"("id_unidad") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "unidad_fotos" ADD CONSTRAINT "unidad_fotos_id_archivo_fkey" FOREIGN KEY ("id_archivo") REFERENCES "archivos"("id_archivo") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "unidad_fotos" ADD CONSTRAINT "unidad_fotos_id_creado_por_fkey" FOREIGN KEY ("id_creado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "unidad_fotos" ADD CONSTRAINT "unidad_fotos_id_actualizado_por_fkey" FOREIGN KEY ("id_actualizado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "unidad_fotos" ADD CONSTRAINT "unidad_fotos_id_eliminado_por_fkey" FOREIGN KEY ("id_eliminado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "archivos" ADD CONSTRAINT "archivos_id_creado_por_fkey" FOREIGN KEY ("id_creado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "archivos" ADD CONSTRAINT "archivos_id_actualizado_por_fkey" FOREIGN KEY ("id_actualizado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "archivos" ADD CONSTRAINT "archivos_id_eliminado_por_fkey" FOREIGN KEY ("id_eliminado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- Constraints e índices únicos parciales (soft delete aware)
ALTER TABLE "archivos"
  ADD CONSTRAINT "chk_archivos_tamano_positivo" CHECK ("tamano_bytes" > 0);

ALTER TABLE "unidad_fotos"
  ADD CONSTRAINT "chk_unidad_fotos_orden_nonneg" CHECK ("orden" >= 0);

CREATE UNIQUE INDEX "uq_archivos_storage_key_activo"
  ON "archivos"("storage_driver", "storage_key")
  WHERE "eliminado_en" IS NULL;

CREATE UNIQUE INDEX "uq_unidad_fotos_portada_activa"
  ON "unidad_fotos"("id_unidad")
  WHERE "es_portada" = true AND "eliminado_en" IS NULL;

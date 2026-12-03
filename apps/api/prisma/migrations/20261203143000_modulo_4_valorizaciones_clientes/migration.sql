-- Módulo 4 (Entrega 4.1): Valorizaciones a Clientes
-- Permite valorizar tanto operaciones regulares (con sede) como servicios spot (solo cliente),
-- y agrega campos descriptivos mínimos para el documento formal y seguimiento.

-- 1. Agregar id_cliente y campos de documento en valorizaciones
ALTER TABLE "public"."valorizaciones"
  ADD COLUMN "id_cliente" UUID,
  ADD COLUMN "fecha_emision" DATE NOT NULL DEFAULT CURRENT_DATE,
  ADD COLUMN "condiciones" TEXT,
  ADD COLUMN "observaciones" TEXT,
  ADD COLUMN "motivo_observacion" TEXT;

-- Backfill seguro por si existieran registros previos vinculados a operaciones_cliente
UPDATE "public"."valorizaciones" v
SET "id_cliente" = o."id_cliente"
FROM "public"."operaciones_cliente" o
WHERE v."id_operacion" = o."id_operacion"
  AND v."id_cliente" IS NULL;

ALTER TABLE "public"."valorizaciones"
  ALTER COLUMN "id_cliente" SET NOT NULL,
  ALTER COLUMN "id_operacion" DROP NOT NULL;

ALTER TABLE "public"."valorizaciones"
  DROP CONSTRAINT IF EXISTS "valorizaciones_id_operacion_fkey";

ALTER TABLE "public"."valorizaciones"
  ADD CONSTRAINT "valorizaciones_id_cliente_fkey"
    FOREIGN KEY ("id_cliente")
    REFERENCES "public"."clientes"("id_cliente")
    ON DELETE RESTRICT
    ON UPDATE NO ACTION,
  ADD CONSTRAINT "valorizaciones_id_operacion_id_cliente_fkey"
    FOREIGN KEY ("id_operacion", "id_cliente")
    REFERENCES "public"."operaciones_cliente"("id_operacion", "id_cliente")
    ON DELETE RESTRICT
    ON UPDATE NO ACTION;

CREATE INDEX "idx_valorizaciones_id_cliente" ON "public"."valorizaciones"("id_cliente");
CREATE INDEX "idx_valorizaciones_id_cotizacion" ON "public"."valorizaciones"("id_cotizacion");
CREATE INDEX "idx_valorizaciones_fecha_emision" ON "public"."valorizaciones"("fecha_emision");

-- 2. Agregar campos descriptivos y orden en valorizacion_items
ALTER TABLE "public"."valorizacion_items"
  ADD COLUMN "orden" SMALLINT NOT NULL DEFAULT 1,
  ADD COLUMN "descripcion" VARCHAR(240) NOT NULL DEFAULT '',
  ADD COLUMN "descripcion_adicional" VARCHAR(240),
  ADD COLUMN "observaciones" TEXT;


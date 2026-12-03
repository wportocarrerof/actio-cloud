-- CreateEnum
CREATE TYPE "canal_origen_cotizacion_enum" AS ENUM ('WEB', 'WHATSAPP', 'CORREO');

-- CreateEnum
CREATE TYPE "estado_cotizacion_enum" AS ENUM ('BORRADOR', 'ENVIADA', 'APROBADA', 'RECHAZADA', 'VENCIDA');

-- CreateTable
CREATE TABLE "cotizaciones" (
    "id_cotizacion" UUID NOT NULL DEFAULT gen_random_uuid(),
    "codigo_cotizacion" VARCHAR(40) NOT NULL,
    "id_cliente" UUID NOT NULL,
    "id_operacion" UUID,
    "id_contacto" UUID,
    "atencion_nombre" VARCHAR(150),
    "canal_origen" "canal_origen_cotizacion_enum" NOT NULL DEFAULT 'CORREO',
    "modalidad_servicio" "modalidad_servicio_enum" NOT NULL,
    "modalidad_operativa" "modalidad_operativa_enum" NOT NULL DEFAULT 'MAQUINA_SECA',
    "moneda" "moneda_enum" NOT NULL DEFAULT 'PEN',
    "estado" "estado_cotizacion_enum" NOT NULL DEFAULT 'BORRADOR',
    "fecha_emision" DATE NOT NULL,
    "fecha_vigencia" DATE,
    "fecha_aprobacion" DATE,
    "periodo_servicio" VARCHAR(160),
    "condiciones_pago" TEXT,
    "dias_credito" SMALLINT,
    "subtotal_estimado" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "igv_estimado" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total_estimado" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "motivo_rechazo" TEXT,
    "observaciones" TEXT,
    "id_creado_por" UUID,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_actualizado_por" UUID,
    "actualizado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_eliminado_por" UUID,
    "eliminado_en" TIMESTAMPTZ,

    CONSTRAINT "cotizaciones_pkey" PRIMARY KEY ("id_cotizacion")
);

-- CreateTable
CREATE TABLE "cotizacion_items" (
    "id_cotizacion_item" UUID NOT NULL DEFAULT gen_random_uuid(),
    "id_cotizacion" UUID NOT NULL,
    "id_tarifa_servicio" UUID,
    "id_servicio" UUID,
    "id_proveedor_asignado" UUID,
    "orden" SMALLINT NOT NULL DEFAULT 1,
    "tipo_unidad" VARCHAR(60) NOT NULL,
    "descripcion" VARCHAR(240) NOT NULL,
    "cantidad_unidades" SMALLINT NOT NULL DEFAULT 1,
    "cantidad_periodos" DECIMAL(10,2) NOT NULL DEFAULT 1,
    "unidad_cobro" "unidad_cobro_tarifa_enum" NOT NULL,
    "tarifa_pactada" DECIMAL(12,2) NOT NULL,
    "km_libre_incluido" INTEGER,
    "tarifa_km_excedente" DECIMAL(12,4),
    "tarifa_proveedor_pactada" DECIMAL(12,2),
    "ruta_o_sede" VARCHAR(150),
    "subtotal_linea" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "observaciones" TEXT,
    "id_creado_por" UUID,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_actualizado_por" UUID,
    "actualizado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_eliminado_por" UUID,
    "eliminado_en" TIMESTAMPTZ,

    CONSTRAINT "cotizacion_items_pkey" PRIMARY KEY ("id_cotizacion_item")
);

-- CreateIndex
CREATE INDEX "idx_cotizaciones_id_cliente" ON "cotizaciones"("id_cliente");

-- CreateIndex
CREATE INDEX "idx_cotizaciones_id_operacion" ON "cotizaciones"("id_operacion");

-- CreateIndex
CREATE INDEX "idx_cotizaciones_estado" ON "cotizaciones"("estado");

-- CreateIndex
CREATE INDEX "idx_cotizaciones_modalidad" ON "cotizaciones"("modalidad_servicio");

-- CreateIndex
CREATE INDEX "idx_cotizaciones_fecha_emision" ON "cotizaciones"("fecha_emision");

-- CreateIndex
CREATE INDEX "idx_cotizacion_items_id_cotizacion" ON "cotizacion_items"("id_cotizacion");

-- CreateIndex
CREATE INDEX "idx_cotizacion_items_id_tarifa_servicio" ON "cotizacion_items"("id_tarifa_servicio");

-- CreateIndex
CREATE INDEX "idx_cotizacion_items_id_proveedor" ON "cotizacion_items"("id_proveedor_asignado");

-- AddForeignKey
ALTER TABLE "cotizaciones" ADD CONSTRAINT "cotizaciones_id_cliente_fkey" FOREIGN KEY ("id_cliente") REFERENCES "clientes"("id_cliente") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cotizaciones" ADD CONSTRAINT "cotizaciones_id_operacion_id_cliente_fkey" FOREIGN KEY ("id_operacion", "id_cliente") REFERENCES "operaciones_cliente"("id_operacion", "id_cliente") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cotizaciones" ADD CONSTRAINT "cotizaciones_id_contacto_fkey" FOREIGN KEY ("id_contacto") REFERENCES "contactos_clientes"("id_contacto") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cotizaciones" ADD CONSTRAINT "cotizaciones_id_creado_por_fkey" FOREIGN KEY ("id_creado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cotizaciones" ADD CONSTRAINT "cotizaciones_id_actualizado_por_fkey" FOREIGN KEY ("id_actualizado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cotizaciones" ADD CONSTRAINT "cotizaciones_id_eliminado_por_fkey" FOREIGN KEY ("id_eliminado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cotizacion_items" ADD CONSTRAINT "cotizacion_items_id_cotizacion_fkey" FOREIGN KEY ("id_cotizacion") REFERENCES "cotizaciones"("id_cotizacion") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cotizacion_items" ADD CONSTRAINT "cotizacion_items_id_tarifa_servicio_fkey" FOREIGN KEY ("id_tarifa_servicio") REFERENCES "tarifario_servicios"("id_tarifa_servicio") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cotizacion_items" ADD CONSTRAINT "cotizacion_items_id_servicio_fkey" FOREIGN KEY ("id_servicio") REFERENCES "servicios"("id_servicio") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cotizacion_items" ADD CONSTRAINT "cotizacion_items_id_proveedor_asignado_fkey" FOREIGN KEY ("id_proveedor_asignado") REFERENCES "proveedores"("id_proveedor") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cotizacion_items" ADD CONSTRAINT "cotizacion_items_id_creado_por_fkey" FOREIGN KEY ("id_creado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cotizacion_items" ADD CONSTRAINT "cotizacion_items_id_actualizado_por_fkey" FOREIGN KEY ("id_actualizado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cotizacion_items" ADD CONSTRAINT "cotizacion_items_id_eliminado_por_fkey" FOREIGN KEY ("id_eliminado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "valorizaciones" ADD CONSTRAINT "valorizaciones_id_cotizacion_fkey" FOREIGN KEY ("id_cotizacion") REFERENCES "cotizaciones"("id_cotizacion") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- Partial unique index (soft-delete aware)
CREATE UNIQUE INDEX "uq_cotizaciones_codigo_cotizacion_activo"
    ON "public"."cotizaciones" ("codigo_cotizacion")
    WHERE "eliminado_en" IS NULL;

-- Check constraints
ALTER TABLE "cotizaciones"
    ADD CONSTRAINT "chk_cotizaciones_vigencia"
        CHECK ("fecha_vigencia" IS NULL OR "fecha_vigencia" >= "fecha_emision"),
    ADD CONSTRAINT "chk_cotizaciones_dias_credito"
        CHECK ("dias_credito" IS NULL OR "dias_credito" >= 0),
    ADD CONSTRAINT "chk_cotizaciones_montos"
        CHECK ("subtotal_estimado" >= 0 AND "igv_estimado" >= 0 AND "total_estimado" >= 0);

ALTER TABLE "cotizacion_items"
    ADD CONSTRAINT "chk_cotizacion_items_orden"
        CHECK ("orden" >= 1),
    ADD CONSTRAINT "chk_cotizacion_items_cantidades"
        CHECK ("cantidad_unidades" >= 1 AND "cantidad_periodos" > 0),
    ADD CONSTRAINT "chk_cotizacion_items_tarifas"
        CHECK (
            "tarifa_pactada" >= 0
            AND ("km_libre_incluido" IS NULL OR "km_libre_incluido" >= 0)
            AND ("tarifa_km_excedente" IS NULL OR "tarifa_km_excedente" >= 0)
            AND ("tarifa_proveedor_pactada" IS NULL OR "tarifa_proveedor_pactada" >= 0)
            AND "subtotal_linea" >= 0
        );

-- Triggers BEFORE UPDATE para actualizado_en (consistentes con auditoría estándar)
CREATE TRIGGER "trg_cotizaciones_actualizado_en"
    BEFORE UPDATE ON "public"."cotizaciones"
    FOR EACH ROW
    EXECUTE FUNCTION "public"."fn_set_actualizado_en"();

CREATE TRIGGER "trg_cotizacion_items_actualizado_en"
    BEFORE UPDATE ON "public"."cotizacion_items"
    FOR EACH ROW
    EXECUTE FUNCTION "public"."fn_set_actualizado_en"();

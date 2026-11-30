-- CreateEnum
CREATE TYPE "modalidad_servicio_enum" AS ENUM ('REGULAR', 'SPOT');

-- CreateEnum
CREATE TYPE "modalidad_operativa_enum" AS ENUM ('MAQUINA_SECA', 'TODO_COSTO');

-- CreateEnum
CREATE TYPE "unidad_cobro_tarifa_enum" AS ENUM ('MENSUAL', 'DIARIO', 'RUTA');

-- CreateEnum
CREATE TYPE "categoria_correctivo_enum" AS ENUM ('IMPLEMENTO', 'REPARACION', 'ADICIONAL');

-- CreateTable
CREATE TABLE "tarifario_servicios" (
    "id_tarifa_servicio" UUID NOT NULL DEFAULT gen_random_uuid(),
    "codigo" VARCHAR(30) NOT NULL,
    "id_servicio" UUID,
    "tipo_unidad" VARCHAR(50) NOT NULL,
    "modalidad_servicio" "modalidad_servicio_enum" NOT NULL,
    "modalidad_operativa" "modalidad_operativa_enum" NOT NULL,
    "unidad_cobro" "unidad_cobro_tarifa_enum" NOT NULL,
    "ciudad_ruta" VARCHAR(120) NOT NULL,
    "km_incluido" INTEGER,
    "moneda" "moneda_enum" NOT NULL DEFAULT 'PEN',
    "tarifa_base" DECIMAL(12,2) NOT NULL,
    "tarifa_km_adicional" DECIMAL(12,4),
    "vigente_desde" DATE NOT NULL,
    "vigente_hasta" DATE,
    "observaciones" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "id_creado_por" UUID,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_actualizado_por" UUID,
    "actualizado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_eliminado_por" UUID,
    "eliminado_en" TIMESTAMPTZ,

    CONSTRAINT "tarifario_servicios_pkey" PRIMARY KEY ("id_tarifa_servicio")
);

-- CreateTable
CREATE TABLE "tarifario_correctivos" (
    "id_tarifa_correctivo" UUID NOT NULL DEFAULT gen_random_uuid(),
    "codigo" VARCHAR(30) NOT NULL,
    "categoria" "categoria_correctivo_enum" NOT NULL,
    "descripcion" VARCHAR(200) NOT NULL,
    "moneda_costo" "moneda_enum" NOT NULL DEFAULT 'PEN',
    "costo_referencial" DECIMAL(12,2) NOT NULL,
    "margen_markup_pct" DECIMAL(6,2) NOT NULL DEFAULT 125.00,
    "observaciones" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "id_creado_por" UUID,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_actualizado_por" UUID,
    "actualizado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_eliminado_por" UUID,
    "eliminado_en" TIMESTAMPTZ,

    CONSTRAINT "tarifario_correctivos_pkey" PRIMARY KEY ("id_tarifa_correctivo")
);

-- CreateIndex
CREATE INDEX "idx_tarifario_servicios_id_servicio" ON "tarifario_servicios"("id_servicio");

-- CreateIndex
CREATE INDEX "idx_tarifario_servicios_tipo_unidad" ON "tarifario_servicios"("tipo_unidad");

-- CreateIndex
CREATE INDEX "idx_tarifario_servicios_modalidad" ON "tarifario_servicios"("modalidad_servicio");

-- CreateIndex
CREATE INDEX "idx_tarifario_correctivos_categoria" ON "tarifario_correctivos"("categoria");

-- AddForeignKey
ALTER TABLE "tarifario_servicios" ADD CONSTRAINT "tarifario_servicios_id_servicio_fkey" FOREIGN KEY ("id_servicio") REFERENCES "servicios"("id_servicio") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "tarifario_servicios" ADD CONSTRAINT "tarifario_servicios_id_creado_por_fkey" FOREIGN KEY ("id_creado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "tarifario_servicios" ADD CONSTRAINT "tarifario_servicios_id_actualizado_por_fkey" FOREIGN KEY ("id_actualizado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "tarifario_servicios" ADD CONSTRAINT "tarifario_servicios_id_eliminado_por_fkey" FOREIGN KEY ("id_eliminado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "tarifario_correctivos" ADD CONSTRAINT "tarifario_correctivos_id_creado_por_fkey" FOREIGN KEY ("id_creado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "tarifario_correctivos" ADD CONSTRAINT "tarifario_correctivos_id_actualizado_por_fkey" FOREIGN KEY ("id_actualizado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "tarifario_correctivos" ADD CONSTRAINT "tarifario_correctivos_id_eliminado_por_fkey" FOREIGN KEY ("id_eliminado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "valorizacion_items" ADD CONSTRAINT "valorizacion_items_id_tarifa_servicio_fkey" FOREIGN KEY ("id_tarifa_servicio") REFERENCES "tarifario_servicios"("id_tarifa_servicio") ON DELETE RESTRICT ON UPDATE NO ACTION;


-- Partial unique indexes (soft-delete aware)
CREATE UNIQUE INDEX "uq_tarifario_servicios_codigo_activo"
    ON "public"."tarifario_servicios" ("codigo")
    WHERE "eliminado_en" IS NULL;

CREATE UNIQUE INDEX "uq_tarifario_correctivos_codigo_activo"
    ON "public"."tarifario_correctivos" ("codigo")
    WHERE "eliminado_en" IS NULL;

-- Check constraints
ALTER TABLE "tarifario_servicios"
    ADD CONSTRAINT "chk_tarifario_servicios_km_incluido"
        CHECK ("km_incluido" IS NULL OR "km_incluido" >= 0),
    ADD CONSTRAINT "chk_tarifario_servicios_tarifa_base"
        CHECK ("tarifa_base" >= 0),
    ADD CONSTRAINT "chk_tarifario_servicios_tarifa_km"
        CHECK ("tarifa_km_adicional" IS NULL OR "tarifa_km_adicional" >= 0),
    ADD CONSTRAINT "chk_tarifario_servicios_vigencia"
        CHECK ("vigente_hasta" IS NULL OR "vigente_hasta" >= "vigente_desde");

ALTER TABLE "tarifario_correctivos"
    ADD CONSTRAINT "chk_tarifario_correctivos_costo"
        CHECK ("costo_referencial" >= 0),
    ADD CONSTRAINT "chk_tarifario_correctivos_markup"
        CHECK ("margen_markup_pct" >= 0);

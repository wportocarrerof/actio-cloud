-- Submódulo 1.3 Flota y Unidades:
-- Ampliación de unidades, tabla hija unidad_documentos, evolución de servicios y puente N:M proveedor_servicios

-- 1. Nuevos tipos ENUM
CREATE TYPE "categoria_servicio_enum" AS ENUM ('FLOTA', 'PERSONAL', 'VIATICOS', 'ADICIONAL', 'CORRECTIVO');
CREATE TYPE "unidad_medida_enum" AS ENUM ('DIA', 'MES', 'KM', 'HORA', 'SERVICIO', 'UNIDAD');
CREATE TYPE "vinculo_unidad_enum" AS ENUM ('OBLIGATORIA', 'OPCIONAL', 'NO_APLICA');
CREATE TYPE "tipo_documento_unidad_enum" AS ENUM ('SOAT', 'REVISION_TECNICA', 'POLIZA', 'HOMOLOGACION', 'TARJETA_PROPIEDAD', 'OTRO');

-- 2. Ampliar tabla public.unidades
ALTER TABLE "unidades"
    ADD COLUMN "anio" SMALLINT,
    ADD COLUMN "intervalo_mant_km" INTEGER NOT NULL DEFAULT 5000;

ALTER TABLE "unidades"
    ADD CONSTRAINT "chk_unidades_intervalo_mant_km" CHECK ("intervalo_mant_km" > 0),
    ADD CONSTRAINT "chk_unidades_anio" CHECK ("anio" IS NULL OR ("anio" >= 1980 AND "anio" <= 2100));

-- 3. Evolucionar catálogo public.servicios con metadatos operativos y backfill determinista de codigo
ALTER TABLE "servicios"
    ADD COLUMN "codigo" VARCHAR(30),
    ADD COLUMN "categoria" "categoria_servicio_enum" NOT NULL DEFAULT 'ADICIONAL',
    ADD COLUMN "unidad_medida" "unidad_medida_enum" NOT NULL DEFAULT 'SERVICIO',
    ADD COLUMN "vinculo_unidad" "vinculo_unidad_enum" NOT NULL DEFAULT 'OPCIONAL',
    ADD COLUMN "requiere_km" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "aplica_modalidad" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "es_tercerizable" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "descripcion" TEXT;

UPDATE "servicios"
SET
    "codigo" = CASE "nombre_servicio"
        WHEN 'Alquiler Unidad Regular' THEN 'ALQ-REG'
        WHEN 'Alquiler Unidad Spot' THEN 'ALQ-SPOT'
        WHEN 'Exceso de Kilometraje' THEN 'EXC-KM'
        WHEN 'Unidad Retén' THEN 'RETEN'
        WHEN 'Lavado de Unidad' THEN 'LAV'
        WHEN 'Reposición de Combustible' THEN 'COMB'
        WHEN 'Mantenimiento Correctivo / Incidencia' THEN 'CORR'
        ELSE 'SRV-' || UPPER(SUBSTR(REPLACE("id_servicio"::text, '-', ''), 1, 8))
    END,
    "categoria" = CASE "nombre_servicio"
        WHEN 'Alquiler Unidad Regular' THEN 'FLOTA'::"categoria_servicio_enum"
        WHEN 'Alquiler Unidad Spot' THEN 'FLOTA'::"categoria_servicio_enum"
        WHEN 'Exceso de Kilometraje' THEN 'FLOTA'::"categoria_servicio_enum"
        WHEN 'Unidad Retén' THEN 'FLOTA'::"categoria_servicio_enum"
        WHEN 'Mantenimiento Correctivo / Incidencia' THEN 'CORRECTIVO'::"categoria_servicio_enum"
        ELSE 'ADICIONAL'::"categoria_servicio_enum"
    END,
    "unidad_medida" = CASE "nombre_servicio"
        WHEN 'Alquiler Unidad Regular' THEN 'MES'::"unidad_medida_enum"
        WHEN 'Alquiler Unidad Spot' THEN 'DIA'::"unidad_medida_enum"
        WHEN 'Exceso de Kilometraje' THEN 'KM'::"unidad_medida_enum"
        WHEN 'Unidad Retén' THEN 'DIA'::"unidad_medida_enum"
        ELSE 'SERVICIO'::"unidad_medida_enum"
    END,
    "vinculo_unidad" = CASE "nombre_servicio"
        WHEN 'Alquiler Unidad Regular' THEN 'OBLIGATORIA'::"vinculo_unidad_enum"
        WHEN 'Alquiler Unidad Spot' THEN 'OBLIGATORIA'::"vinculo_unidad_enum"
        WHEN 'Exceso de Kilometraje' THEN 'OBLIGATORIA'::"vinculo_unidad_enum"
        WHEN 'Unidad Retén' THEN 'OBLIGATORIA'::"vinculo_unidad_enum"
        ELSE 'OPCIONAL'::"vinculo_unidad_enum"
    END,
    "requiere_km" = ("nombre_servicio" IN ('Alquiler Unidad Regular', 'Alquiler Unidad Spot', 'Exceso de Kilometraje', 'Unidad Retén')),
    "aplica_modalidad" = ("nombre_servicio" IN ('Alquiler Unidad Regular', 'Alquiler Unidad Spot'));

ALTER TABLE "servicios"
    ALTER COLUMN "codigo" SET NOT NULL;

CREATE UNIQUE INDEX "uq_servicios_codigo_activo"
    ON "public"."servicios" ("codigo")
    WHERE "eliminado_en" IS NULL;

-- 4. Nueva tabla puente N:M public.proveedor_servicios
CREATE TABLE "proveedor_servicios" (
    "id_proveedor_servicio" UUID NOT NULL DEFAULT gen_random_uuid(),
    "id_proveedor" UUID NOT NULL,
    "id_servicio" UUID NOT NULL,
    "moneda" "moneda_enum",
    "costo_referencial" DECIMAL(12,4),
    "unidad_medida" "unidad_medida_enum",
    "observaciones" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "id_creado_por" UUID,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_actualizado_por" UUID,
    "actualizado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_eliminado_por" UUID,
    "eliminado_en" TIMESTAMPTZ,

    CONSTRAINT "proveedor_servicios_pkey" PRIMARY KEY ("id_proveedor_servicio"),
    CONSTRAINT "chk_proveedor_servicios_costo" CHECK ("costo_referencial" IS NULL OR "costo_referencial" >= 0)
);

CREATE INDEX "idx_proveedor_servicios_id_proveedor" ON "proveedor_servicios"("id_proveedor");
CREATE INDEX "idx_proveedor_servicios_id_servicio" ON "proveedor_servicios"("id_servicio");
CREATE UNIQUE INDEX "uq_proveedor_servicios_par_activo"
    ON "public"."proveedor_servicios" ("id_proveedor", "id_servicio")
    WHERE "eliminado_en" IS NULL;

ALTER TABLE "proveedor_servicios"
    ADD CONSTRAINT "proveedor_servicios_id_proveedor_fkey"
    FOREIGN KEY ("id_proveedor") REFERENCES "proveedores"("id_proveedor") ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "proveedor_servicios"
    ADD CONSTRAINT "proveedor_servicios_id_servicio_fkey"
    FOREIGN KEY ("id_servicio") REFERENCES "servicios"("id_servicio") ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "proveedor_servicios"
    ADD CONSTRAINT "proveedor_servicios_id_creado_por_fkey"
    FOREIGN KEY ("id_creado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "proveedor_servicios"
    ADD CONSTRAINT "proveedor_servicios_id_actualizado_por_fkey"
    FOREIGN KEY ("id_actualizado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "proveedor_servicios"
    ADD CONSTRAINT "proveedor_servicios_id_eliminado_por_fkey"
    FOREIGN KEY ("id_eliminado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

DROP TRIGGER IF EXISTS trg_proveedor_servicios_actualizado_en ON public.proveedor_servicios;
CREATE TRIGGER trg_proveedor_servicios_actualizado_en
    BEFORE UPDATE ON public.proveedor_servicios
    FOR EACH ROW
    EXECUTE FUNCTION public.fn_set_actualizado_en();

-- 5. Nueva tabla hija public.unidad_documentos
CREATE TABLE "unidad_documentos" (
    "id_documento_unidad" UUID NOT NULL DEFAULT gen_random_uuid(),
    "id_unidad" UUID NOT NULL,
    "tipo_documento" "tipo_documento_unidad_enum" NOT NULL,
    "numero_documento" VARCHAR(80),
    "entidad_emisora" VARCHAR(120),
    "fecha_emision" DATE,
    "fecha_vencimiento" DATE,
    "observaciones" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "id_creado_por" UUID,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_actualizado_por" UUID,
    "actualizado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_eliminado_por" UUID,
    "eliminado_en" TIMESTAMPTZ,

    CONSTRAINT "unidad_documentos_pkey" PRIMARY KEY ("id_documento_unidad"),
    CONSTRAINT "chk_unidad_documentos_fechas" CHECK (
        "fecha_emision" IS NULL OR "fecha_vencimiento" IS NULL OR "fecha_vencimiento" >= "fecha_emision"
    )
);

CREATE INDEX "idx_unidad_documentos_id_unidad" ON "unidad_documentos"("id_unidad");
CREATE INDEX "idx_unidad_documentos_fecha_vencimiento" ON "unidad_documentos"("fecha_vencimiento");

ALTER TABLE "unidad_documentos"
    ADD CONSTRAINT "unidad_documentos_id_unidad_fkey"
    FOREIGN KEY ("id_unidad") REFERENCES "unidades"("id_unidad") ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "unidad_documentos"
    ADD CONSTRAINT "unidad_documentos_id_creado_por_fkey"
    FOREIGN KEY ("id_creado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "unidad_documentos"
    ADD CONSTRAINT "unidad_documentos_id_actualizado_por_fkey"
    FOREIGN KEY ("id_actualizado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "unidad_documentos"
    ADD CONSTRAINT "unidad_documentos_id_eliminado_por_fkey"
    FOREIGN KEY ("id_eliminado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

DROP TRIGGER IF EXISTS trg_unidad_documentos_actualizado_en ON public.unidad_documentos;
CREATE TRIGGER trg_unidad_documentos_actualizado_en
    BEFORE UPDATE ON public.unidad_documentos
    FOR EACH ROW
    EXECUTE FUNCTION public.fn_set_actualizado_en();

-- CreateTable
CREATE TABLE "empresa_configuracion" (
    "id_empresa" UUID NOT NULL DEFAULT gen_random_uuid(),
    "ruc" VARCHAR(11) NOT NULL,
    "razon_social" VARCHAR(200) NOT NULL,
    "nombre_comercial" VARCHAR(200),
    "cobertura_texto" VARCHAR(200),
    "correo_facturacion" VARCHAR(150),
    "telefono" VARCHAR(40),
    "sitio_web" VARCHAR(200),
    "direccion" TEXT,
    "ubigeo_dist_inei" CHAR(6) NOT NULL,
    "codigo_postal" VARCHAR(20),
    "cuenta_detraccion_bn" VARCHAR(50),
    "condiciones_cotizacion" TEXT,
    "pie_documento" VARCHAR(250),
    "logo_bytes" BYTEA,
    "logo_mime_type" VARCHAR(50),
    "logo_nombre_archivo" VARCHAR(180),
    "logo_tamano_bytes" INTEGER,
    "logo_actualizado_en" TIMESTAMPTZ,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "id_creado_por" UUID,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_actualizado_por" UUID,
    "actualizado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_eliminado_por" UUID,
    "eliminado_en" TIMESTAMPTZ,

    CONSTRAINT "empresa_configuracion_pkey" PRIMARY KEY ("id_empresa")
);

-- CreateTable
CREATE TABLE "cuentas_bancarias_empresa" (
    "id_cuenta_bancaria_empresa" UUID NOT NULL DEFAULT gen_random_uuid(),
    "id_empresa" UUID NOT NULL,
    "banco" VARCHAR(80) NOT NULL,
    "tipo_cuenta" "tipo_cuenta_bancaria_enum" NOT NULL DEFAULT 'CORRIENTE',
    "moneda" "moneda_enum" NOT NULL DEFAULT 'PEN',
    "numero_cuenta" VARCHAR(50) NOT NULL,
    "cci" VARCHAR(30),
    "titular" VARCHAR(200),
    "es_principal" BOOLEAN NOT NULL DEFAULT false,
    "mostrar_en_documentos" BOOLEAN NOT NULL DEFAULT true,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "id_creado_por" UUID,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_actualizado_por" UUID,
    "actualizado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_eliminado_por" UUID,
    "eliminado_en" TIMESTAMPTZ,

    CONSTRAINT "cuentas_bancarias_empresa_pkey" PRIMARY KEY ("id_cuenta_bancaria_empresa")
);

-- CreateIndex
CREATE INDEX "idx_empresa_configuracion_ubigeo_inei" ON "empresa_configuracion"("ubigeo_dist_inei");

-- CreateIndex
CREATE INDEX "idx_cuentas_bancarias_empresa_id_empresa" ON "cuentas_bancarias_empresa"("id_empresa");

-- AddForeignKey
ALTER TABLE "empresa_configuracion" ADD CONSTRAINT "empresa_configuracion_ubigeo_dist_inei_fkey" FOREIGN KEY ("ubigeo_dist_inei") REFERENCES "ubigeo"("ubigeo_dist_inei") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "empresa_configuracion" ADD CONSTRAINT "empresa_configuracion_id_creado_por_fkey" FOREIGN KEY ("id_creado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "empresa_configuracion" ADD CONSTRAINT "empresa_configuracion_id_actualizado_por_fkey" FOREIGN KEY ("id_actualizado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "empresa_configuracion" ADD CONSTRAINT "empresa_configuracion_id_eliminado_por_fkey" FOREIGN KEY ("id_eliminado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cuentas_bancarias_empresa" ADD CONSTRAINT "cuentas_bancarias_empresa_id_empresa_fkey" FOREIGN KEY ("id_empresa") REFERENCES "empresa_configuracion"("id_empresa") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cuentas_bancarias_empresa" ADD CONSTRAINT "cuentas_bancarias_empresa_id_creado_por_fkey" FOREIGN KEY ("id_creado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cuentas_bancarias_empresa" ADD CONSTRAINT "cuentas_bancarias_empresa_id_actualizado_por_fkey" FOREIGN KEY ("id_actualizado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cuentas_bancarias_empresa" ADD CONSTRAINT "cuentas_bancarias_empresa_id_eliminado_por_fkey" FOREIGN KEY ("id_eliminado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- Índices únicos parciales (soft delete safe)
CREATE UNIQUE INDEX "uq_empresa_configuracion_unica_activa"
    ON "empresa_configuracion" ((1))
    WHERE "eliminado_en" IS NULL;

CREATE UNIQUE INDEX "uq_cuentas_bancarias_empresa_numero_activo"
    ON "cuentas_bancarias_empresa" ("id_empresa", lower(btrim("numero_cuenta")))
    WHERE "eliminado_en" IS NULL;

-- Check constraints
ALTER TABLE "empresa_configuracion"
    ADD CONSTRAINT "chk_empresa_configuracion_ruc_digitos"
        CHECK ("ruc" ~ '^[0-9]{11}$'),
    ADD CONSTRAINT "chk_empresa_configuracion_logo_tamano"
        CHECK ("logo_tamano_bytes" IS NULL OR ("logo_tamano_bytes" > 0 AND "logo_tamano_bytes" <= 2097152));

ALTER TABLE "cuentas_bancarias_empresa"
    ADD CONSTRAINT "chk_cuentas_bancarias_empresa_detraccion_pen"
        CHECK ("tipo_cuenta" <> 'DETRACCION_BN' OR "moneda" = 'PEN');

-- Triggers BEFORE UPDATE para actualizado_en (consistentes con auditoría estándar)
CREATE TRIGGER "trg_empresa_configuracion_actualizado_en"
    BEFORE UPDATE ON "public"."empresa_configuracion"
    FOR EACH ROW
    EXECUTE FUNCTION "public"."fn_set_actualizado_en"();

CREATE TRIGGER "trg_cuentas_bancarias_empresa_actualizado_en"
    BEFORE UPDATE ON "public"."cuentas_bancarias_empresa"
    FOR EACH ROW
    EXECUTE FUNCTION "public"."fn_set_actualizado_en"();

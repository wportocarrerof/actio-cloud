-- CreateEnum
CREATE TYPE "rol_usuario_enum" AS ENUM ('COMERCIAL', 'OPERACIONES', 'ADMINISTRACION', 'GERENCIA');

-- CreateEnum
CREATE TYPE "moneda_enum" AS ENUM ('PEN', 'USD');

-- CreateEnum
CREATE TYPE "tipo_contacto_enum" AS ENUM ('COM', 'OP', 'VAL');

-- CreateEnum
CREATE TYPE "tipo_cuenta_bancaria_enum" AS ENUM ('CORRIENTE', 'AHORROS', 'DETRACCION_BN');

-- CreateEnum
CREATE TYPE "combustible_enum" AS ENUM ('Gasolina', 'Diésel', 'GNV', 'GLP', 'Híbrido', 'Eléctrico');

-- CreateEnum
CREATE TYPE "estado_unidad_enum" AS ENUM ('Disponible', 'En Servicio', 'En Mantenimiento');

-- CreateEnum
CREATE TYPE "tipo_valorizacion_enum" AS ENUM ('REG', 'SPOT', 'KM', 'CORR');

-- CreateEnum
CREATE TYPE "estado_valorizacion_enum" AS ENUM ('BORR', 'ENV', 'OBS', 'APROB', 'LISTA', 'POSP');

-- CreateEnum
CREATE TYPE "tipo_concepto_enum" AS ENUM ('REG', 'SPOT', 'KM', 'CORR', 'RETEN');

-- CreateTable
CREATE TABLE "ubigeo" (
    "ubigeo_dist_inei" CHAR(6) NOT NULL,
    "ubigeo_dist_reniec" CHAR(6),
    "ubigeo_prov_inei" CHAR(4) NOT NULL,
    "ubigeo_dept_inei" CHAR(2) NOT NULL,
    "departamento_region" VARCHAR(100) NOT NULL,
    "provincia" VARCHAR(80) NOT NULL,
    "distrito" VARCHAR(100) NOT NULL,

    CONSTRAINT "ubigeo_pkey" PRIMARY KEY ("ubigeo_dist_inei")
);

-- CreateTable
CREATE TABLE "usuarios" (
    "id_usuario" UUID NOT NULL DEFAULT gen_random_uuid(),
    "nombre_completo" VARCHAR(150) NOT NULL,
    "email" VARCHAR(150) NOT NULL,
    "rol" "rol_usuario_enum" NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "id_creado_por" UUID,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_actualizado_por" UUID,
    "actualizado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_eliminado_por" UUID,
    "eliminado_en" TIMESTAMPTZ,

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id_usuario")
);

-- CreateTable
CREATE TABLE "clientes" (
    "id_cliente" UUID NOT NULL DEFAULT gen_random_uuid(),
    "ruc_dni" VARCHAR(11) NOT NULL,
    "codigo_prefijo" VARCHAR(15) NOT NULL,
    "ubigeo_dist_inei" CHAR(6) NOT NULL,
    "razon_social" VARCHAR(200) NOT NULL,
    "direccion" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "id_creado_por" UUID,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_actualizado_por" UUID,
    "actualizado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_eliminado_por" UUID,
    "eliminado_en" TIMESTAMPTZ,

    CONSTRAINT "clientes_pkey" PRIMARY KEY ("id_cliente")
);

-- CreateTable
CREATE TABLE "operaciones_cliente" (
    "id_operacion" UUID NOT NULL DEFAULT gen_random_uuid(),
    "id_cliente" UUID NOT NULL,
    "ubigeo_dist_inei" CHAR(6) NOT NULL,
    "nombre_operacion" VARCHAR(100) NOT NULL,
    "ciudad_sede" VARCHAR(80) NOT NULL,
    "dia_corte_mensual" SMALLINT,
    "requiere_oc" BOOLEAN NOT NULL DEFAULT false,
    "requiere_hes" BOOLEAN NOT NULL DEFAULT false,
    "requiere_os" BOOLEAN NOT NULL DEFAULT false,
    "requiere_firma_val" BOOLEAN NOT NULL DEFAULT false,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "id_creado_por" UUID,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_actualizado_por" UUID,
    "actualizado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_eliminado_por" UUID,
    "eliminado_en" TIMESTAMPTZ,

    CONSTRAINT "operaciones_cliente_pkey" PRIMARY KEY ("id_operacion")
);

-- CreateTable
CREATE TABLE "contactos_clientes" (
    "id_contacto" UUID NOT NULL DEFAULT gen_random_uuid(),
    "id_cliente" UUID NOT NULL,
    "id_operacion" UUID,
    "tipo_contacto" "tipo_contacto_enum" NOT NULL,
    "nombre" VARCHAR(120) NOT NULL,
    "telefono" VARCHAR(30),
    "email" VARCHAR(150),
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "id_creado_por" UUID,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_actualizado_por" UUID,
    "actualizado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_eliminado_por" UUID,
    "eliminado_en" TIMESTAMPTZ,

    CONSTRAINT "contactos_clientes_pkey" PRIMARY KEY ("id_contacto")
);

-- CreateTable
CREATE TABLE "proveedores" (
    "id_proveedor" UUID NOT NULL DEFAULT gen_random_uuid(),
    "nom_proveedor" VARCHAR(200) NOT NULL,
    "doc_proveedor" VARCHAR(20) NOT NULL,
    "dir_proveedor" TEXT,
    "nom_contacto" VARCHAR(120),
    "telef_proveedor" VARCHAR(30),
    "email_proveedor" VARCHAR(150),
    "ubigeo_dist_inei" CHAR(6),
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "id_creado_por" UUID,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_actualizado_por" UUID,
    "actualizado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_eliminado_por" UUID,
    "eliminado_en" TIMESTAMPTZ,

    CONSTRAINT "proveedores_pkey" PRIMARY KEY ("id_proveedor")
);

-- CreateTable
CREATE TABLE "cuentas_bancarias_proveedor" (
    "id_cuenta_bancaria" UUID NOT NULL DEFAULT gen_random_uuid(),
    "id_proveedor" UUID NOT NULL,
    "banco" VARCHAR(80) NOT NULL,
    "tipo_cuenta" "tipo_cuenta_bancaria_enum" NOT NULL DEFAULT 'CORRIENTE',
    "moneda" "moneda_enum" NOT NULL DEFAULT 'PEN',
    "numero_cuenta" VARCHAR(50) NOT NULL,
    "cci" VARCHAR(30),
    "titular" VARCHAR(200),
    "es_principal" BOOLEAN NOT NULL DEFAULT false,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "id_creado_por" UUID,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_actualizado_por" UUID,
    "actualizado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_eliminado_por" UUID,
    "eliminado_en" TIMESTAMPTZ,

    CONSTRAINT "cuentas_bancarias_proveedor_pkey" PRIMARY KEY ("id_cuenta_bancaria")
);

-- CreateTable
CREATE TABLE "unidades" (
    "id_unidad" UUID NOT NULL DEFAULT gen_random_uuid(),
    "id_proveedor" UUID,
    "placa" VARCHAR(15) NOT NULL,
    "marca" VARCHAR(120) NOT NULL,
    "modelo" VARCHAR(120) NOT NULL,
    "tipo_unidad" VARCHAR(50) NOT NULL,
    "combustible" "combustible_enum" NOT NULL,
    "color" VARCHAR(40),
    "kilometraje" INTEGER NOT NULL DEFAULT 0,
    "estado" "estado_unidad_enum" NOT NULL DEFAULT 'Disponible',
    "fotos_urls" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "id_creado_por" UUID,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_actualizado_por" UUID,
    "actualizado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_eliminado_por" UUID,
    "eliminado_en" TIMESTAMPTZ,

    CONSTRAINT "unidades_pkey" PRIMARY KEY ("id_unidad")
);

-- CreateTable
CREATE TABLE "servicios" (
    "id_servicio" UUID NOT NULL DEFAULT gen_random_uuid(),
    "nombre_servicio" VARCHAR(120) NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "id_creado_por" UUID,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_actualizado_por" UUID,
    "actualizado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_eliminado_por" UUID,
    "eliminado_en" TIMESTAMPTZ,

    CONSTRAINT "servicios_pkey" PRIMARY KEY ("id_servicio")
);

-- CreateTable
CREATE TABLE "valorizaciones" (
    "id_valorizacion" UUID NOT NULL DEFAULT gen_random_uuid(),
    "codigo_valorizacion" VARCHAR(50) NOT NULL,
    "id_operacion" UUID NOT NULL,
    "id_cotizacion" UUID,
    "id_val_absorbente" UUID,
    "periodo_inicio" DATE NOT NULL,
    "periodo_fin" DATE NOT NULL,
    "tipo_valorizacion" "tipo_valorizacion_enum" NOT NULL,
    "moneda" "moneda_enum" NOT NULL DEFAULT 'PEN',
    "subtotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "igv" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "num_oc" VARCHAR(60),
    "num_hes" VARCHAR(60),
    "num_os" VARCHAR(60),
    "firma" VARCHAR(60),
    "estado" "estado_valorizacion_enum" NOT NULL DEFAULT 'BORR',
    "id_creado_por" UUID,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_actualizado_por" UUID,
    "actualizado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_eliminado_por" UUID,
    "eliminado_en" TIMESTAMPTZ,

    CONSTRAINT "valorizaciones_pkey" PRIMARY KEY ("id_valorizacion")
);

-- CreateTable
CREATE TABLE "valorizacion_items" (
    "id_valorizacion_item" UUID NOT NULL DEFAULT gen_random_uuid(),
    "id_valorizacion" UUID NOT NULL,
    "id_unidad" UUID,
    "id_tarifa_servicio" UUID,
    "id_control_km" UUID,
    "id_evento" UUID,
    "id_proveedor" UUID,
    "id_servicio" UUID,
    "tipo_concepto" "tipo_concepto_enum" NOT NULL,
    "fecha_inicio" DATE,
    "fecha_fin" DATE,
    "cantidad" DECIMAL(12,4) NOT NULL DEFAULT 1,
    "precio_unit" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "adicional" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total_linea" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "es_cobrado" BOOLEAN NOT NULL DEFAULT true,
    "id_creado_por" UUID,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_actualizado_por" UUID,
    "actualizado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id_eliminado_por" UUID,
    "eliminado_en" TIMESTAMPTZ,

    CONSTRAINT "valorizacion_items_pkey" PRIMARY KEY ("id_valorizacion_item")
);

-- CreateIndex
CREATE UNIQUE INDEX "ubigeo_ubigeo_dist_reniec_key" ON "ubigeo"("ubigeo_dist_reniec");

-- CreateIndex
CREATE INDEX "idx_usuarios_email" ON "usuarios"("email");

-- CreateIndex
CREATE INDEX "idx_clientes_ubigeo_inei" ON "clientes"("ubigeo_dist_inei");

-- CreateIndex
CREATE INDEX "idx_operaciones_cliente_id_cliente" ON "operaciones_cliente"("id_cliente");

-- CreateIndex
CREATE INDEX "idx_operaciones_cliente_ubigeo_inei" ON "operaciones_cliente"("ubigeo_dist_inei");

-- CreateIndex
CREATE UNIQUE INDEX "uq_operaciones_cliente_id_op_cliente" ON "operaciones_cliente"("id_operacion", "id_cliente");

-- CreateIndex
CREATE INDEX "idx_contactos_clientes_id_cliente" ON "contactos_clientes"("id_cliente");

-- CreateIndex
CREATE INDEX "idx_contactos_clientes_id_operacion" ON "contactos_clientes"("id_operacion");

-- CreateIndex
CREATE INDEX "idx_proveedores_doc_proveedor" ON "proveedores"("doc_proveedor");

-- CreateIndex
CREATE INDEX "idx_proveedores_ubigeo_inei" ON "proveedores"("ubigeo_dist_inei");

-- CreateIndex
CREATE INDEX "idx_cuentas_bancarias_prov_id_proveedor" ON "cuentas_bancarias_proveedor"("id_proveedor");

-- CreateIndex
CREATE INDEX "idx_unidades_id_proveedor" ON "unidades"("id_proveedor");

-- CreateIndex
CREATE INDEX "idx_unidades_estado" ON "unidades"("estado");

-- CreateIndex
CREATE INDEX "idx_valorizaciones_id_operacion" ON "valorizaciones"("id_operacion");

-- CreateIndex
CREATE INDEX "idx_valorizaciones_estado" ON "valorizaciones"("estado");

-- CreateIndex
CREATE INDEX "idx_valorizaciones_id_val_absorbente" ON "valorizaciones"("id_val_absorbente");

-- CreateIndex
CREATE INDEX "idx_valorizacion_items_id_valorizacion" ON "valorizacion_items"("id_valorizacion");

-- CreateIndex
CREATE INDEX "idx_valorizacion_items_id_unidad" ON "valorizacion_items"("id_unidad");

-- CreateIndex
CREATE INDEX "idx_valorizacion_items_id_proveedor" ON "valorizacion_items"("id_proveedor");

-- CreateIndex
CREATE INDEX "idx_valorizacion_items_id_servicio" ON "valorizacion_items"("id_servicio");

-- AddForeignKey
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_id_creado_por_fkey" FOREIGN KEY ("id_creado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_id_actualizado_por_fkey" FOREIGN KEY ("id_actualizado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_id_eliminado_por_fkey" FOREIGN KEY ("id_eliminado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "clientes" ADD CONSTRAINT "clientes_ubigeo_dist_inei_fkey" FOREIGN KEY ("ubigeo_dist_inei") REFERENCES "ubigeo"("ubigeo_dist_inei") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "clientes" ADD CONSTRAINT "clientes_id_creado_por_fkey" FOREIGN KEY ("id_creado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "clientes" ADD CONSTRAINT "clientes_id_actualizado_por_fkey" FOREIGN KEY ("id_actualizado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "clientes" ADD CONSTRAINT "clientes_id_eliminado_por_fkey" FOREIGN KEY ("id_eliminado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "operaciones_cliente" ADD CONSTRAINT "operaciones_cliente_id_cliente_fkey" FOREIGN KEY ("id_cliente") REFERENCES "clientes"("id_cliente") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "operaciones_cliente" ADD CONSTRAINT "operaciones_cliente_ubigeo_dist_inei_fkey" FOREIGN KEY ("ubigeo_dist_inei") REFERENCES "ubigeo"("ubigeo_dist_inei") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "operaciones_cliente" ADD CONSTRAINT "operaciones_cliente_id_creado_por_fkey" FOREIGN KEY ("id_creado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "operaciones_cliente" ADD CONSTRAINT "operaciones_cliente_id_actualizado_por_fkey" FOREIGN KEY ("id_actualizado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "operaciones_cliente" ADD CONSTRAINT "operaciones_cliente_id_eliminado_por_fkey" FOREIGN KEY ("id_eliminado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "contactos_clientes" ADD CONSTRAINT "contactos_clientes_id_cliente_fkey" FOREIGN KEY ("id_cliente") REFERENCES "clientes"("id_cliente") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "contactos_clientes" ADD CONSTRAINT "contactos_clientes_id_operacion_id_cliente_fkey" FOREIGN KEY ("id_operacion", "id_cliente") REFERENCES "operaciones_cliente"("id_operacion", "id_cliente") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "contactos_clientes" ADD CONSTRAINT "contactos_clientes_id_creado_por_fkey" FOREIGN KEY ("id_creado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "contactos_clientes" ADD CONSTRAINT "contactos_clientes_id_actualizado_por_fkey" FOREIGN KEY ("id_actualizado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "contactos_clientes" ADD CONSTRAINT "contactos_clientes_id_eliminado_por_fkey" FOREIGN KEY ("id_eliminado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "proveedores" ADD CONSTRAINT "proveedores_ubigeo_dist_inei_fkey" FOREIGN KEY ("ubigeo_dist_inei") REFERENCES "ubigeo"("ubigeo_dist_inei") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "proveedores" ADD CONSTRAINT "proveedores_id_creado_por_fkey" FOREIGN KEY ("id_creado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "proveedores" ADD CONSTRAINT "proveedores_id_actualizado_por_fkey" FOREIGN KEY ("id_actualizado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "proveedores" ADD CONSTRAINT "proveedores_id_eliminado_por_fkey" FOREIGN KEY ("id_eliminado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cuentas_bancarias_proveedor" ADD CONSTRAINT "cuentas_bancarias_proveedor_id_proveedor_fkey" FOREIGN KEY ("id_proveedor") REFERENCES "proveedores"("id_proveedor") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cuentas_bancarias_proveedor" ADD CONSTRAINT "cuentas_bancarias_proveedor_id_creado_por_fkey" FOREIGN KEY ("id_creado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cuentas_bancarias_proveedor" ADD CONSTRAINT "cuentas_bancarias_proveedor_id_actualizado_por_fkey" FOREIGN KEY ("id_actualizado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "cuentas_bancarias_proveedor" ADD CONSTRAINT "cuentas_bancarias_proveedor_id_eliminado_por_fkey" FOREIGN KEY ("id_eliminado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "unidades" ADD CONSTRAINT "unidades_id_proveedor_fkey" FOREIGN KEY ("id_proveedor") REFERENCES "proveedores"("id_proveedor") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "unidades" ADD CONSTRAINT "unidades_id_creado_por_fkey" FOREIGN KEY ("id_creado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "unidades" ADD CONSTRAINT "unidades_id_actualizado_por_fkey" FOREIGN KEY ("id_actualizado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "unidades" ADD CONSTRAINT "unidades_id_eliminado_por_fkey" FOREIGN KEY ("id_eliminado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "servicios" ADD CONSTRAINT "servicios_id_creado_por_fkey" FOREIGN KEY ("id_creado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "servicios" ADD CONSTRAINT "servicios_id_actualizado_por_fkey" FOREIGN KEY ("id_actualizado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "servicios" ADD CONSTRAINT "servicios_id_eliminado_por_fkey" FOREIGN KEY ("id_eliminado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "valorizaciones" ADD CONSTRAINT "valorizaciones_id_operacion_fkey" FOREIGN KEY ("id_operacion") REFERENCES "operaciones_cliente"("id_operacion") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "valorizaciones" ADD CONSTRAINT "valorizaciones_id_val_absorbente_fkey" FOREIGN KEY ("id_val_absorbente") REFERENCES "valorizaciones"("id_valorizacion") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "valorizaciones" ADD CONSTRAINT "valorizaciones_id_creado_por_fkey" FOREIGN KEY ("id_creado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "valorizaciones" ADD CONSTRAINT "valorizaciones_id_actualizado_por_fkey" FOREIGN KEY ("id_actualizado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "valorizaciones" ADD CONSTRAINT "valorizaciones_id_eliminado_por_fkey" FOREIGN KEY ("id_eliminado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "valorizacion_items" ADD CONSTRAINT "valorizacion_items_id_valorizacion_fkey" FOREIGN KEY ("id_valorizacion") REFERENCES "valorizaciones"("id_valorizacion") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "valorizacion_items" ADD CONSTRAINT "valorizacion_items_id_unidad_fkey" FOREIGN KEY ("id_unidad") REFERENCES "unidades"("id_unidad") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "valorizacion_items" ADD CONSTRAINT "valorizacion_items_id_proveedor_fkey" FOREIGN KEY ("id_proveedor") REFERENCES "proveedores"("id_proveedor") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "valorizacion_items" ADD CONSTRAINT "valorizacion_items_id_servicio_fkey" FOREIGN KEY ("id_servicio") REFERENCES "servicios"("id_servicio") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "valorizacion_items" ADD CONSTRAINT "valorizacion_items_id_creado_por_fkey" FOREIGN KEY ("id_creado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "valorizacion_items" ADD CONSTRAINT "valorizacion_items_id_actualizado_por_fkey" FOREIGN KEY ("id_actualizado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "valorizacion_items" ADD CONSTRAINT "valorizacion_items_id_eliminado_por_fkey" FOREIGN KEY ("id_eliminado_por") REFERENCES "usuarios"("id_usuario") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- ============================================================================
-- AUDITORÍA, TRIGGERS BEFORE UPDATE, ÍNDICES ÚNICOS PARCIALES Y CHECKS
-- Alineado con artefactos/bd/sql_auditoria_soft_delete.sql
-- ============================================================================

-- 1. Función y triggers para mantener actualizado_en en cada UPDATE
CREATE OR REPLACE FUNCTION public.fn_set_actualizado_en()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.actualizado_en := NOW();
    RETURN NEW;
END;
$$;

DO $$
DECLARE
    v_tabla TEXT;
    v_tablas TEXT[] := ARRAY[
        'usuarios',
        'clientes',
        'operaciones_cliente',
        'contactos_clientes',
        'proveedores',
        'cuentas_bancarias_proveedor',
        'unidades',
        'servicios',
        'valorizaciones',
        'valorizacion_items'
    ];
BEGIN
    FOREACH v_tabla IN ARRAY v_tablas LOOP
        EXECUTE format(
            'DROP TRIGGER IF EXISTS %I ON public.%I',
            'trg_' || v_tabla || '_actualizado_en',
            v_tabla
        );
        EXECUTE format(
            'CREATE TRIGGER %I
                BEFORE UPDATE ON public.%I
                FOR EACH ROW
                EXECUTE FUNCTION public.fn_set_actualizado_en()',
            'trg_' || v_tabla || '_actualizado_en',
            v_tabla
        );
    END LOOP;
END $$;

-- 2. Índices únicos parciales (WHERE eliminado_en IS NULL) compatibles con soft delete
CREATE UNIQUE INDEX uq_usuarios_email_activo
    ON public.usuarios (email)
    WHERE eliminado_en IS NULL;

CREATE UNIQUE INDEX uq_clientes_ruc_dni_activo
    ON public.clientes (ruc_dni)
    WHERE eliminado_en IS NULL;

CREATE UNIQUE INDEX uq_clientes_codigo_prefijo_activo
    ON public.clientes (codigo_prefijo)
    WHERE eliminado_en IS NULL;

CREATE UNIQUE INDEX uq_proveedores_doc_proveedor_activo
    ON public.proveedores (doc_proveedor)
    WHERE eliminado_en IS NULL;

CREATE UNIQUE INDEX uq_cuentas_bancarias_prov_numero_activo
    ON public.cuentas_bancarias_proveedor (id_proveedor, numero_cuenta)
    WHERE eliminado_en IS NULL;

CREATE UNIQUE INDEX uq_unidades_placa_activo
    ON public.unidades (placa)
    WHERE eliminado_en IS NULL;

CREATE UNIQUE INDEX uq_servicios_nombre_servicio_activo
    ON public.servicios (nombre_servicio)
    WHERE eliminado_en IS NULL;

CREATE UNIQUE INDEX uq_valorizaciones_codigo_valorizacion_activo
    ON public.valorizaciones (codigo_valorizacion)
    WHERE eliminado_en IS NULL;

-- 3. Reglas CHECK de integridad operativa y financiera
ALTER TABLE public.unidades
    ADD CONSTRAINT chk_unidades_kilometraje CHECK (kilometraje >= 0);

ALTER TABLE public.valorizaciones
    ADD CONSTRAINT chk_valorizaciones_periodo CHECK (periodo_fin >= periodo_inicio),
    ADD CONSTRAINT chk_valorizaciones_montos CHECK (subtotal >= 0 AND igv >= 0 AND total >= 0);

ALTER TABLE public.valorizacion_items
    ADD CONSTRAINT chk_valorizacion_items_fechas CHECK (
        fecha_inicio IS NULL OR fecha_fin IS NULL OR fecha_fin >= fecha_inicio
    ),
    ADD CONSTRAINT chk_valorizacion_items_montos CHECK (
        cantidad >= 0 AND precio_unit >= 0 AND adicional >= 0 AND total_linea >= 0
    );

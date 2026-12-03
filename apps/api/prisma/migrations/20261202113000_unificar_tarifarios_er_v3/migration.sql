-- ============================================================================
-- Migración ER v3: Unificación de Tarifario de Venta, Múltiples Tarifas de
-- Compra por Proveedor y Vínculo Opcional de Unidad (Placa) en Cotizaciones
-- ============================================================================

-- 1. Asegurar servicios base para migración de Implementos y Correctivos
INSERT INTO public.servicios (
  codigo,
  nombre_servicio,
  categoria,
  unidad_medida,
  vinculo_unidad,
  requiere_km,
  aplica_modalidad,
  es_tercerizable,
  descripcion,
  activo
)
SELECT
  'IMPL',
  'Implementos y Equipamiento',
  'ADICIONAL'::public.categoria_servicio_enum,
  'UNIDAD'::public.unidad_medida_enum,
  'OPCIONAL'::public.vinculo_unidad_enum,
  false,
  false,
  true,
  'Suministro, instalación o reposición de implementos de seguridad y equipamiento vehicular.',
  true
WHERE NOT EXISTS (
  SELECT 1
  FROM public.servicios
  WHERE codigo = 'IMPL' AND eliminado_en IS NULL
);

INSERT INTO public.servicios (
  codigo,
  nombre_servicio,
  categoria,
  unidad_medida,
  vinculo_unidad,
  requiere_km,
  aplica_modalidad,
  es_tercerizable,
  descripcion,
  activo
)
SELECT
  'CORR',
  'Mantenimiento Correctivo / Incidencia',
  'CORRECTIVO'::public.categoria_servicio_enum,
  'SERVICIO'::public.unidad_medida_enum,
  'OPCIONAL'::public.vinculo_unidad_enum,
  false,
  false,
  true,
  'Reparación en taller o reposición de implementos por incidencia.',
  true
WHERE NOT EXISTS (
  SELECT 1
  FROM public.servicios
  WHERE codigo = 'CORR' AND eliminado_en IS NULL
);

-- 2. ProveedorServicio: habilitar N tarifas de compra por proveedor y servicio
ALTER TABLE public.proveedor_servicios
  ADD COLUMN descripcion_tarifa VARCHAR(200);

UPDATE public.proveedor_servicios ps
SET descripcion_tarifa = LEFT(
  COALESCE(NULLIF(TRIM(ps.observaciones), ''), s.nombre_servicio),
  200
)
FROM public.servicios s
WHERE s.id_servicio = ps.id_servicio
  AND ps.descripcion_tarifa IS NULL;

UPDATE public.proveedor_servicios
SET descripcion_tarifa = 'Tarifa estándar'
WHERE descripcion_tarifa IS NULL OR TRIM(descripcion_tarifa) = '';

ALTER TABLE public.proveedor_servicios
  ALTER COLUMN descripcion_tarifa SET NOT NULL;

DROP INDEX IF EXISTS public.uq_proveedor_servicios_par_activo;

CREATE UNIQUE INDEX uq_proveedor_servicios_variante_activa
  ON public.proveedor_servicios (id_proveedor, id_servicio, lower(trim(descripcion_tarifa)))
  WHERE eliminado_en IS NULL;

-- 3. TarifarioServicio: Tarifario Único de Venta (Flota opcional + Costo ref./Markup)
ALTER TABLE public.tarifario_servicios
  ADD COLUMN descripcion VARCHAR(200),
  ADD COLUMN moneda_costo public.moneda_enum,
  ADD COLUMN costo_referencial NUMERIC(12, 2),
  ADD COLUMN margen_markup_pct NUMERIC(6, 2);

ALTER TABLE public.tarifario_servicios
  ALTER COLUMN tipo_unidad DROP NOT NULL,
  ALTER COLUMN modalidad_servicio DROP NOT NULL,
  ALTER COLUMN modalidad_operativa DROP NOT NULL,
  ALTER COLUMN ciudad_ruta DROP NOT NULL;

-- Backfill de id_servicio en caso exista algún registro huérfano
UPDATE public.tarifario_servicios
SET id_servicio = COALESCE(
  (SELECT id_servicio FROM public.servicios WHERE codigo = 'SERV-GEN' AND eliminado_en IS NULL LIMIT 1),
  (SELECT id_servicio FROM public.servicios WHERE eliminado_en IS NULL ORDER BY creado_en ASC LIMIT 1)
)
WHERE id_servicio IS NULL;

-- Backfill de descripción comercial legible
UPDATE public.tarifario_servicios t
SET descripcion = LEFT(
  CASE
    WHEN s.categoria = 'FLOTA' THEN
      CONCAT_WS(
        ' — ',
        NULLIF(TRIM(t.tipo_unidad), ''),
        CASE t.modalidad_operativa
          WHEN 'TODO_COSTO' THEN 'Todo Costo'
          WHEN 'MAQUINA_SECA' THEN 'Máquina Seca'
          ELSE NULL
        END,
        NULLIF(TRIM(t.ciudad_ruta), '')
      )
    ELSE
      CONCAT_WS(
        ' — ',
        s.nombre_servicio,
        NULLIF(TRIM(t.ciudad_ruta), '')
      )
  END,
  200
)
FROM public.servicios s
WHERE s.id_servicio = t.id_servicio
  AND t.descripcion IS NULL;

UPDATE public.tarifario_servicios
SET descripcion = codigo
WHERE descripcion IS NULL OR TRIM(descripcion) = '';

-- Limpiar campos de vehículo en tarifas no vinculadas a flota (ej. viáticos/alimentación)
UPDATE public.tarifario_servicios t
SET tipo_unidad = NULL,
    modalidad_servicio = NULL,
    modalidad_operativa = NULL
FROM public.servicios s
WHERE s.id_servicio = t.id_servicio
  AND s.categoria <> 'FLOTA'
  AND s.vinculo_unidad = 'NO_APLICA';

ALTER TABLE public.tarifario_servicios
  ALTER COLUMN id_servicio SET NOT NULL,
  ALTER COLUMN descripcion SET NOT NULL;

ALTER TABLE public.tarifario_servicios
  ADD CONSTRAINT chk_tarifario_servicios_costo_ref
    CHECK (costo_referencial IS NULL OR costo_referencial >= 0),
  ADD CONSTRAINT chk_tarifario_servicios_markup
    CHECK (margen_markup_pct IS NULL OR margen_markup_pct >= 0);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'trg_tarifario_servicios_actualizado_en'
  ) THEN
    CREATE TRIGGER trg_tarifario_servicios_actualizado_en
      BEFORE UPDATE ON public.tarifario_servicios
      FOR EACH ROW EXECUTE FUNCTION public.fn_set_actualizado_en();
  END IF;
END $$;

-- 4. Migrar todos los registros de tarifario_correctivos -> tarifario_servicios (preservando UUID)
INSERT INTO public.tarifario_servicios (
  id_tarifa_servicio,
  codigo,
  id_servicio,
  descripcion,
  unidad_cobro,
  moneda,
  tarifa_base,
  moneda_costo,
  costo_referencial,
  margen_markup_pct,
  tipo_unidad,
  modalidad_servicio,
  modalidad_operativa,
  ciudad_ruta,
  km_incluido,
  tarifa_km_adicional,
  vigente_desde,
  vigente_hasta,
  observaciones,
  activo,
  id_creado_por,
  creado_en,
  id_actualizado_por,
  actualizado_en,
  id_eliminado_por,
  eliminado_en
)
SELECT
  tc.id_tarifa_correctivo,
  CASE
    WHEN EXISTS (
      SELECT 1 FROM public.tarifario_servicios ts
      WHERE ts.codigo = tc.codigo AND ts.eliminado_en IS NULL
    ) THEN LEFT(tc.codigo || '-MIG', 30)
    ELSE tc.codigo
  END,
  CASE
    WHEN tc.categoria = 'REPARACION'::public.categoria_correctivo_enum THEN
      (SELECT id_servicio FROM public.servicios WHERE codigo = 'CORR' AND eliminado_en IS NULL LIMIT 1)
    ELSE
      (SELECT id_servicio FROM public.servicios WHERE codigo = 'IMPL' AND eliminado_en IS NULL LIMIT 1)
  END,
  tc.descripcion,
  CASE
    WHEN tc.categoria = 'REPARACION'::public.categoria_correctivo_enum THEN 'SERVICIO'::public.unidad_cobro_tarifa_enum
    ELSE 'UNIDAD'::public.unidad_cobro_tarifa_enum
  END,
  tc.moneda_costo,
  ROUND(tc.costo_referencial * (tc.margen_markup_pct / 100.0), 2),
  tc.moneda_costo,
  tc.costo_referencial,
  tc.margen_markup_pct,
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  COALESCE(tc.creado_en::date, CURRENT_DATE),
  NULL,
  tc.observaciones,
  tc.activo,
  tc.id_creado_por,
  tc.creado_en,
  tc.id_actualizado_por,
  tc.actualizado_en,
  tc.id_eliminado_por,
  tc.eliminado_en
FROM public.tarifario_correctivos tc;

-- 5. CotizacionItem: unificar FK hacia tarifario_servicios + agregar id_unidad opcional
UPDATE public.cotizacion_items
SET id_tarifa_servicio = id_tarifa_correctivo
WHERE id_tarifa_correctivo IS NOT NULL
  AND id_tarifa_servicio IS NULL;

ALTER TABLE public.cotizacion_items
  ADD COLUMN id_unidad UUID;

CREATE INDEX idx_cotizacion_items_id_unidad
  ON public.cotizacion_items (id_unidad);

ALTER TABLE public.cotizacion_items
  ADD CONSTRAINT cotizacion_items_id_unidad_fkey
  FOREIGN KEY (id_unidad) REFERENCES public.unidades(id_unidad)
  ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE public.cotizacion_items
  DROP CONSTRAINT IF EXISTS cotizacion_items_id_tarifa_correctivo_fkey;

DROP INDEX IF EXISTS public.idx_cotizacion_items_id_tarifa_correctivo;

ALTER TABLE public.cotizacion_items
  DROP COLUMN id_tarifa_correctivo;

-- 6. ValorizacionItem: preparar enlace opcional a cotizacion_items (ER v3)
ALTER TABLE public.valorizacion_items
  ADD COLUMN id_cotizacion_item UUID;

CREATE INDEX idx_valorizacion_items_id_cotizacion_item
  ON public.valorizacion_items (id_cotizacion_item);

ALTER TABLE public.valorizacion_items
  ADD CONSTRAINT valorizacion_items_id_cotizacion_item_fkey
  FOREIGN KEY (id_cotizacion_item) REFERENCES public.cotizacion_items(id_cotizacion_item)
  ON DELETE RESTRICT ON UPDATE NO ACTION;

-- 7. Eliminar tabla y enum legados de tarifario_correctivos
DROP INDEX IF EXISTS public.uq_tarifario_correctivos_codigo_activo;
DROP TABLE public.tarifario_correctivos;
DROP TYPE public.categoria_correctivo_enum;

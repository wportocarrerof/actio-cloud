-- Hardening de restricciones referenciales (alineación con soft delete) e índice único parcial de operaciones

-- 1. Reemplazar ON DELETE CASCADE por ON DELETE RESTRICT en tablas con borrado lógico
ALTER TABLE "cuentas_bancarias_proveedor" DROP CONSTRAINT "cuentas_bancarias_proveedor_id_proveedor_fkey";
ALTER TABLE "cuentas_bancarias_proveedor"
    ADD CONSTRAINT "cuentas_bancarias_proveedor_id_proveedor_fkey"
    FOREIGN KEY ("id_proveedor") REFERENCES "proveedores"("id_proveedor")
    ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "valorizacion_items" DROP CONSTRAINT "valorizacion_items_id_valorizacion_fkey";
ALTER TABLE "valorizacion_items"
    ADD CONSTRAINT "valorizacion_items_id_valorizacion_fkey"
    FOREIGN KEY ("id_valorizacion") REFERENCES "valorizaciones"("id_valorizacion")
    ON DELETE RESTRICT ON UPDATE NO ACTION;

-- 2. Índice único parcial case-insensitive para operaciones/sedes activas por cliente (previene duplicados concurrentes)
CREATE UNIQUE INDEX uq_operaciones_cliente_nombre_activo
    ON public.operaciones_cliente (id_cliente, LOWER(nombre_operacion))
    WHERE eliminado_en IS NULL;

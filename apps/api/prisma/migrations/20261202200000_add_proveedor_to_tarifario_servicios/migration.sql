-- Add optional proveedor reference to tarifario_servicios (NULL = ACTIO Propio)
ALTER TABLE "public"."tarifario_servicios"
  ADD COLUMN "id_proveedor" UUID;

CREATE INDEX "idx_tarifario_servicios_id_proveedor"
  ON "public"."tarifario_servicios"("id_proveedor");

ALTER TABLE "public"."tarifario_servicios"
  ADD CONSTRAINT "tarifario_servicios_id_proveedor_fkey"
  FOREIGN KEY ("id_proveedor")
  REFERENCES "public"."proveedores"("id_proveedor")
  ON DELETE RESTRICT
  ON UPDATE NO ACTION;

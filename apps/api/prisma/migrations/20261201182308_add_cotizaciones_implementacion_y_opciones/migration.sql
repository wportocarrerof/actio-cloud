-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "modalidad_servicio_enum" ADD VALUE 'IMPLEMENTACION';
ALTER TYPE "modalidad_servicio_enum" ADD VALUE 'CORRECTIVO';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "unidad_cobro_tarifa_enum" ADD VALUE 'SERVICIO';
ALTER TYPE "unidad_cobro_tarifa_enum" ADD VALUE 'UNIDAD';

-- AlterTable
ALTER TABLE "cotizacion_items" ADD COLUMN     "es_opcional" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "id_tarifa_correctivo" UUID,
ALTER COLUMN "tipo_unidad" DROP NOT NULL;

-- AlterTable
ALTER TABLE "cotizaciones" ADD COLUMN     "incluye_igv" BOOLEAN NOT NULL DEFAULT false,
ALTER COLUMN "modalidad_operativa" DROP NOT NULL,
ALTER COLUMN "modalidad_operativa" DROP DEFAULT;

-- CreateIndex
CREATE INDEX "idx_cotizacion_items_id_tarifa_correctivo" ON "cotizacion_items"("id_tarifa_correctivo");

-- AddForeignKey
ALTER TABLE "cotizacion_items" ADD CONSTRAINT "cotizacion_items_id_tarifa_correctivo_fkey" FOREIGN KEY ("id_tarifa_correctivo") REFERENCES "tarifario_correctivos"("id_tarifa_correctivo") ON DELETE RESTRICT ON UPDATE NO ACTION;

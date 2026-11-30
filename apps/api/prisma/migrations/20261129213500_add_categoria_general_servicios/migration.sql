-- Agrega la categoría GENERAL (Servicios Generales) al catálogo de servicios
ALTER TYPE "categoria_servicio_enum" ADD VALUE IF NOT EXISTS 'GENERAL';

-- Movimientos que haya cargado la versión anterior después de la 0011: pasan al productor del campo.
UPDATE "movimientos_stock" m SET "productor_id" = c."productor_id" FROM "campos" c WHERE c."id" = m."campo_id" AND m."productor_id" IS NULL;--> statement-breakpoint
-- Los de campos sin productor se descartan: en esos campos las labores ya no descuentan stock.
DELETE FROM "movimientos_stock" WHERE "productor_id" IS NULL;--> statement-breakpoint
ALTER TABLE "movimientos_stock" DROP CONSTRAINT "movimientos_stock_campo_id_campos_id_fk";
--> statement-breakpoint
DROP INDEX "movimientos_stock_campo_id_producto_id_index";--> statement-breakpoint
ALTER TABLE "movimientos_stock" ALTER COLUMN "productor_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "movimientos_stock" DROP COLUMN "campo_id";

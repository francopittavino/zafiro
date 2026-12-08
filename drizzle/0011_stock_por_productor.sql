ALTER TABLE "movimientos_stock" ALTER COLUMN "campo_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "movimientos_stock" ADD COLUMN "productor_id" integer;--> statement-breakpoint
ALTER TABLE "movimientos_stock" ADD CONSTRAINT "movimientos_stock_productor_id_productores_id_fk" FOREIGN KEY ("productor_id") REFERENCES "public"."productores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "movimientos_stock_productor_id_producto_id_index" ON "movimientos_stock" USING btree ("productor_id","producto_id");--> statement-breakpoint
-- El stock pasa a ser por productor: cada movimiento va al productor del campo.
UPDATE "movimientos_stock" m SET "productor_id" = c."productor_id" FROM "campos" c WHERE c."id" = m."campo_id" AND m."productor_id" IS NULL;

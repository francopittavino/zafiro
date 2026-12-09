import "server-only";
import { and, eq, inArray, isNotNull, notExists } from "drizzle-orm";
import { db } from "@/db";
import { campos, ciclos, labores, lotes, movimientosStock, recetaItems, recetas } from "@/db/schema";
import { modoDemo } from "./modo-demo";

/** Lo que queda de una partida (ingreso) de un insumo de un productor. */
export type Partida = {
  productorId: number;
  productoId: number;
  /** null: la partida no tiene vencimiento cargado. */
  vencimiento: string | null;
  cantidad: number;
  /** Precio pagado por unidad (USD); null si no se cargó. */
  precio: number | null;
  fecha: string;
};

/** Productos que una receta reserva del stock del productor (dosis × ha). */
export type Reserva = {
  recetaId: number;
  numero: number;
  fecha: string;
  productorId: number;
  loteId: number;
  productoId: number;
  cantidad: number;
};

const EPSILON = 1e-9;

/**
 * Lo que queda de cada partida. Las salidas (labores, ajustes en menos) no dicen de qué
 * partida salen: se descuentan primero de la que vence antes y al final de las que no
 * tienen vencimiento. Equivale a repartir lo que hay hoy empezando por las que vencen más tarde.
 */
export async function partidasEnStock(): Promise<Partida[]> {
  if (modoDemo()) return [];
  const filas = await db
    .select({
      productorId: movimientosStock.productorId,
      productoId: movimientosStock.productoId,
      cantidad: movimientosStock.cantidad,
      vencimiento: movimientosStock.vencimiento,
      fecha: movimientosStock.fecha,
      precio: movimientosStock.precioUnitario,
    })
    .from(movimientosStock);

  const grupos = new Map<string, typeof filas>();
  for (const f of filas) {
    const clave = `${f.productorId}-${f.productoId}`;
    grupos.set(clave, [...(grupos.get(clave) ?? []), f]);
  }

  const partidas: Partida[] = [];
  for (const grupo of grupos.values()) {
    let queda = grupo.reduce((t, f) => t + Number(f.cantidad), 0);
    if (queda <= EPSILON) continue;
    // De la que vence más tarde a la que vence antes (sin vencimiento primero: se consume última).
    const entradas = grupo
      .filter((f) => Number(f.cantidad) > 0)
      .sort((a, b) => clave(b).localeCompare(clave(a)));
    for (const e of entradas) {
      if (queda <= EPSILON) break;
      const cantidad = Math.min(Number(e.cantidad), queda);
      queda -= cantidad;
      partidas.push({
        productorId: e.productorId,
        productoId: e.productoId,
        vencimiento: e.vencimiento,
        cantidad,
        precio: e.precio === null ? null : Number(e.precio),
        fecha: e.fecha,
      });
    }
  }
  return partidas;
}

/** Orden de consumo: vencimiento (sin vencimiento al final) y, a igual vencimiento, la más vieja primero. */
const clave = (f: { vencimiento: string | null; fecha: string }) => `${f.vencimiento ?? "9999-12-31"} ${f.fecha}`;

/**
 * Precio pagado de la partida que se descuenta primero (con precio cargado), para proponerlo
 * en la labor. Por productor e insumo: `"productorId-productoId" → precio`.
 */
export function preciosDeStock(partidas: Partida[]): Record<string, number> {
  const precios: Record<string, number> = {};
  for (const p of [...partidas].sort((a, b) => clave(a).localeCompare(clave(b)))) {
    const k = `${p.productorId}-${p.productoId}`;
    if (p.precio !== null && !(k in precios)) precios[k] = p.precio;
  }
  return precios;
}

/**
 * Reservas de las recetas en borrador o emitidas que todavía no tienen una labor registrada:
 * cada producto reserva dosis × superficie de la receta (o la del lote) del stock del productor
 * dueño del campo. Al registrar la labor con esa receta, la reserva se libera y la labor descuenta.
 * Las recetas de campos sin productor no reservan nada.
 */
export async function reservasDeRecetas(): Promise<Reserva[]> {
  if (modoDemo()) return [];
  const filas = await db
    .select({
      recetaId: recetas.id,
      numero: recetas.numero,
      fecha: recetas.fecha,
      superficieHa: recetas.superficieHa,
      haLote: lotes.superficieHa,
      loteId: lotes.id,
      productorId: campos.productorId,
      productoId: recetaItems.productoId,
      dosis: recetaItems.dosisPorHa,
    })
    .from(recetas)
    .innerJoin(recetaItems, eq(recetaItems.recetaId, recetas.id))
    .innerJoin(ciclos, eq(ciclos.id, recetas.cicloId))
    .innerJoin(lotes, eq(lotes.id, ciclos.loteId))
    .innerJoin(campos, eq(campos.id, lotes.campoId))
    .where(
      and(
        inArray(recetas.estado, ["borrador", "emitida"]),
        isNotNull(campos.productorId),
        notExists(db.select({ id: labores.id }).from(labores).where(eq(labores.recetaId, recetas.id))),
      ),
    );

  return filas
    .map((f) => ({
      recetaId: f.recetaId,
      numero: f.numero,
      fecha: f.fecha,
      productorId: f.productorId!,
      loteId: f.loteId,
      productoId: f.productoId,
      cantidad: Number(f.dosis) * Number(f.superficieHa ?? f.haLote),
    }))
    .filter((r) => r.cantidad > EPSILON);
}

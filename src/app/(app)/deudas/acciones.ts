"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { pagosProveedor } from "@/db/schema";
import { verificarSesion } from "@/lib/sesion";
import { modoDemo } from "@/lib/modo-demo";
import type { ResultadoAlta } from "../acciones-catalogos";

const fechaValida = (f: unknown) => typeof f === "string" && /^\d{4}-\d{2}-\d{2}$/.test(f) && !Number.isNaN(Date.parse(f));

export type DatosPago = {
  productorId: number;
  proveedorId: number;
  fecha: string;
  /** USD. */
  monto: number;
  nota?: string;
};

/** Pago del productor a un proveedor: descuenta de la deuda (cancela primero lo que vence antes). */
export async function registrarPago(datos: DatosPago): Promise<ResultadoAlta> {
  await verificarSesion();
  if (!Number.isInteger(datos.productorId)) return { ok: false, error: "Elegí el productor." };
  if (!Number.isInteger(datos.proveedorId)) return { ok: false, error: "Elegí el proveedor." };
  if (!fechaValida(datos.fecha)) return { ok: false, error: "La fecha no es válida." };
  if (!(typeof datos.monto === "number" && Number.isFinite(datos.monto) && datos.monto > 0))
    return { ok: false, error: "El monto tiene que ser mayor a 0." };
  if (modoDemo()) return { ok: true, demo: true };

  const [fila] = await db
    .insert(pagosProveedor)
    .values({
      productorId: datos.productorId,
      proveedorId: datos.proveedorId,
      fecha: datos.fecha,
      monto: String(datos.monto),
      nota: datos.nota?.trim() || null,
    })
    .returning({ id: pagosProveedor.id });
  revalidatePath("/", "layout");
  return { ok: true, id: fila.id };
}

export async function eliminarPago(id: number): Promise<ResultadoAlta> {
  await verificarSesion();
  if (!Number.isInteger(id)) return { ok: false, error: "Pago inválido." };
  if (modoDemo()) return { ok: true, demo: true };
  await db.delete(pagosProveedor).where(eq(pagosProveedor.id, id));
  revalidatePath("/", "layout");
  return { ok: true };
}

import "server-only";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { movimientosStock, pagosProveedor, proveedores } from "@/db/schema";
import { modoDemo } from "./modo-demo";

/** Compra a pagar (ingreso de stock con fecha de pago) con lo que falta pagar de ella. */
export type CompraAPagar = {
  movimientoId: number;
  productorId: number;
  proveedorId: number;
  productoId: number;
  fecha: string;
  fechaPago: string;
  cantidad: number;
  precio: number;
  total: number;
  /** Lo que queda sin pagar después de aplicar los pagos (primero a lo que vence antes). */
  pendiente: number;
};

export type Pago = {
  id: number;
  productorId: number;
  proveedorId: number;
  proveedor: string;
  fecha: string;
  monto: number;
  nota: string | null;
};

/** Saldo del productor con un proveedor: compras a pagar − pagos (negativo = pagó de más). */
export type Saldo = { productorId: number; proveedorId: number; compras: number; pagos: number; saldo: number };

const CENTAVO = 0.005;

/**
 * Compras a pagar, pagos y saldos por productor y proveedor. Los pagos no se asignan a una
 * compra: cancelan primero la que vence antes.
 */
export async function cuentasConProveedores(): Promise<{ compras: CompraAPagar[]; pagos: Pago[]; saldos: Saldo[] }> {
  if (modoDemo()) return { compras: [], pagos: [], saldos: [] };
  const [filasCompras, filasPagos] = await Promise.all([
    db
      .select({
        id: movimientosStock.id,
        productorId: movimientosStock.productorId,
        proveedorId: movimientosStock.proveedorId,
        productoId: movimientosStock.productoId,
        fecha: movimientosStock.fecha,
        fechaPago: movimientosStock.fechaPago,
        cantidad: movimientosStock.cantidad,
        precio: movimientosStock.precioUnitario,
      })
      .from(movimientosStock)
      .where(
        and(
          eq(movimientosStock.tipo, "ingreso"),
          isNotNull(movimientosStock.fechaPago),
          isNotNull(movimientosStock.proveedorId),
          isNotNull(movimientosStock.precioUnitario),
        ),
      ),
    db
      .select({ p: pagosProveedor, proveedor: proveedores.nombre })
      .from(pagosProveedor)
      .innerJoin(proveedores, eq(proveedores.id, pagosProveedor.proveedorId))
      .orderBy(desc(pagosProveedor.fecha), desc(pagosProveedor.id)),
  ]);

  const compras: CompraAPagar[] = filasCompras
    .map((f) => {
      const total = Number(f.cantidad) * Number(f.precio);
      return {
        movimientoId: f.id,
        productorId: f.productorId,
        proveedorId: f.proveedorId!,
        productoId: f.productoId,
        fecha: f.fecha,
        fechaPago: f.fechaPago!,
        cantidad: Number(f.cantidad),
        precio: Number(f.precio),
        total,
        pendiente: total,
      };
    })
    .sort((a, b) => a.fechaPago.localeCompare(b.fechaPago) || a.fecha.localeCompare(b.fecha));
  const pagos: Pago[] = filasPagos.map(({ p, proveedor }) => ({
    id: p.id,
    productorId: p.productorId,
    proveedorId: p.proveedorId,
    proveedor,
    fecha: p.fecha,
    monto: Number(p.monto),
    nota: p.nota,
  }));

  const claves = new Set([...compras, ...pagos].map((x) => `${x.productorId}-${x.proveedorId}`));
  const saldos: Saldo[] = [];
  for (const clave of claves) {
    const [productorId, proveedorId] = clave.split("-").map(Number);
    const deLaCuenta = compras.filter((c) => c.productorId === productorId && c.proveedorId === proveedorId);
    const pagado = pagos
      .filter((p) => p.productorId === productorId && p.proveedorId === proveedorId)
      .reduce((t, p) => t + p.monto, 0);
    // Los pagos cancelan primero lo que vence antes (las compras ya vienen ordenadas así).
    let resto = pagado;
    for (const c of deLaCuenta) {
      const aplicado = Math.min(c.total, resto);
      c.pendiente = c.total - aplicado;
      resto -= aplicado;
    }
    const totalCompras = deLaCuenta.reduce((t, c) => t + c.total, 0);
    saldos.push({ productorId, proveedorId, compras: totalCompras, pagos: pagado, saldo: totalCompras - pagado });
  }

  return {
    compras: compras.filter((c) => c.pendiente > CENTAVO),
    pagos,
    saldos: saldos.filter((s) => Math.abs(s.saldo) > CENTAVO || s.compras > 0),
  };
}

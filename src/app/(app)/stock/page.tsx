import Link from "next/link";
import { Encabezado } from "@/components/app/encabezado";
import { movimientosDeProductor, obtenerDatos } from "@/lib/datos";
import { NOMBRE_CATEGORIA, fechaCorta, hoyIso, num, usd, usd2 } from "@/lib/formato";
import { partidasEnStock, preciosDeStock, reservasDeRecetas } from "@/lib/stock";
import { cn } from "@/lib/utils";
import { BotonesStock, FilaMovimiento } from "./formularios";

/**
 * /stock?productor=ID: existencias de cada insumo del productor elegido (por defecto, el primero
 * con stock). Las labores descuentan del productor dueño del campo; si el campo no tiene
 * productor, no se descuenta. Las recetas sin labor registrada reservan sus productos:
 * disponible = existencia − reservado.
 */
export default async function Stock({ searchParams }: PageProps<"/stock">) {
  const { productor: elegido } = await searchParams;
  const datos = await obtenerDatos();
  const stock = datos.stock ?? [];
  const productores = datos.productores ?? [];
  const conStock = productores.filter((p) => stock.some((s) => s.productorId === p.id && s.cantidad !== 0));
  const productor = productores.find((p) => p.id === Number(elegido)) ?? conStock[0] ?? productores[0];
  const [movimientos, todasLasPartidas, todasLasReservas] = await Promise.all([
    productor ? movimientosDeProductor(productor.id, 60) : [],
    partidasEnStock(),
    reservasDeRecetas(),
  ]);
  const campos = productor ? datos.campos.filter((c) => c.productorId === productor.id) : [];
  const partidas = todasLasPartidas.filter((p) => p.productorId === productor?.id);
  const reservas = todasLasReservas.filter((r) => r.productorId === productor?.id);
  const hoy = hoyIso();
  const preciosPagados = preciosDeStock(partidas);

  // Insumos con stock o con reservas (lo reservado puede no estar cargado todavía).
  const ids = new Set([
    ...stock.filter((s) => s.productorId === productor?.id && Math.abs(s.cantidad) > 1e-9).map((s) => s.productoId),
    ...reservas.map((r) => r.productoId),
  ]);
  const existencias = [...ids]
    .map((productoId) => {
      const cantidad = stock.find((s) => s.productorId === productor?.id && s.productoId === productoId)?.cantidad ?? 0;
      const reservado = reservas.filter((r) => r.productoId === productoId).reduce((t, r) => t + r.cantidad, 0);
      const vencimientos = partidas
        .filter((p) => p.productoId === productoId && p.vencimiento)
        .map((p) => p.vencimiento!)
        .sort();
      return {
        productoId,
        cantidad,
        reservado,
        disponible: cantidad - reservado,
        proximoVencimiento: vencimientos[0] ?? null,
        precioPagado: preciosPagados[`${productor?.id}-${productoId}`] ?? null,
        producto: datos.productos.find((p) => p.id === productoId),
      };
    })
    .filter((s) => s.producto)
    .sort((a, b) => a.producto!.nombre.localeCompare(b.producto!.nombre));
  // Valor del stock: cada partida a su precio pagado (o al de la lista si no se cargó).
  const valor = partidas.reduce(
    (t, p) => t + p.cantidad * (p.precio ?? datos.productos.find((x) => x.id === p.productoId)?.precio ?? 0),
    0,
  );

  // Reservas agrupadas por receta.
  const recetasConReserva = [...new Set(reservas.map((r) => r.recetaId))].map((id) => {
    const items = reservas.filter((r) => r.recetaId === id);
    return { ...items[0], items, lote: datos.lotes.find((l) => l.id === items[0].loteId) };
  });
  const opciones = { productores, productos: datos.productos, proveedores: datos.proveedores ?? [] };

  return (
    <>
      <Encabezado
        volver="/mas"
        titulo="Stock"
        subtitulo={productor ? `${productor.nombre} · valor aprox. USD ${usd(valor)}` : "Sin productores"}
        acciones={<BotonesStock {...opciones} productorId={productor?.id} />}
      />
      <div className="flex flex-col gap-4 p-4 md:p-0">
        <nav aria-label="Productor" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
          {productores.map((p) => (
            <Link
              key={p.id}
              href={`/stock?productor=${p.id}`}
              aria-current={p.id === productor?.id ? "page" : undefined}
              className={cn(
                "flex h-9 shrink-0 items-center rounded-full border px-3.5 text-sm font-bold",
                p.id === productor?.id ? "bg-primary text-primary-foreground border-primary" : "bg-card",
              )}
            >
              {p.nombre}
            </Link>
          ))}
        </nav>
        <div className="-mt-1 flex flex-wrap gap-x-5 gap-y-1 text-sm font-bold">
          <Link href="/stock/vencimientos" className="text-zafiro">
            Qué se vence en cada mes →
          </Link>
          <Link href={productor ? `/deudas?productor=${productor.id}` : "/deudas"} className="text-zafiro">
            Deudas con proveedores →
          </Link>
        </div>
        {productor && (
          <p className="text-muted-foreground -mt-2 text-xs">
            {campos.length
              ? `Descuentan de este stock las labores en: ${campos.map((c) => c.nombre).join(", ")}.`
              : "Este productor no tiene campos asignados."}{" "}
            Las labores en campos sin productor no descuentan stock.
          </p>
        )}

        <div className="grid gap-4 md:grid-cols-2 md:items-start">
          <section>
            <h2 className="mb-2 font-bold">Existencias</h2>
            {existencias.length === 0 ? (
              <p className="bg-card text-muted-foreground rounded-xl border p-4 text-sm">
                No hay stock cargado para este productor. Cargá un ingreso con &quot;+ Ingreso&quot;; al registrar labores los
                productos se descuentan solos.
              </p>
            ) : (
              <ul className="bg-card divide-y rounded-xl border">
                {existencias.map((s) => (
                  <li key={s.productoId} className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="min-w-0">
                      <span className="block font-bold">{s.producto!.nombre}</span>
                      <span className="text-muted-foreground block text-xs">
                        {NOMBRE_CATEGORIA[s.producto!.categoria]}
                        {s.precioPagado != null && ` · pagado USD ${usd2(s.precioPagado)}/${s.producto!.unidad}`}
                        {s.proximoVencimiento && (
                          <span className={cn(s.proximoVencimiento < hoy && "text-destructive font-bold")}>
                            {" · "}
                            {s.proximoVencimiento < hoy ? "vencido" : "vence"} {fechaCorta(s.proximoVencimiento)}
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="shrink-0 text-right tabular-nums">
                      <span className={cn("block font-bold", s.cantidad < 0 && "text-destructive")}>
                        {num(s.cantidad)} {s.producto!.unidad}
                      </span>
                      {s.reservado > 0 && (
                        <span className={cn("block text-xs", s.disponible < 0 ? "text-destructive" : "text-muted-foreground")}>
                          reservado {num(s.reservado)} · disponible {num(s.disponible)}
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {existencias.some((s) => s.cantidad < 0) && (
              <p className="text-muted-foreground mt-2 text-xs">
                En rojo: se aplicó más de lo que había cargado. Cargá el ingreso que falta o hacé un ajuste.
              </p>
            )}
            {existencias.some((s) => s.disponible < 0 && s.cantidad >= 0) && (
              <p className="text-muted-foreground mt-2 text-xs">
                Disponible en rojo: las recetas reservan más de lo que hay. Falta comprar.
              </p>
            )}

            <h2 className="mt-4 mb-2 font-bold">Reservado para recetas</h2>
            {recetasConReserva.length === 0 ? (
              <p className="bg-card text-muted-foreground rounded-xl border p-4 text-sm">
                Ninguna receta pendiente. Cada receta en borrador o emitida reserva sus productos (dosis × ha) hasta que
                se registra la labor con esa receta.
              </p>
            ) : (
              <ul className="bg-card divide-y rounded-xl border">
                {recetasConReserva.map((r) => (
                  <li key={r.recetaId} className="px-4 py-3 text-sm">
                    <Link href={`/recetas/${r.recetaId}`} className="text-zafiro font-bold">
                      Receta N° {r.numero}
                    </Link>
                    <span className="text-muted-foreground">
                      {" · "}
                      {fechaCorta(r.fecha)}
                      {r.lote && ` · ${r.lote.codigo} ${r.lote.nombre}`}
                    </span>
                    <ul className="text-muted-foreground mt-1 text-xs">
                      {r.items.map((i) => {
                        const p = datos.productos.find((x) => x.id === i.productoId);
                        return (
                          <li key={i.productoId}>
                            {p?.nombre ?? "Insumo"}: {num(i.cantidad)} {p?.unidad}
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h2 className="mb-2 font-bold">Últimos movimientos</h2>
            {movimientos.length === 0 ? (
              <p className="bg-card text-muted-foreground rounded-xl border p-4 text-sm">Sin movimientos.</p>
            ) : (
              <ul className="bg-card divide-y rounded-xl border">
                {movimientos.map((m) => (
                  <FilaMovimiento
                    key={m.id}
                    movimiento={m}
                    producto={datos.productos.find((p) => p.id === m.productoId)}
                  />
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

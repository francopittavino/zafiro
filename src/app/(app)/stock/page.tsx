import Link from "next/link";
import { Encabezado } from "@/components/app/encabezado";
import { movimientosDeProductor, obtenerDatos } from "@/lib/datos";
import { NOMBRE_CATEGORIA, num, usd } from "@/lib/formato";
import { cn } from "@/lib/utils";
import { BotonesStock, FilaMovimiento } from "./formularios";

/**
 * /stock?productor=ID: existencias de cada insumo del productor elegido (por defecto, el primero
 * con stock). Las labores descuentan del productor dueño del campo; si el campo no tiene
 * productor, no se descuenta.
 */
export default async function Stock({ searchParams }: PageProps<"/stock">) {
  const { productor: elegido } = await searchParams;
  const datos = await obtenerDatos();
  const stock = datos.stock ?? [];
  const productores = datos.productores ?? [];
  const conStock = productores.filter((p) => stock.some((s) => s.productorId === p.id && s.cantidad !== 0));
  const productor = productores.find((p) => p.id === Number(elegido)) ?? conStock[0] ?? productores[0];
  const movimientos = productor ? await movimientosDeProductor(productor.id, 60) : [];
  const campos = productor ? datos.campos.filter((c) => c.productorId === productor.id) : [];

  const existencias = productor
    ? stock
        .filter((s) => s.productorId === productor.id && Math.abs(s.cantidad) > 1e-9)
        .map((s) => ({ ...s, producto: datos.productos.find((p) => p.id === s.productoId) }))
        .filter((s) => s.producto)
        .sort((a, b) => a.producto!.nombre.localeCompare(b.producto!.nombre))
    : [];
  const valor = existencias.reduce((t, s) => t + Math.max(s.cantidad, 0) * s.producto!.precio, 0);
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
                    <span>
                      <span className="block font-bold">{s.producto!.nombre}</span>
                      <span className="text-muted-foreground block text-xs">{NOMBRE_CATEGORIA[s.producto!.categoria]}</span>
                    </span>
                    <span className={cn("font-bold tabular-nums", s.cantidad < 0 && "text-destructive")}>
                      {num(s.cantidad)} {s.producto!.unidad}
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

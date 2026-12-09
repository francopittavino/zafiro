import Link from "next/link";
import { Encabezado } from "@/components/app/encabezado";
import { obtenerDatos } from "@/lib/datos";
import { cuentasConProveedores } from "@/lib/deudas";
import { fechaCorta, hoyIso, mesAnio, num, usd2 } from "@/lib/formato";
import { cn } from "@/lib/utils";
import { BotonPago, FilaPago } from "./formularios";

/**
 * /deudas?productor=ID: lo que cada productor le debe a cada proveedor por las compras de
 * stock a pagar (ingresos con fecha de pago), menos los pagos. Abajo, qué hay que pagar en
 * cada mes (lo vencido primero) y los últimos pagos.
 */
export default async function Deudas({ searchParams }: PageProps<"/deudas">) {
  const { productor: elegido } = await searchParams;
  const [datos, cuentas] = await Promise.all([obtenerDatos(), cuentasConProveedores()]);
  const productores = datos.productores ?? [];
  const proveedores = datos.proveedores ?? [];
  const productor = productores.find((p) => p.id === Number(elegido));
  const hoy = hoyIso();

  const delFiltro = <T extends { productorId: number }>(x: T) => !productor || x.productorId === productor.id;
  const nombreProductor = (id: number) => productores.find((p) => p.id === id)?.nombre ?? "Productor";
  const nombreProveedor = (id: number) => proveedores.find((p) => p.id === id)?.nombre ?? "Proveedor";

  const saldos = cuentas.saldos
    .filter(delFiltro)
    .sort((a, b) => b.saldo - a.saldo || nombreProveedor(a.proveedorId).localeCompare(nombreProveedor(b.proveedorId)));
  const totalDeuda = saldos.reduce((t, s) => t + Math.max(s.saldo, 0), 0);
  const compras = cuentas.compras.filter(delFiltro);
  const pagos = cuentas.pagos.filter(delFiltro).slice(0, 40);

  // Compras pendientes agrupadas por mes de pago (lo vencido primero).
  const grupos: { titulo: string; vencido: boolean; filas: typeof compras }[] = [];
  const vencidas = compras.filter((c) => c.fechaPago < hoy);
  if (vencidas.length) grupos.push({ titulo: "Vencido, sin pagar", vencido: true, filas: vencidas });
  for (const c of compras.filter((c) => c.fechaPago >= hoy)) {
    const titulo = mesAnio(c.fechaPago);
    const grupo = grupos.find((g) => g.titulo === titulo && !g.vencido);
    if (grupo) grupo.filas.push(c);
    else grupos.push({ titulo, vencido: false, filas: [c] });
  }

  const chip = (activo: boolean) =>
    cn(
      "flex h-9 shrink-0 items-center rounded-full border px-3.5 text-sm font-bold",
      activo ? "bg-primary text-primary-foreground border-primary" : "bg-card",
    );

  return (
    <>
      <Encabezado
        volver="/mas"
        titulo="Deudas con proveedores"
        subtitulo={`${productor ? productor.nombre : "Todos los productores"} · se debe USD ${usd2(totalDeuda)}`}
        acciones={<BotonPago productores={productores} proveedores={proveedores} productorId={productor?.id} />}
      />
      <div className="flex flex-col gap-4 p-4 md:p-0">
        <nav aria-label="Productor" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
          <Link href="/deudas" aria-current={!productor ? "page" : undefined} className={chip(!productor)}>
            Todos
          </Link>
          {productores.map((p) => (
            <Link
              key={p.id}
              href={`/deudas?productor=${p.id}`}
              aria-current={p.id === productor?.id ? "page" : undefined}
              className={chip(p.id === productor?.id)}
            >
              {p.nombre}
            </Link>
          ))}
        </nav>

        <div className="grid gap-4 md:grid-cols-2 md:items-start">
          <div className="flex flex-col gap-4">
            <section>
              <h2 className="mb-2 font-bold">Saldo con cada proveedor</h2>
              {saldos.length === 0 ? (
                <p className="bg-card text-muted-foreground rounded-xl border p-4 text-sm">
                  No hay compras a pagar. Al cargar un ingreso de stock, elegí &quot;Se paga después&quot;, el proveedor, el
                  precio pagado y la fecha en que hay que pagar.
                </p>
              ) : (
                <ul className="bg-card divide-y rounded-xl border">
                  {saldos.map((s) => (
                    <li key={`${s.productorId}-${s.proveedorId}`} className="flex items-center justify-between gap-3 px-4 py-3">
                      <span className="min-w-0">
                        <span className="block font-bold">{nombreProveedor(s.proveedorId)}</span>
                        <span className="text-muted-foreground block text-xs">
                          {!productor && `${nombreProductor(s.productorId)} · `}
                          compras USD {usd2(s.compras)} · pagado USD {usd2(s.pagos)}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        <span className={cn("font-bold tabular-nums", s.saldo < 0 && "text-positivo")}>
                          {s.saldo < 0 ? `a favor USD ${usd2(-s.saldo)}` : `USD ${usd2(s.saldo)}`}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h2 className="mb-2 font-bold">Últimos pagos</h2>
              {pagos.length === 0 ? (
                <p className="bg-card text-muted-foreground rounded-xl border p-4 text-sm">Sin pagos cargados.</p>
              ) : (
                <ul className="bg-card divide-y rounded-xl border">
                  {pagos.map((p) => (
                    <FilaPago key={p.id} pago={p} productor={productor ? undefined : nombreProductor(p.productorId)} />
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className="flex flex-col gap-4">
            <h2 className="-mb-2 font-bold">Qué hay que pagar en cada mes</h2>
            {grupos.length === 0 ? (
              <p className="bg-card text-muted-foreground rounded-xl border p-4 text-sm">Nada pendiente de pago.</p>
            ) : (
              grupos.map((g) => (
                <div key={g.titulo}>
                  <h3 className={cn("mb-2 text-sm font-bold first-letter:uppercase", g.vencido && "text-destructive")}>
                    {g.titulo}
                    <span className="text-muted-foreground ml-2 font-normal">
                      USD {usd2(g.filas.reduce((t, c) => t + c.pendiente, 0))}
                    </span>
                  </h3>
                  <ul className="bg-card divide-y rounded-xl border">
                    {g.filas.map((c) => {
                      const producto = datos.productos.find((p) => p.id === c.productoId);
                      return (
                        <li key={c.movimientoId} className="flex items-center justify-between gap-3 px-4 py-3">
                          <span className="min-w-0">
                            <span className="block font-bold">{nombreProveedor(c.proveedorId)}</span>
                            <span className="text-muted-foreground block text-xs">
                              {!productor && `${nombreProductor(c.productorId)} · `}
                              {producto?.nombre ?? "Insumo"}: {num(c.cantidad)} {producto?.unidad} × USD {usd2(c.precio)} ·
                              comprado {fechaCorta(c.fecha)}
                            </span>
                          </span>
                          <span className="shrink-0 text-right">
                            <span className={cn("block font-bold tabular-nums", g.vencido && "text-destructive")}>
                              USD {usd2(c.pendiente)}
                            </span>
                            <span className="text-muted-foreground block text-xs">
                              se paga el {fechaCorta(c.fechaPago)}
                              {c.pendiente < c.total - 0.005 && ` · de USD ${usd2(c.total)}`}
                            </span>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))
            )}
          </section>
        </div>
      </div>
    </>
  );
}

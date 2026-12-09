import Link from "next/link";
import { Encabezado } from "@/components/app/encabezado";
import { obtenerDatos } from "@/lib/datos";
import { fechaCorta, hoyIso, mesAnio, num, usd, usd2 } from "@/lib/formato";
import { partidasEnStock, reservasDeRecetas } from "@/lib/stock";
import { cn } from "@/lib/utils";

/**
 * /stock/vencimientos?productor=ID: lo que queda en stock agrupado por mes de vencimiento
 * (primero lo ya vencido). Lo que queda de cada partida se calcula descontando primero
 * de la que vence antes (`partidasEnStock`).
 */
export default async function Vencimientos({ searchParams }: PageProps<"/stock/vencimientos">) {
  const { productor: elegido } = await searchParams;
  const [datos, todas, reservas] = await Promise.all([obtenerDatos(), partidasEnStock(), reservasDeRecetas()]);
  const productores = datos.productores ?? [];
  const productor = productores.find((p) => p.id === Number(elegido));
  const hoy = hoyIso();

  const partidas = todas
    .filter((p) => !productor || p.productorId === productor.id)
    .map((p) => ({
      ...p,
      producto: datos.productos.find((x) => x.id === p.productoId),
      productor: productores.find((x) => x.id === p.productorId),
      reservado: reservas
        .filter((r) => r.productorId === p.productorId && r.productoId === p.productoId)
        .reduce((t, r) => t + r.cantidad, 0),
    }))
    .filter((p) => p.producto);
  const conVencimiento = partidas
    .filter((p) => p.vencimiento)
    .sort((a, b) => a.vencimiento!.localeCompare(b.vencimiento!) || a.producto!.nombre.localeCompare(b.producto!.nombre));
  const sinVencimiento = partidas.filter((p) => !p.vencimiento).length;

  const grupos: { titulo: string; vencido: boolean; filas: typeof conVencimiento }[] = [];
  const vencidas = conVencimiento.filter((p) => p.vencimiento! < hoy);
  if (vencidas.length) grupos.push({ titulo: "Ya vencido", vencido: true, filas: vencidas });
  for (const p of conVencimiento.filter((p) => p.vencimiento! >= hoy)) {
    const titulo = mesAnio(p.vencimiento!);
    const grupo = grupos.find((g) => g.titulo === titulo && !g.vencido);
    if (grupo) grupo.filas.push(p);
    else grupos.push({ titulo, vencido: false, filas: [p] });
  }

  const chip = (activo: boolean) =>
    cn(
      "flex h-9 shrink-0 items-center rounded-full border px-3.5 text-sm font-bold",
      activo ? "bg-primary text-primary-foreground border-primary" : "bg-card",
    );

  return (
    <>
      <Encabezado
        volver={productor ? `/stock?productor=${productor.id}` : "/stock"}
        titulo="Por vencer"
        subtitulo={productor ? productor.nombre : "Todos los productores"}
      />
      <div className="flex flex-col gap-4 p-4 md:p-0">
        <nav aria-label="Productor" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
          <Link href="/stock/vencimientos" aria-current={!productor ? "page" : undefined} className={chip(!productor)}>
            Todos
          </Link>
          {productores.map((p) => (
            <Link
              key={p.id}
              href={`/stock/vencimientos?productor=${p.id}`}
              aria-current={p.id === productor?.id ? "page" : undefined}
              className={chip(p.id === productor?.id)}
            >
              {p.nombre}
            </Link>
          ))}
        </nav>

        {grupos.length === 0 ? (
          <p className="bg-card text-muted-foreground rounded-xl border p-4 text-sm">
            No hay stock con fecha de vencimiento. Se carga en cada ingreso de stock (&quot;Vence&quot;).
          </p>
        ) : (
          grupos.map((g) => {
            const valor = g.filas.reduce((t, p) => t + p.cantidad * (p.precio ?? p.producto!.precio), 0);
            return (
              <section key={g.titulo}>
                <h2 className={cn("mb-2 font-bold first-letter:uppercase", g.vencido && "text-destructive")}>
                  {g.titulo}
                  <span className="text-muted-foreground ml-2 text-sm font-normal">USD {usd(valor)}</span>
                </h2>
                <ul className="bg-card divide-y rounded-xl border">
                  {g.filas.map((p, n) => (
                    <li key={n} className="flex items-center justify-between gap-3 px-4 py-3">
                      <span className="min-w-0">
                        <span className="block font-bold">{p.producto!.nombre}</span>
                        <span className="text-muted-foreground block text-xs">
                          {!productor && p.productor && `${p.productor.nombre} · `}
                          {g.vencido ? "venció" : "vence"} {fechaCorta(p.vencimiento!)}
                          {p.precio != null && ` · pagado USD ${usd2(p.precio)}/${p.producto!.unidad}`}
                          {p.reservado > 0 && ` · hay ${num(p.reservado)} ${p.producto!.unidad} reservados para recetas`}
                        </span>
                      </span>
                      <span className={cn("shrink-0 font-bold tabular-nums", g.vencido && "text-destructive")}>
                        {num(p.cantidad)} {p.producto!.unidad}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })
        )}

        {sinVencimiento > 0 && (
          <p className="text-muted-foreground text-xs">
            Hay {sinVencimiento} {sinVencimiento === 1 ? "partida" : "partidas"} en stock sin fecha de vencimiento (no
            aparecen acá).
          </p>
        )}
        <p className="text-muted-foreground text-xs">
          Las labores no dicen de qué partida sale cada producto: se descuenta primero lo que vence antes.
        </p>
      </div>
    </>
  );
}

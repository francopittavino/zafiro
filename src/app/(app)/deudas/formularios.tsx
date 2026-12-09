"use client";

import { useTransition } from "react";
import { Trash2 } from "lucide-react";
import type { Catalogo, Productor } from "@/lib/datos";
import { BotonAlta, Pie, entrada, etiqueta, useEnvio } from "@/components/app/altas";
import { fechaCorta, hoyIso, leerNumero, usd2 } from "@/lib/formato";
import { eliminarPago, registrarPago } from "./acciones";

type Opciones = { productores: Productor[]; proveedores: Catalogo[]; productorId?: number; proveedorId?: number };

function FormPago({ productores, proveedores, productorId, proveedorId, alGuardar }: Opciones & { alGuardar: (id?: number) => void }) {
  const { error, setError, guardando, enviar } = useEnvio(alGuardar);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const monto = leerNumero(String(f.get("monto")));
        if (!(monto > 0)) return setError("Escribí un monto mayor a 0.");
        enviar(() =>
          registrarPago({
            productorId: Number(f.get("productorId")),
            proveedorId: Number(f.get("proveedorId")),
            fecha: String(f.get("fecha")),
            monto,
            nota: String(f.get("nota") ?? ""),
          }),
        );
      }}
      className="flex flex-col gap-3"
    >
      <label className={etiqueta}>
        Productor *
        <select name="productorId" className={entrada} defaultValue={productorId ?? ""} required>
          <option value="" disabled>
            Elegí…
          </option>
          {productores.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nombre}
            </option>
          ))}
        </select>
      </label>
      <label className={etiqueta}>
        Proveedor *
        <select name="proveedorId" className={entrada} defaultValue={proveedorId ?? ""} required>
          <option value="" disabled>
            Elegí…
          </option>
          {proveedores.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nombre}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className={etiqueta}>
          Monto (USD) *
          <input name="monto" className={entrada} inputMode="decimal" required autoFocus />
        </label>
        <label className={etiqueta}>
          Fecha *
          <input name="fecha" type="date" className={entrada} defaultValue={hoyIso()} required />
        </label>
      </div>
      <label className={etiqueta}>
        Nota
        <input name="nota" className={entrada} placeholder="Ej. Transferencia, cheque 1234" />
      </label>
      <p className="text-muted-foreground text-xs">El pago cancela primero las compras que vencen antes.</p>
      <Pie error={error} guardando={guardando} />
    </form>
  );
}

export function BotonPago(props: Opciones & { texto?: string }) {
  return (
    <BotonAlta
      texto={props.texto ?? "+ Pago"}
      titulo="Pago a proveedor"
      formulario={(listo) => <FormPago {...props} alGuardar={listo} />}
    />
  );
}

export function FilaPago({
  pago,
  productor,
}: {
  pago: { id: number; fecha: string; monto: number; proveedor: string; nota: string | null };
  productor?: string;
}) {
  const [borrando, iniciar] = useTransition();
  return (
    <li className="flex items-center gap-3 px-4 py-2.5 text-sm">
      <span className="text-muted-foreground w-14 shrink-0 text-xs">{fechaCorta(pago.fecha)}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold">{pago.proveedor}</span>
        <span className="text-muted-foreground block truncate text-xs">
          {[productor, pago.nota].filter(Boolean).join(" · ") || "Pago"}
        </span>
      </span>
      <span className="text-positivo font-bold tabular-nums">USD {usd2(pago.monto)}</span>
      <button
        type="button"
        disabled={borrando}
        onClick={() => iniciar(async () => void (await eliminarPago(pago.id)))}
        aria-label="Eliminar pago"
        className="text-muted-foreground hover:bg-muted hover:text-destructive flex size-9 items-center justify-center rounded-lg"
      >
        <Trash2 className="size-4" aria-hidden />
      </button>
    </li>
  );
}

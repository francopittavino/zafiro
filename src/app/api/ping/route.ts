import { sql } from "drizzle-orm";
import { db } from "@/db";

/**
 * Mantiene viva la base: Supabase Free pausa el proyecto tras ~1 semana sin
 * consultas. La llaman el cron de Vercel (`vercel.json`) y el workflow de
 * GitHub (`.github/workflows/ping.yml`), que avisa por mail si falla.
 *
 * Sin sesión (no la usa una persona): se protege con `CRON_SECRET`, que Vercel
 * manda solo en el header `Authorization: Bearer <secreto>`.
 */
export async function GET(request: Request) {
  const secreto = process.env.CRON_SECRET;
  if (!secreto || request.headers.get("authorization") !== `Bearer ${secreto}`) {
    return Response.json({ ok: false }, { status: 401 });
  }

  try {
    const [fila] = await db.execute<{ campos: number }>(sql`select count(*)::int as campos from campos`);
    return Response.json({ ok: true, campos: fila?.campos ?? 0 });
  } catch (error) {
    const motivo = error instanceof Error ? error.message : String(error);
    return Response.json({ ok: false, motivo }, { status: 503 });
  }
}

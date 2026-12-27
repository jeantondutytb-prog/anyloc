import { findClients } from "@/lib/admin/clients";
import { currentAdmin } from "@/lib/admin/guard";

/** POST, so that the email searched for never lands in a URL or a log. */
export async function POST(request: Request) {
  if (!(await currentAdmin())) return Response.json({ error: "Accès refusé" }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { email?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim().slice(0, 200) : "";
  if (email.length < 3) return Response.json({ error: "Tape au moins 3 lettres" }, { status: 400 });

  try {
    return Response.json({ clients: await findClients(email) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("admin: clients", error);
    return Response.json({ error: "Recherche impossible" }, { status: 502 });
  }
}

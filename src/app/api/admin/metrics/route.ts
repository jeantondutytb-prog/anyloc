import { loadDetails, loadMoney, loadProfit, loadSite, loadTikTok } from "@/lib/admin/data";
import { currentAdmin } from "@/lib/admin/guard";
import { isPeriodKey } from "@/lib/admin/periods";

export const maxDuration = 60;

const PARTS = { money: loadMoney, profit: loadProfit, site: loadSite, details: loadDetails, tiktok: loadTikTok };

export async function GET(request: Request) {
  if (!(await currentAdmin())) return Response.json({ error: "Accès refusé" }, { status: 401 });

  const params = new URL(request.url).searchParams;
  const period = params.get("period") ?? "";
  const part = params.get("part") ?? "";
  if (!isPeriodKey(period) || !Object.hasOwn(PARTS, part)) {
    return Response.json({ error: "Période ou bloc inconnu" }, { status: 400 });
  }

  try {
    const data = await PARTS[part as keyof typeof PARTS](period, new Date());
    // The expenses change by hand: never an old copy.
    return Response.json(data, { headers: { "Cache-Control": part === "profit" ? "no-store" : "private, max-age=60" } });
  } catch (error) {
    console.error(`admin: ${part}`, error);
    return Response.json({ error: error instanceof Error ? error.message : "Erreur inconnue" }, { status: 502 });
  }
}

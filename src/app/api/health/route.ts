import { getDb } from "@/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await getDb();
    return Response.json({ ok: true, service: "agropredic", ts: new Date().toISOString() });
  } catch (error) {
    console.error("[health] db_unavailable", error);
    return Response.json({ ok: false, error: "db_unavailable" }, { status: 503 });
  }
}

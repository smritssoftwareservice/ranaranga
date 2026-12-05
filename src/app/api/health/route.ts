import { NextResponse } from "next/server";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { getDbEngineInfo, queryOne } from "@/lib/db";
import { getAllIntegrationStatuses } from "@/lib/integrations/status";

export async function GET() {
  try {
    await initQuickEstateDb();
    const cityCount = await queryOne<{ count: string }>("SELECT COUNT(*)::text AS count FROM cities");
    return NextResponse.json({
      ok: true,
      service: "QuickEstate API",
      database: getDbEngineInfo(),
      seededCities: Number(cityCount?.count ?? 0),
      integrations: getAllIntegrationStatuses(),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Health check failed" },
      { status: 500 }
    );
  }
}

import { Suspense } from "react";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { query } from "@/lib/db";
import { listCitiesWithLocalities, searchProperties } from "@/lib/queries";
import { ExploreClient } from "@/components/ExploreClient";
import type { PropertySummary } from "@/components/PropertyCard";

export const dynamic = "force-dynamic";

export default async function ExplorePage() {
  await initQuickEstateDb();
  const [{ cities, localities }, initialProperties, builders] = await Promise.all([
    listCitiesWithLocalities(),
    searchProperties({ limit: 48 }),
    query<{ id: string; company_name: string }>(
      `SELECT id, company_name FROM builders WHERE deleted_at IS NULL ORDER BY company_name ASC`
    ),
  ]);

  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl p-8 text-sm text-stone-500">Loading property explorer...</div>}>
      <ExploreClient
        cities={cities}
        localities={localities}
        builders={builders.rows}
        initialProperties={initialProperties as unknown as PropertySummary[]}
      />
    </Suspense>
  );
}

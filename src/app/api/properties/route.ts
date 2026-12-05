import { NextResponse } from "next/server";
import { searchProperties } from "@/lib/queries";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const sp = url.searchParams;
    const amenitiesParam = sp.get("amenities");

    const properties = await searchProperties({
      city: sp.get("city") || undefined,
      locality: sp.get("locality") || undefined,
      category: sp.get("category") || undefined,
      minPrice: sp.get("minPrice") ? Number(sp.get("minPrice")) : undefined,
      maxPrice: sp.get("maxPrice") ? Number(sp.get("maxPrice")) : undefined,
      bedrooms: sp.get("bedrooms") ? Number(sp.get("bedrooms")) : undefined,
      bathrooms: sp.get("bathrooms") ? Number(sp.get("bathrooms")) : undefined,
      minSqft: sp.get("minSqft") ? Number(sp.get("minSqft")) : undefined,
      maxSqft: sp.get("maxSqft") ? Number(sp.get("maxSqft")) : undefined,
      furnishing: sp.get("furnishing") || undefined,
      constructionStatus: sp.get("constructionStatus") || undefined,
      possessionBefore: sp.get("possessionBefore") || undefined,
      builderId: sp.get("builderId") || undefined,
      verifiedOnly: sp.get("verifiedOnly") === "true",
      reraOnly: sp.get("reraOnly") === "true",
      minParking: sp.get("minParking") ? Number(sp.get("minParking")) : undefined,
      amenities: amenitiesParam ? amenitiesParam.split(",").filter(Boolean) : undefined,
      featuredOnly: sp.get("featuredOnly") === "true",
      q: sp.get("q") || undefined,
      sort: sp.get("sort") || undefined,
      limit: sp.get("limit") ? Number(sp.get("limit")) : 48,
    });

    return NextResponse.json({ properties, count: properties.length });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch properties" },
      { status: 500 }
    );
  }
}

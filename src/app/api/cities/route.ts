import { NextResponse } from "next/server";
import { listCitiesWithLocalities } from "@/lib/queries";

export async function GET() {
  try {
    const data = await listCitiesWithLocalities();
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load cities" },
      { status: 500 }
    );
  }
}

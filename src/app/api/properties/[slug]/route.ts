import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getPropertyDetailBySlugOrId } from "@/lib/queries";

export async function GET(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const user = await getSessionUser(req);
    const property = await getPropertyDetailBySlugOrId(slug, user?.id);
    if (!property) {
      return NextResponse.json({ error: "Property not found" }, { status: 404 });
    }
    return NextResponse.json({ property });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load property" },
      { status: 500 }
    );
  }
}

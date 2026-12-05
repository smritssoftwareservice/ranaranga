import { NextResponse } from "next/server";
import { z } from "zod";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { requireAuth, verifyCsrfOrigin } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";

const patchListingSchema = z.object({
  isFeatured: z.boolean().optional(),
  isReported: z.boolean().optional(),
  availabilityStatus: z.enum(["available", "limited", "reserved", "sold_out", "inactive"]).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  await initQuickEstateDb();
  const auth = await requireAuth(req, ["admin"]);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  const parsed = patchListingSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid listing patch" }, { status: 400 });
  }

  const updated = await queryOne(
    `UPDATE properties
     SET is_featured = COALESCE($1, is_featured),
         is_reported = COALESCE($2, is_reported),
         availability_status = COALESCE($3, availability_status),
         updated_at = NOW()
     WHERE id = $4
     RETURNING id, title, is_featured, is_reported, availability_status`,
    [
      parsed.data.isFeatured ?? null,
      parsed.data.isReported ?? null,
      parsed.data.availabilityStatus ?? null,
      id,
    ]
  );

  await writeAuditLog({
    actorUserId: auth.user.id,
    actorRole: "admin",
    action: "admin.listing_moderated",
    resourceType: "property",
    resourceId: id,
    afterState: parsed.data,
  });

  return NextResponse.json({ listing: updated });
}

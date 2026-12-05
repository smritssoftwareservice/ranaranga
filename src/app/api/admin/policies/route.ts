import { NextResponse } from "next/server";
import { z } from "zod";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { requireAuth, verifyCsrfOrigin } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";

const policySchema = z.object({
  name: z.string().trim().min(4).max(160),
  scope: z.enum(["platform", "builder", "property"]).default("platform"),
  feeMode: z.enum(["fixed", "percentage"]),
  fixedAmountInr: z.number().int().min(1000).default(25000),
  percentageBps: z.number().int().min(10).max(1000).default(100),
  minAmountInr: z.number().int().min(1000).default(10000),
  maxAmountInr: z.number().int().min(1000).default(500000),
  gstRatePct: z.number().min(0).max(28).default(0),
  platformConvenienceFeeInr: z.number().int().min(0).default(0),
  refundablePct: z.number().min(0).max(100).default(100),
  cancellationFeeInr: z.number().int().min(0).default(0),
  lockDurationMinutes: z.number().int().min(60).default(4320),
  checkoutHoldMinutes: z.number().int().min(5).max(60).default(15),
  termsSummary: z.string().trim().min(10).max(1000),
  cancellationTerms: z.string().trim().min(10).max(1000),
});

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  await initQuickEstateDb();
  const auth = await requireAuth(req, ["admin"]);
  if ("error" in auth) return auth.error;

  const parsed = policySchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid policy" }, { status: 400 });
  }

  const d = parsed.data;
  const created = await queryOne(
    `INSERT INTO booking_policies (
       name, scope, fee_mode, fixed_amount_inr, percentage_bps, min_amount_inr, max_amount_inr,
       gst_rate_pct, platform_convenience_fee_inr, refundable_pct, cancellation_fee_inr,
       lock_duration_minutes, checkout_hold_minutes, terms_summary, cancellation_terms, is_active, created_by
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,TRUE,$16)
     RETURNING *`,
    [
      d.name,
      d.scope,
      d.feeMode,
      d.fixedAmountInr,
      d.percentageBps,
      d.minAmountInr,
      d.maxAmountInr,
      d.gstRatePct,
      d.platformConvenienceFeeInr,
      d.refundablePct,
      d.cancellationFeeInr,
      d.lockDurationMinutes,
      d.checkoutHoldMinutes,
      d.termsSummary,
      d.cancellationTerms,
      auth.user.id,
    ]
  );

  await writeAuditLog({
    actorUserId: auth.user.id,
    actorRole: "admin",
    action: "admin.booking_policy_created",
    resourceType: "booking_policy",
    resourceId: String(created!.id),
    afterState: d,
  });

  return NextResponse.json({ policy: created }, { status: 201 });
}

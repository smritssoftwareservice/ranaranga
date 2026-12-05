import { NextResponse } from "next/server";
import { z } from "zod";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { requireAuth, verifyCsrfOrigin } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { dispatchNotification } from "@/lib/integrations/notifications";
import { writeAuditLog } from "@/lib/audit";

const patchSchema = z.object({
  status: z.enum(["confirmed", "rescheduled", "completed", "cancelled", "rejected", "no_show"]).optional(),
  appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  timePeriod: z.enum(["morning", "afternoon", "evening"]).optional(),
  timeSlot: z.string().trim().min(3).max(20).optional(),
  assignedRepName: z.string().trim().max(120).optional(),
  assignedRepPhone: z.string().trim().max(30).optional(),
  agentNotes: z.string().trim().max(500).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  await initQuickEstateDb();
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const { id } = await context.params;
  const parsed = patchSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid appointment update" }, { status: 400 });
  }

  const appt = await queryOne<{
    id: string;
    customer_id: string;
    agent_id: string | null;
    agent_user_id: string | null;
    booking_id: string | null;
  }>(
    `SELECT ap.id, ap.customer_id, ap.agent_id, ag.user_id AS agent_user_id, ap.booking_id
     FROM appointments ap
     LEFT JOIN agents ag ON ag.id = ap.agent_id
     WHERE ap.id = $1 AND ap.deleted_at IS NULL`,
    [id]
  );

  if (!appt) {
    return NextResponse.json({ error: "Appointment not found" }, { status: 404 });
  }

  const isOwner = appt.customer_id === auth.user.id;
  const isStaff = auth.user.role === "admin" || appt.agent_user_id === auth.user.id || auth.user.role === "builder";
  if (!isOwner && !isStaff) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Customers may only cancel or reschedule their own appointment
  if (isOwner && !isStaff && parsed.data.status && !["cancelled", "rescheduled"].includes(parsed.data.status)) {
    return NextResponse.json({ error: "Customers can only cancel or reschedule appointments." }, { status: 403 });
  }

  try {
    const updated = await queryOne(
      `UPDATE appointments
       SET status = COALESCE($1, status),
           appointment_date = COALESCE($2::date, appointment_date),
           time_period = COALESCE($3, time_period),
           time_slot = COALESCE($4, time_slot),
           assigned_rep_name = COALESCE($5, assigned_rep_name),
           assigned_rep_phone = COALESCE($6, assigned_rep_phone),
           agent_notes = COALESCE($7, agent_notes),
           updated_at = NOW()
       WHERE id = $8
       RETURNING *`,
      [
        parsed.data.status ?? null,
        parsed.data.appointmentDate ?? null,
        parsed.data.timePeriod ?? null,
        parsed.data.timeSlot ?? null,
        parsed.data.assignedRepName ?? null,
        parsed.data.assignedRepPhone ?? null,
        parsed.data.agentNotes ?? null,
        id,
      ]
    );

    if (parsed.data.status === "completed" && appt.booking_id) {
      await query(
        `UPDATE bookings SET status = 'visited', updated_at = NOW()
         WHERE id = $1 AND status IN ('reserved', 'visit_scheduled')`,
        [appt.booking_id]
      );
    }

    await writeAuditLog({
      actorUserId: auth.user.id,
      actorRole: auth.user.role,
      action: "appointment.updated",
      resourceType: "appointment",
      resourceId: id,
      afterState: parsed.data,
    });

    await dispatchNotification({
      userId: appt.customer_id,
      eventType: "appointment_updated",
      title: `Site Visit ${parsed.data.status || "Updated"}`,
      body: `Your site visit status is now ${parsed.data.status || "updated"}.`,
      actionUrl: "/dashboard",
      channels: ["in_app", "email"],
    });

    return NextResponse.json({ appointment: updated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Update failed";
    return NextResponse.json(
      { error: msg.includes("unique") ? "Requested slot conflicts with another booking." : msg },
      { status: 400 }
    );
  }
}

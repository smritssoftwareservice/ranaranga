import { NextResponse } from "next/server";
import { z } from "zod";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { requireAuth, verifyCsrfOrigin } from "@/lib/auth";
import { query, queryOne, withTransaction } from "@/lib/db";
import { dispatchNotification } from "@/lib/integrations/notifications";
import { writeAuditLog } from "@/lib/audit";

export async function GET(req: Request) {
  await initQuickEstateDb();
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const u = auth.user;
  let where = "ap.customer_id = $1";
  const params: unknown[] = [u.id];

  if (u.role === "admin") {
    where = "TRUE";
    params.length = 0;
  } else if (u.role === "agent") {
    where = "(ag.user_id = $1 OR ap.customer_id = $1)";
  } else if (u.role === "builder") {
    where = "(p.builder_id IN (SELECT id FROM builders WHERE user_id = $1) OR ap.customer_id = $1)";
  }

  const res = await query(
    `SELECT ap.*,
       p.title AS property_title, p.slug AS property_slug,
       c.name AS city_name, l.name AS locality_name,
       cu.full_name AS customer_name, cu.phone AS customer_phone,
       au.full_name AS agent_name, au.phone AS agent_phone
     FROM appointments ap
     JOIN properties p ON p.id = ap.property_id
     JOIN cities c ON c.id = p.city_id
     JOIN locations l ON l.id = p.location_id
     JOIN users cu ON cu.id = ap.customer_id
     LEFT JOIN agents ag ON ag.id = ap.agent_id
     LEFT JOIN users au ON au.id = ag.user_id
     WHERE ap.deleted_at IS NULL AND ${where}
     ORDER BY ap.appointment_date ASC, ap.time_slot ASC`,
    params
  );

  return NextResponse.json({ appointments: res.rows });
}

const createAppointmentSchema = z.object({
  propertyId: z.string().uuid(),
  bookingId: z.string().uuid().optional().nullable(),
  appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
  timePeriod: z.enum(["morning", "afternoon", "evening"]),
  timeSlot: z.string().trim().min(3).max(20),
  customerNotes: z.string().trim().max(500).optional(),
});

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  await initQuickEstateDb();
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const parsed = createAppointmentSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid appointment" }, { status: 400 });
  }

  const prop = await queryOne<{
    id: string;
    title: string;
    agent_id: string | null;
    agent_user_id: string | null;
  }>(
    `SELECT p.id, p.title, p.agent_id, a.user_id AS agent_user_id
     FROM properties p
     LEFT JOIN agents a ON a.id = p.agent_id
     WHERE p.id = $1 AND p.deleted_at IS NULL`,
    [parsed.data.propertyId]
  );

  if (!prop) {
    return NextResponse.json({ error: "Property not found" }, { status: 404 });
  }

  try {
    const created = await withTransaction(async (tx) => {
      // Check overlap explicitly & enforce via partial unique index idx_appointments_no_overlap
      if (prop.agent_id) {
        const clash = await tx.queryOne<{ id: string }>(
          `SELECT id FROM appointments
           WHERE agent_id = $1 AND appointment_date = $2::date AND time_slot = $3
             AND deleted_at IS NULL AND status IN ('requested', 'confirmed', 'rescheduled')`,
          [prop.agent_id, parsed.data.appointmentDate, parsed.data.timeSlot]
        );
        if (clash) {
          throw new Error("Selected time slot is already reserved with the assigned agent. Please choose another slot.");
        }
      }

      const row = await tx.queryOne<{ id: string }>(
        `INSERT INTO appointments (
           customer_id, property_id, booking_id, agent_id,
           appointment_date, time_period, time_slot, status, customer_notes
         ) VALUES ($1, $2, $3, $4, $5::date, $6, $7, 'requested', $8)
         RETURNING *`,
        [
          auth.user.id,
          prop.id,
          parsed.data.bookingId ?? null,
          prop.agent_id,
          parsed.data.appointmentDate,
          parsed.data.timePeriod,
          parsed.data.timeSlot,
          parsed.data.customerNotes ?? null,
        ]
      );

      if (parsed.data.bookingId) {
        await tx.query(
          `UPDATE bookings
           SET status = CASE WHEN status = 'reserved' THEN 'visit_scheduled' ELSE status END,
               updated_at = NOW()
           WHERE id = $1 AND customer_id = $2`,
          [parsed.data.bookingId, auth.user.id]
        );
      }

      await writeAuditLog(
        {
          actorUserId: auth.user.id,
          actorRole: auth.user.role,
          action: "appointment.requested",
          resourceType: "appointment",
          resourceId: row!.id,
        },
        tx
      );
      return row!;
    });

    await dispatchNotification({
      userId: auth.user.id,
      eventType: "appointment_requested",
      title: `Site Visit Requested — ${prop.title}`,
      body: `Scheduled for ${parsed.data.appointmentDate} (${parsed.data.timePeriod} ${parsed.data.timeSlot}). Agent confirmation pending.`,
      actionUrl: "/dashboard",
      channels: ["in_app", "email"],
    });

    if (prop.agent_user_id) {
      await dispatchNotification({
        userId: prop.agent_user_id,
        eventType: "agent_appointment_requested",
        title: `New Site Visit Request — ${prop.title}`,
        body: `Customer ${auth.user.full_name} requested ${parsed.data.appointmentDate} at ${parsed.data.timeSlot}.`,
        actionUrl: "/agent",
        channels: ["in_app", "email"],
      });
    }

    return NextResponse.json({ appointment: created }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not schedule appointment";
    const status = msg.includes("already reserved") || msg.includes("unique") ? 409 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}

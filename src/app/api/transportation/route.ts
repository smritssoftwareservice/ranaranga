import { NextResponse } from "next/server";
import { z } from "zod";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { requireAuth, verifyCsrfOrigin } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import {
  estimateDistanceIfSupported,
  getTransportProviderStatus,
} from "@/lib/integrations/transport";
import { dispatchNotification } from "@/lib/integrations/notifications";

export async function GET(req: Request) {
  await initQuickEstateDb();
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const where = auth.user.role === "admin" ? "TRUE" : "tr.customer_id = $1";
  const params = auth.user.role === "admin" ? [] : [auth.user.id];

  const rows = await query(
    `SELECT tr.*, p.title AS property_title, c.name AS city_name, l.name AS locality_name
     FROM transportation_requests tr
     JOIN properties p ON p.id = tr.property_id
     JOIN cities c ON c.id = p.city_id
     JOIN locations l ON l.id = p.location_id
     WHERE ${where}
     ORDER BY tr.created_at DESC`,
    params
  );

  return NextResponse.json({
    requests: rows.rows,
    providers: getTransportProviderStatus(),
  });
}

const createTransportSchema = z.object({
  propertyId: z.string().uuid(),
  appointmentId: z.string().uuid().optional().nullable(),
  provider: z.enum(["manual_dispatch", "uber_partner", "rapido_partner"]).default("manual_dispatch"),
  pickupAddress: z.string().trim().min(5).max(300),
  pickupLatitude: z.number().min(-90).max(90).optional().nullable(),
  pickupLongitude: z.number().min(-180).max(180).optional().nullable(),
  preferredPickupTime: z.string().min(8),
});

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  await initQuickEstateDb();
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const parsed = createTransportSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid transport request" }, { status: 400 });
  }

  const prop = await queryOne<{
    id: string;
    title: string;
    approx_latitude: number;
    approx_longitude: number;
    locality_name: string;
    city_name: string;
  }>(
    `SELECT p.id, p.title, p.approx_latitude, p.approx_longitude,
            l.name AS locality_name, c.name AS city_name
     FROM properties p
     JOIN locations l ON l.id = p.location_id
     JOIN cities c ON c.id = p.city_id
     WHERE p.id = $1 AND p.deleted_at IS NULL`,
    [parsed.data.propertyId]
  );

  if (!prop) {
    return NextResponse.json({ error: "Property not found" }, { status: 404 });
  }

  const providers = getTransportProviderStatus();
  const isExternalSelected =
    (parsed.data.provider === "uber_partner" && !providers.uber.configured) ||
    (parsed.data.provider === "rapido_partner" && !providers.rapido.configured);

  const providerStatus = isExternalSelected ? "provider_not_configured" : "manual_pending";
  const coordinatorNotes = isExternalSelected
    ? `${parsed.data.provider} API credentials not yet configured. Logged for manual coordinator dispatch.`
    : "Submitted to QuickEstate site-visit transport desk for coordinator assignment.";

  const estimatedDistanceKm = estimateDistanceIfSupported({
    pickupLatitude: parsed.data.pickupLatitude,
    pickupLongitude: parsed.data.pickupLongitude,
    propertyLatitude: prop.approx_latitude,
    propertyLongitude: prop.approx_longitude,
  });

  const destinationLabel = `${prop.title} — ${prop.locality_name}, ${prop.city_name}`;

  const created = await queryOne(
    `INSERT INTO transportation_requests (
       appointment_id, customer_id, property_id, provider, provider_status,
       pickup_address, pickup_latitude, pickup_longitude,
       destination_label, preferred_pickup_time, estimated_distance_km, coordinator_notes
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::timestamptz,$11,$12)
     RETURNING *`,
    [
      parsed.data.appointmentId ?? null,
      auth.user.id,
      prop.id,
      parsed.data.provider,
      providerStatus,
      parsed.data.pickupAddress,
      parsed.data.pickupLatitude ?? null,
      parsed.data.pickupLongitude ?? null,
      destinationLabel,
      parsed.data.preferredPickupTime,
      estimatedDistanceKm,
      coordinatorNotes,
    ]
  );

  await dispatchNotification({
    userId: auth.user.id,
    eventType: "transport_requested",
    title: "Site-Visit Transport Request Logged",
    body: `Pickup from ${parsed.data.pickupAddress} to ${destinationLabel}. ${coordinatorNotes}`,
    actionUrl: "/dashboard",
    channels: ["in_app"],
  });

  return NextResponse.json({ request: created, providers }, { status: 201 });
}

import { initQuickEstateDb } from "./bootstrap";
import { query, queryOne } from "./db";
import { calculateReservationQuote, type BookingPolicyRow } from "./booking-engine";
import { sanitizePropertyAddress } from "./integrations/maps";

export interface PropertyFilterParams {
  city?: string;
  locality?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  bedrooms?: number;
  bathrooms?: number;
  minSqft?: number;
  maxSqft?: number;
  furnishing?: string;
  constructionStatus?: string;
  possessionBefore?: string;
  builderId?: string;
  verifiedOnly?: boolean;
  amenities?: string[];
  minParking?: number;
  reraOnly?: boolean;
  featuredOnly?: boolean;
  q?: string;
  sort?: string;
  limit?: number;
}

export async function listCitiesWithLocalities() {
  await initQuickEstateDb();
  const cities = await query<{
    id: string;
    name: string;
    slug: string;
    state: string;
    latitude: number;
    longitude: number;
    is_active: boolean;
    hero_image_url: string | null;
    property_count: string;
  }>(
    `SELECT c.*, COUNT(p.id)::text AS property_count
     FROM cities c
     LEFT JOIN properties p ON p.city_id = c.id AND p.deleted_at IS NULL AND p.availability_status != 'inactive'
     WHERE c.is_active = TRUE
     GROUP BY c.id
     ORDER BY c.launch_order ASC, c.name ASC`
  );

  const localities = await query<{
    id: string;
    city_id: string;
    city_slug: string;
    city_name: string;
    name: string;
    slug: string;
    is_trending: boolean;
    avg_price_per_sqft: number | null;
    connectivity_summary: string | null;
  }>(
    `SELECT l.*, c.slug AS city_slug, c.name AS city_name
     FROM locations l
     JOIN cities c ON c.id = l.city_id
     WHERE c.is_active = TRUE
     ORDER BY l.is_trending DESC, l.name ASC`
  );

  return { cities: cities.rows, localities: localities.rows };
}

export async function searchProperties(filters: PropertyFilterParams = {}) {
  await initQuickEstateDb();

  const where: string[] = ["p.deleted_at IS NULL", "p.availability_status != 'inactive'"];
  const params: unknown[] = [];

  const addParam = (val: unknown) => {
    params.push(val);
    return `$${params.length}`;
  };

  if (filters.city) {
    const p = addParam(filters.city.toLowerCase());
    where.push(`(LOWER(c.slug) = ${p} OR LOWER(c.name) = ${p})`);
  }
  if (filters.locality) {
    const p = addParam(filters.locality.toLowerCase());
    where.push(`(LOWER(l.slug) = ${p} OR LOWER(l.name) LIKE '%' || ${p} || '%')`);
  }
  if (filters.category) {
    const p = addParam(filters.category);
    where.push(`p.category = ${p}`);
  }
  if (filters.minPrice && filters.minPrice > 0) {
    const p = addParam(filters.minPrice);
    where.push(`p.price_inr >= ${p}`);
  }
  if (filters.maxPrice && filters.maxPrice > 0) {
    const p = addParam(filters.maxPrice);
    where.push(`p.price_inr <= ${p}`);
  }
  if (filters.bedrooms && filters.bedrooms > 0) {
    const p = addParam(filters.bedrooms);
    where.push(`p.bedrooms >= ${p}`);
  }
  if (filters.bathrooms && filters.bathrooms > 0) {
    const p = addParam(filters.bathrooms);
    where.push(`p.bathrooms >= ${p}`);
  }
  if (filters.minSqft && filters.minSqft > 0) {
    const p = addParam(filters.minSqft);
    where.push(`p.area_sqft >= ${p}`);
  }
  if (filters.maxSqft && filters.maxSqft > 0) {
    const p = addParam(filters.maxSqft);
    where.push(`p.area_sqft <= ${p}`);
  }
  if (filters.furnishing) {
    const p = addParam(filters.furnishing);
    where.push(`p.furnishing = ${p}`);
  }
  if (filters.constructionStatus) {
    const p = addParam(filters.constructionStatus);
    where.push(`p.construction_status = ${p}`);
  }
  if (filters.possessionBefore) {
    const p = addParam(filters.possessionBefore);
    where.push(`p.possession_date <= ${p}::date`);
  }
  if (filters.builderId) {
    const p = addParam(filters.builderId);
    where.push(`p.builder_id = ${p}`);
  }
  if (filters.verifiedOnly) {
    where.push(`p.verification_status = 'verified'`);
  }
  if (filters.reraOnly) {
    where.push(`p.rera_verified = TRUE AND p.rera_id IS NOT NULL`);
  }
  if (filters.minParking && filters.minParking > 0) {
    const p = addParam(filters.minParking);
    where.push(`p.parking_slots >= ${p}`);
  }
  if (filters.featuredOnly) {
    where.push(`p.is_featured = TRUE`);
  }
  if (filters.amenities && filters.amenities.length > 0) {
    const p = addParam(filters.amenities);
    where.push(
      `EXISTS (SELECT 1 FROM property_amenities pa WHERE pa.property_id = p.id AND pa.name = ANY(${p}::text[]))`
    );
  }
  if (filters.q && filters.q.trim()) {
    const p = addParam(`%${filters.q.trim().toLowerCase()}%`);
    where.push(
      `(LOWER(p.title) LIKE ${p} OR LOWER(p.subtitle) LIKE ${p} OR LOWER(l.name) LIKE ${p} OR LOWER(c.name) LIKE ${p})`
    );
  }

  let orderBy = "p.is_featured DESC, p.created_at DESC";
  if (filters.sort === "price_asc") orderBy = "p.price_inr ASC";
  else if (filters.sort === "price_desc") orderBy = "p.price_inr DESC";
  else if (filters.sort === "recent") orderBy = "p.created_at DESC";
  else if (filters.sort === "ready_to_move")
    orderBy = `CASE WHEN p.construction_status = 'ready_to_move' THEN 0 ELSE 1 END, p.is_featured DESC, p.price_inr ASC`;

  const limit = Math.min(Math.max(filters.limit ?? 48, 1), 100);
  const limitParam = addParam(limit);

  const sql = `
    SELECT
      p.id, p.slug, p.title, p.subtitle, p.category, p.construction_status,
      p.possession_date, p.price_inr, p.price_per_sqft_inr, p.booking_amount_override_inr,
      p.bedrooms, p.bathrooms, p.area_sqft, p.carpet_area_sqft, p.floor_number, p.total_floors,
      p.facing, p.furnishing, p.parking_slots, p.rera_id, p.rera_verified, p.rera_authority,
      p.verification_status, p.availability_status, p.is_featured, p.approx_latitude, p.approx_longitude,
      p.rating, p.review_count, p.is_demo, p.created_at,
      c.name AS city_name, c.slug AS city_slug,
      l.name AS locality_name, l.slug AS locality_slug,
      b.company_name AS builder_name, b.verification_status AS builder_verification_status,
      (SELECT url FROM property_images pi WHERE pi.property_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order ASC LIMIT 1) AS primary_image,
      (SELECT COUNT(*)::int FROM property_inventory inv WHERE inv.property_id = p.id AND inv.status = 'available' AND inv.deleted_at IS NULL) AS available_units,
      COALESCE(bp.fixed_amount_inr, 25000) AS default_booking_amount_inr
    FROM properties p
    JOIN cities c ON c.id = p.city_id
    JOIN locations l ON l.id = p.location_id
    LEFT JOIN builders b ON b.id = p.builder_id
    LEFT JOIN booking_policies bp ON bp.id = p.booking_policy_id
    WHERE ${where.join(" AND ")}
    ORDER BY ${orderBy}
    LIMIT ${limitParam}
  `;

  const res = await query<Record<string, unknown>>(sql, params);
  return res.rows;
}

export async function getPropertyDetailBySlugOrId(slugOrId: string, viewerUserId?: string | null) {
  await initQuickEstateDb();
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(slugOrId);

  const prop = await queryOne<Record<string, unknown>>(
    `SELECT p.*,
       c.name AS city_name, c.slug AS city_slug, c.state AS city_state,
       l.name AS locality_name, l.slug AS locality_slug, l.connectivity_summary,
       b.company_name AS builder_name, b.slug AS builder_slug, b.verification_status AS builder_verified,
       b.rera_registration_no AS builder_rera, b.established_year, b.total_projects,
       a.id AS agent_record_id, au.full_name AS agent_name, au.phone AS agent_phone, au.email AS agent_email,
       a.rera_agent_id, a.kyc_status AS agent_kyc_status, a.rating AS agent_rating, a.experience_years AS agent_experience
     FROM properties p
     JOIN cities c ON c.id = p.city_id
     JOIN locations l ON l.id = p.location_id
     LEFT JOIN builders b ON b.id = p.builder_id
     LEFT JOIN agents a ON a.id = p.agent_id
     LEFT JOIN users au ON au.id = a.user_id
     WHERE ${isUuid ? "p.id = $1" : "p.slug = $1"} AND p.deleted_at IS NULL`,
    [slugOrId]
  );

  if (!prop) return null;

  const propId = String(prop.id);

  const [images, videos, amenities, inventory, reviews, policy, viewerBooking] = await Promise.all([
    query(`SELECT id, url, caption, is_primary FROM property_images WHERE property_id = $1 ORDER BY is_primary DESC, sort_order ASC`, [propId]),
    query(`SELECT id, url, thumbnail_url, title, video_type, duration_seconds FROM property_videos WHERE property_id = $1`, [propId]),
    query<{ name: string; category: string }>(`SELECT name, category FROM property_amenities WHERE property_id = $1 ORDER BY name ASC`, [propId]),
    query(`SELECT id, unit_code, tower_or_block, floor_number, unit_type, facing, area_sqft, price_inr, status, locked_until FROM property_inventory WHERE property_id = $1 AND deleted_at IS NULL ORDER BY unit_code ASC`, [propId]),
    query(
      `SELECT r.id, r.rating, r.title, r.comment, r.is_verified_visit, r.created_at, u.full_name AS reviewer_name
       FROM reviews r JOIN users u ON u.id = r.user_id
       WHERE r.property_id = $1 AND r.deleted_at IS NULL
       ORDER BY r.created_at DESC LIMIT 10`,
      [propId]
    ),
    prop.booking_policy_id
      ? queryOne<BookingPolicyRow>(`SELECT * FROM booking_policies WHERE id = $1`, [prop.booking_policy_id])
      : queryOne<BookingPolicyRow>(`SELECT * FROM booking_policies WHERE is_active = TRUE ORDER BY created_at ASC LIMIT 1`),
    viewerUserId
      ? queryOne<{ id: string }>(
          `SELECT id FROM bookings WHERE property_id = $1 AND customer_id = $2 AND status IN ('reserved','visit_scheduled','visited','accepted','completed') LIMIT 1`,
          [propId, viewerUserId]
        )
      : Promise.resolve(null),
  ]);

  const quote = policy
    ? calculateReservationQuote(
        Number(prop.price_inr),
        prop.booking_amount_override_inr ? Number(prop.booking_amount_override_inr) : null,
        policy
      )
    : null;

  const addressInfo = sanitizePropertyAddress({
    showExactAddress: Boolean(prop.show_exact_address),
    exactAddress: (prop.exact_address as string | null) ?? null,
    localityName: String(prop.locality_name),
    cityName: String(prop.city_name),
    viewerHasConfirmedBooking: Boolean(viewerBooking),
  });

  const similar = await searchProperties({
    city: String(prop.city_slug),
    limit: 4,
  });

  return {
    ...prop,
    exact_address: addressInfo.exactAddressAuthorized ? prop.exact_address : null,
    display_address: addressInfo.displayAddress,
    exact_address_authorized: addressInfo.exactAddressAuthorized,
    images: images.rows,
    videos: videos.rows,
    amenities: amenities.rows,
    inventory: inventory.rows,
    reviews: reviews.rows,
    quote,
    similar: similar.filter((s) => String(s.id) !== propId).slice(0, 3),
  };
}

-- ============================================================
-- QuickEstate PostgreSQL Schema (Migration 001)
-- Normalized, UUID PKs, FK constraints, RBAC, soft deletes,
-- concurrency-safe inventory locking & appointment slot locks.
-- ============================================================

-- Uses built-in PostgreSQL 13+ gen_random_uuid() (no extension required).

-- 1. Organizations (Agencies, Builder Groups, Partner Entities)
CREATE TABLE IF NOT EXISTS organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  legal_name TEXT,
  org_type TEXT NOT NULL CHECK (org_type IN ('builder', 'agency', 'owner_group', 'platform')),
  registration_number TEXT,
  gstin TEXT,
  pan TEXT,
  website TEXT,
  email TEXT,
  phone TEXT,
  address TEXT,
  city TEXT,
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'under_review', 'verified', 'rejected')),
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

-- 2. Users (Core Identity & RBAC)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  email TEXT UNIQUE,
  phone TEXT UNIQUE,
  password_hash TEXT,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'agent', 'builder', 'owner', 'admin')),
  avatar_url TEXT,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
  google_sub TEXT UNIQUE,
  dpdp_consent_accepted BOOLEAN NOT NULL DEFAULT FALSE,
  dpdp_consent_at TIMESTAMPTZ,
  marketing_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone) WHERE deleted_at IS NULL;

-- 3. Customer Profiles
CREATE TABLE IF NOT EXISTS customer_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  preferred_city TEXT,
  min_budget BIGINT,
  max_budget BIGINT,
  preferred_property_types JSONB NOT NULL DEFAULT '[]'::jsonb,
  pan_last4 TEXT,
  kyc_status TEXT NOT NULL DEFAULT 'unverified' CHECK (kyc_status IN ('unverified', 'pending', 'verified', 'rejected')),
  notification_preferences JSONB NOT NULL DEFAULT '{"email": true, "push": true, "whatsapp": false}'::jsonb,
  saved_addresses JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Cities (Data-driven city expansion without code changes)
CREATE TABLE IF NOT EXISTS cities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  state TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'India',
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  launch_order INTEGER NOT NULL DEFAULT 100,
  hero_image_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Locations / Localities
CREATE TABLE IF NOT EXISTS locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  city_id UUID NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  pincode TEXT,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  is_trending BOOLEAN NOT NULL DEFAULT FALSE,
  avg_price_per_sqft INTEGER,
  connectivity_summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(city_id, slug)
);
CREATE INDEX IF NOT EXISTS idx_locations_city ON locations(city_id);

-- 6. Agents
CREATE TABLE IF NOT EXISTS agents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  rera_agent_id TEXT,
  license_number TEXT,
  bio TEXT,
  experience_years INTEGER NOT NULL DEFAULT 0,
  operating_cities JSONB NOT NULL DEFAULT '[]'::jsonb,
  specializations JSONB NOT NULL DEFAULT '[]'::jsonb,
  kyc_status TEXT NOT NULL DEFAULT 'pending' CHECK (kyc_status IN ('pending', 'under_review', 'verified', 'rejected')),
  verification_notes TEXT,
  commission_rate_pct NUMERIC(5,2) NOT NULL DEFAULT 1.50,
  rating NUMERIC(3,2) NOT NULL DEFAULT 0.00,
  total_deals INTEGER NOT NULL DEFAULT 0,
  availability_schedule JSONB NOT NULL DEFAULT '{"days":["Mon","Tue","Wed","Thu","Fri","Sat","Sun"],"slots":["09:30","11:30","14:00","16:00","17:30"]}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_agents_kyc ON agents(kyc_status) WHERE deleted_at IS NULL;

-- 7. Builders
CREATE TABLE IF NOT EXISTS builders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  company_name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  rera_registration_no TEXT,
  established_year INTEGER,
  description TEXT,
  headquarters_city TEXT,
  logo_url TEXT,
  website TEXT,
  total_projects INTEGER NOT NULL DEFAULT 0,
  delivered_sqft BIGINT NOT NULL DEFAULT 0,
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'under_review', 'verified', 'rejected')),
  verification_notes TEXT,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_builders_verified ON builders(verification_status) WHERE deleted_at IS NULL;

-- 8. Property Owners
CREATE TABLE IF NOT EXISTS property_owners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  owner_type TEXT NOT NULL DEFAULT 'individual' CHECK (owner_type IN ('individual', 'huf', 'corporate', 'trust')),
  pan_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ownership_proof_status TEXT NOT NULL DEFAULT 'pending' CHECK (ownership_proof_status IN ('pending', 'under_review', 'verified', 'rejected')),
  bank_payout_verified BOOLEAN NOT NULL DEFAULT FALSE,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

-- 9. Configurable Booking & Reservation Policies
CREATE TABLE IF NOT EXISTS booking_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'platform' CHECK (scope IN ('platform', 'builder', 'property')),
  fee_mode TEXT NOT NULL DEFAULT 'fixed' CHECK (fee_mode IN ('fixed', 'percentage')),
  fixed_amount_inr BIGINT NOT NULL DEFAULT 25000,
  percentage_bps INTEGER NOT NULL DEFAULT 100, -- 100 bps = 1.00%
  min_amount_inr BIGINT NOT NULL DEFAULT 10000,
  max_amount_inr BIGINT NOT NULL DEFAULT 500000,
  gst_rate_pct NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  platform_convenience_fee_inr BIGINT NOT NULL DEFAULT 0,
  refundable_pct NUMERIC(5,2) NOT NULL DEFAULT 100.00,
  cancellation_fee_inr BIGINT NOT NULL DEFAULT 0,
  lock_duration_minutes INTEGER NOT NULL DEFAULT 4320, -- 72 hours default reservation window after payment
  checkout_hold_minutes INTEGER NOT NULL DEFAULT 15,
  terms_summary TEXT NOT NULL,
  cancellation_terms TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Properties
CREATE TABLE IF NOT EXISTS properties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  subtitle TEXT,
  description TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('apartment', 'flat', 'luxury_villa', 'independent_house', 'plot', 'commercial')),
  listing_type TEXT NOT NULL DEFAULT 'sale' CHECK (listing_type IN ('sale', 'resale', 'new_launch')),
  construction_status TEXT NOT NULL CHECK (construction_status IN ('ready_to_move', 'under_construction')),
  possession_date DATE,
  city_id UUID NOT NULL REFERENCES cities(id) ON DELETE RESTRICT,
  location_id UUID NOT NULL REFERENCES locations(id) ON DELETE RESTRICT,
  builder_id UUID REFERENCES builders(id) ON DELETE SET NULL,
  agent_id UUID REFERENCES agents(id) ON DELETE SET NULL,
  owner_id UUID REFERENCES property_owners(id) ON DELETE SET NULL,
  booking_policy_id UUID REFERENCES booking_policies(id) ON DELETE SET NULL,
  price_inr BIGINT NOT NULL CHECK (price_inr > 0),
  price_per_sqft_inr INTEGER,
  booking_amount_override_inr BIGINT,
  bedrooms INTEGER NOT NULL DEFAULT 0,
  bathrooms INTEGER NOT NULL DEFAULT 0,
  area_sqft INTEGER NOT NULL CHECK (area_sqft > 0),
  carpet_area_sqft INTEGER,
  floor_number INTEGER,
  total_floors INTEGER,
  facing TEXT,
  furnishing TEXT NOT NULL DEFAULT 'unfurnished' CHECK (furnishing IN ('unfurnished', 'semi_furnished', 'fully_furnished')),
  parking_slots INTEGER NOT NULL DEFAULT 0,
  rera_id TEXT,
  rera_verified BOOLEAN NOT NULL DEFAULT FALSE,
  rera_authority TEXT,
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'under_review', 'verified', 'rejected')),
  availability_status TEXT NOT NULL DEFAULT 'available' CHECK (availability_status IN ('available', 'limited', 'reserved', 'sold_out', 'inactive')),
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_reported BOOLEAN NOT NULL DEFAULT FALSE,
  report_reason TEXT,
  approx_latitude DOUBLE PRECISION NOT NULL,
  approx_longitude DOUBLE PRECISION NOT NULL,
  exact_address TEXT,
  show_exact_address BOOLEAN NOT NULL DEFAULT FALSE,
  nearby_landmarks JSONB NOT NULL DEFAULT '{"hospitals":[],"schools":[],"shopping":[],"metro":[],"transit":[]}'::jsonb,
  virtual_tour_url TEXT,
  brochure_url TEXT,
  rating NUMERIC(3,2) NOT NULL DEFAULT 0.00,
  review_count INTEGER NOT NULL DEFAULT 0,
  views_count INTEGER NOT NULL DEFAULT 0,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_properties_city_cat ON properties(city_id, category) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_properties_price ON properties(price_inr) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_properties_status ON properties(construction_status, verification_status, availability_status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_properties_featured ON properties(is_featured, created_at DESC) WHERE deleted_at IS NULL;

-- 11. Property Images
CREATE TABLE IF NOT EXISTS property_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  caption TEXT,
  tag TEXT DEFAULT 'gallery',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_property_images_prop ON property_images(property_id, sort_order);

-- 12. Property Videos
CREATE TABLE IF NOT EXISTS property_videos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  thumbnail_url TEXT,
  title TEXT,
  video_type TEXT NOT NULL DEFAULT 'walkthrough' CHECK (video_type IN ('walkthrough', 'drone', 'virtual_tour', 'testimonial')),
  duration_seconds INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Property Amenities
CREATE TABLE IF NOT EXISTS property_amenities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'lifestyle',
  icon_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(property_id, name)
);
CREATE INDEX IF NOT EXISTS idx_property_amenities_prop ON property_amenities(property_id);

-- 14. Property Inventory (Unit-Level Locking & Availability)
CREATE TABLE IF NOT EXISTS property_inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  unit_code TEXT NOT NULL,
  tower_or_block TEXT,
  floor_number INTEGER,
  unit_type TEXT,
  facing TEXT,
  area_sqft INTEGER NOT NULL,
  price_inr BIGINT NOT NULL,
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'locked', 'reserved', 'sold', 'blocked')),
  locked_until TIMESTAMPTZ,
  locked_by_booking_id UUID,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ,
  UNIQUE(property_id, unit_code)
);
CREATE INDEX IF NOT EXISTS idx_inventory_prop_status ON property_inventory(property_id, status) WHERE deleted_at IS NULL;

-- 15. Bookings
CREATE TABLE IF NOT EXISTS bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_reference TEXT NOT NULL UNIQUE,
  customer_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  inventory_id UUID REFERENCES property_inventory(id) ON DELETE RESTRICT,
  agent_id UUID REFERENCES agents(id) ON DELETE SET NULL,
  builder_id UUID REFERENCES builders(id) ON DELETE SET NULL,
  owner_id UUID REFERENCES property_owners(id) ON DELETE SET NULL,
  policy_id UUID REFERENCES booking_policies(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN (
    'pending',
    'payment_initiated',
    'payment_successful',
    'reservation_pending_seller_confirmation',
    'reserved',
    'visit_scheduled',
    'visited',
    'accepted',
    'rejected',
    'cancellation_requested',
    'refund_processing',
    'refunded',
    'expired',
    'completed'
  )),
  property_price_inr BIGINT NOT NULL,
  reservation_amount_inr BIGINT NOT NULL,
  tax_amount_inr BIGINT NOT NULL DEFAULT 0,
  convenience_fee_inr BIGINT NOT NULL DEFAULT 0,
  total_payable_inr BIGINT NOT NULL,
  refundable_amount_inr BIGINT NOT NULL DEFAULT 0,
  non_refundable_amount_inr BIGINT NOT NULL DEFAULT 0,
  policy_snapshot JSONB NOT NULL,
  agreement_accepted BOOLEAN NOT NULL DEFAULT FALSE,
  agreement_accepted_at TIMESTAMPTZ,
  dpdp_consent_accepted BOOLEAN NOT NULL DEFAULT FALSE,
  lock_expires_at TIMESTAMPTZ,
  reservation_valid_until TIMESTAMPTZ,
  seller_confirmed_at TIMESTAMPTZ,
  seller_confirmed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  rejection_reason TEXT,
  cancellation_reason TEXT,
  notes TEXT,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_bookings_customer ON bookings(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_property ON bookings(property_id, status);
CREATE INDEX IF NOT EXISTS idx_bookings_ref ON bookings(booking_reference);
CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_active_inventory_lock
  ON bookings(inventory_id)
  WHERE inventory_id IS NOT NULL
    AND deleted_at IS NULL
    AND status IN (
      'payment_initiated',
      'payment_successful',
      'reservation_pending_seller_confirmation',
      'reserved',
      'visit_scheduled',
      'visited',
      'accepted'
    );

-- 16. Booking Status History
CREATE TABLE IF NOT EXISTS booking_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL,
  changed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  reason TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_booking_history_booking ON booking_status_history(booking_id, created_at);

-- 17. Payments
CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  gateway TEXT NOT NULL DEFAULT 'razorpay' CHECK (gateway IN ('razorpay', 'sandbox_test')),
  gateway_order_id TEXT UNIQUE,
  gateway_payment_id TEXT UNIQUE,
  gateway_signature TEXT,
  amount_inr BIGINT NOT NULL CHECK (amount_inr > 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  method TEXT, -- upi, card, netbanking, wallet, sandbox
  status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'authorized', 'captured', 'failed', 'refunded', 'partially_refunded')),
  webhook_verified BOOLEAN NOT NULL DEFAULT FALSE,
  webhook_payload JSONB,
  receipt_number TEXT UNIQUE,
  failure_reason TEXT,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_payments_booking ON payments(booking_id);
CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id);

-- 18. Refunds
CREATE TABLE IF NOT EXISTS refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  payment_id UUID NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  requested_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  reason TEXT NOT NULL,
  outcome_type TEXT NOT NULL CHECK (outcome_type IN ('customer_rejected_property', 'customer_cancelled', 'seller_rejected', 'expired_unconfirmed', 'admin_refund')),
  requested_amount_inr BIGINT NOT NULL,
  deduction_amount_inr BIGINT NOT NULL DEFAULT 0,
  deduction_reason TEXT,
  eligible_refund_inr BIGINT NOT NULL,
  gateway_refund_id TEXT,
  status TEXT NOT NULL DEFAULT 'initiated' CHECK (status IN ('initiated', 'approved', 'processing', 'processed', 'failed', 'rejected')),
  expected_settlement_days INTEGER NOT NULL DEFAULT 5,
  processed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_refunds_booking ON refunds(booking_id);

-- 19. Appointments (Site Visits with overlap prevention)
CREATE TABLE IF NOT EXISTS appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  booking_id UUID REFERENCES bookings(id) ON DELETE SET NULL,
  agent_id UUID REFERENCES agents(id) ON DELETE SET NULL,
  assigned_rep_name TEXT,
  assigned_rep_phone TEXT,
  appointment_date DATE NOT NULL,
  time_period TEXT NOT NULL CHECK (time_period IN ('morning', 'afternoon', 'evening')),
  time_slot TEXT NOT NULL, -- e.g. "10:00", "14:00", "17:00"
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'confirmed', 'rescheduled', 'completed', 'cancelled', 'rejected', 'no_show')),
  customer_notes TEXT,
  agent_notes TEXT,
  reminder_sent BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_appointments_customer ON appointments(customer_id, appointment_date);
CREATE INDEX IF NOT EXISTS idx_appointments_agent ON appointments(agent_id, appointment_date);
CREATE UNIQUE INDEX IF NOT EXISTS idx_appointments_no_overlap
  ON appointments(agent_id, appointment_date, time_slot)
  WHERE agent_id IS NOT NULL AND deleted_at IS NULL AND status IN ('requested', 'confirmed', 'rescheduled');

-- 20. Transportation Requests (Site-Visit Cab Module)
CREATE TABLE IF NOT EXISTS transportation_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id UUID REFERENCES appointments(id) ON DELETE SET NULL,
  customer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'manual_dispatch' CHECK (provider IN ('manual_dispatch', 'uber_partner', 'rapido_partner')),
  provider_status TEXT NOT NULL DEFAULT 'manual_pending' CHECK (provider_status IN ('manual_pending', 'provider_not_configured', 'coordinator_assigned', 'completed', 'cancelled')),
  pickup_address TEXT NOT NULL,
  pickup_latitude DOUBLE PRECISION,
  pickup_longitude DOUBLE PRECISION,
  destination_label TEXT NOT NULL,
  preferred_pickup_time TIMESTAMPTZ NOT NULL,
  estimated_distance_km NUMERIC(7,2),
  coordinator_notes TEXT,
  assigned_vehicle_info TEXT,
  external_trip_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_transport_customer ON transportation_requests(customer_id);

-- 21. Leads (Agent & Builder CRM Pipeline)
CREATE TABLE IF NOT EXISTS leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES users(id) ON DELETE SET NULL,
  agent_id UUID REFERENCES agents(id) ON DELETE SET NULL,
  builder_id UUID REFERENCES builders(id) ON DELETE SET NULL,
  lead_name TEXT NOT NULL,
  lead_email TEXT,
  lead_phone TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'web_enquiry' CHECK (source IN ('web_enquiry', 'whatsapp', 'site_visit', 'booking', 'mobile_app', 'campaign')),
  status TEXT NOT NULL DEFAULT 'new_lead' CHECK (status IN ('new_lead', 'contacted', 'interested', 'site_visit_scheduled', 'negotiation', 'converted', 'lost')),
  budget_inr BIGINT,
  notes TEXT,
  last_contacted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_leads_agent ON leads(agent_id, status) WHERE deleted_at IS NULL;

-- 22. Commissions
CREATE TABLE IF NOT EXISTS commissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  agent_id UUID REFERENCES agents(id) ON DELETE SET NULL,
  builder_id UUID REFERENCES builders(id) ON DELETE SET NULL,
  deal_value_inr BIGINT NOT NULL,
  commission_rate_pct NUMERIC(5,2) NOT NULL,
  gross_commission_inr BIGINT NOT NULL,
  platform_share_inr BIGINT NOT NULL,
  agent_payout_inr BIGINT NOT NULL,
  status TEXT NOT NULL DEFAULT 'accrued' CHECK (status IN ('accrued', 'approved', 'paid', 'reversed')),
  payout_reference TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 23. Subscriptions (Partner Plans for Agents & Builders)
CREATE TABLE IF NOT EXISTS subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_code TEXT NOT NULL CHECK (plan_code IN ('starter', 'growth_agent', 'enterprise_builder')),
  plan_name TEXT NOT NULL,
  monthly_fee_inr INTEGER NOT NULL,
  listing_quota INTEGER NOT NULL DEFAULT 10,
  featured_slots INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('trial', 'active', 'past_due', 'cancelled')),
  starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ends_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 24. Notifications & Delivery Logs
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('in_app', 'email', 'push', 'whatsapp')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  action_url TEXT,
  delivery_status TEXT NOT NULL DEFAULT 'queued' CHECK (delivery_status IN ('queued', 'sent', 'logged_unconfigured', 'failed', 'skipped_preference')),
  provider_message_id TEXT,
  provider_response JSONB,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read, created_at DESC);

-- 25. Reviews
CREATE TABLE IF NOT EXISTS reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  booking_id UUID REFERENCES bookings(id) ON DELETE SET NULL,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  title TEXT,
  comment TEXT NOT NULL,
  is_verified_visit BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

-- 26. Complaints & Customer Support
CREATE TABLE IF NOT EXISTS complaints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_number TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  property_id UUID REFERENCES properties(id) ON DELETE SET NULL,
  booking_id UUID REFERENCES bookings(id) ON DELETE SET NULL,
  category TEXT NOT NULL CHECK (category IN ('listing_accuracy', 'booking_refund', 'agent_conduct', 'payment_issue', 'privacy_dpdp', 'other')),
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved', 'closed')),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  resolution_notes TEXT,
  assigned_admin_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 27. Verification Documents (KYC, RERA, Title Deeds)
CREATE TABLE IF NOT EXISTS verification_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL CHECK (entity_type IN ('agent', 'builder', 'owner', 'property', 'customer')),
  entity_id UUID NOT NULL,
  submitted_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL, -- rera_certificate, pan_card, gst_certificate, title_deed, aadhaar_masked
  document_number_masked TEXT,
  file_url TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  review_notes TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_verification_docs_entity ON verification_documents(entity_type, entity_id);

-- 28. Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_role TEXT,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  ip_address TEXT,
  user_agent TEXT,
  before_state JSONB,
  after_state JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_resource ON audit_logs(resource_type, resource_id);

-- 29. Saved Properties (Customer Wishlist)
CREATE TABLE IF NOT EXISTS saved_properties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, property_id)
);

-- 30. OTP Challenges (Phone / Email verification)
CREATE TABLE IF NOT EXISTS otp_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target TEXT NOT NULL, -- phone or email
  channel TEXT NOT NULL CHECK (channel IN ('sms', 'whatsapp', 'email')),
  code_hash TEXT NOT NULL,
  purpose TEXT NOT NULL DEFAULT 'login' CHECK (purpose IN ('login', 'signup', 'verify')),
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_otp_target ON otp_challenges(target, created_at DESC);

-- 31. Promotional Campaigns (Admin)
CREATE TABLE IF NOT EXISTS promotional_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  city_id UUID REFERENCES cities(id) ON DELETE SET NULL,
  description TEXT,
  discount_note TEXT,
  starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ends_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

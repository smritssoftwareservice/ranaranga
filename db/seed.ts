import type { DbClient } from "../src/lib/db";
import { ensureDatabaseReady, query, registerSeedRunner } from "../src/lib/db";
import { hashPassword } from "../src/lib/auth";

export async function seedDatabase(db: DbClient): Promise<void> {
  const existingCities = await db.queryOne<{ c: string }>("SELECT COUNT(*)::text AS c FROM cities");
  if (existingCities && Number(existingCities.c) > 0) {
    return;
  }

  const demoPasswordHash = hashPassword("QuickEstate@2026");

  // 1. Organizations
  const orgPlatform = await db.queryOne<{ id: string }>(
    `INSERT INTO organizations (name, legal_name, org_type, verification_status, city, is_demo)
     VALUES ('QuickEstate Platform', 'QuickEstate Technologies Pvt Ltd', 'platform', 'verified', 'Bengaluru', TRUE)
     RETURNING id`
  );
  const orgDeccan = await db.queryOne<{ id: string }>(
    `INSERT INTO organizations (name, legal_name, org_type, registration_number, verification_status, city, is_demo)
     VALUES ('Deccan Crest Developers', 'Deccan Crest Infrastructures Pvt Ltd', 'builder', 'CIN-U45200KA2014PTC074321', 'verified', 'Bengaluru', TRUE)
     RETURNING id`
  );
  const orgSahyadri = await db.queryOne<{ id: string }>(
    `INSERT INTO organizations (name, legal_name, org_type, registration_number, verification_status, city, is_demo)
     VALUES ('Sahyadri Horizon Realty', 'Sahyadri Horizon Buildcon LLP', 'builder', 'CIN-AAH-9921-MH', 'verified', 'Mumbai', TRUE)
     RETURNING id`
  );

  // 2. Demo Users across all 5 roles
  const adminUser = await db.queryOne<{ id: string }>(
    `INSERT INTO users (organization_id, full_name, email, phone, password_hash, role, email_verified, phone_verified, dpdp_consent_accepted, dpdp_consent_at, is_demo)
     VALUES ($1, 'Vikramaditya Rao (Admin)', 'admin@demo.quickestate.in', '+919800000001', $2, 'admin', TRUE, TRUE, TRUE, NOW(), TRUE)
     RETURNING id`,
    [orgPlatform!.id, demoPasswordHash]
  );

  const customerUser = await db.queryOne<{ id: string }>(
    `INSERT INTO users (full_name, email, phone, password_hash, role, email_verified, phone_verified, dpdp_consent_accepted, dpdp_consent_at, is_demo)
     VALUES ('Aarav Sharma', 'aarav.sharma@demo.quickestate.in', '+919800000002', $1, 'customer', TRUE, TRUE, TRUE, NOW(), TRUE)
     RETURNING id`,
    [demoPasswordHash]
  );
  await db.query(
    `INSERT INTO customer_profiles (user_id, preferred_city, min_budget, max_budget, preferred_property_types, kyc_status)
     VALUES ($1, 'Bengaluru', 8500000, 35000000, '["apartment","luxury_villa"]'::jsonb, 'verified')`,
    [customerUser!.id]
  );

  const agent1User = await db.queryOne<{ id: string }>(
    `INSERT INTO users (full_name, email, phone, password_hash, role, email_verified, phone_verified, dpdp_consent_accepted, dpdp_consent_at, is_demo)
     VALUES ('Priya Nair', 'priya.nair@demo.quickestate.in', '+919800000003', $1, 'agent', TRUE, TRUE, TRUE, NOW(), TRUE)
     RETURNING id`,
    [demoPasswordHash]
  );
  const agent2User = await db.queryOne<{ id: string }>(
    `INSERT INTO users (full_name, email, phone, password_hash, role, email_verified, phone_verified, dpdp_consent_accepted, dpdp_consent_at, is_demo)
     VALUES ('Rohan Deshmukh', 'rohan.deshmukh@demo.quickestate.in', '+919800000004', $1, 'agent', TRUE, TRUE, TRUE, NOW(), TRUE)
     RETURNING id`,
    [demoPasswordHash]
  );

  const builder1User = await db.queryOne<{ id: string }>(
    `INSERT INTO users (organization_id, full_name, email, phone, password_hash, role, email_verified, phone_verified, dpdp_consent_accepted, dpdp_consent_at, is_demo)
     VALUES ($1, 'Karthik Hegde (Deccan Crest)', 'prestige.demo@demo.quickestate.in', '+919800000005', $2, 'builder', TRUE, TRUE, TRUE, NOW(), TRUE)
     RETURNING id`,
    [orgDeccan!.id, demoPasswordHash]
  );
  const builder2User = await db.queryOne<{ id: string }>(
    `INSERT INTO users (organization_id, full_name, email, phone, password_hash, role, email_verified, phone_verified, dpdp_consent_accepted, dpdp_consent_at, is_demo)
     VALUES ($1, 'Ananya Kulkarni (Sahyadri Horizon)', 'sahyadri.demo@demo.quickestate.in', '+919800000006', $2, 'builder', TRUE, TRUE, TRUE, NOW(), TRUE)
     RETURNING id`,
    [orgSahyadri!.id, demoPasswordHash]
  );

  const ownerUser = await db.queryOne<{ id: string }>(
    `INSERT INTO users (full_name, email, phone, password_hash, role, email_verified, phone_verified, dpdp_consent_accepted, dpdp_consent_at, is_demo)
     VALUES ('Meera Iyer', 'meera.iyer@demo.quickestate.in', '+919800000007', $1, 'owner', TRUE, TRUE, TRUE, NOW(), TRUE)
     RETURNING id`,
    [demoPasswordHash]
  );

  // 3. Agents, Builders, Owners
  const agent1 = await db.queryOne<{ id: string }>(
    `INSERT INTO agents (user_id, rera_agent_id, license_number, bio, experience_years, operating_cities, specializations, kyc_status, commission_rate_pct, rating, total_deals, is_demo)
     VALUES ($1, 'PRM/KA/RERA/1251/446/AG/DEMO01', 'QE-AG-BLR-104', 'Senior South & East Bengaluru luxury homes and plotted developments specialist.', 9, '["Bengaluru","Pune"]'::jsonb, '["luxury_villa","apartment","plot"]'::jsonb, 'verified', 1.50, 4.90, 42, TRUE)
     RETURNING id`,
    [agent1User!.id]
  );
  const agent2 = await db.queryOne<{ id: string }>(
    `INSERT INTO agents (user_id, rera_agent_id, license_number, bio, experience_years, operating_cities, specializations, kyc_status, commission_rate_pct, rating, total_deals, is_demo)
     VALUES ($1, 'A519000DEMO02', 'QE-AG-MUM-208', 'Mumbai Western Suburbs & Hyderabad Financial District residential and commercial advisor.', 7, '["Mumbai","Hyderabad"]'::jsonb, '["flat","commercial","apartment"]'::jsonb, 'verified', 1.75, 4.82, 31, TRUE)
     RETURNING id`,
    [agent2User!.id]
  );

  const builder1 = await db.queryOne<{ id: string }>(
    `INSERT INTO builders (user_id, organization_id, company_name, slug, rera_registration_no, established_year, description, headquarters_city, total_projects, delivered_sqft, verification_status, is_featured, is_demo)
     VALUES ($1, $2, 'Deccan Crest Developers', 'deccan-crest-developers', 'PRM/KA/RERA/DEMO/2026', 2014, 'IGBC Platinum-focused architectural residences across Bengaluru and Hyderabad.', 'Bengaluru', 14, 8400000, 'verified', TRUE, TRUE)
     RETURNING id`,
    [builder1User!.id, orgDeccan!.id]
  );
  const builder2 = await db.queryOne<{ id: string }>(
    `INSERT INTO builders (user_id, organization_id, company_name, slug, rera_registration_no, established_year, description, headquarters_city, total_projects, delivered_sqft, verification_status, is_featured, is_demo)
     VALUES ($1, $2, 'Sahyadri Horizon Realty', 'sahyadri-horizon-realty', 'P518000DEMO2026', 2011, 'Boutique high-rise apartments and smart commercial hubs in Mumbai and Pune.', 'Mumbai', 19, 11200000, 'verified', TRUE, TRUE)
     RETURNING id`,
    [builder2User!.id, orgSahyadri!.id]
  );

  const owner1 = await db.queryOne<{ id: string }>(
    `INSERT INTO property_owners (user_id, owner_type, pan_verified, ownership_proof_status, bank_payout_verified, is_demo)
     VALUES ($1, 'individual', TRUE, 'verified', TRUE, TRUE)
     RETURNING id`,
    [ownerUser!.id]
  );

  // 4. Booking Policies
  const fixedPolicy = await db.queryOne<{ id: string }>(
    `INSERT INTO booking_policies (
       name, scope, fee_mode, fixed_amount_inr, percentage_bps, min_amount_inr, max_amount_inr,
       gst_rate_pct, platform_convenience_fee_inr, refundable_pct, cancellation_fee_inr,
       lock_duration_minutes, checkout_hold_minutes, terms_summary, cancellation_terms, is_active, created_by
     ) VALUES (
       'Standard 5-Minute Refundable Reservation (Fixed ₹25,000)',
       'platform', 'fixed', 25000, 100, 10000, 200000,
       0.00, 0, 100.00, 0,
       4320, 15,
       'Reserves the selected unit exclusively for 72 hours pending seller verification and site visit. Payment does not constitute legal sale or permanent allotment.',
       '100% refundable if you reject the property after visit or cancel within the 72-hour reservation window. Refunds initiate to original UPI/card within 5 business days.',
       TRUE, $1
     ) RETURNING id`,
    [adminUser!.id]
  );

  const luxuryPctPolicy = await db.queryOne<{ id: string }>(
    `INSERT INTO booking_policies (
       name, scope, fee_mode, fixed_amount_inr, percentage_bps, min_amount_inr, max_amount_inr,
       gst_rate_pct, platform_convenience_fee_inr, refundable_pct, cancellation_fee_inr,
       lock_duration_minutes, checkout_hold_minutes, terms_summary, cancellation_terms, is_active, created_by
     ) VALUES (
       'Luxury Priority Lock (1% Capped at ₹2,00,000)',
       'builder', 'percentage', 100000, 100, 50000, 200000,
       0.00, 0, 100.00, 2500,
       7200, 15,
       'Priority 5-day unit hold for luxury residences & villas. Seller confirmation required to finalize reservation.',
       'Full refund if property is rejected for documented discrepancies; ₹2,500 disclosed administrative fee applies only on voluntary post-confirmation cancellation.',
       TRUE, $1
     ) RETURNING id`,
    [adminUser!.id]
  );

  // 5. Launch Cities (Data-driven for zero-code city expansion)
  const blr = await db.queryOne<{ id: string }>(
    `INSERT INTO cities (name, slug, state, latitude, longitude, is_active, launch_order, hero_image_url)
     VALUES ('Bengaluru', 'bengaluru', 'Karnataka', 12.9716, 77.5946, TRUE, 1, 'https://images.unsplash.com/photo-1596176530529-78163a4f7af2?auto=format&fit=crop&w=1200&q=80')
     RETURNING id`
  );
  const hyd = await db.queryOne<{ id: string }>(
    `INSERT INTO cities (name, slug, state, latitude, longitude, is_active, launch_order, hero_image_url)
     VALUES ('Hyderabad', 'hyderabad', 'Telangana', 17.3850, 78.4867, TRUE, 2, 'https://images.unsplash.com/photo-1582407947304-fd86f028f716?auto=format&fit=crop&w=1200&q=80')
     RETURNING id`
  );
  const pun = await db.queryOne<{ id: string }>(
    `INSERT INTO cities (name, slug, state, latitude, longitude, is_active, launch_order, hero_image_url)
     VALUES ('Pune', 'pune', 'Maharashtra', 18.5204, 73.8567, TRUE, 3, 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80')
     RETURNING id`
  );
  const mum = await db.queryOne<{ id: string }>(
    `INSERT INTO cities (name, slug, state, latitude, longitude, is_active, launch_order, hero_image_url)
     VALUES ('Mumbai', 'mumbai', 'Maharashtra', 19.0760, 72.8777, TRUE, 4, 'https://images.unsplash.com/photo-1570129477492-45c003edd2be?auto=format&fit=crop&w=1200&q=80')
     RETURNING id`
  );

  // 6. Localities
  const locRows = await Promise.all([
    db.queryOne<{ id: string }>(`INSERT INTO locations (city_id, name, slug, pincode, latitude, longitude, is_trending, avg_price_per_sqft, connectivity_summary) VALUES ($1,'Whitefield','whitefield','560066',12.9698,77.7500,TRUE,10800,'Purple Line Metro & ITPL Tech Corridor') RETURNING id`, [blr!.id]),
    db.queryOne<{ id: string }>(`INSERT INTO locations (city_id, name, slug, pincode, latitude, longitude, is_trending, avg_price_per_sqft, connectivity_summary) VALUES ($1,'Indiranagar','indiranagar','560038',12.9784,77.6408,TRUE,16500,'Indiranagar Metro & 100ft Road Lifestyle Hub') RETURNING id`, [blr!.id]),
    db.queryOne<{ id: string }>(`INSERT INTO locations (city_id, name, slug, pincode, latitude, longitude, is_trending, avg_price_per_sqft, connectivity_summary) VALUES ($1,'Sarjapur Road','sarjapur-road','560035',12.9121,77.6746,TRUE,9400,'ORR Tech Belt & Upcoming Metro Phase 3A') RETURNING id`, [blr!.id]),
    db.queryOne<{ id: string }>(`INSERT INTO locations (city_id, name, slug, pincode, latitude, longitude, is_trending, avg_price_per_sqft, connectivity_summary) VALUES ($1,'Gachibowli','gachibowli','500032',17.4401,78.3489,TRUE,9900,'Financial District & ORR Exit 1') RETURNING id`, [hyd!.id]),
    db.queryOne<{ id: string }>(`INSERT INTO locations (city_id, name, slug, pincode, latitude, longitude, is_trending, avg_price_per_sqft, connectivity_summary) VALUES ($1,'Kokapet','kokapet','500075',17.3924,78.3322,TRUE,10600,'Neopolis Layout & HITEC Expressway') RETURNING id`, [hyd!.id]),
    db.queryOne<{ id: string }>(`INSERT INTO locations (city_id, name, slug, pincode, latitude, longitude, is_trending, avg_price_per_sqft, connectivity_summary) VALUES ($1,'Baner','baner','411045',18.5590,73.7868,TRUE,9600,'Mumbai-Pune Expressway & Balewadi High Street') RETURNING id`, [pun!.id]),
    db.queryOne<{ id: string }>(`INSERT INTO locations (city_id, name, slug, pincode, latitude, longitude, is_trending, avg_price_per_sqft, connectivity_summary) VALUES ($1,'Koregaon Park','koregaon-park','411001',18.5362,73.8940,TRUE,15800,'Central Pune Riverfront & Kalyani Nagar Metro') RETURNING id`, [pun!.id]),
    db.queryOne<{ id: string }>(`INSERT INTO locations (city_id, name, slug, pincode, latitude, longitude, is_trending, avg_price_per_sqft, connectivity_summary) VALUES ($1,'Powai','powai','400076',19.1176,72.9060,TRUE,28500,'JVLR, Powai Lake & Eastern Express Highway') RETURNING id`, [mum!.id]),
    db.queryOne<{ id: string }>(`INSERT INTO locations (city_id, name, slug, pincode, latitude, longitude, is_trending, avg_price_per_sqft, connectivity_summary) VALUES ($1,'Bandra West','bandra-west','400050',19.0596,72.8295,TRUE,58000,'Bandra-Worli Sea Link & Coastal Promenade') RETURNING id`, [mum!.id]),
  ]);

  const [locWhitefield, locIndiranagar, locSarjapur, locGachibowli, locKokapet, locBaner, locKP, locPowai, locBandra] = locRows;

  // 7. Curated Demo Properties across all 6 categories & 4 cities
  const seedProperties = [
    {
      slug: "deccan-crest-glasshouse-whitefield-bengaluru",
      title: "Deccan Crest Sky Residences (Demo)",
      subtitle: "Corner 3 BHK sunlit residences overlooking Whitefield greens",
      description:
        "Demo Sample Listing — Floor-to-ceiling low-E glass, private deck balconies, EV-ready covered parking, and direct 6-minute access to Kadugodi Metro Station. Includes transparent 5-minute reservation lock.",
      category: "apartment",
      construction_status: "ready_to_move",
      possession_date: "2026-06-01",
      city_id: blr!.id,
      location_id: locWhitefield!.id,
      builder_id: builder1!.id,
      agent_id: agent1!.id,
      owner_id: null,
      policy_id: fixedPolicy!.id,
      price_inr: 18500000,
      bedrooms: 3,
      bathrooms: 3,
      area_sqft: 1820,
      carpet_area_sqft: 1340,
      floor_number: 11,
      total_floors: 22,
      facing: "East",
      furnishing: "semi_furnished",
      parking_slots: 2,
      rera_id: "PRM/KA/RERA/1251/446/PR/DEMO-01",
      rera_verified: true,
      rera_authority: "Karnataka RERA (Demo Record)",
      verification_status: "verified",
      is_featured: true,
      lat: 12.9712,
      lng: 77.7485,
      landmarks: {
        hospitals: ["Manipal Hospital Whitefield (1.8 km)", "Cloudnine Hospital (2.4 km)"],
        schools: ["National Public School Whitefield (2.1 km)", "Deens Academy (3.0 km)"],
        shopping: ["Phoenix Marketcity (3.4 km)", "Nexus Shantiniketan (1.5 km)"],
        metro: ["Kadugodi Tree Park Metro (1.1 km)", "Pattandur Agrahara Metro (1.6 km)"],
        transit: ["Whitefield Railway Station (3.2 km)"],
      },
      images: [
        "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=80",
        "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=80",
        "https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1400&q=80",
      ],
      amenities: ["Infinity Rooftop Pool", "EV Charging Bays", "Co-working Lounge", "24/7 Biometric Security", "Solar Heated Water", "Squash Court"],
      units: [
        { code: "A-1102", tower: "Tower A", floor: 11, type: "3 BHK Corner", area: 1820, price: 18500000 },
        { code: "A-1404", tower: "Tower A", floor: 14, type: "3 BHK Sky Deck", area: 1890, price: 19400000 },
        { code: "B-0801", tower: "Tower B", floor: 8, type: "3 BHK Park View", area: 1780, price: 17900000 },
      ],
    },
    {
      slug: "indiranagar-verandah-luxury-villa-bengaluru",
      title: "The Verandah Courtyard Villa (Demo)",
      subtitle: "Private courtyard 4 BHK luxury villa off 100ft Road",
      description:
        "Demo Sample Listing — Bespoke teakwood and exposed concrete villa featuring an internal rain courtyard, private lap pool, home elevator shaft, and solar microgrid.",
      category: "luxury_villa",
      construction_status: "ready_to_move",
      possession_date: "2026-04-15",
      city_id: blr!.id,
      location_id: locIndiranagar!.id,
      builder_id: builder1!.id,
      agent_id: agent1!.id,
      owner_id: null,
      policy_id: luxuryPctPolicy!.id,
      price_inr: 46500000,
      bedrooms: 4,
      bathrooms: 5,
      area_sqft: 3650,
      carpet_area_sqft: 2980,
      floor_number: 0,
      total_floors: 3,
      facing: "North",
      furnishing: "fully_furnished",
      parking_slots: 3,
      rera_id: "PRM/KA/RERA/1251/446/PR/DEMO-02",
      rera_verified: true,
      rera_authority: "Karnataka RERA (Demo Record)",
      verification_status: "verified",
      is_featured: true,
      lat: 12.9765,
      lng: 77.6419,
      landmarks: {
        hospitals: ["CMH Hospital Indiranagar (0.9 km)", "Manipal Old Airport Rd (2.6 km)"],
        schools: ["National Public School Indiranagar (1.3 km)"],
        shopping: ["100 Feet Road Boutique Strip (0.4 km)"],
        metro: ["Indiranagar Metro Station (0.8 km)"],
        transit: ["Halasuru Bus Hub (1.4 km)"],
      },
      images: [
        "https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=1400&q=80",
        "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1400&q=80",
        "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1400&q=80",
      ],
      amenities: ["Private Plunge Pool", "Home Elevator", "Rooftop Pergola", "Smart Home Automation", "3-Car Covered Garage", "Solar Power Backup"],
      units: [
        { code: "V-04", tower: "Enclave East", floor: 0, type: "4 BHK Triplex Villa", area: 3650, price: 46500000 },
        { code: "V-07", tower: "Enclave West", floor: 0, type: "4 BHK Corner Villa", area: 3820, price: 48900000 },
      ],
    },
    {
      slug: "sarjapur-meadow-corner-plot-bengaluru",
      title: "Meadow Oaks RERA Plotted Enclave (Demo)",
      subtitle: "BMRDA/RERA-approved 2,400 sq.ft residential villa plot",
      description:
        "Demo Sample Listing — Ready-for-registration gated residential plot with underground cabling, rainwater harvesting avenues, and 18-acre central orchard.",
      category: "plot",
      construction_status: "ready_to_move",
      possession_date: "2026-01-15",
      city_id: blr!.id,
      location_id: locSarjapur!.id,
      builder_id: builder1!.id,
      agent_id: agent1!.id,
      owner_id: null,
      policy_id: fixedPolicy!.id,
      price_inr: 13200000,
      bedrooms: 0,
      bathrooms: 0,
      area_sqft: 2400,
      carpet_area_sqft: 2400,
      floor_number: null,
      total_floors: null,
      facing: "North-East",
      furnishing: "unfurnished",
      parking_slots: 0,
      rera_id: "PRM/KA/RERA/1251/308/PR/DEMO-03",
      rera_verified: true,
      rera_authority: "Karnataka RERA (Demo Record)",
      verification_status: "verified",
      is_featured: false,
      lat: 12.9052,
      lng: 77.6881,
      landmarks: {
        hospitals: ["Motherhood Hospital Sarjapur (2.8 km)"],
        schools: ["Greenwood High International (1.9 km)", "Oakridge International (2.5 km)"],
        shopping: ["RGA Tech Park Retail (3.1 km)"],
        metro: ["Upcoming Doddakannelli Metro (3.5 km)"],
        transit: ["Sarjapur Main Rd Bus Corridor (0.9 km)"],
      },
      images: [
        "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1400&q=80",
        "https://images.unsplash.com/photo-1564013799919-ab600027ffc6?auto=format&fit=crop&w=1400&q=80",
      ],
      amenities: ["Underground Utilities", "24/7 Gated Perimeter", "Clubhouse Access", "Jogging Track", "Avenue Plantation"],
      units: [
        { code: "PLOT-108", tower: "Phase 1", floor: 0, type: "40x60 Corner Plot", area: 2400, price: 13200000 },
        { code: "PLOT-112", tower: "Phase 1", floor: 0, type: "30x50 East Plot", area: 1500, price: 8600000 },
      ],
    },
    {
      slug: "kokapet-neopolis-sky-towers-hyderabad",
      title: "Neopolis Meridian Residences (Demo)",
      subtitle: "High-rise 3 & 4 BHK sky homes near Outer Ring Road",
      description:
        "Demo Sample Listing — Under-construction IGBC Gold-rated high-rise overlooking Osman Sagar Lake with double-height sky club on level 32.",
      category: "apartment",
      construction_status: "under_construction",
      possession_date: "2027-12-01",
      city_id: hyd!.id,
      location_id: locKokapet!.id,
      builder_id: builder1!.id,
      agent_id: agent2!.id,
      owner_id: null,
      policy_id: fixedPolicy!.id,
      price_inr: 21500000,
      bedrooms: 3,
      bathrooms: 3,
      area_sqft: 2180,
      carpet_area_sqft: 1620,
      floor_number: 24,
      total_floors: 38,
      facing: "West",
      furnishing: "unfurnished",
      parking_slots: 2,
      rera_id: "P024000DEMO04",
      rera_verified: true,
      rera_authority: "Telangana RERA (Demo Record)",
      verification_status: "verified",
      is_featured: true,
      lat: 17.3912,
      lng: 78.3341,
      landmarks: {
        hospitals: ["Continental Hospitals (4.2 km)"],
        schools: ["Rockwell International School (1.8 km)"],
        shopping: ["Neopolis Waterfront Plaza (0.9 km)"],
        metro: ["Raidurg Metro Terminal (8.5 km)"],
        transit: ["ORR Exit 1A Trumpets (1.2 km)"],
      },
      images: [
        "https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1400&q=80",
        "https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1400&q=80",
      ],
      amenities: ["Level 32 Sky Lounge", "Olympic Lap Pool", "Padel Court", "Co-working Pods", "EV Fast Chargers"],
      units: [
        { code: "SKY-2401", tower: "Meridian West", floor: 24, type: "3 BHK Lake View", area: 2180, price: 21500000 },
        { code: "SKY-2903", tower: "Meridian West", floor: 29, type: "4 BHK Signature", area: 2890, price: 28900000 },
      ],
    },
    {
      slug: "gachibowli-fin-district-grade-a-commercial-hyderabad",
      title: "Gachibowli Tech Atrium Suite (Demo)",
      subtitle: "Grade-A strata commercial office floorplate",
      description:
        "Demo Sample Listing — Ready-to-fitout LEED Gold commercial suite in Gachibowli Financial District with dedicated fiber dual-redundancy and 100% DG backup.",
      category: "commercial",
      construction_status: "ready_to_move",
      possession_date: "2026-03-01",
      city_id: hyd!.id,
      location_id: locGachibowli!.id,
      builder_id: builder1!.id,
      agent_id: agent2!.id,
      owner_id: null,
      policy_id: luxuryPctPolicy!.id,
      price_inr: 32000000,
      bedrooms: 0,
      bathrooms: 2,
      area_sqft: 2800,
      carpet_area_sqft: 2150,
      floor_number: 7,
      total_floors: 16,
      facing: "North",
      furnishing: "semi_furnished",
      parking_slots: 4,
      rera_id: "P024000DEMO05",
      rera_verified: false,
      rera_authority: "Telangana RERA (Verification Pending)",
      verification_status: "under_review",
      is_featured: false,
      lat: 17.4385,
      lng: 78.3522,
      landmarks: {
        hospitals: ["AIG Hospitals Gachibowli (3.1 km)"],
        schools: ["ISB Campus (2.2 km)"],
        shopping: ["Atrium Mall (1.4 km)"],
        metro: ["Hitech City Metro (4.8 km)"],
        transit: ["ORR Financial District Cloverleaf (1.1 km)"],
      },
      images: [
        "https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1400&q=80",
        "https://images.unsplash.com/photo-1497366811353-6870744d04b2?auto=format&fit=crop&w=1400&q=80",
      ],
      amenities: ["100% Power Backup", "Cafeteria & Townhall", "High-Speed Elevators", "Visitor Concierge", "4 Basement Bays"],
      units: [
        { code: "COM-702", tower: "Atrium North", floor: 7, type: "Warm Shell Office", area: 2800, price: 32000000 },
      ],
    },
    {
      slug: "baner-pashan-hillside-flat-pune",
      title: "Sahyadri Ridge 2 BHK Flat (Demo)",
      subtitle: "Cross-ventilated 2 BHK overlooking Baner Biodiversity Hill",
      description:
        "Demo Sample Listing — Clean architectural flat with zero shared walls, modular kitchen, and quick connectivity to Hinjewadi IT Park and Balewadi High Street.",
      category: "flat",
      construction_status: "ready_to_move",
      possession_date: "2026-05-10",
      city_id: pun!.id,
      location_id: locBaner!.id,
      builder_id: builder2!.id,
      agent_id: agent1!.id,
      owner_id: null,
      policy_id: fixedPolicy!.id,
      price_inr: 11800000,
      bedrooms: 2,
      bathrooms: 2,
      area_sqft: 1180,
      carpet_area_sqft: 890,
      floor_number: 6,
      total_floors: 15,
      facing: "East",
      furnishing: "semi_furnished",
      parking_slots: 1,
      rera_id: "P521000DEMO06",
      rera_verified: true,
      rera_authority: "MahaRERA (Demo Record)",
      verification_status: "verified",
      is_featured: true,
      lat: 18.5562,
      lng: 73.7821,
      landmarks: {
        hospitals: ["Jupiter Hospital Baner (1.7 km)"],
        schools: ["The Orchid School (1.1 km)"],
        shopping: ["Balewadi High Street (1.9 km)"],
        metro: ["Balewadi Phata Metro Station (1.6 km)"],
        transit: ["Mumbai-Pune Bypass (1.4 km)"],
      },
      images: [
        "https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1400&q=80",
        "https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=1400&q=80",
      ],
      amenities: ["Clubhouse & Gym", "Children's Play Grove", "Rainwater Harvesting", "CCTV & Intercom", "Covered Stilt Parking"],
      units: [
        { code: "E-603", tower: "East Ridge", floor: 6, type: "2 BHK Hill View", area: 1180, price: 11800000 },
        { code: "E-904", tower: "East Ridge", floor: 9, type: "2 BHK Corner", area: 1220, price: 12400000 },
      ],
    },
    {
      slug: "koregaon-park-independent-heritage-house-pune",
      title: "Koregaon Park Lane 7 Bungalow (Demo)",
      subtitle: "Owner-listed independent 4 BHK garden residence",
      description:
        "Demo Sample Listing — Peaceful tree-lined independent bungalow owned by Meera Iyer with private lawn, servant quarters, and newly renovated Italian marble living room.",
      category: "independent_house",
      construction_status: "ready_to_move",
      possession_date: "2026-02-01",
      city_id: pun!.id,
      location_id: locKP!.id,
      builder_id: null,
      agent_id: agent1!.id,
      owner_id: owner1!.id,
      policy_id: fixedPolicy!.id,
      price_inr: 38500000,
      bedrooms: 4,
      bathrooms: 4,
      area_sqft: 3100,
      carpet_area_sqft: 2680,
      floor_number: 0,
      total_floors: 2,
      facing: "North",
      furnishing: "fully_furnished",
      parking_slots: 2,
      rera_id: null,
      rera_verified: false,
      rera_authority: "Direct Owner Resale (Title Verified)",
      verification_status: "verified",
      is_featured: false,
      lat: 18.5371,
      lng: 73.8962,
      landmarks: {
        hospitals: ["Ruby Hall Clinic (2.9 km)"],
        schools: ["St. Mira's College & School (1.6 km)"],
        shopping: ["Koregaon Park Plaza (0.8 km)"],
        metro: ["Kalyani Nagar Metro (1.9 km)"],
        transit: ["Pune Junction Railway (3.8 km)"],
      },
      images: [
        "https://images.unsplash.com/photo-1580587771525-78b9dba3b914?auto=format&fit=crop&w=1400&q=80",
        "https://images.unsplash.com/photo-1600566753086-00f18fb6b3ea?auto=format&fit=crop&w=1400&q=80",
      ],
      amenities: ["Private Garden Lawn", "Solar Water & Inverter", "Modular Kitchen", "2-Car Driveway"],
      units: [
        { code: "KP-7B", tower: "Independent Plot", floor: 0, type: "4 BHK Independent House", area: 3100, price: 38500000 },
      ],
    },
    {
      slug: "powai-lakefront-signature-residences-mumbai",
      title: "Powai Lakefront Sovereign Tower (Demo)",
      subtitle: "Panoramic lake-facing 3 BHK residences in Powai",
      description:
        "Demo Sample Listing — Under-construction architectural landmark in Powai overlooking the lake and Vihar green belt with concierge desk and temperature-controlled pool.",
      category: "apartment",
      construction_status: "under_construction",
      possession_date: "2028-03-31",
      city_id: mum!.id,
      location_id: locPowai!.id,
      builder_id: builder2!.id,
      agent_id: agent2!.id,
      owner_id: null,
      policy_id: luxuryPctPolicy!.id,
      price_inr: 42500000,
      bedrooms: 3,
      bathrooms: 3,
      area_sqft: 1580,
      carpet_area_sqft: 1320,
      floor_number: 18,
      total_floors: 34,
      facing: "North-West",
      furnishing: "unfurnished",
      parking_slots: 2,
      rera_id: "P518000DEMO08",
      rera_verified: true,
      rera_authority: "MahaRERA (Demo Record)",
      verification_status: "verified",
      is_featured: true,
      lat: 19.1204,
      lng: 72.9041,
      landmarks: {
        hospitals: ["Dr LH Hiranandani Hospital (0.9 km)"],
        schools: ["Hiranandani Foundation School (0.7 km)", "Bombay Scottish Powai (1.5 km)"],
        shopping: ["Galleria Shopping Arcade (0.8 km)"],
        metro: ["Saki Naka Metro (3.6 km)", "IIT Powai JVLR Station (1.2 km)"],
        transit: ["Chhatrapati Shivaji Maharaj Intl Airport (6.8 km)"],
      },
      images: [
        "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1400&q=80",
        "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=80",
      ],
      amenities: ["Temperature-Controlled Pool", "Concierge Desk", "Squash & Pickleball", "Business Lounge", "Automated Stack Parking"],
      units: [
        { code: "L-1802", tower: "Lake Tower", floor: 18, type: "3 BHK Lake View", area: 1580, price: 42500000 },
        { code: "L-2201", tower: "Lake Tower", floor: 22, type: "3 BHK Deck Suite", area: 1640, price: 44800000 },
      ],
    },
    {
      slug: "bandra-west-pali-hill-sea-view-flat-mumbai",
      title: "Pali Crest Sea-View Residence (Demo)",
      subtitle: "Boutique 3 BHK residence off Carter Road, Bandra West",
      description:
        "Demo Sample Listing — Boutique one-apartment-per-floor residence steps from Carter Road promenade featuring private lift lobby and Arabian Sea horizon views.",
      category: "luxury_villa",
      construction_status: "ready_to_move",
      possession_date: "2026-04-01",
      city_id: mum!.id,
      location_id: locBandra!.id,
      builder_id: builder2!.id,
      agent_id: agent2!.id,
      owner_id: null,
      policy_id: luxuryPctPolicy!.id,
      price_inr: 94000000,
      bedrooms: 3,
      bathrooms: 4,
      area_sqft: 2150,
      carpet_area_sqft: 1850,
      floor_number: 10,
      total_floors: 14,
      facing: "West",
      furnishing: "fully_furnished",
      parking_slots: 2,
      rera_id: "P518000DEMO09",
      rera_verified: true,
      rera_authority: "MahaRERA (Demo Record)",
      verification_status: "verified",
      is_featured: true,
      lat: 19.0641,
      lng: 72.8258,
      landmarks: {
        hospitals: ["Lilavati Hospital & Research Centre (2.1 km)"],
        schools: ["Dhirubhai Ambani International (4.6 km)", "St. Stanislaus High School (1.2 km)"],
        shopping: ["Linking Road Boutique District (1.1 km)"],
        metro: ["Bandra Metro Line 2B (1.4 km)"],
        transit: ["Bandra-Worli Sea Link Entry (2.4 km)"],
      },
      images: [
        "https://images.unsplash.com/photo-1600047509807-ba8f99d2cdde?auto=format&fit=crop&w=1400&q=80",
        "https://images.unsplash.com/photo-1600585154084-4e5fe7c39198?auto=format&fit=crop&w=1400&q=80",
      ],
      amenities: ["Private Lift Foyer", "Sea-Facing Terrace", "Valet & Concierge", "EV Charging", "Acoustic Glazing"],
      units: [
        { code: "PC-10", tower: "Boutique Residence", floor: 10, type: "3 BHK Full-Floor Suite", area: 2150, price: 94000000 },
      ],
    },
  ];

  let firstPropertyId = "";
  for (const p of seedProperties) {
    const insertedProp = await db.queryOne<{ id: string }>(
      `INSERT INTO properties (
         slug, title, subtitle, description, category, construction_status, possession_date,
         city_id, location_id, builder_id, agent_id, owner_id, booking_policy_id,
         price_inr, price_per_sqft_inr, bedrooms, bathrooms, area_sqft, carpet_area_sqft,
         floor_number, total_floors, facing, furnishing, parking_slots,
         rera_id, rera_verified, rera_authority, verification_status, availability_status,
         is_featured, approx_latitude, approx_longitude, nearby_landmarks,
         virtual_tour_url, rating, review_count, is_demo
       ) VALUES (
         $1,$2,$3,$4,$5,$6,$7,
         $8,$9,$10,$11,$12,$13,
         $14,$15,$16,$17,$18,$19,
         $20,$21,$22,$23,$24,
         $25,$26,$27,$28,'available',
         $29,$30,$31,$32,
         'https://my.matterport.com/show/?m=demo-quickestate', 4.8, 12, TRUE
       ) RETURNING id`,
      [
        p.slug,
        p.title,
        p.subtitle,
        p.description,
        p.category,
        p.construction_status,
        p.possession_date,
        p.city_id,
        p.location_id,
        p.builder_id,
        p.agent_id,
        p.owner_id,
        p.policy_id,
        p.price_inr,
        Math.round(p.price_inr / p.area_sqft),
        p.bedrooms,
        p.bathrooms,
        p.area_sqft,
        p.carpet_area_sqft,
        p.floor_number,
        p.total_floors,
        p.facing,
        p.furnishing,
        p.parking_slots,
        p.rera_id,
        p.rera_verified,
        p.rera_authority,
        p.verification_status,
        p.is_featured,
        p.lat,
        p.lng,
        JSON.stringify(p.landmarks),
      ]
    );

    const propId = insertedProp!.id;
    if (!firstPropertyId) firstPropertyId = propId;

    for (let i = 0; i < p.images.length; i++) {
      await db.query(
        `INSERT INTO property_images (property_id, url, caption, sort_order, is_primary)
         VALUES ($1, $2, $3, $4, $5)`,
        [propId, p.images[i], `${p.title} View ${i + 1}`, i, i === 0]
      );
    }

    await db.query(
      `INSERT INTO property_videos (property_id, url, thumbnail_url, title, video_type, duration_seconds)
       VALUES ($1, 'https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4', $2, 'Architectural Walkthrough (Demo)', 'walkthrough', 60)`,
      [propId, p.images[0]]
    );

    for (const am of p.amenities) {
      await db.query(
        `INSERT INTO property_amenities (property_id, name, category) VALUES ($1, $2, 'lifestyle')`,
        [propId, am]
      );
    }

    for (const u of p.units) {
      await db.query(
        `INSERT INTO property_inventory (property_id, unit_code, tower_or_block, floor_number, unit_type, area_sqft, price_inr, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'available')`,
        [propId, u.code, u.tower, u.floor, u.type, u.area, u.price]
      );
    }
  }

  // 8. Demo Leads, Reviews, Campaigns & Notifications
  await db.query(
    `INSERT INTO leads (property_id, customer_id, agent_id, builder_id, lead_name, lead_email, lead_phone, source, status, budget_inr, notes)
     VALUES
       ($1, $2, $3, $4, 'Aarav Sharma', 'aarav.sharma@demo.quickestate.in', '+919800000002', 'web_enquiry', 'interested', 20000000, 'Looking for east-facing 3 BHK on higher floor.'),
       ($1, NULL, $3, $4, 'Neha Verma', 'neha.verma@example.com', '+919811112233', 'whatsapp', 'site_visit_scheduled', 19000000, 'Requested Sunday morning site tour.')`,
    [firstPropertyId, customerUser!.id, agent1!.id, builder1!.id]
  );

  await db.query(
    `INSERT INTO reviews (property_id, user_id, rating, title, comment, is_verified_visit)
     VALUES ($1, $2, 5, 'Transparent reservation & spotless site visit', 'Demo Review — Checked unit A-1102 availability live and got instant agent follow-up.', TRUE)`,
    [firstPropertyId, customerUser!.id]
  );

  await db.query(
    `INSERT INTO promotional_campaigns (title, slug, city_id, description, discount_note, is_active, created_by)
     VALUES ('Zero Convenience Fee Launch — Bengaluru & Hyderabad', 'zero-fee-launch-2026', $1, '100% refundable reservation hold for beta launch homes.', 'Zero platform convenience fee', TRUE, $2)`,
    [blr!.id, adminUser!.id]
  );

  await db.query(
    `INSERT INTO subscriptions (organization_id, user_id, plan_code, plan_name, monthly_fee_inr, listing_quota, featured_slots, status)
     VALUES ($1, $2, 'enterprise_builder', 'Enterprise Builder Suite', 49999, 100, 10, 'active')`,
    [orgDeccan!.id, builder1User!.id]
  );

  await db.query(
    `INSERT INTO saved_properties (user_id, property_id) VALUES ($1, $2)`,
    [customerUser!.id, firstPropertyId]
  );
}

registerSeedRunner(seedDatabase);

// Allow CLI execution: `npx tsx db/seed.ts`
const isDirectCli = process.argv[1]?.replace(/\\/g, "/").endsWith("db/seed.ts");
if (isDirectCli) {
  (async () => {
    await ensureDatabaseReady();
    await seedDatabase({
      query,
      queryOne: async <T = Record<string, unknown>>(sql: string, params?: unknown[]) => {
        const res = await query<T>(sql, params);
        return res.rows[0] ?? null;
      },
    });
    console.log("QuickEstate demo seed completed.");
    process.exit(0);
  })().catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  });
}

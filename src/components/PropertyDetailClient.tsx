"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  Building2,
  Calendar,
  Car,
  CheckCircle2,
  Compass,
  Flag,
  GitCompareArrows,
  GraduationCap,
  Hospital,
  MapPin,
  MessageCircle,
  Phone,
  PlayCircle,
  ShieldAlert,
  ShoppingBag,
  TrainFront,
  UserCheck,
} from "lucide-react";
import { useApp } from "./AppProvider";
import { PropertyCard, type PropertySummary } from "./PropertyCard";
import { PropertyMapView } from "./PropertyMapView";
import { Badge, Card } from "./ui/Primitives";
import {
  formatExactINR,
  formatINR,
  PROPERTY_CATEGORY_LABELS,
  type PropertyCategory,
} from "@/types/domain";

export interface PropertyDetailData extends Record<string, unknown> {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  description: string;
  category: PropertyCategory;
  construction_status: "ready_to_move" | "under_construction";
  possession_date: string | null;
  price_inr: string | number;
  price_per_sqft_inr: number | null;
  bedrooms: number;
  bathrooms: number;
  area_sqft: number;
  carpet_area_sqft: number | null;
  floor_number: number | null;
  total_floors: number | null;
  facing: string | null;
  furnishing: string;
  parking_slots: number;
  rera_id: string | null;
  rera_verified: boolean;
  rera_authority: string | null;
  verification_status: string;
  availability_status: string;
  city_name: string;
  locality_name: string;
  display_address: string;
  approx_latitude: number;
  approx_longitude: number;
  virtual_tour_url: string | null;
  builder_name: string | null;
  builder_verified: string | null;
  agent_name: string | null;
  agent_phone: string | null;
  agent_kyc_status: string | null;
  rera_agent_id: string | null;
  is_demo: boolean;
  nearby_landmarks: {
    hospitals?: string[];
    schools?: string[];
    shopping?: string[];
    metro?: string[];
    transit?: string[];
  };
  images: Array<{ id: string; url: string; caption: string | null; is_primary: boolean }>;
  videos: Array<{ id: string; url: string; thumbnail_url: string | null; title: string | null }>;
  amenities: Array<{ name: string; category: string }>;
  inventory: Array<{
    id: string;
    unit_code: string;
    tower_or_block: string | null;
    floor_number: number | null;
    unit_type: string | null;
    area_sqft: number;
    price_inr: string | number;
    status: string;
  }>;
  reviews: Array<{
    id: string;
    rating: number;
    title: string | null;
    comment: string;
    reviewer_name: string;
    is_verified_visit: boolean;
  }>;
  quote: {
    reservationAmountInr: number;
    taxAmountInr: number;
    convenienceFeeInr: number;
    totalPayableInr: number;
    refundableAmountInr: number;
    nonRefundableAmountInr: number;
    lockDurationMinutes: number;
    termsSummary: string;
    cancellationTerms: string;
  } | null;
  similar: PropertySummary[];
}

export function PropertyDetailClient({ property }: { property: PropertyDetailData }) {
  const { user, savedIds, toggleSave, compareIds, toggleCompare } = useApp();
  const [mediaTab, setMediaTab] = useState<"photos" | "video" | "tour">("photos");
  const [activePhoto, setActivePhoto] = useState(0);
  const [selectedUnitId, setSelectedUnitId] = useState<string>(
    property.inventory.find((u) => u.status === "available")?.id || property.inventory[0]?.id || ""
  );

  // Modals / Drawers
  const [modalMode, setModalMode] = useState<null | "visit" | "contact" | "whatsapp" | "report">(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Visit form
  const [visitDate, setVisitDate] = useState(() => {
    const d = new Date(Date.now() + 86400_000 * 2);
    return d.toISOString().slice(0, 10);
  });
  const [visitPeriod, setVisitPeriod] = useState<"morning" | "afternoon" | "evening">("morning");
  const [visitSlot, setVisitSlot] = useState("10:00");
  const [visitNotes, setVisitNotes] = useState("");
  const [requestCab, setRequestCab] = useState(false);
  const [pickupAddress, setPickupAddress] = useState("");

  // Enquiry form
  const [enqName, setEnqName] = useState(user?.full_name || "");
  const [enqPhone, setEnqPhone] = useState(user?.phone || "");
  const [enqNotes, setEnqNotes] = useState("");

  // Report form
  const [reportSubject, setReportSubject] = useState("");
  const [reportDesc, setReportDesc] = useState("");

  const isSaved = savedIds.includes(property.id);
  const isCompared = compareIds.includes(property.id);

  async function submitVisit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    const res = await fetch("/api/appointments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        propertyId: property.id,
        appointmentDate: visitDate,
        timePeriod: visitPeriod,
        timeSlot: visitSlot,
        customerNotes: visitNotes,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Please sign in to schedule a site visit.");
      return;
    }

    if (requestCab && pickupAddress.trim().length >= 5) {
      await fetch("/api/transportation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          propertyId: property.id,
          appointmentId: data.appointment?.id,
          provider: "manual_dispatch",
          pickupAddress,
          preferredPickupTime: `${visitDate}T${visitSlot}:00+05:30`,
        }),
      });
    }

    setFeedback("Site visit requested! Check your Customer Dashboard for confirmation.");
    setModalMode(null);
  }

  async function submitEnquiry(e: React.FormEvent, source: "web_enquiry" | "whatsapp") {
    e.preventDefault();
    setErrorMsg(null);
    const res = await fetch("/api/enquiries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        propertyId: property.id,
        name: enqName || user?.full_name || "Interested Buyer",
        phone: enqPhone || user?.phone || "+919800000000",
        email: user?.email || "",
        source,
        notes: enqNotes,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Could not submit enquiry.");
      return;
    }
    if (source === "whatsapp" && property.agent_phone) {
      const cleanPhone = property.agent_phone.replace(/[^\d]/g, "");
      const msg = encodeURIComponent(
        `Hi, I am interested in ${property.title} on QuickEstate (${window.location.href}).`
      );
      window.open(`https://wa.me/${cleanPhone}?text=${msg}`, "_blank", "noopener,noreferrer");
    }
    setFeedback("Your enquiry has been logged and assigned to the listing advisor.");
    setModalMode(null);
  }

  async function submitReport(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const res = await fetch("/api/complaints", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        propertyId: property.id,
        category: "listing_accuracy",
        subject: reportSubject,
        description: reportDesc,
        priority: "high",
        flagReportedListing: true,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "Sign in required to report a listing.");
      return;
    }
    setFeedback(`Listing flagged for admin review (Ticket ${data.complaint?.ticket_number}).`);
    setModalMode(null);
  }

  const slotOptions =
    visitPeriod === "morning"
      ? ["09:30", "10:00", "11:30"]
      : visitPeriod === "afternoon"
      ? ["13:30", "14:30", "15:30"]
      : ["16:30", "17:30", "18:30"];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {/* Breadcrumb + Notices */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-stone-500">
        <div className="flex items-center gap-2">
          <Link href="/explore" className="hover:text-[#141413]">Explore</Link>
          <span>/</span>
          <span>{property.city_name}</span>
          <span>/</span>
          <span className="font-medium text-[#141413]">{property.locality_name}</span>
        </div>
        <button
          type="button"
          onClick={() => setModalMode("report")}
          className="inline-flex items-center gap-1 text-stone-500 hover:text-rose-600 cursor-pointer"
        >
          <Flag className="h-3.5 w-3.5" /> Report Listing
        </button>
      </div>

      {feedback && (
        <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {feedback}
        </div>
      )}

      {/* Title Header */}
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="neutral">{PROPERTY_CATEGORY_LABELS[property.category]}</Badge>
            <Badge tone="dark">
              {property.construction_status === "ready_to_move" ? "Ready to Move" : "Under Construction"}
            </Badge>
            {property.verification_status === "verified" ? (
              <Badge tone="verified">
                <CheckCircle2 className="h-3 w-3" /> Verified Listing
              </Badge>
            ) : (
              <Badge tone="amber">
                <ShieldAlert className="h-3 w-3" /> Verification {property.verification_status}
              </Badge>
            )}
            {property.rera_verified && (
              <Badge tone="blue">RERA Verified: {property.rera_id}</Badge>
            )}
            {property.is_demo && <Badge tone="neutral">Demo Sample Data</Badge>}
          </div>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#141413] sm:text-4xl">
            {property.title}
          </h1>
          <p className="mt-1.5 flex items-center gap-1.5 text-sm text-stone-600">
            <MapPin className="h-4 w-4 text-amber-600" />
            {property.display_address}
          </p>
        </div>

        <div className="text-left sm:text-right">
          <p className="text-3xl font-bold tracking-tight text-[#141413] tabular-nums">
            {formatINR(property.price_inr)}
          </p>
          {property.price_per_sqft_inr && (
            <p className="text-xs text-stone-500 tabular-nums">
              ₹{Number(property.price_per_sqft_inr).toLocaleString("en-IN")} / sq.ft
            </p>
          )}
        </div>
      </div>

      {/* Media Gallery + Video + Virtual Tour */}
      <div className="mt-6 overflow-hidden rounded-3xl border border-stone-200 bg-white">
        <div className="flex items-center justify-between border-b border-stone-200 px-4 py-2.5">
          <div className="flex gap-2">
            {(["photos", "video", "tour"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setMediaTab(tab)}
                className={`rounded-full px-3.5 py-1 text-xs font-semibold capitalize transition cursor-pointer ${
                  mediaTab === tab
                    ? "bg-[#141413] text-white"
                    : "text-stone-600 hover:bg-stone-100"
                }`}
              >
                {tab === "photos"
                  ? `Photos (${property.images.length})`
                  : tab === "video"
                  ? `Videos (${property.videos.length})`
                  : "3D Virtual Tour"}
              </button>
            ))}
          </div>
        </div>

        {mediaTab === "photos" && (
          <div className="grid gap-2 p-2 md:grid-cols-[2fr_1fr]">
            <div className="aspect-[16/10] overflow-hidden rounded-2xl bg-stone-100">
              <img
                src={property.images[activePhoto]?.url || property.images[0]?.url}
                alt={property.title}
                className="h-full w-full object-cover"
              />
            </div>
            <div className="grid grid-cols-3 gap-2 md:grid-cols-1">
              {property.images.map((img, idx) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setActivePhoto(idx)}
                  className={`overflow-hidden rounded-xl border-2 transition cursor-pointer ${
                    activePhoto === idx ? "border-blue-600" : "border-transparent"
                  }`}
                >
                  <img src={img.url} alt={img.caption || property.title} className="h-24 w-full object-cover md:h-28" />
                </button>
              ))}
            </div>
          </div>
        )}

        {mediaTab === "video" && (
          <div className="p-6">
            {property.videos.length > 0 ? (
              <div className="grid gap-4 md:grid-cols-2">
                {property.videos.map((v) => (
                  <div key={v.id} className="overflow-hidden rounded-2xl border border-stone-200 bg-black">
                    <video controls poster={v.thumbnail_url || undefined} className="aspect-video w-full">
                      <source src={v.url} type="video/mp4" />
                    </video>
                    <p className="flex items-center gap-2 bg-stone-900 px-4 py-2 text-xs text-white">
                      <PlayCircle className="h-4 w-4 text-amber-400" /> {v.title || "Walkthrough"}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-stone-500">No walkthrough videos uploaded yet.</p>
            )}
          </div>
        )}

        {mediaTab === "tour" && (
          <div className="flex flex-col items-center justify-center bg-stone-950 p-12 text-center text-white">
            <Compass className="h-10 w-10 text-blue-400" />
            <h3 className="mt-3 text-lg font-semibold">Interactive 3D Virtual Tour Support</h3>
            <p className="mt-1 max-w-md text-xs text-stone-400">
              Virtual tour endpoint registered: <code className="text-stone-200">{property.virtual_tour_url || "Matterport / 360° Walk"}</code>
            </p>
            <button
              type="button"
              onClick={() => setModalMode("visit")}
              className="mt-5 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-[#141413] cursor-pointer"
            >
              Schedule Live Guided Video / On-Site Tour
            </button>
          </div>
        )}
      </div>

      {/* Main Content + Sticky 5-Min Action Panel */}
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_380px]">
        <div className="space-y-8">
          {/* Key Specs */}
          <Card className="grid grid-cols-2 gap-4 p-6 sm:grid-cols-4">
            <SpecItem label="Bedrooms" value={property.bedrooms ? `${property.bedrooms} BHK` : "Plot / Office"} />
            <SpecItem label="Bathrooms" value={property.bathrooms ? `${property.bathrooms}` : "N/A"} />
            <SpecItem label="Super Area" value={`${Number(property.area_sqft).toLocaleString("en-IN")} sq.ft`} />
            <SpecItem label="Floor" value={property.floor_number !== null ? `${property.floor_number} of ${property.total_floors}` : "Ground / Plot"} />
            <SpecItem label="Furnishing" value={property.furnishing.replace("_", " ")} />
            <SpecItem label="Parking" value={`${property.parking_slots} Covered`} />
            <SpecItem label="Facing" value={property.facing || "East"} />
            <SpecItem label="Possession" value={property.possession_date ? String(property.possession_date).slice(0, 10) : "Immediate"} />
          </Card>

          {/* Description */}
          <Card className="p-6">
            <h2 className="text-xl font-bold text-[#141413]">About This Property</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-stone-700">
              {property.description}
            </p>
            {property.rera_id && (
              <div className="mt-4 rounded-xl border border-stone-200 bg-stone-50 p-3.5 text-xs text-stone-700">
                <strong>RERA Registration:</strong> {property.rera_id} ({property.rera_authority || "State RERA"}) —{" "}
                <span className={property.rera_verified ? "font-semibold text-emerald-700" : "font-semibold text-amber-700"}>
                  {property.rera_verified ? "Verified in Registry" : "Pending Admin Verification"}
                </span>
              </div>
            )}
          </Card>

          {/* Unit Inventory Selector */}
          <Card className="p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-[#141413]">Live Unit Inventory</h2>
              <span className="text-xs text-stone-500">Select a unit to lock in 5 minutes</span>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {property.inventory.map((unit) => {
                const isAvail = unit.status === "available";
                const isSelected = selectedUnitId === unit.id;
                return (
                  <button
                    key={unit.id}
                    type="button"
                    disabled={!isAvail}
                    onClick={() => setSelectedUnitId(unit.id)}
                    className={`rounded-2xl border p-4 text-left transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-55 ${
                      isSelected
                        ? "border-blue-600 bg-blue-50/50 ring-2 ring-blue-600/20"
                        : "border-stone-200 hover:border-stone-300"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#141413]">
                        {unit.unit_code} {unit.tower_or_block ? `• ${unit.tower_or_block}` : ""}
                      </span>
                      <Badge tone={isAvail ? "verified" : "amber"}>{unit.status}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-stone-500">
                      {unit.unit_type} • {unit.area_sqft} sq.ft • Floor {unit.floor_number ?? 0}
                    </p>
                    <p className="mt-2 text-base font-bold text-[#141413] tabular-nums">
                      {formatINR(unit.price_inr)}
                    </p>
                  </button>
                );
              })}
            </div>
          </Card>

          {/* Amenities */}
          <Card className="p-6">
            <h2 className="text-xl font-bold text-[#141413]">Amenities &amp; Highlights</h2>
            <div className="mt-4 flex flex-wrap gap-2">
              {property.amenities.map((a) => (
                <span
                  key={a.name}
                  className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-[#FAF9F6] px-3.5 py-1.5 text-xs font-medium text-stone-800"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> {a.name}
                </span>
              ))}
            </div>
          </Card>

          {/* Nearby Hospitals, Schools, Metro, Shopping, Transport */}
          <Card className="p-6">
            <h2 className="text-xl font-bold text-[#141413]">Nearby Facilities &amp; Connectivity</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <LandmarkGroup icon={Hospital} title="Hospitals" items={property.nearby_landmarks?.hospitals} />
              <LandmarkGroup icon={GraduationCap} title="Schools & Campuses" items={property.nearby_landmarks?.schools} />
              <LandmarkGroup icon={TrainFront} title="Metro Stations" items={property.nearby_landmarks?.metro} />
              <LandmarkGroup icon={ShoppingBag} title="Shopping & Retail" items={property.nearby_landmarks?.shopping} />
              <LandmarkGroup icon={Car} title="Transit Connectivity" items={property.nearby_landmarks?.transit} />
            </div>
          </Card>

          {/* Map */}
          <div>
            <h2 className="mb-3 text-xl font-bold text-[#141413]">Location Map</h2>
            <PropertyMapView
              properties={[
                {
                  id: property.id,
                  slug: property.slug,
                  title: property.title,
                  category: property.category,
                  construction_status: property.construction_status,
                  price_inr: property.price_inr,
                  bedrooms: property.bedrooms,
                  bathrooms: property.bathrooms,
                  area_sqft: property.area_sqft,
                  city_name: property.city_name,
                  locality_name: property.locality_name,
                  verification_status: property.verification_status,
                  availability_status: property.availability_status,
                  approx_latitude: property.approx_latitude,
                  approx_longitude: property.approx_longitude,
                },
              ]}
              activePropertyId={property.id}
            />
          </div>

          {/* Reviews */}
          <Card className="p-6">
            <h2 className="text-xl font-bold text-[#141413]">Customer Reviews</h2>
            {property.reviews.length === 0 ? (
              <p className="mt-2 text-sm text-stone-500">No reviews yet for this listing.</p>
            ) : (
              <div className="mt-4 space-y-4">
                {property.reviews.map((r) => (
                  <div key={r.id} className="rounded-xl border border-stone-100 bg-stone-50 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-[#141413]">{r.reviewer_name}</span>
                      <span className="text-xs font-semibold text-amber-600">{r.rating} / 5 ★</span>
                    </div>
                    {r.title && <p className="mt-1 text-sm font-medium">{r.title}</p>}
                    <p className="mt-1 text-xs text-stone-600">{r.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Sticky Reservation & Action Sidebar */}
        <aside className="space-y-5 lg:sticky lg:top-24 lg:h-fit">
          <Card className="p-6 shadow-[0_12px_40px_rgba(20,20,19,0.08)]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-blue-600">
                5-Minute Reservation
              </span>
              <Badge tone="verified">{property.availability_status}</Badge>
            </div>

            {property.quote && (
              <div className="mt-4 rounded-2xl bg-[#FAF9F6] p-4">
                <div className="flex justify-between text-xs text-stone-600">
                  <span>Reservation Amount</span>
                  <span className="font-semibold text-[#141413] tabular-nums">
                    {formatExactINR(property.quote.reservationAmountInr)}
                  </span>
                </div>
                <div className="mt-1.5 flex justify-between text-xs text-stone-600">
                  <span>Refundable Component</span>
                  <span className="font-semibold text-emerald-700 tabular-nums">
                    {formatExactINR(property.quote.refundableAmountInr)}
                  </span>
                </div>
                <div className="mt-1.5 flex justify-between text-xs text-stone-600">
                  <span>Hold Validity</span>
                  <span className="font-semibold text-[#141413]">
                    {Math.round(property.quote.lockDurationMinutes / 60)} hours
                  </span>
                </div>
              </div>
            )}

            {/* 6 Primary Buttons */}
            <div className="mt-5 space-y-2.5">
              <Link
                href={`/book/${property.id}${selectedUnitId ? `?unit=${selectedUnitId}` : ""}`}
                className="flex w-full items-center justify-center rounded-xl bg-[#141413] px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-blue-600"
              >
                Book Property in 5 Minutes
              </Link>

              <button
                type="button"
                onClick={() => setModalMode("visit")}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm font-semibold text-[#141413] transition hover:bg-stone-50 cursor-pointer"
              >
                <Calendar className="h-4 w-4 text-blue-600" /> Schedule a Visit
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalMode("contact")}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-xs font-semibold text-[#141413] hover:bg-stone-50 cursor-pointer"
                >
                  <Phone className="h-3.5 w-3.5" /> Contact Agent
                </button>
                <button
                  type="button"
                  onClick={() => setModalMode("whatsapp")}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                >
                  <MessageCircle className="h-3.5 w-3.5" /> WhatsApp Enquiry
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => toggleSave(property.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition cursor-pointer ${
                    isSaved
                      ? "border-amber-300 bg-amber-50 text-amber-800"
                      : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
                  }`}
                >
                  <Bookmark className="h-3.5 w-3.5" fill={isSaved ? "currentColor" : "none"} />
                  {isSaved ? "Saved" : "Save Property"}
                </button>
                <button
                  type="button"
                  onClick={() => toggleCompare(property.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition cursor-pointer ${
                    isCompared
                      ? "border-blue-300 bg-blue-50 text-blue-700"
                      : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
                  }`}
                >
                  <GitCompareArrows className="h-3.5 w-3.5" />
                  {isCompared ? "In Compare" : "Compare Property"}
                </button>
              </div>
            </div>
          </Card>

          {/* Builder & Agent Trust Card */}
          <Card className="p-5">
            {property.builder_name && (
              <div className="flex items-center gap-3 border-b border-stone-100 pb-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-stone-900 text-amber-400">
                  <Building2 className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs text-stone-500">Developer</p>
                  <p className="text-sm font-semibold text-[#141413]">{property.builder_name}</p>
                </div>
              </div>
            )}
            {property.agent_name && (
              <div className="mt-4 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                  <UserCheck className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs text-stone-500">Assigned Advisor</p>
                  <p className="text-sm font-semibold text-[#141413]">{property.agent_name}</p>
                  <p className="text-[11px] text-stone-500">
                    KYC: {property.agent_kyc_status || "pending"} • {property.rera_agent_id || "RERA Pending"}
                  </p>
                </div>
              </div>
            )}
          </Card>
        </aside>
      </div>

      {/* Similar Properties */}
      {property.similar.length > 0 && (
        <section className="mt-14 border-t border-stone-200 pt-10">
          <h2 className="text-2xl font-bold text-[#141413]">Similar Properties Nearby</h2>
          <div className="mt-6 grid gap-6 md:grid-cols-3">
            {property.similar.map((s) => (
              <PropertyCard key={s.id} property={s} />
            ))}
          </div>
        </section>
      )}

      {/* Action Modals */}
      {modalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#141413]">
                {modalMode === "visit"
                  ? "Schedule Site Visit"
                  : modalMode === "contact"
                  ? "Contact Assigned Agent"
                  : modalMode === "whatsapp"
                  ? "WhatsApp Property Enquiry"
                  : "Report Listing"}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setModalMode(null);
                  setErrorMsg(null);
                }}
                className="rounded-full px-2.5 py-1 text-xs font-semibold text-stone-500 hover:bg-stone-100 cursor-pointer"
              >
                Close
              </button>
            </div>

            {errorMsg && (
              <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {errorMsg}
              </p>
            )}

            {modalMode === "visit" && (
              <form onSubmit={submitVisit} className="mt-4 space-y-3">
                <div>
                  <label className="text-xs font-semibold text-stone-600">Preferred Date</label>
                  <input
                    type="date"
                    required
                    value={visitDate}
                    onChange={(e) => setVisitDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-stone-600">Period</label>
                    <select
                      value={visitPeriod}
                      onChange={(e) => {
                        const p = e.target.value as "morning" | "afternoon" | "evening";
                        setVisitPeriod(p);
                        setVisitSlot(p === "morning" ? "10:00" : p === "afternoon" ? "14:30" : "17:30");
                      }}
                      className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                    >
                      <option value="morning">Morning</option>
                      <option value="afternoon">Afternoon</option>
                      <option value="evening">Evening</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-stone-600">Time Slot</label>
                    <select
                      value={visitSlot}
                      onChange={(e) => setVisitSlot(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                    >
                      {slotOptions.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="text-xs font-semibold text-stone-600">Notes (Optional)</label>
                  <textarea
                    rows={2}
                    value={visitNotes}
                    onChange={(e) => setVisitNotes(e.target.value)}
                    placeholder="Specific units or floor plans to inspect..."
                    className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs font-medium text-stone-700">
                  <input
                    type="checkbox"
                    checked={requestCab}
                    onChange={(e) => setRequestCab(e.target.checked)}
                  />
                  Request site-visit transportation pickup
                </label>
                {requestCab && (
                  <input
                    type="text"
                    required
                    value={pickupAddress}
                    onChange={(e) => setPickupAddress(e.target.value)}
                    placeholder="Enter pickup landmark / address"
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                  />
                )}
                <button
                  type="submit"
                  className="w-full rounded-xl bg-[#141413] py-3 text-sm font-semibold text-white cursor-pointer"
                >
                  Confirm Site Visit Request
                </button>
              </form>
            )}

            {(modalMode === "contact" || modalMode === "whatsapp") && (
              <form
                onSubmit={(e) =>
                  submitEnquiry(e, modalMode === "whatsapp" ? "whatsapp" : "web_enquiry")
                }
                className="mt-4 space-y-3"
              >
                <input
                  type="text"
                  required
                  value={enqName}
                  onChange={(e) => setEnqName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-sm"
                />
                <input
                  type="tel"
                  required
                  value={enqPhone}
                  onChange={(e) => setEnqPhone(e.target.value)}
                  placeholder="Mobile number (+91...)"
                  className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-sm"
                />
                <textarea
                  rows={3}
                  value={enqNotes}
                  onChange={(e) => setEnqNotes(e.target.value)}
                  placeholder="Questions on floor plan, possession, or pricing..."
                  className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-sm"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-[#141413] py-3 text-sm font-semibold text-white cursor-pointer"
                >
                  {modalMode === "whatsapp" ? "Continue to WhatsApp & Log Lead" : "Send Enquiry"}
                </button>
              </form>
            )}

            {modalMode === "report" && (
              <form onSubmit={submitReport} className="mt-4 space-y-3">
                <input
                  type="text"
                  required
                  value={reportSubject}
                  onChange={(e) => setReportSubject(e.target.value)}
                  placeholder="Issue summary (e.g. Incorrect price or unit status)"
                  className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-sm"
                />
                <textarea
                  rows={3}
                  required
                  value={reportDesc}
                  onChange={(e) => setReportDesc(e.target.value)}
                  placeholder="Describe the discrepancy..."
                  className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-sm"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-rose-600 py-3 text-sm font-semibold text-white cursor-pointer"
                >
                  Submit Report for Admin Review
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function SpecItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">{label}</p>
      <p className="mt-0.5 text-sm font-semibold capitalize text-[#141413]">{value}</p>
    </div>
  );
}

function LandmarkGroup({
  icon: Icon,
  title,
  items,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  items?: string[];
}) {
  return (
    <div className="rounded-xl border border-stone-100 bg-[#FAF9F6] p-4">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-stone-600">
        <Icon className="h-4 w-4 text-blue-600" /> {title}
      </p>
      {items && items.length > 0 ? (
        <ul className="mt-2 space-y-1 text-xs text-stone-700">
          {items.map((item) => (
            <li key={item}>• {item}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-stone-400">Information pending</p>
      )}
    </div>
  );
}

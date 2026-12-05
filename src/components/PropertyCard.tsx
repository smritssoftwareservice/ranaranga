"use client";

import Link from "next/link";
import {
  BedDouble,
  Bath,
  Bookmark,
  CheckCircle2,
  GitCompareArrows,
  MapPin,
  Maximize2,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { useApp } from "./AppProvider";
import { Badge, cn } from "./ui/Primitives";
import {
  formatINR,
  PROPERTY_CATEGORY_LABELS,
  type PropertyCategory,
} from "@/types/domain";

export interface PropertySummary {
  id: string;
  slug: string;
  title: string;
  subtitle?: string | null;
  category: PropertyCategory;
  construction_status: "ready_to_move" | "under_construction";
  price_inr: number | string;
  price_per_sqft_inr?: number | null;
  bedrooms: number;
  bathrooms: number;
  area_sqft: number;
  city_name: string;
  locality_name: string;
  builder_name?: string | null;
  rera_id?: string | null;
  rera_verified?: boolean;
  verification_status: string;
  availability_status: string;
  is_featured?: boolean;
  is_demo?: boolean;
  primary_image?: string | null;
  available_units?: number;
  default_booking_amount_inr?: number | string;
  approx_latitude?: number;
  approx_longitude?: number;
}

export function PropertyCard({
  property,
  layout = "grid",
}: {
  property: PropertySummary;
  layout?: "grid" | "list";
}) {
  const { savedIds, toggleSave, compareIds, toggleCompare } = useApp();
  const isSaved = savedIds.includes(property.id);
  const isCompared = compareIds.includes(property.id);

  const imgSrc =
    property.primary_image ||
    "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80";

  return (
    <article
      className={cn(
        "group overflow-hidden rounded-2xl border border-stone-200/80 bg-white shadow-[0_2px_16px_rgba(20,20,19,0.04)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_12px_32px_rgba(20,20,19,0.08)]",
        layout === "list" && "grid sm:grid-cols-[300px_1fr]"
      )}
    >
      <div className={cn("relative overflow-hidden bg-stone-100", layout === "grid" ? "aspect-[16/10]" : "min-h-[220px]")}>
        <Link href={`/properties/${property.slug}`} className="block h-full w-full">
          <img
            src={imgSrc}
            alt={property.title}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
          />
        </Link>

        {/* Top badges */}
        <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-1.5">
          {property.verification_status === "verified" ? (
            <Badge tone="verified" className="backdrop-blur-md">
              <CheckCircle2 className="h-3 w-3" /> Verified
            </Badge>
          ) : (
            <Badge tone="amber" className="backdrop-blur-md">
              <ShieldAlert className="h-3 w-3" /> Verification Pending
            </Badge>
          )}
          <Badge tone="dark" className="bg-black/70 text-white backdrop-blur-md">
            {property.construction_status === "ready_to_move" ? "Ready to Move" : "Under Construction"}
          </Badge>
          {property.is_demo && (
            <Badge tone="neutral" className="bg-white/90 text-stone-700 backdrop-blur-md">
              Demo Sample
            </Badge>
          )}
        </div>

        {/* Top right actions */}
        <div className="absolute right-3 top-3 flex gap-1.5">
          <button
            type="button"
            onClick={() => toggleSave(property.id)}
            aria-label="Save property"
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-md transition cursor-pointer",
              isSaved
                ? "border-amber-400 bg-amber-500 text-white"
                : "border-white/40 bg-black/45 text-white hover:bg-black/65"
            )}
          >
            <Bookmark className="h-4 w-4" fill={isSaved ? "currentColor" : "none"} />
          </button>
          <button
            type="button"
            onClick={() => toggleCompare(property.id)}
            aria-label="Compare property"
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-md transition cursor-pointer",
              isCompared
                ? "border-blue-400 bg-blue-600 text-white"
                : "border-white/40 bg-black/45 text-white hover:bg-black/65"
            )}
          >
            <GitCompareArrows className="h-4 w-4" />
          </button>
        </div>

        {property.is_featured && (
          <div className="pointer-events-none absolute bottom-3 left-3">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[#141413] shadow-sm">
              <Sparkles className="h-3 w-3 text-amber-500" /> Featured
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-col justify-between p-5">
        <div>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                {PROPERTY_CATEGORY_LABELS[property.category]}
              </p>
              <Link
                href={`/properties/${property.slug}`}
                className="mt-0.5 block text-lg font-semibold leading-snug text-[#141413] hover:text-blue-600"
              >
                {property.title}
              </Link>
            </div>
          </div>

          <p className="mt-1 flex items-center gap-1 text-sm text-stone-500">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-stone-400" />
            {property.locality_name}, {property.city_name}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-3 text-xs font-medium text-stone-600">
            {property.bedrooms > 0 && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-stone-100 px-2.5 py-1">
                <BedDouble className="h-3.5 w-3.5" /> {property.bedrooms} Beds
              </span>
            )}
            {property.bathrooms > 0 && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-stone-100 px-2.5 py-1">
                <Bath className="h-3.5 w-3.5" /> {property.bathrooms} Baths
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-lg bg-stone-100 px-2.5 py-1">
              <Maximize2 className="h-3.5 w-3.5" /> {Number(property.area_sqft).toLocaleString("en-IN")} sq.ft
            </span>
            {property.rera_verified && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-emerald-700">
                RERA Verified
              </span>
            )}
          </div>
        </div>

        <div className="mt-5 flex items-end justify-between border-t border-stone-100 pt-4">
          <div>
            <p className="text-xl font-bold tracking-tight text-[#141413] tabular-nums">
              {formatINR(property.price_inr)}
            </p>
            <p className="text-xs text-stone-500">
              Lock from {formatINR(property.default_booking_amount_inr || 25000)}
              {typeof property.available_units === "number"
                ? ` • ${property.available_units} units open`
                : ""}
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              href={`/properties/${property.slug}`}
              className="rounded-xl border border-stone-200 px-3.5 py-2 text-xs font-semibold text-[#141413] transition hover:bg-stone-100"
            >
              Details
            </Link>
            <Link
              href={`/book/${property.id}`}
              className="rounded-xl bg-[#141413] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-600"
            >
              Book in 5m
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}

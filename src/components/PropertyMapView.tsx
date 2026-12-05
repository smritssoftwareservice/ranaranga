"use client";

import Link from "next/link";
import { MapPin, Navigation } from "lucide-react";
import type { PropertySummary } from "./PropertyCard";
import { formatINR } from "@/types/domain";

export function PropertyMapView({
  properties,
  activePropertyId,
  onSelectProperty,
}: {
  properties: PropertySummary[];
  activePropertyId?: string | null;
  onSelectProperty?: (id: string) => void;
}) {
  const googleKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const withCoords = properties.filter(
    (p) => typeof p.approx_latitude === "number" && typeof p.approx_longitude === "number"
  );

  // Normalize coordinates onto a clean responsive spatial canvas when Google Maps key is not yet configured
  const lats = withCoords.map((p) => Number(p.approx_latitude));
  const lngs = withCoords.map((p) => Number(p.approx_longitude));
  const minLat = lats.length ? Math.min(...lats) : 12.9;
  const maxLat = lats.length ? Math.max(...lats) : 19.2;
  const minLng = lngs.length ? Math.min(...lngs) : 72.8;
  const maxLng = lngs.length ? Math.max(...lngs) : 78.5;

  const selected =
    withCoords.find((p) => p.id === activePropertyId) ?? withCoords[0] ?? null;

  return (
    <div className="relative flex h-[540px] flex-col overflow-hidden rounded-2xl border border-stone-200 bg-stone-900 text-white shadow-sm">
      <div className="flex items-center justify-between border-b border-stone-800 bg-[#141413] px-4 py-3 text-xs">
        <div className="flex items-center gap-2">
          <Navigation className="h-4 w-4 text-blue-400" />
          <span className="font-semibold">
            {googleKey
              ? "Google Maps Platform Active"
              : "Interactive Coordinate Map (Google Maps Key Not Yet Active)"}
          </span>
        </div>
        <span className="text-stone-400">Approximate locality pins — privacy protected</span>
      </div>

      {googleKey && selected ? (
        <iframe
          title="QuickEstate Property Map"
          className="h-full w-full border-0"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          src={`https://www.google.com/maps/embed/v1/place?key=${googleKey}&q=${selected.approx_latitude},${selected.approx_longitude}&zoom=13`}
        />
      ) : (
        <div className="relative flex-1 overflow-hidden bg-[radial-gradient(circle_at_25%_25%,#1e293b_0%,#0f172a_55%,#090d16_100%)] p-6">
          {/* Subtle architectural grid */}
          <div
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                "linear-gradient(to right, #475569 1px, transparent 1px), linear-gradient(to bottom, #475569 1px, transparent 1px)",
              backgroundSize: "40px 40px",
            }}
          />

          {withCoords.map((p) => {
            const xPct =
              maxLng === minLng
                ? 50
                : 12 + ((Number(p.approx_longitude) - minLng) / (maxLng - minLng)) * 76;
            const yPct =
              maxLat === minLat
                ? 50
                : 82 - ((Number(p.approx_latitude) - minLat) / (maxLat - minLat)) * 64;
            const isActive = selected?.id === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectProperty?.(p.id)}
                style={{ left: `${xPct}%`, top: `${yPct}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full px-3 py-1.5 text-xs font-semibold shadow-lg transition cursor-pointer ${
                  isActive
                    ? "z-20 scale-110 bg-blue-600 text-white ring-4 ring-blue-500/30"
                    : "z-10 bg-white text-[#141413] hover:bg-amber-400"
                }`}
              >
                {formatINR(p.price_inr)}
              </button>
            );
          })}

          {selected && (
            <div className="absolute bottom-4 left-4 right-4 z-30 rounded-2xl border border-stone-700/80 bg-[#141413]/95 p-4 backdrop-blur-md">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-amber-400">
                    <MapPin className="mr-1 inline h-3.5 w-3.5" />
                    {selected.locality_name}, {selected.city_name} (Approx. {Number(selected.approx_latitude).toFixed(3)}, {Number(selected.approx_longitude).toFixed(3)})
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-white">{selected.title}</p>
                </div>
                <Link
                  href={`/properties/${selected.slug}`}
                  className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#141413] hover:bg-stone-200"
                >
                  Open Listing →
                </Link>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

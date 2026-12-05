"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Trash2 } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Badge, Card } from "@/components/ui/Primitives";
import { formatINR, PROPERTY_CATEGORY_LABELS, type PropertyCategory } from "@/types/domain";

interface CompareProperty {
  id: string;
  slug: string;
  title: string;
  category: PropertyCategory;
  construction_status: string;
  possession_date: string | null;
  price_inr: string | number;
  price_per_sqft_inr: number | null;
  bedrooms: number;
  bathrooms: number;
  area_sqft: number;
  carpet_area_sqft: number | null;
  furnishing: string;
  parking_slots: number;
  rera_id: string | null;
  rera_verified: boolean;
  verification_status: string;
  city_name: string;
  locality_name: string;
  builder_name: string | null;
  primary_image: string | null;
  amenities: string[];
}

export default function ComparePage() {
  const { compareIds, toggleCompare, clearCompare } = useApp();
  const [items, setItems] = useState<CompareProperty[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (compareIds.length === 0) {
      setItems([]);
      return;
    }
    setLoading(true);
    fetch(`/api/properties/compare?ids=${compareIds.join(",")}`)
      .then((r) => r.json())
      .then((d) => setItems(d.properties || []))
      .finally(() => setLoading(false));
  }, [compareIds]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-[#141413]">Compare Properties</h1>
          <p className="mt-1 text-sm text-stone-500">
            Evaluate pricing, RERA compliance, carpet area, and amenities side-by-side (up to 4 listings).
          </p>
        </div>
        {items.length > 0 && (
          <button
            type="button"
            onClick={clearCompare}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" /> Clear Comparison
          </button>
        )}
      </div>

      {loading ? (
        <p className="mt-10 text-sm text-stone-500">Loading comparison matrix...</p>
      ) : items.length === 0 ? (
        <Card className="mt-8 p-12 text-center">
          <p className="text-lg font-semibold text-[#141413]">No properties selected for comparison</p>
          <p className="mt-1 text-sm text-stone-500">
            Click the Compare icon on any property card to add up to 4 homes here.
          </p>
          <Link
            href="/explore"
            className="mt-5 inline-block rounded-xl bg-[#141413] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Browse Properties
          </Link>
        </Card>
      ) : (
        <div className="mt-8 overflow-x-auto rounded-2xl border border-stone-200 bg-white">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50">
                <th className="w-48 p-4 text-xs font-semibold uppercase tracking-wider text-stone-500">
                  Metric
                </th>
                {items.map((p) => (
                  <th key={p.id} className="p-4 align-top">
                    {p.primary_image && (
                      <img
                        src={p.primary_image}
                        alt={p.title}
                        className="mb-3 h-32 w-full rounded-xl object-cover"
                      />
                    )}
                    <Link href={`/properties/${p.slug}`} className="font-semibold text-[#141413] hover:text-blue-600">
                      {p.title}
                    </Link>
                    <p className="text-xs font-normal text-stone-500">
                      {p.locality_name}, {p.city_name}
                    </p>
                    <button
                      type="button"
                      onClick={() => toggleCompare(p.id)}
                      className="mt-2 text-xs font-medium text-rose-600 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              <tr>
                <td className="p-4 font-semibold text-stone-600">Price</td>
                {items.map((p) => (
                  <td key={p.id} className="p-4 font-bold text-[#141413] tabular-nums">
                    {formatINR(p.price_inr)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-semibold text-stone-600">Price / Sq.ft</td>
                {items.map((p) => (
                  <td key={p.id} className="p-4 tabular-nums">
                    {p.price_per_sqft_inr ? `₹${Number(p.price_per_sqft_inr).toLocaleString("en-IN")}` : "—"}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-semibold text-stone-600">Category</td>
                {items.map((p) => (
                  <td key={p.id} className="p-4">{PROPERTY_CATEGORY_LABELS[p.category]}</td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-semibold text-stone-600">Configuration</td>
                {items.map((p) => (
                  <td key={p.id} className="p-4">
                    {p.bedrooms ? `${p.bedrooms} BHK • ${p.bathrooms} Bath` : "Plot / Commercial"}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-semibold text-stone-600">Area (Super / Carpet)</td>
                {items.map((p) => (
                  <td key={p.id} className="p-4">
                    {p.area_sqft} sq.ft {p.carpet_area_sqft ? `(${p.carpet_area_sqft} carpet)` : ""}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-semibold text-stone-600">Possession</td>
                {items.map((p) => (
                  <td key={p.id} className="p-4 capitalize">
                    {p.construction_status.replace("_", " ")}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-semibold text-stone-600">RERA &amp; Verification</td>
                {items.map((p) => (
                  <td key={p.id} className="p-4">
                    <Badge tone={p.rera_verified ? "verified" : "amber"}>
                      {p.rera_verified ? `RERA Verified (${p.rera_id})` : p.verification_status}
                    </Badge>
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-semibold text-stone-600">Action</td>
                {items.map((p) => (
                  <td key={p.id} className="p-4">
                    <Link
                      href={`/book/${p.id}`}
                      className="inline-block rounded-xl bg-[#141413] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-600"
                    >
                      Book in 5m
                    </Link>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

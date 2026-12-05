"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Filter,
  LayoutGrid,
  List,
  Map as MapIcon,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import { PropertyCard, type PropertySummary } from "./PropertyCard";
import { PropertyMapView } from "./PropertyMapView";
import { cn } from "./ui/Primitives";

interface CityItem {
  id: string;
  name: string;
  slug: string;
}

interface LocalityItem {
  id: string;
  city_slug: string;
  name: string;
  slug: string;
}

interface BuilderOption {
  id: string;
  company_name: string;
}

export function ExploreClient({
  cities,
  localities,
  builders,
  initialProperties,
}: {
  cities: CityItem[];
  localities: LocalityItem[];
  builders: BuilderOption[];
  initialProperties: PropertySummary[];
}) {
  const router = useRouter();
  const sp = useSearchParams();

  const [view, setView] = useState<"grid" | "list" | "split">("grid");
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);
  const [activeMapPropId, setActiveMapPropId] = useState<string | null>(
    initialProperties[0]?.id ?? null
  );

  const [city, setCity] = useState(sp.get("city") || "");
  const [locality, setLocality] = useState(sp.get("locality") || "");
  const [category, setCategory] = useState(sp.get("category") || "");
  const [minPrice, setMinPrice] = useState(sp.get("minPrice") || "");
  const [maxPrice, setMaxPrice] = useState(sp.get("maxPrice") || "");
  const [bedrooms, setBedrooms] = useState(sp.get("bedrooms") || "");
  const [bathrooms, setBathrooms] = useState(sp.get("bathrooms") || "");
  const [minSqft, setMinSqft] = useState(sp.get("minSqft") || "");
  const [maxSqft, setMaxSqft] = useState(sp.get("maxSqft") || "");
  const [furnishing, setFurnishing] = useState(sp.get("furnishing") || "");
  const [constructionStatus, setConstructionStatus] = useState(
    sp.get("constructionStatus") || ""
  );
  const [possessionBefore, setPossessionBefore] = useState(sp.get("possessionBefore") || "");
  const [builderId, setBuilderId] = useState(sp.get("builderId") || "");
  const [minParking, setMinParking] = useState(sp.get("minParking") || "");
  const [verifiedOnly, setVerifiedOnly] = useState(sp.get("verifiedOnly") === "true");
  const [reraOnly, setReraOnly] = useState(sp.get("reraOnly") === "true");
  const [selectedAmenity, setSelectedAmenity] = useState(sp.get("amenities") || "");
  const [q, setQ] = useState(sp.get("q") || "");
  const [sort, setSort] = useState(sp.get("sort") || "recommended");

  const [properties, setProperties] = useState<PropertySummary[]>(initialProperties);
  const [loading, setLoading] = useState(false);

  const filteredLocalities = city
    ? localities.filter((l) => l.city_slug === city)
    : localities;

  const fetchFiltered = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (city) qs.set("city", city);
      if (locality) qs.set("locality", locality);
      if (category) qs.set("category", category);
      if (minPrice) qs.set("minPrice", minPrice);
      if (maxPrice) qs.set("maxPrice", maxPrice);
      if (bedrooms) qs.set("bedrooms", bedrooms);
      if (bathrooms) qs.set("bathrooms", bathrooms);
      if (minSqft) qs.set("minSqft", minSqft);
      if (maxSqft) qs.set("maxSqft", maxSqft);
      if (furnishing) qs.set("furnishing", furnishing);
      if (constructionStatus) qs.set("constructionStatus", constructionStatus);
      if (possessionBefore) qs.set("possessionBefore", possessionBefore);
      if (builderId) qs.set("builderId", builderId);
      if (minParking) qs.set("minParking", minParking);
      if (verifiedOnly) qs.set("verifiedOnly", "true");
      if (reraOnly) qs.set("reraOnly", "true");
      if (selectedAmenity) qs.set("amenities", selectedAmenity);
      if (q.trim()) qs.set("q", q.trim());
      if (sort && sort !== "recommended") qs.set("sort", sort);

      const res = await fetch(`/api/properties?${qs.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { properties: PropertySummary[] };
        setProperties(data.properties);
        if (data.properties[0]) setActiveMapPropId(data.properties[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [
    city,
    locality,
    category,
    minPrice,
    maxPrice,
    bedrooms,
    bathrooms,
    minSqft,
    maxSqft,
    furnishing,
    constructionStatus,
    possessionBefore,
    builderId,
    minParking,
    verifiedOnly,
    reraOnly,
    selectedAmenity,
    q,
    sort,
  ]);

  useEffect(() => {
    fetchFiltered();
  }, [fetchFiltered]);

  function resetFilters() {
    setCity("");
    setLocality("");
    setCategory("");
    setMinPrice("");
    setMaxPrice("");
    setBedrooms("");
    setBathrooms("");
    setMinSqft("");
    setMaxSqft("");
    setFurnishing("");
    setConstructionStatus("");
    setPossessionBefore("");
    setBuilderId("");
    setMinParking("");
    setVerifiedOnly(false);
    setReraOnly(false);
    setSelectedAmenity("");
    setQ("");
    setSort("recommended");
    router.replace("/explore");
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#141413] sm:text-3xl">
            Discover Verified Properties
          </h1>
          <p className="mt-1 text-sm text-stone-500">
            {loading ? "Updating results..." : `${properties.length} properties matching your criteria`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowFiltersMobile((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold lg:hidden cursor-pointer"
          >
            <SlidersHorizontal className="h-4 w-4" /> Filters
          </button>

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            aria-label="Sort properties"
            className="rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#141413]"
          >
            <option value="recommended">Sort: Recommended</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="recent">Recently Added</option>
            <option value="ready_to_move">Ready to Move First</option>
          </select>

          <div className="flex rounded-xl border border-stone-200 bg-white p-1">
            {[
              { id: "grid" as const, icon: LayoutGrid, label: "Grid" },
              { id: "list" as const, icon: List, label: "List" },
              { id: "split" as const, icon: MapIcon, label: "Map Split" },
            ].map((v) => {
              const Icon = v.icon;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setView(v.id)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition cursor-pointer",
                    view === v.id ? "bg-[#141413] text-white" : "text-stone-600 hover:bg-stone-100"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{v.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[290px_1fr]">
        {/* Advanced Filter Sidebar */}
        <aside
          className={cn(
            "h-fit space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs",
            showFiltersMobile ? "block" : "hidden lg:block"
          )}
        >
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-sm font-semibold text-[#141413]">
              <Filter className="h-4 w-4 text-blue-600" /> Advanced Filters
            </span>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-xs font-medium text-stone-500 hover:text-[#141413] cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" /> Reset
            </button>
          </div>

          <div>
            <label className="text-xs font-semibold text-stone-600">Search Keyword</label>
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Project, locality, builder..."
              className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-3">
            <div>
              <label className="text-xs font-semibold text-stone-600">City</label>
              <select
                value={city}
                onChange={(e) => {
                  setCity(e.target.value);
                  setLocality("");
                }}
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              >
                <option value="">All Cities</option>
                {cities.map((c) => (
                  <option key={c.id} value={c.slug}>{c.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-stone-600">Locality</label>
              <select
                value={locality}
                onChange={(e) => setLocality(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              >
                <option value="">All Localities</option>
                {filteredLocalities.map((l) => (
                  <option key={l.id} value={l.slug}>{l.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-stone-600">Property Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              >
                <option value="">All Categories</option>
                <option value="apartment">Residential Apartment</option>
                <option value="flat">Flat</option>
                <option value="luxury_villa">Luxury Villa</option>
                <option value="independent_house">Independent House</option>
                <option value="plot">Residential Plot / Site</option>
                <option value="commercial">Commercial Property</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs font-semibold text-stone-600">Min Price (₹)</label>
                <input
                  type="number"
                  value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value)}
                  placeholder="5000000"
                  className="mt-1 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-stone-600">Max Price (₹)</label>
                <input
                  type="number"
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  placeholder="50000000"
                  className="mt-1 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs font-semibold text-stone-600">Min Beds</label>
                <select
                  value={bedrooms}
                  onChange={(e) => setBedrooms(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-xs"
                >
                  <option value="">Any</option>
                  <option value="2">2+ BHK</option>
                  <option value="3">3+ BHK</option>
                  <option value="4">4+ BHK</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-stone-600">Min Baths</label>
                <select
                  value={bathrooms}
                  onChange={(e) => setBathrooms(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-xs"
                >
                  <option value="">Any</option>
                  <option value="2">2+</option>
                  <option value="3">3+</option>
                  <option value="4">4+</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs font-semibold text-stone-600">Min Sq.ft</label>
                <input
                  type="number"
                  value={minSqft}
                  onChange={(e) => setMinSqft(e.target.value)}
                  placeholder="1000"
                  className="mt-1 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-stone-600">Max Sq.ft</label>
                <input
                  type="number"
                  value={maxSqft}
                  onChange={(e) => setMaxSqft(e.target.value)}
                  placeholder="4500"
                  className="mt-1 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-stone-600">Construction Status</label>
              <select
                value={constructionStatus}
                onChange={(e) => setConstructionStatus(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              >
                <option value="">All Statuses</option>
                <option value="ready_to_move">Ready to Move</option>
                <option value="under_construction">Under Construction</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-stone-600">Possession Before</label>
              <input
                type="date"
                value={possessionBefore}
                onChange={(e) => setPossessionBefore(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-stone-600">Furnishing</label>
              <select
                value={furnishing}
                onChange={(e) => setFurnishing(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              >
                <option value="">Any Furnishing</option>
                <option value="unfurnished">Unfurnished</option>
                <option value="semi_furnished">Semi-Furnished</option>
                <option value="fully_furnished">Fully Furnished</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-stone-600">Builder</label>
              <select
                value={builderId}
                onChange={(e) => setBuilderId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              >
                <option value="">All Builders</option>
                {builders.map((b) => (
                  <option key={b.id} value={b.id}>{b.company_name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-stone-600">Parking &amp; Amenities</label>
              <div className="mt-1 grid grid-cols-2 gap-2">
                <select
                  value={minParking}
                  onChange={(e) => setMinParking(e.target.value)}
                  className="rounded-xl border border-stone-200 px-2.5 py-2 text-xs"
                >
                  <option value="">Any Parking</option>
                  <option value="1">1+ Slots</option>
                  <option value="2">2+ Slots</option>
                </select>
                <select
                  value={selectedAmenity}
                  onChange={(e) => setSelectedAmenity(e.target.value)}
                  className="rounded-xl border border-stone-200 px-2.5 py-2 text-xs"
                >
                  <option value="">Any Amenity</option>
                  <option value="EV Charging Bays">EV Charging</option>
                  <option value="Infinity Rooftop Pool">Pool</option>
                  <option value="Private Plunge Pool">Plunge Pool</option>
                  <option value="Co-working Lounge">Co-working</option>
                </select>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-2 text-xs font-medium text-stone-700">
                <input
                  type="checkbox"
                  checked={verifiedOnly}
                  onChange={(e) => setVerifiedOnly(e.target.checked)}
                />
                Verified Listings Only
              </label>
              <label className="flex items-center gap-2 text-xs font-medium text-stone-700">
                <input
                  type="checkbox"
                  checked={reraOnly}
                  onChange={(e) => setReraOnly(e.target.checked)}
                />
                RERA Verified Projects Only
              </label>
            </div>
          </div>
        </aside>

        {/* Results */}
        <div>
          {properties.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-12 text-center">
              <p className="text-lg font-semibold text-[#141413]">No matching properties found</p>
              <p className="mt-1 text-sm text-stone-500">
                Try widening your budget range or resetting filters.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 rounded-xl bg-[#141413] px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
              >
                Reset All Filters
              </button>
            </div>
          ) : view === "split" ? (
            <div className="grid gap-5 xl:grid-cols-2">
              <div className="space-y-4">
                {properties.map((p) => (
                  <div
                    key={p.id}
                    onMouseEnter={() => setActiveMapPropId(p.id)}
                  >
                    <PropertyCard property={p} layout="list" />
                  </div>
                ))}
              </div>
              <div className="xl:sticky xl:top-24 xl:h-fit">
                <PropertyMapView
                  properties={properties}
                  activePropertyId={activeMapPropId}
                  onSelectProperty={setActiveMapPropId}
                />
              </div>
            </div>
          ) : (
            <div
              className={cn(
                "grid gap-6",
                view === "grid" ? "md:grid-cols-2" : "grid-cols-1"
              )}
            >
              {properties.map((p) => (
                <PropertyCard
                  key={p.id}
                  property={p}
                  layout={view === "list" ? "list" : "grid"}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

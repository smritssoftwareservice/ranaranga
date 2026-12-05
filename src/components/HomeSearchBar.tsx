"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

export interface CityOption {
  id: string;
  name: string;
  slug: string;
}

export function HomeSearchBar({ cities }: { cities: CityOption[] }) {
  const router = useRouter();
  const [city, setCity] = useState("");
  const [category, setCategory] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const sp = new URLSearchParams();
    if (city) sp.set("city", city);
    if (category) sp.set("category", category);
    if (minPrice) sp.set("minPrice", minPrice);
    if (maxPrice) sp.set("maxPrice", maxPrice);
    router.push(`/explore?${sp.toString()}`);
  }

  return (
    <form
      onSubmit={handleSearch}
      className="grid gap-3 rounded-3xl border border-stone-200/90 bg-white p-3 shadow-[0_16px_48px_rgba(20,20,19,0.08)] sm:grid-cols-2 lg:grid-cols-5"
    >
      <div className="rounded-2xl px-3.5 py-2 hover:bg-stone-50">
        <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500">
          City
        </label>
        <select
          value={city}
          onChange={(e) => setCity(e.target.value)}
          className="mt-1 w-full bg-transparent text-sm font-medium text-[#141413] focus:outline-none"
        >
          <option value="">All Launch Cities</option>
          {cities.map((c) => (
            <option key={c.id} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <div className="rounded-2xl px-3.5 py-2 hover:bg-stone-50">
        <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500">
          Property Type
        </label>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="mt-1 w-full bg-transparent text-sm font-medium text-[#141413] focus:outline-none"
        >
          <option value="">All Property Types</option>
          <option value="apartment">Residential Apartment</option>
          <option value="flat">Flat</option>
          <option value="luxury_villa">Luxury Villa</option>
          <option value="independent_house">Independent House</option>
          <option value="plot">Residential Plot / Site</option>
          <option value="commercial">Commercial Property</option>
        </select>
      </div>

      <div className="rounded-2xl px-3.5 py-2 hover:bg-stone-50">
        <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500">
          Min Budget
        </label>
        <select
          value={minPrice}
          onChange={(e) => setMinPrice(e.target.value)}
          className="mt-1 w-full bg-transparent text-sm font-medium text-[#141413] focus:outline-none"
        >
          <option value="">Any Minimum</option>
          <option value="5000000">₹50 Lakhs</option>
          <option value="10000000">₹1 Crore</option>
          <option value="20000000">₹2 Crore</option>
          <option value="40000000">₹4 Crore</option>
        </select>
      </div>

      <div className="rounded-2xl px-3.5 py-2 hover:bg-stone-50">
        <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500">
          Max Budget
        </label>
        <select
          value={maxPrice}
          onChange={(e) => setMaxPrice(e.target.value)}
          className="mt-1 w-full bg-transparent text-sm font-medium text-[#141413] focus:outline-none"
        >
          <option value="">Any Maximum</option>
          <option value="15000000">₹1.5 Crore</option>
          <option value="25000000">₹2.5 Crore</option>
          <option value="50000000">₹5 Crore</option>
          <option value="100000000">₹10 Crore+</option>
        </select>
      </div>

      <button
        type="submit"
        className="flex items-center justify-center gap-2 rounded-2xl bg-[#141413] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-blue-600 cursor-pointer"
      >
        <Search className="h-4 w-4" />
        Search Homes
      </button>
    </form>
  );
}

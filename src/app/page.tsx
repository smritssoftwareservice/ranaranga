import Link from "next/link";
import {
  ArrowRight,
  Building,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
} from "lucide-react";
import { initQuickEstateDb } from "@/lib/bootstrap";
import { query } from "@/lib/db";
import { listCitiesWithLocalities, searchProperties } from "@/lib/queries";
import { HomeSearchBar } from "@/components/HomeSearchBar";
import { PropertyCard, type PropertySummary } from "@/components/PropertyCard";
import { Badge, Card } from "@/components/ui/Primitives";
import { formatINR } from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  await initQuickEstateDb();

  const [
    { cities, localities },
    featuredProps,
    recentProps,
    readyToMoveProps,
    villaProps,
    verifiedBuilders,
  ] = await Promise.all([
    listCitiesWithLocalities(),
    searchProperties({ featuredOnly: true, limit: 3 }),
    searchProperties({ sort: "recent", limit: 3 }),
    searchProperties({ constructionStatus: "ready_to_move", limit: 3 }),
    searchProperties({ category: "luxury_villa", limit: 3 }),
    query<{
      id: string;
      company_name: string;
      slug: string;
      headquarters_city: string;
      rera_registration_no: string | null;
      total_projects: number;
      delivered_sqft: string;
      description: string | null;
      is_demo: boolean;
    }>(
      `SELECT id, company_name, slug, headquarters_city, rera_registration_no, total_projects, delivered_sqft, description, is_demo
       FROM builders WHERE verification_status = 'verified' AND deleted_at IS NULL ORDER BY is_featured DESC, created_at ASC LIMIT 4`
    ),
  ]);

  const trendingLocalities = localities.filter((l) => l.is_trending).slice(0, 8);

  return (
    <div className="bg-[#FAF9F6]">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-stone-200/70 bg-gradient-to-b from-white via-[#FAF9F6] to-[#F3F1EC] pb-16 pt-12 sm:pt-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-stone-200 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 shadow-2xs">
              <Clock className="h-3.5 w-3.5 text-blue-600" />
              Live Unit Inventory Lock • Bengaluru • Hyderabad • Pune • Mumbai
            </div>
            <h1 className="text-4xl font-bold tracking-tight text-[#141413] sm:text-5xl lg:text-6xl">
              Your Dream Property. Just 5 Minutes Away.
            </h1>
            <p className="mt-5 text-base leading-relaxed text-stone-600 sm:text-lg">
              Discover, compare and reserve verified homes, villas and plots across India&apos;s major cities.
            </p>
          </div>

          <div className="mx-auto mt-10 max-w-5xl">
            <HomeSearchBar
              cities={cities.map((c) => ({ id: c.id, name: c.name, slug: c.slug }))}
            />
          </div>

          {/* Launch City Quick Pills */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {cities.map((c) => (
              <Link
                key={c.id}
                href={`/explore?city=${c.slug}`}
                className="group flex items-center gap-2.5 rounded-full border border-stone-200 bg-white px-4 py-2 text-sm font-medium text-[#141413] shadow-2xs transition hover:border-stone-400"
              >
                <MapPin className="h-3.5 w-3.5 text-amber-600" />
                <span>{c.name}</span>
                <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-500">
                  {c.property_count}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Properties */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <SectionHeader
          eyebrow="Curated Selection"
          title="Featured Properties"
          subtitle="High-demand apartments, sky towers, and luxury residences with live unit locks."
          href="/explore?featuredOnly=true"
        />
        <div className="mt-7 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {featuredProps.map((p) => (
            <PropertyCard key={String(p.id)} property={p as unknown as PropertySummary} />
          ))}
        </div>
      </section>

      {/* Trending Locations */}
      <section className="border-y border-stone-200/70 bg-white py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <SectionHeader
            eyebrow="Micro-Markets"
            title="Trending Locations"
            subtitle="Explore fast-appreciating residential corridors across India’s top tech and commercial hubs."
            href="/explore"
          />
          <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {trendingLocalities.map((loc) => (
              <Link
                key={loc.id}
                href={`/explore?city=${loc.city_slug}&locality=${loc.slug}`}
                className="group rounded-2xl border border-stone-200/80 bg-[#FAF9F6] p-5 transition hover:border-stone-400 hover:bg-white hover:shadow-md"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-blue-600">
                    {loc.city_name}
                  </span>
                  <ArrowRight className="h-4 w-4 text-stone-400 transition group-hover:translate-x-0.5 group-hover:text-[#141413]" />
                </div>
                <h3 className="mt-2 text-lg font-semibold text-[#141413]">{loc.name}</h3>
                <p className="mt-1 line-clamp-2 text-xs text-stone-500">
                  {loc.connectivity_summary || "Prime residential corridor"}
                </p>
                {loc.avg_price_per_sqft && (
                  <p className="mt-3 text-xs font-semibold text-stone-700 tabular-nums">
                    Avg. ₹{Number(loc.avg_price_per_sqft).toLocaleString("en-IN")} / sq.ft
                  </p>
                )}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works (Dark Apple/Stripe editorial section) */}
      <section className="bg-[#111214] py-16 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <Badge tone="amber" className="border-amber-500/30 bg-amber-500/10 text-amber-300">
              <Sparkles className="h-3 w-3" /> The 5-Minute Reservation Engine
            </Badge>
            <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
              From Discovery to Verified Unit Lock in Five Minutes
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-stone-400">
              No opaque token receipts or double-booked flats. Every unit reservation runs on PostgreSQL row-level locking, transparent refund terms, and mandatory seller authorization.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                step: "01",
                title: "Check Live Availability",
                desc: "Inspect unit-level status, RERA registration details, and exact fee breakdown before paying a rupee.",
                icon: CheckCircle2,
              },
              {
                step: "02",
                title: "Accept Policy & Pay",
                desc: "Review refundable vs non-refundable amounts and complete UPI/Card checkout via Razorpay.",
                icon: Lock,
              },
              {
                step: "03",
                title: "Inventory Hold & Visit",
                desc: "Server webhook locks your unit while the seller confirms authorization. Book a site visit & cab.",
                icon: ShieldCheck,
              },
              {
                step: "04",
                title: "Approve or Instant Refund",
                desc: "Love the home? Proceed to closure. Not convinced? Reject or cancel for a transparent policy refund.",
                icon: Clock,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="rounded-2xl border border-stone-800 bg-stone-900/60 p-6"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold tracking-widest text-amber-400">
                      STEP {item.step}
                    </span>
                    <Icon className="h-5 w-5 text-blue-400" />
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-white">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-stone-400">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Ready-to-Move Properties */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <SectionHeader
          eyebrow="Immediate Possession"
          title="Ready-to-Move Homes"
          subtitle="Inspect finished residences today and move in without construction delays."
          href="/explore?constructionStatus=ready_to_move"
        />
        <div className="mt-7 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {readyToMoveProps.map((p) => (
            <PropertyCard key={String(p.id)} property={p as unknown as PropertySummary} />
          ))}
        </div>
      </section>

      {/* Luxury Villas */}
      <section className="border-t border-stone-200/70 bg-white py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <SectionHeader
            eyebrow="Private Estates"
            title="Luxury Villas & Penthouse Suites"
            subtitle="Courtyard villas and full-floor sea-view residences in prime neighbourhoods."
            href="/explore?category=luxury_villa"
          />
          <div className="mt-7 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {villaProps.map((p) => (
              <PropertyCard key={String(p.id)} property={p as unknown as PropertySummary} />
            ))}
          </div>
        </div>
      </section>

      {/* Recently Added */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <SectionHeader
          eyebrow="Fresh Inventory"
          title="Recently Added Properties"
          subtitle="Newly onboarded homes, commercial suites, and RERA plotted enclaves."
          href="/explore?sort=recent"
        />
        <div className="mt-7 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {recentProps.map((p) => (
            <PropertyCard key={String(p.id)} property={p as unknown as PropertySummary} />
          ))}
        </div>
      </section>

      {/* Verified Builders */}
      <section className="border-y border-stone-200/70 bg-white py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <SectionHeader
            eyebrow="Developer Partners"
            title="Verified Builders"
            subtitle="Developers with verified corporate records and project RERA registrations."
            href="/explore?verifiedOnly=true"
          />
          <div className="mt-7 grid gap-5 md:grid-cols-2">
            {verifiedBuilders.rows.map((b) => (
              <Card key={b.id} className="flex flex-col justify-between p-6">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-stone-900 text-amber-400">
                        <Building className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="text-lg font-semibold text-[#141413]">{b.company_name}</h3>
                        <p className="text-xs text-stone-500">HQ: {b.headquarters_city}</p>
                      </div>
                    </div>
                    <Badge tone="verified">
                      <CheckCircle2 className="h-3 w-3" /> Verified {b.is_demo ? "(Demo)" : ""}
                    </Badge>
                  </div>
                  <p className="mt-3 text-sm text-stone-600">{b.description}</p>
                </div>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-4 text-xs text-stone-600">
                  <span>{b.total_projects} Projects • {(Number(b.delivered_sqft) / 1000000).toFixed(1)}M sq.ft delivered</span>
                  <Link
                    href={`/explore?builderId=${b.id}`}
                    className="font-semibold text-blue-600 hover:underline"
                  >
                    View Inventory →
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Customer Testimonials */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
              Beta Cohort Feedback (Demo Samples)
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#141413] sm:text-3xl">
              Trusted by Homebuyers &amp; Advisors
            </h2>
          </div>
        </div>
        <div className="mt-7 grid gap-6 md:grid-cols-3">
          {[
            {
              name: "Aarav S. — Bengaluru (Demo)",
              role: "Reserved 3 BHK in Whitefield",
              quote:
                "We locked unit A-1102 in under four minutes with clear ₹25,000 refund terms, visited on Sunday via coordinated pickup, and finalized smoothly.",
            },
            {
              name: "Sneha M. — Pune (Demo)",
              role: "Evaluated Baner & Koregaon Park",
              quote:
                "Comparing carpet area, RERA IDs, and metro distance side-by-side saved us three weekends of back-and-forth broker calls.",
            },
            {
              name: "Siddharth K. — Mumbai (Demo)",
              role: "Used 100% Refund Guarantee",
              quote:
                "When our family changed plans after the site inspection, the cancellation breakdown matched every rupee shown before checkout.",
            },
          ].map((t) => (
            <Card key={t.name} className="p-6">
              <div className="flex gap-1 text-amber-500">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className="h-4 w-4 fill-current" />
                ))}
              </div>
              <p className="mt-4 text-sm leading-relaxed text-stone-700">&ldquo;{t.quote}&rdquo;</p>
              <div className="mt-5 border-t border-stone-100 pt-3">
                <p className="text-sm font-semibold text-[#141413]">{t.name}</p>
                <p className="text-xs text-stone-500">{t.role}</p>
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* Mobile App Download Section */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        <div className="overflow-hidden rounded-3xl bg-[#141413] p-8 text-white sm:p-12">
          <div className="grid items-center gap-8 lg:grid-cols-2">
            <div>
              <Badge tone="blue" className="border-blue-400/30 bg-blue-500/20 text-blue-200">
                <Smartphone className="h-3.5 w-3.5" /> iOS &amp; Android Ready (Expo EAS)
              </Badge>
              <h2 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
                Reserve Homes &amp; Track Site Visits on the Move
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-stone-300">
                Shared backend APIs power both our mobile-first web experience and the native React Native / Expo app—with bottom-tab navigation, push notifications, saved wishlists, and live reservation timers.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href="/explore"
                  className="rounded-2xl bg-white px-5 py-3 text-sm font-semibold text-[#141413] transition hover:bg-stone-200"
                >
                  Open Mobile Web Experience
                </Link>
                <Link
                  href="/auth"
                  className="rounded-2xl border border-stone-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-stone-800"
                >
                  Sign In / OTP Access
                </Link>
              </div>
              <p className="mt-4 text-xs text-stone-400">
                Store builds (Android AAB/APK &amp; iOS IPA) are configured in <code className="text-stone-200">/mobile</code> via Expo EAS.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-4 text-left">
              <div className="rounded-2xl border border-stone-800 bg-stone-900 p-4">
                <p className="text-xs font-semibold text-amber-400">Instant Alerts</p>
                <p className="mt-1 text-sm font-medium">Real-time lock expiry &amp; seller confirmation push alerts.</p>
              </div>
              <div className="rounded-2xl border border-stone-800 bg-stone-900 p-4">
                <p className="text-xs font-semibold text-blue-400">Visit Calendar</p>
                <p className="mt-1 text-sm font-medium">Morning, afternoon &amp; evening slots with cab dispatch requests.</p>
              </div>
              <div className="rounded-2xl border border-stone-800 bg-stone-900 p-4">
                <p className="text-xs font-semibold text-emerald-400">UPI &amp; Receipts</p>
                <p className="mt-1 text-sm font-medium">Downloadable receipts &amp; transparent refund status tracking.</p>
              </div>
              <div className="rounded-2xl border border-stone-800 bg-stone-900 p-4">
                <p className="text-xs font-semibold text-stone-300">Zero-Code Cities</p>
                <p className="mt-1 text-sm font-medium">New Indian cities added dynamically from Admin Portal.</p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function SectionHeader({
  eyebrow,
  title,
  subtitle,
  href,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  href: string;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">{eyebrow}</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#141413] sm:text-3xl">
          {title}
        </h2>
        <p className="mt-1 text-sm text-stone-500">{subtitle}</p>
      </div>
      <Link
        href={href}
        className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-4 py-2 text-xs font-semibold text-[#141413] transition hover:bg-stone-100"
      >
        View All <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bookmark,
  Building2,
  CalendarCheck,
  Compass,
  GitCompareArrows,
  Home,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  User,
} from "lucide-react";
import { useApp } from "./AppProvider";
import { cn } from "./ui/Primitives";

export function Navbar() {
  const pathname = usePathname();
  const { user, logout, switchDemoRole, compareIds } = useApp();

  const portalHref =
    user?.role === "admin"
      ? "/admin"
      : user?.role === "agent"
      ? "/agent"
      : user?.role === "builder" || user?.role === "owner"
      ? "/builder"
      : "/dashboard";

  return (
    <>
      {/* Beta / Demo Disclosure Bar */}
      <div className="border-b border-stone-800 bg-[#111214] px-4 py-1.5 text-xs text-stone-300">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-2 w-2 rounded-full bg-amber-400" />
            <span>
              QuickEstate Beta — Initial listings are marked <strong>Demo Sample Data</strong>. Payments &amp; SMS run in sandbox mode until gateway keys are active.
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-stone-400">Quick Demo Role:</span>
            {(["customer", "agent", "builder", "owner", "admin"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => switchDemoRole(r)}
                className={cn(
                  "rounded-full px-2 py-0.5 text-[11px] font-medium capitalize transition cursor-pointer",
                  user?.role === r && user?.is_demo
                    ? "bg-blue-600 text-white"
                    : "bg-stone-800 text-stone-300 hover:bg-stone-700"
                )}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Sticky Header */}
      <header className="sticky top-0 z-40 border-b border-stone-200/80 bg-[#FAF9F6]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-8">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#141413] text-white shadow-sm">
                <Building2 className="h-5 w-5 text-amber-400" />
              </div>
              <div>
                <span className="text-lg font-semibold tracking-tight text-[#141413]">
                  QuickEstate
                </span>
                <span className="ml-1.5 hidden rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-blue-700 sm:inline-block">
                  5-Min Lock
                </span>
              </div>
            </Link>

            <nav className="hidden items-center gap-1 md:flex">
              {[
                { href: "/explore", label: "Explore Homes" },
                { href: "/explore?constructionStatus=ready_to_move", label: "Ready to Move" },
                { href: "/explore?category=luxury_villa", label: "Luxury Villas" },
                { href: "/compare", label: `Compare${compareIds.length ? ` (${compareIds.length})` : ""}` },
              ].map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "rounded-full px-3.5 py-1.5 text-sm font-medium transition",
                    pathname === item.href
                      ? "bg-[#141413] text-white"
                      : "text-stone-600 hover:bg-stone-200/60 hover:text-[#141413]"
                  )}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            {compareIds.length > 0 && (
              <Link
                href="/compare"
                className="hidden items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-50 sm:inline-flex md:hidden"
              >
                <GitCompareArrows className="h-3.5 w-3.5 text-blue-600" />
                Compare ({compareIds.length})
              </Link>
            )}

            {user ? (
              <>
                <Link
                  href={portalHref}
                  className="inline-flex items-center gap-2 rounded-full border border-stone-200 bg-white px-3.5 py-1.5 text-sm font-medium text-[#141413] shadow-xs transition hover:border-stone-300 hover:bg-stone-50"
                >
                  {user.role === "admin" ? (
                    <ShieldCheck className="h-4 w-4 text-blue-600" />
                  ) : (
                    <LayoutDashboard className="h-4 w-4 text-amber-600" />
                  )}
                  <span className="max-w-[120px] truncate">{user.full_name.split(" ")[0]}</span>
                  <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-stone-600">
                    {user.role}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  title="Sign out"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-600 transition hover:bg-stone-100 cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/auth"
                  className="rounded-full px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-200/60"
                >
                  Sign In
                </Link>
                <Link
                  href="/auth?tab=register"
                  className="rounded-full bg-[#141413] px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-stone-800"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>
    </>
  );
}

export function MobileBottomNav() {
  const pathname = usePathname();
  const { user, savedIds } = useApp();

  const profileHref = user
    ? user.role === "admin"
      ? "/admin"
      : user.role === "agent"
      ? "/agent"
      : user.role === "builder" || user.role === "owner"
      ? "/builder"
      : "/dashboard"
    : "/auth";

  const items = [
    { href: "/", label: "Home", icon: Home },
    { href: "/explore", label: "Explore", icon: Compass },
    { href: "/dashboard?tab=saved", label: `Saved${savedIds.length ? ` (${savedIds.length})` : ""}`, icon: Bookmark },
    { href: "/dashboard?tab=bookings", label: "Bookings", icon: CalendarCheck },
    { href: profileHref, label: "Profile", icon: User },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 border-t border-stone-200 bg-white/95 backdrop-blur-md md:hidden">
      <div className="grid grid-cols-5 py-1.5">
        {items.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href.split("?")[0];
          return (
            <Link
              key={item.label}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium",
                active ? "text-blue-600" : "text-stone-500"
              )}
            >
              <Icon className="h-5 w-5" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-stone-200 bg-[#111214] pb-24 pt-16 text-stone-300 md:pb-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-white">
              <Building2 className="h-5 w-5 text-amber-400" />
              <span className="text-lg font-semibold">QuickEstate</span>
            </div>
            <p className="text-sm leading-relaxed text-stone-400">
              India&apos;s instant 5-minute property discovery, site-visit scheduling, and refundable reservation platform across Bengaluru, Hyderabad, Pune, and Mumbai.
            </p>
          </div>

          <div>
            <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-stone-400">
              Cities &amp; Discovery
            </h4>
            <ul className="space-y-2 text-sm">
              <li><Link href="/explore?city=bengaluru" className="hover:text-white">Bengaluru Properties</Link></li>
              <li><Link href="/explore?city=hyderabad" className="hover:text-white">Hyderabad Properties</Link></li>
              <li><Link href="/explore?city=pune" className="hover:text-white">Pune Properties</Link></li>
              <li><Link href="/explore?city=mumbai" className="hover:text-white">Mumbai Properties</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-stone-400">
              Partner Portals
            </h4>
            <ul className="space-y-2 text-sm">
              <li><Link href="/dashboard" className="hover:text-white">Customer Dashboard</Link></li>
              <li><Link href="/agent" className="hover:text-white">Agent &amp; Broker Portal</Link></li>
              <li><Link href="/builder" className="hover:text-white">Builder &amp; Owner Portal</Link></li>
              <li><Link href="/admin" className="hover:text-white">Platform Admin</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-stone-400">
              Legal &amp; Compliance
            </h4>
            <ul className="space-y-2 text-sm">
              <li><Link href="/legal/terms" className="hover:text-white">Terms &amp; Booking Agreement</Link></li>
              <li><Link href="/legal/privacy" className="hover:text-white">Privacy Policy (DPDP India)</Link></li>
              <li><Link href="/legal/refund-policy" className="hover:text-white">Refund &amp; Cancellation Policy</Link></li>
              <li><Link href="/legal/rera-compliance" className="hover:text-white">RERA Verification Standards</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-stone-800 pt-6 text-xs text-stone-500 sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} QuickEstate Technologies. Reservation payments are holds pending seller authorization.</p>
          <p>Support: support@quickestate.in • Beta Controlled Release</p>
        </div>
      </div>
    </footer>
  );
}

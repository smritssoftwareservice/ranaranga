import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { AppProvider } from "@/components/AppProvider";
import { Footer, MobileBottomNav, Navbar } from "@/components/Navigation";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "QuickEstate — Your Dream Property. Just 5 Minutes Away.",
  description:
    "Discover, compare and reserve verified homes, luxury villas, apartments, and RERA plots across Bengaluru, Hyderabad, Pune, and Mumbai in 5 minutes.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={plusJakarta.className}>
      <body className="min-h-screen bg-[#FAF9F6] text-[#141413]">
        <AppProvider>
          <Navbar />
          <main className="min-h-[75vh] pb-20 md:pb-0">{children}</main>
          <Footer />
          <MobileBottomNav />
        </AppProvider>
      </body>
    </html>
  );
}

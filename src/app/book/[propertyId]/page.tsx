import { notFound } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getPropertyDetailBySlugOrId } from "@/lib/queries";
import { isRazorpayConfigured } from "@/lib/integrations/razorpay";
import { BookingFlowClient } from "@/components/BookingFlowClient";
import type { PropertyDetailData } from "@/components/PropertyDetailClient";

export const dynamic = "force-dynamic";

export default async function BookPropertyPage({
  params,
  searchParams,
}: {
  params: Promise<{ propertyId: string }>;
  searchParams: Promise<{ unit?: string }>;
}) {
  const { propertyId } = await params;
  const { unit } = await searchParams;
  const user = await getSessionUser();
  const property = await getPropertyDetailBySlugOrId(propertyId, user?.id);
  if (!property) notFound();

  return (
    <BookingFlowClient
      property={property as unknown as PropertyDetailData}
      initialUnitId={unit}
      razorpayConfigured={isRazorpayConfigured()}
    />
  );
}

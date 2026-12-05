import { notFound } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getPropertyDetailBySlugOrId } from "@/lib/queries";
import { PropertyDetailClient, type PropertyDetailData } from "@/components/PropertyDetailClient";

export const dynamic = "force-dynamic";

export default async function PropertyDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const user = await getSessionUser();
  const property = await getPropertyDetailBySlugOrId(slug, user?.id);
  if (!property) notFound();

  return <PropertyDetailClient property={property as unknown as PropertyDetailData} />;
}

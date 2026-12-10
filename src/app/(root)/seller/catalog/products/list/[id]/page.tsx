import { redirect } from "next/navigation";

export default async function StoreProductOfferPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/catalog/products/list/${encodeURIComponent(id)}`);
}

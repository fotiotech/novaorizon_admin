// app/marketing/promotions/edit/[id]/page.tsx
//
// Server component: the promotion and the composer options are loaded in
// parallel on the server (BFF -> GET /api/promotions/:id + /promotions/options)
// and handed to the client composer, which only handles edits/submits.
import EditPromotionClient from "./_component/EditPromotionClient";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function EditPromotionPage({ params }: PageProps) {
  const { id } = await params;
  return (
    <EditPromotionClient promotionId={id} />
  );
}

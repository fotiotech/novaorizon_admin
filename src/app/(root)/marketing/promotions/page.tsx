// app/marketing/promotions/page.tsx
//
// Server component: the first page of promotions is rendered on the server
// (BFF → GET /api/promotions) and handed to the client list for interaction.
import PromotionsClient from "./_component/PromotionsClient";

export const dynamic = "force-dynamic";

export default function PromotionsPage() {
  return <PromotionsClient initialPromotions={[]} initialTotal={0} />;
}

// app/marketing/promotions/create/page.tsx
//
// Server component: the promotion composer's option payload is loaded on the
// server (BFF -> GET /api/promotions/options) and handed to the client page,
// which keeps every interactive/mutation path browser-side.
import CreatePromotionClient from "./_component/CreatePromotionClient";

export const dynamic = "force-dynamic";

export default function CreatePromotionPage() {
  return (
    <CreatePromotionClient initialOptions={null} />
  );
}

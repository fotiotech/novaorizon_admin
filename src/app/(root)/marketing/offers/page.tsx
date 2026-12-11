import { redirect } from "next/navigation";

/** Preserve old bookmarks while keeping promotions on one model and form. */
export default function LegacyOffersPage() {
  redirect("/marketing/promotions");
}

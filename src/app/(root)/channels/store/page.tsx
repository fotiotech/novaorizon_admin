import { redirect } from "next/navigation";

/**
 * Legacy store landing page: it used to be a local-state CRUD demo that saved
 * nothing. The storefront CMS entry point is the content hub.
 */
export default function StoreLandingPage() {
  redirect("/channels/store/content");
}

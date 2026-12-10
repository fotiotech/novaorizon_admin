import { redirect } from "next/navigation";

export default function SellerCatalogRedirect() {
  redirect("/catalog/products");
}

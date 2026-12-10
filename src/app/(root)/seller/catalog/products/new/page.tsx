import { redirect } from "next/navigation";

export default function StoreProductCreatePage() {
  redirect("/catalog/products/new");
}

import { redirect } from "next/navigation";

export default function SellerOrdersRedirect() {
  redirect("/orders/orders");
}

// app/orders/layout.tsx
import SectionLayout from "@/components/SectionLayout";

const salesLinks = [
  { name: "Orders", href: "/orders/orders" },
  { name: "Refunds & returns", href: "/orders/refunds" },
  { name: "Invoices", href: "/orders/invoices" },
];

export default function SalesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SectionLayout title="Sales" links={salesLinks}>
      {children}
    </SectionLayout>
  );
}

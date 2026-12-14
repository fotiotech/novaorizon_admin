"use client";

import React from "react";

import SectionLayout from "@/components/SectionLayout";

const navItems = [
  { name: "Content", href: "/channels/store/content" },
  { name: "Pages", href: "/channels/store/pages" },
];

export default function StoreLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SectionLayout title="Store" links={navItems}>
      {children}
    </SectionLayout>
  );
}

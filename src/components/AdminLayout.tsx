// components/AdminLayout.tsx
"use client";

import React, { ReactNode, useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import AdminSideBar from "./AdminSideBar";
import AdminTopBar from "./AdminTopBar";

interface AdminLayoutProps {
  children: ReactNode;
}

const AdminLayout = ({ children }: AdminLayoutProps) => {
  const [sideBarToggle, setSideBarToggle] = useState(false);
  const [screenSize, setScreenSize] = useState(0);
  // `loading` is true until the first `/auth/me` resolves — same
  // semantics as NextAuth's `status === "loading"`, but cookie-based.
  const { loading, user } = useAuth();

  useEffect(() => {
    const handleResize = () => setScreenSize(window.innerWidth);
    window.addEventListener("resize", handleResize);
    handleResize();
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-center">
          <div className="mx-auto h-12 w-12 animate-spin rounded-full border-b-2 border-primary" />
          <p className="mt-4 text-muted-foreground">Loading novaorizon...</p>
        </div>
      </div>
    );
  }

  // Customers may complete seller setup, but must not see admin navigation.
  if (user?.role === "customer") {
    return <main className="min-h-screen bg-background px-4 py-8 text-foreground">{children}</main>;
  }

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <AdminSideBar
        sideBarToggle={sideBarToggle}
        setSideBarToggle={setSideBarToggle}
        screenSize={screenSize}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <AdminTopBar
          sideBarToggle={sideBarToggle}
          setSideBarToggle={setSideBarToggle}
          screenSize={screenSize}
        />

        <main className="admin-page-shell flex-1">
          <div className="mx-auto w-full max-w-[1600px]">{children}</div>
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;

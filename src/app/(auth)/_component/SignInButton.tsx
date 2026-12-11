"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";

/** Signs the user in through the app's login page (backend session). */
export function SignIn() {
  const router = useRouter();

  return (
    <button
      onClick={() => router.push("/auth/login")}
      className="bg-primary rounded-full py-1 px-3 text-white hover:bg-primary/90 transition-colors"
    >
      Sign In
    </button>
  );
}

/** Clears the backend session cookie, then returns to the login page. */
export function SignOut() {
  const { logout } = useAuth();
  const [error, setError] = useState("");
  const [signingOut, setSigningOut] = useState(false);

  return (
    <div>
      <button
        disabled={signingOut}
        onClick={async () => {
          setSigningOut(true);
          setError("");
          try {
            await logout();
            window.location.replace("/auth/login");
          } catch (err) {
            console.error("Sign out failed:", err);
            setError(
              "Could not sign out. Check your connection and try again.",
            );
            setSigningOut(false);
          }
        }}
        className="disabled:cursor-wait disabled:opacity-60"
      >
        {signingOut ? "Signing out…" : "Sign Out"}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

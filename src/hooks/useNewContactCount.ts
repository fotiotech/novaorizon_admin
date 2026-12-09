// hooks/useNewContactCount.ts
"use client";

import { useEffect, useState } from "react";
import { fetchNewContactCount } from "@/lib/api/contact";

/**
 * Polls the server for the number of unread ("new") contact messages.
 * Refreshes every 60 seconds and on mount.
 */
export function useNewContactCount(enabled = true) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setCount(0);
      return;
    }
    let mounted = true;

    const fetchCount = async () => {
      try {
        const c = await fetchNewContactCount();
        if (mounted) setCount(c);
      } catch {
        // silently ignore network errors
      }
    };

    fetchCount();
    const interval = setInterval(fetchCount, 60_000);

    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, [enabled]);

  return count;
}

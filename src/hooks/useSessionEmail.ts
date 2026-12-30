"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/** Inloggad användares e-post. `null` = utloggad, `undefined` = sessionen är inte läst än. */
export function useSessionEmail(): string | null | undefined {
  const [email, setEmail] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    /* Naven får ALDRIG fastna i laddläge: felar/hänger Supabase (nätverk,
       saknade env-värden) räknas besökaren som utloggad. */
    const failsafe = setTimeout(() => setEmail((e) => e ?? null), 2500);

    let supabase: ReturnType<typeof createClient>;
    try {
      supabase = createClient();
    } catch {
      return () => clearTimeout(failsafe);
    }

    supabase.auth
      .getUser()
      .then(({ data }) => setEmail(data.user?.email ?? null))
      .catch(() => setEmail(null));

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setEmail(session?.user?.email ?? null);
    });
    return () => {
      clearTimeout(failsafe);
      sub.subscription.unsubscribe();
    };
  }, []);

  return email;
}

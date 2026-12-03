import { createClerkSupabaseClient } from "@/lib/schemas/supabase";
import { useAuth } from "@clerk/expo";
import { useMemo } from "react";

export function useSupabase() {
  const { getToken } = useAuth();
  const client = useMemo(
    () =>
      createClerkSupabaseClient(async () => {
        try {
          const supabaseToken = await getToken({ template: "supabase" });
          if (supabaseToken) return supabaseToken;
        } catch {
          // If template 'supabase' is not configured, fall back to standard session token
        }
        return await getToken();
      }),
    [getToken],
  );

  return client;
}

import { createClerkSupabaseClient } from "@/lib/schemas/supabase";
import { useAuth } from "@clerk/expo";
import { useMemo } from "react";

export function useSupabase() {
  const { getToken } = useAuth();

  return useMemo(
    () =>
      createClerkSupabaseClient(async () => {
        // Use the Clerk session token. Supabase's native Clerk third-party
        // integration validates this token and maps it to `authenticated`.
        return getToken();
      }),
    [getToken],
  );
}

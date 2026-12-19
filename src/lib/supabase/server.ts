import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { authCookieOptions, getSupabaseConfig } from "./config";

export async function createSupabaseServerClient() {
  const config = getSupabaseConfig();
  if (!config) return null;
  const store = await cookies();
  return createServerClient(config.url, config.key, {
    cookieOptions: authCookieOptions,
    cookies: {
      getAll: () => store.getAll(),
      setAll: values => {
        try { for (const { name, value, options } of values) store.set(name, value, options); }
        catch { /* Server Components are read-only; middleware refreshes their cookies. */ }
      }
    }
  });
}

export async function getAuthenticatedUser() {
  const client = await createSupabaseServerClient();
  if (!client) return null;
  try {
    // Validate with Supabase Auth, never trust a client-provided session or user ID.
    const { data, error } = await client.auth.getUser();
    return error ? null : data.user;
  } catch { return null; }
}

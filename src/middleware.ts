import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { authCookieOptions, getSupabaseConfig } from "@/lib/supabase/config";

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  const config = getSupabaseConfig();
  if (config) {
    const supabase = createServerClient(config.url, config.key, {
      cookieOptions: authCookieOptions,
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(values, headers) {
          for (const { name, value } of values) request.cookies.set(name, value);
          const updated = NextResponse.next({ request });
          for (const cookie of response.cookies.getAll()) updated.cookies.set(cookie);
          for (const {name,value,options} of values) updated.cookies.set(name,value,options);
          for (const [name,value] of response.headers) if (name !== "set-cookie" && !name.startsWith("x-middleware-")) updated.headers.set(name,value);
          for (const [name,value] of Object.entries(headers)) updated.headers.set(name,value);
          response = updated;
        }
      }
    });
    try { await supabase.auth.getUser(); } catch { /* Protected pages validate again and fail closed. */ }
  }
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
}

export const config = { matcher: ["/", "/prijava", "/registracija", "/radni-prostor/:path*", "/voice-lab", "/api/voice", "/meditation-studio", "/moj-studio", "/music-studio", "/moj-plan", "/api/meditation", "/api/customer-script", "/api/customer-voice", "/api/customer-music", "/admin", "/api/studio-admin", "/api/studio-membership-test", "/api/studio-usage"] };

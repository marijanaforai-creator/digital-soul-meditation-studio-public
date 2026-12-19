import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const type = params.get("type");
  const supabase = await createSupabaseServerClient();
  let ok = false;
  if (supabase) {
    try {
      if (code && code.length < 2048) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        ok = !error;
      } else if (tokenHash && tokenHash.length < 2048 && (type === "email" || type === "signup")) {
        const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
        ok = !error;
      }
    } catch { /* Invalid or expired confirmation link. */ }
  }
  const response = NextResponse.redirect(new URL(ok ? "/radni-prostor" : "/prijava?poruka=link", request.url));
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

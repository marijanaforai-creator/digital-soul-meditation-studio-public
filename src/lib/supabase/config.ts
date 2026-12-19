export function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url && key ? { url, key } : null;
}

export const authCookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/" };

export function authOrigin() {
  const configured = process.env.STUDIO_AUTH_ORIGIN;
  const vercelHost = process.env.VERCEL_BRANCH_URL || process.env.VERCEL_URL;
  return new URL(configured || (vercelHost ? `https://${vercelHost}` : "http://localhost:3000")).origin;
}

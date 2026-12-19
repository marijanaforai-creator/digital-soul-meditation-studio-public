"use server";

import { redirect } from "next/navigation";
import { authOrigin } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function credentials(form: FormData) {
  const email = form.get("email");
  const password = form.get("password");
  return { email: typeof email === "string" ? email.trim().toLowerCase() : "", password: typeof password === "string" ? password : "" };
}

function validEmail(email: string) { return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email); }

export async function signIn(form: FormData) {
  const { email, password } = credentials(form);
  if (!validEmail(email) || !password || password.length > 256) redirect("/prijava?poruka=podaci");
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/prijava?poruka=podesavanje");
  let success = false;
  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    success = !error && Boolean(data.session);
  } catch { /* Do not expose upstream errors or credentials. */ }
  if (!success) redirect("/prijava?poruka=neuspesna");
  redirect("/radni-prostor");
}

export async function signUp(form: FormData) {
  const { email, password } = credentials(form);
  if (!validEmail(email) || password.length < 10 || password.length > 256 || form.get("confirmPassword") !== password) redirect("/registracija?poruka=podaci");
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/registracija?poruka=podesavanje");
  let accepted = false;
  let signedIn = false;
  try {
    const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${authOrigin()}/auth/confirm` } });
    accepted = !error;
    signedIn = !error && Boolean(data.session);
  } catch { /* Keep provider internals private. */ }
  if (!accepted) redirect("/registracija?poruka=neuspesna");
  if (signedIn) redirect("/radni-prostor");
  redirect("/prijava?poruka=potvrda");
}

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    let ok = false;
    try { const { error } = await supabase.auth.signOut({ scope: "local" }); ok = !error; } catch { /* Fail without claiming logout. */ }
    if (!ok) redirect("/radni-prostor?poruka=odjava");
  }
  redirect("/prijava?poruka=odjavljena");
}

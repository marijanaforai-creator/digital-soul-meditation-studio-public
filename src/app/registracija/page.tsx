import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import SignInForm from "../auth/sign-in-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Registracija — Digital Soul Studio", robots: { index: false, follow: false } };
export default async function Register({ searchParams }: { searchParams: Promise<{ poruka?: string }> }) {
  const { poruka } = await searchParams;
  if (await getAuthenticatedUser()) redirect("/radni-prostor");
  return <SignInForm signup message={poruka}/>;
}

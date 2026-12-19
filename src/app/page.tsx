import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export default async function Home() {
  redirect(await getAuthenticatedUser() ? "/radni-prostor" : "/za-kreatore");
}

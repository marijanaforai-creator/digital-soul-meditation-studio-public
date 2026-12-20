import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import { isStudioOwner } from "@/lib/supabase/owner";
import {getMembership} from "@/lib/membership/server";
import Workspace from "./workspace";

export const dynamic = "force-dynamic";
export const metadata = { title: "Moj radni prostor — Digital Soul Studio", robots: { index: false, follow: false } };

export default async function WorkspacePage({ searchParams }: { searchParams: Promise<{ poruka?: string }> }) {
  const user = await getAuthenticatedUser();
  if (!user) redirect("/prijava");
  const { poruka } = await searchParams;
  const membership=await getMembership(user.id);
  return <Workspace membership={membership} email={user.email ?? "Korisnički nalog"} owner={isStudioOwner(user.id)} logoutError={poruka === "odjava"}/>;
}

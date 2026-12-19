import { getAuthenticatedUser } from "@/lib/supabase/server";
import { isStudioOwner } from "@/lib/supabase/owner";
import { generateVoice } from "@/lib/voice/generate";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user || !isStudioOwner(user.id)) {
    return Response.json({ error: "Privatni studio nije dostupan ovom nalogu." }, { status: user ? 403 : 401, headers: { "Cache-Control": "no-store" } });
  }
  return generateVoice(request);
}

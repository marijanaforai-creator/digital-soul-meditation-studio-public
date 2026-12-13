import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const studio = typeof body.studio === "string" ? body.studio.trim() : "";
    const message = typeof body.message === "string" ? body.message.trim() : "";

    if (name.length < 2 || name.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !studio || studio.length > 100 || message.length > 1200) {
      return NextResponse.json({ error: "Proverite unete podatke i pokušajte ponovo." }, { status: 400 });
    }

    const supabaseUrl = process.env.SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json({ error: "Forma još nije povezana sa bazom. Prijave će biti aktivirane uskoro." }, { status: 503 });
    }

    const response = await fetch(`${supabaseUrl.replace(/\/$/, "")}/rest/v1/creator_leads`, {
      method: "POST",
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal"
      },
      body: JSON.stringify({ name, email, studio, message: message || null, source: "creator_landing" }),
      cache: "no-store"
    });

    if (!response.ok) {
      return NextResponse.json({ error: "Prijava trenutno nije sačuvana. Pokušajte ponovo malo kasnije." }, { status: 502 });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Nešto nije u redu sa prijavom. Pokušajte ponovo." }, { status: 400 });
  }
}

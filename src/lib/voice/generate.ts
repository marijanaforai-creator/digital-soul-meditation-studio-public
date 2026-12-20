import { createHash, timingSafeEqual } from "node:crypto";

const MAX_TEXT = 1000;
const MAX_BODY = 8192;

function error(message: string, status: number) {
  return Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

function authorized(provided: string, expected: string) {
  if (!provided || provided.length > 256) return false;
  const hash = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(hash(provided), hash(expected));
}

type VoicePayload={text:string;model_id:"eleven_v3"|"eleven_v4";language_code:"sr";voice_settings?:{stability:number}};
const STABILITY={creative:0,natural:.5,robust:1} as const;
const DELIVERY={calm:"[calm]",gentle:"[softly]",slow:"[slowly]"} as const;
async function readPayload(request: Request): Promise<VoicePayload> {
  const reader = request.body?.getReader();
  if (!reader) throw new Error("missing body");
  const decoder = new TextDecoder();
  let body = "";
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY) {
        await reader.cancel();
        throw new Error("body too large");
      }
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
    const parsed: unknown = JSON.parse(body);
    if (typeof parsed !== "object" || parsed === null || !("text" in parsed) || typeof parsed.text !== "string") throw new Error("invalid text");
    const text = parsed.text.trim();
    if (!text || text.length > MAX_TEXT) throw new Error("invalid length");
    const options=parsed as Record<string,unknown>;
    const model=options.model??"eleven_v3",stability=options.stability??"default",delivery=options.delivery??"default";
    if(model!=="eleven_v3"&&model!=="eleven_v4")throw new Error("invalid model");
    if(typeof stability!=="string"||(stability!=="default"&&!Object.prototype.hasOwnProperty.call(STABILITY,stability)))throw new Error("invalid stability");
    if(typeof delivery!=="string"||(delivery!=="default"&&!Object.prototype.hasOwnProperty.call(DELIVERY,delivery)))throw new Error("invalid delivery");
    const payload:VoicePayload={text:delivery==="default"?text:`${DELIVERY[delivery as keyof typeof DELIVERY]} ${text}`,model_id:model,language_code:"sr"};
    if(stability!=="default")payload.voice_settings={stability:STABILITY[stability as keyof typeof STABILITY]};
    return payload;
  } finally {
    reader.releaseLock();
  }
}

export async function generateVoice(request: Request) {
  // Private proof of concept: never use this endpoint on production.
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voiceId = process.env.ELEVENLABS_VOICE_ID;
  const access = process.env.STUDIO_OWNER_ACCESS_CODE;
  if (process.env.VERCEL_ENV === "production" || !apiKey || !voiceId || !/^[A-Za-z0-9_-]{8,80}$/.test(voiceId) || !access || access.length < 24 || access.length > 256) {
    return error("Privatni studio još nije aktiviran. Podesi pristup i ElevenLabs na serveru.", 503);
  }
  if (!authorized(request.headers.get("x-studio-access") ?? "", access)) {
    return error("Pristupni kod nije ispravan.", 401);
  }
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return error("Nepodržan format zahteva.", 415);
  }
  let payload: VoicePayload;
  try {
    payload = await readPayload(request);
  } catch {
    return error("Unesi 1–1000 znakova i proveri izbor modela i podešavanja glasa.", 400);
  }

  try {
    const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": apiKey, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(45000)
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) return error("ElevenLabs je odbio pristup. Proveri API ključ, dozvole i pristup glasu.", 502);
      if (response.status === 429 || response.status === 402) return error("ElevenLabs je ograničio korišćenje. Proveri kredite i limit ključa.", 429);
      return error(payload.model_id==="eleven_v4"?"Eleven v4 nije uspeo da generiše zvuk. Proveri da li tvoj klon podržava ovaj model ili probaj v3.":"ElevenLabs nije uspeo da generiše zvuk. Proveri dostupnost glasa i modela.", 502);
    }
    if (!response.headers.get("content-type")?.toLowerCase().startsWith("audio/")) {
      return error("Servis nije vratio audio fajl.", 502);
    }
    const audio = await response.arrayBuffer();
    if (!audio.byteLength) return error("Servis je vratio prazan audio fajl.", 502);
    return new Response(audio, {
      headers: { "Content-Type": "audio/mpeg", "Cache-Control": "private, no-store", "Content-Disposition": 'attachment; filename="digital-soul-glas.mp3"', "X-Content-Type-Options": "nosniff" }
    });
  } catch {
    return error("Generisanje nije završeno. Proveri stanje u ElevenLabs pre ponovnog pokušaja.", 502);
  }
}

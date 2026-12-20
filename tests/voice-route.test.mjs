import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { generateVoice as POST } from "../src/lib/voice/generate.ts";

const code = "test-only-access-code-123456789";
const originalFetch = globalThis.fetch;
const names = ["ELEVENLABS_API_KEY", "ELEVENLABS_VOICE_ID", "STUDIO_OWNER_ACCESS_CODE", "VERCEL_ENV"];
const oldEnv = Object.fromEntries(names.map(name => [name, process.env[name]]));
let calls;

beforeEach(() => {
  process.env.ELEVENLABS_API_KEY = "mock-key";
  process.env.ELEVENLABS_VOICE_ID = "mock-voice-123";
  process.env.STUDIO_OWNER_ACCESS_CODE = code;
  process.env.VERCEL_ENV = "preview";
  calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    return new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "audio/mpeg" } });
  };
});
afterEach(() => {
  globalThis.fetch = originalFetch;
  for (const name of names) {
    if (oldEnv[name] === undefined) delete process.env[name];
    else process.env[name] = oldEnv[name];
  }
});

function request(body, access = code) {
  return new Request("https://preview.example.test/api/voice", { method: "POST", headers: { "content-type": "application/json", "x-studio-access": access }, body: JSON.stringify(body) });
}

test("missing provider credentials fail closed", async () => {
  delete process.env.ELEVENLABS_API_KEY;
  assert.equal((await POST(request({ text: "Test" }))).status, 503);
  assert.equal(calls.length, 0);
});
test("production cannot generate audio", async () => {
  process.env.VERCEL_ENV = "production";
  assert.equal((await POST(request({ text: "Test" }))).status, 503);
  assert.equal(calls.length, 0);
});
test("wrong access code cannot generate audio", async () => {
  assert.equal((await POST(request({ text: "Test" }, "wrong"))).status, 401);
  assert.equal(calls.length, 0);
});
test("short configured access code fails closed", async () => {
  process.env.STUDIO_OWNER_ACCESS_CODE = "short";
  assert.equal((await POST(request({ text: "Test" }, "short"))).status, 503);
  assert.equal(calls.length, 0);
});
test("empty, invalid and oversized inputs never charge provider", async () => {
  for (const text of ["", "   ", 42, "a".repeat(1001), "a".repeat(9000)]) {
    assert.equal((await POST(request({ text }))).status, 400);
  }
  assert.equal(calls.length, 0);
});
test("authorized audio uses only configured voice, Serbian model and valid text", async () => {
  const response = await POST(request({ text: "  Miran dan.  ", voice_id: "untrusted", model_id: "untrusted" }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "audio/mpeg");
  assert.match(response.headers.get("cache-control"), /no-store/);
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /mock-voice-123\?output_format=mp3_44100_128$/);
  assert.deepEqual(JSON.parse(calls[0].init.body), { text: "Miran dan.", model_id: "eleven_v3", language_code: "sr" });
  assert.deepEqual([...new Uint8Array(await response.arrayBuffer())], [1, 2, 3]);
});
test("provider limit is surfaced without exposing upstream response", async () => {
  globalThis.fetch = async () => new Response("sensitive upstream detail", { status: 429 });
  const response = await POST(request({ text: "Test" }));
  assert.equal(response.status, 429);
  assert.doesNotMatch(await response.text(), /sensitive upstream detail/);
});
test("non-audio provider response fails safely", async () => {
  globalThis.fetch = async () => new Response("not audio", { headers: { "content-type": "application/json" } });
  assert.equal((await POST(request({ text: "Test" }))).status, 502);
});
test("explicit v4, safe delivery and stability settings are supported", async () => {
  const response=await POST(request({text:"Miran glas.",model:"eleven_v4",stability:"robust",delivery:"calm",voice_id:"untrusted"}));
  assert.equal(response.status,200);
  assert.deepEqual(JSON.parse(calls[0].init.body),{text:"[calm] Miran glas.",model_id:"eleven_v4",language_code:"sr",voice_settings:{stability:1}});
  assert.match(calls[0].url,/mock-voice-123\?/);
});
test("unsupported model or options do not call paid provider", async () => {
  for(const options of [{model:"eleven_turbo_v2"},{stability:"toString"},{delivery:"__proto__"},{stability:0.7}]){
    assert.equal((await POST(request({text:"Test",...options}))).status,400);
  }
  assert.equal(calls.length,0);
});

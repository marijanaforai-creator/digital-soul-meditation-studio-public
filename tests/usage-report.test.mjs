import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {normalizeUsageReport,parseRate,estimateUsage,estimatePackage} from "../src/lib/membership/usage-core.ts";
import {PILOT_SCRIPT_COST,PILOT_VOICE_COST,pilotMusicCost} from "../src/lib/membership/pilot-core.ts";
const report={from:"2026-11-21T00:00:00Z",until:"2026-12-21T00:00:00Z",active_accounts:1,script:{requests:2,credits:20},voice:{requests:3,credits:60},music:{requests:2,credits:90,known_seconds:90,unknown_requests:0}};
const costs={script:PILOT_SCRIPT_COST,voice:PILOT_VOICE_COST,musicPerMinute:pilotMusicCost(60)};
test("report validation rejects malformed or negative data",()=>{
 assert.deepEqual(normalizeUsageReport(report),report);
 for(const r of [null,{}, {...report,active_accounts:-1},{...report,from:"not a date"},{...report,script:{requests:1,credits:-10}},{...report,music:{...report.music,known_seconds:91}},{...report,music:{...report.music,unknown_requests:3}}])assert.equal(normalizeUsageReport(r),null);
});
test("cost estimates do not substitute zero for missing rates",()=>{
 const rate={script:0.01,voice:0.2,music:0.6};
 const e=estimateUsage(report,rate);
 assert.ok(Math.abs(e.script-0.02)<1e-8);
 assert.ok(Math.abs(e.voice-0.6)<1e-8);
 assert.ok(Math.abs(e.music-0.9)<1e-8);
 assert.ok(Math.abs(e.total-1.52)<1e-8);
 assert.equal(estimateUsage(report,{...rate,voice:null}).total,null);
 assert.equal(estimateUsage({...report,music:{...report.music,unknown_requests:1}},rate).music,null);
 assert.equal(estimateUsage({...report,voice:{requests:0,credits:0}},{...rate,voice:null}).voice,0);
});
test("rate parsing allows comma decimals and explicit zero, rejects invalid or blank",()=>{
 assert.equal(parseRate("0,012345"),0.012345);
 assert.equal(parseRate("0"),0);
 for(const x of ["","-0.1","NaN","1e4","1,2.3","1001","0.0000001"])assert.equal(parseRate(x),null);
});
test("package model includes rollover exposure and separates other expenses",()=>{
 const rate={script:0.01,voice:0.2,music:0.6};
 const e=estimatePackage(300,9.9,rate,costs);
 assert.ok(Math.abs(e.ai-3)<1e-8);
 assert.ok(Math.abs(e.remaining-6.9)<1e-8);
 assert.ok(Math.abs(e.carryExposure-6)<1e-8);
 assert.equal(estimatePackage(900,19.9,{...rate,voice:null},costs),null);
 assert.ok(estimatePackage(900,19.9,{...rate,voice:1},costs).remaining<0);
});
test("SQL report only reads reserved AI ledger entries, not simulation or payment tables",()=>{
 const sql=readFileSync(new URL("../supabase/studio-usage-report.sql",import.meta.url),"utf8");
 assert.match(sql,/stable security invoker/);
 assert.match(sql,/kind in \('ai_script','ai_voice','ai_music'\) and delta<0/);
 assert.match(sql,/sum\(-delta::bigint\)/);
 assert.match(sql,/p_user_id is null or user_id=p_user_id/);
 assert.match(sql,/from public.studio_credit_ledger/);
 assert.match(sql,/revoke all on function .* from public,anon,authenticated/);
 assert.match(sql,/grant execute on function .* to service_role/);
 assert.doesNotMatch(sql,/\b(insert into|update public|delete from|studio_membership_test_accounts)\b/i);
});
test("cost report is an owner-only preview GET and does not call paid APIs",()=>{
 const route=readFileSync(new URL("../src/app/api/studio-usage/route.ts",import.meta.url),"utf8");
 assert.match(route,/isStudioOwner\(user.id\)/);
 assert.match(route,/adminAvailable\(user.id\)/);
 assert.match(route,/trustedClient\(user.id\)/);
 assert.match(route,/export async function GET/);
 assert.doesNotMatch(route,/export async function POST|elevenlabs|openai|stripe|paypal/i);
});

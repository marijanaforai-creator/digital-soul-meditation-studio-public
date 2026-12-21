import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {validateAdminMutation,adminPreview} from "../src/lib/membership/admin-core.ts";
const userId="4c3ed605-a2bb-4682-bd32-09a51c44ddf9",requestId="a719c240-6242-4d90-8ac3-4b7731de0201";
const valid={userId,requestId,delta:10,plan:null,reason:"  Test  "};
test("admin access constrained to the existing preview branch",()=>{
  assert.equal(adminPreview("preview","feature/creator-landing-and-leads"),true);
  for(const [env,branch] of [["production","feature/creator-landing-and-leads"],["preview","main"],[undefined,undefined]])assert.equal(adminPreview(env,branch),false);
});
test("admin mutation only accepts valid target, idempotency key, bounded integer, plan and reason",()=>{
  assert.deepEqual(validateAdminMutation({...valid,actorId:"spoofed"}),{...valid,reason:"Test"});
  assert.equal(validateAdminMutation({...valid,delta:-100000}).delta,-100000);
  assert.equal(validateAdminMutation({...valid,delta:0,plan:"pro"}).plan,"pro");
  for(const patch of [{userId:"bad"},{requestId:null},{delta:0},{delta:"10"},{delta:1.5},{delta:-100001},{delta:100001},{plan:"enterprise"},{reason:" "},{reason:"a".repeat(201)}])assert.equal(validateAdminMutation({...valid,...patch}),null);
});
test("admin SQL restricts mutation and preserves atomic audit, credit account lock and idempotency (static)",()=>{
  const sql=readFileSync(new URL("../supabase/studio-admin.sql",import.meta.url),"utf8");
  assert.match(sql,/begin;[\s\S]*commit;/);
  assert.match(sql,/studio_admin_audit enable row level security/);
  assert.match(sql,/revoke all on public\.studio_admin_audit from public,anon,authenticated/);
  assert.match(sql,/security definer set search_path=''/);
  assert.match(sql,/for update;/);
  assert.match(sql,/unique\(user_id,request_id\)/);
  assert.match(sql,/previous\.requested_plan is distinct from p_plan/);
  assert.match(sql,/if next_balance<0/);
  assert.match(sql,/grant execute on function public\.studio_admin_update\(uuid,uuid,uuid,integer,text,text\) to service_role/);
  assert.doesNotMatch(sql,/drop table|delete from|truncate table/i);
});
test("server API guards both reads and writes, verifies origin and never accepts a client owner",()=>{
  const route=readFileSync(new URL("../src/app/api/studio-admin/route.ts",import.meta.url),"utf8");
  assert.match(route,/getAuthenticatedUser\(\)/);
  assert.match(route,/!isStudioOwner\(user.id\)/);
  assert.equal((route.match(/await authorize\(\)/g)||[]).length,2);
  assert.match(route,/origin"\)!==authOrigin\(\)/);
  assert.match(route,/updateAdminAccount\(auth.user.id,input\)/);
});

import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {validateTestMutation,emptyTestState} from "../src/lib/membership/membership-test-core.ts";
const base={userId:"11111111-1111-1111-1111-111111111111",requestId:"22222222-2222-2222-2222-222222222222",expectedVersion:0,plan:null,amount:null};
test("only valid explicit test transitions accepted",()=>{
 for(const action of ["renew","end"])assert.ok(validateTestMutation({...base,action}));
 for(const plan of ["basic","pro"])assert.ok(validateTestMutation({...base,action:"start",plan}));
 assert.ok(validateTestMutation({...base,action:"spend",amount:20}));
 for(const invalid of [{action:"start",plan:"free"},{action:"spend",amount:-20},{action:"spend",amount:0},{action:"spend",amount:1801},{action:"spend",amount:1.5},{action:"renew",plan:"basic"},{action:"end",amount:5},{action:"renew",expectedVersion:-1},{action:"renew",userId:"x"}, {action:"payment"}])assert.equal(validateTestMutation({...base,...invalid}),null);
 assert.equal(emptyTestState.balance,0);
});
test("SQL is isolated, locks and checks repeated requests before mutations",()=>{
 const sql=readFileSync(new URL("../supabase/studio-membership-test.sql",import.meta.url),"utf8");
 assert.doesNotMatch(sql,/studio_credit_accounts|studio_credit_ledger|studio_admin_update/);
 assert.match(sql,/for update/);
 assert.match(sql,/unique\(user_id,request_id\)/);
 assert.ok(sql.indexOf("if found then")<sql.indexOf("if a.version<>"));
 assert.match(sql,/carry:=least\(a.balance,quota\)/);
 assert.match(sql,/next_balance:=carry\+quota/);
 assert.match(sql,/when 'basic' then 300 else 900/);
 assert.match(sql,/when 'basic' then 600 when 'pro' then 1800/);
 assert.match(sql,/revoke all on function .* from public,anon,authenticated/);
 assert.match(sql,/grant execute on function .* to service_role/);
});
test("test API is owner-only, preview-only and checks origin",()=>{
 const route=readFileSync(new URL("../src/app/api/studio-membership-test/route.ts",import.meta.url),"utf8");
 assert.match(route,/isStudioOwner\(user.id\)/);
 assert.match(route,/adminAvailable\(user.id\)/);
 assert.match(route,/request.headers.get\("origin"\)!==authOrigin\(\)/);
 assert.doesNotMatch(route,/elevenlabs|openai|stripe|paypal/i);
});

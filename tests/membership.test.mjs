import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {customerStorageScope,normalizeMembership,membershipFallback,PLANNED_PACKAGES,proposedPrice} from "../src/lib/membership/catalog.ts";

test("customer local projects use a separate namespace from private studio",()=>{
  assert.notEqual(customerStorageScope("user-a"),"user-a");
  assert.notEqual(customerStorageScope("user-a"),customerStorageScope("user-b"));
});
test("unconfigured ledger is not represented as a zero balance",()=>{
  assert.equal(membershipFallback().credits,null);
  assert.deepEqual(normalizeMembership(null,[]),{available:true,plan:"free",credits:0,history:[]});
  assert.equal(normalizeMembership({plan:"pro",credits:250},[]).credits,250);
  for(const account of [{plan:"invalid",credits:0},{plan:"free",credits:-1},{plan:"free",credits:1.5},{plan:"free",credits:"100"}])assert.equal(normalizeMembership(account,[]).available,false);
});
test("migration has account and ledger row policies, trusted adjustments and locking (static check)",()=>{
  const sql=readFileSync(new URL("../supabase/studio-credits.sql",import.meta.url),"utf8");
  assert.match(sql,/alter table public\.studio_credit_accounts enable row level security/);
  assert.match(sql,/alter table public\.studio_credit_ledger enable row level security/);
  assert.equal((sql.match(/for select to authenticated using \(\(select auth.uid\(\)\)=user_id\)/g)||[]).length,2);
  assert.match(sql,/from public,anon,authenticated;/);
  assert.match(sql,/grant execute on function .* to service_role;/);
  assert.match(sql,/for update;/);
  assert.match(sql,/unique\(user_id,request_id\)/);
  assert.match(sql,/if next_balance<0/);
});

test("planned package catalog stores proposed prices and monthly allowances without granting balance",()=>{
  assert.deepEqual(PLANNED_PACKAGES,{free:{priceCents:0,monthlyCredits:0},basic:{priceCents:990,monthlyCredits:300},pro:{priceCents:1990,monthlyCredits:900}});
  assert.match(proposedPrice("basic"),/9,90/);
  assert.equal(normalizeMembership({plan:"basic",credits:5},[]).credits,5);
  assert.equal(normalizeMembership({plan:"pro",credits:5},[]).credits,5);
});

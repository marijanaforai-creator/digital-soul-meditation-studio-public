import assert from "node:assert/strict";
import { test } from "node:test";
import { isStudioOwner } from "../src/lib/supabase/owner.ts";
const owner = "12345678-1234-1234-1234-123456789abc";
test("owner access requires exact configured UUID", () => {
  assert.equal(isStudioOwner(owner, owner), true);
  assert.equal(isStudioOwner("87654321-1234-1234-1234-123456789abc", owner), false);
  assert.equal(isStudioOwner(undefined, owner), false);
  assert.equal(isStudioOwner("bad", "bad"), false);
  assert.equal(isStudioOwner(owner, ""), false);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { assertRuntimeRolePrivileges, isNeonConnection, type RuntimeRolePrivileges } from "../lib/db/runtime-role";
import { runtimeRoleStatements } from "../scripts/neon-runtime-role";

test("Neon application connections reject every elevated privilege and missing results", () => {
  const safe: RuntimeRolePrivileges = { administrative: false, database_owner: false, database_create: false, schema_create_or_owner: false, object_owner: false, role_memberships: false };
  assert.doesNotThrow(() => assertRuntimeRolePrivileges(safe));
  for (const key of Object.keys(safe)) assert.throws(() => assertRuntimeRolePrivileges({ ...safe, [key]: true }), /restricted application role/);
  assert.throws(() => assertRuntimeRolePrivileges(undefined));
  assert.throws(() => assertRuntimeRolePrivileges({} as RuntimeRolePrivileges));
  assert.equal(isNeonConnection("postgresql://app:fixture@ep-example-pooler.ap-southeast-1.aws.neon.tech/db"), true);
  assert.equal(isNeonConnection("postgresql://app:fixture@127.0.0.1/db"), false);
  assert.equal(isNeonConnection("postgresql://app:fixture@neon.tech.example.com/db"), false);
});

test("setup rejects SQL injection, weak password input and another database", () => {
  const password = "a".repeat(64);
  assert.doesNotThrow(() => runtimeRoleStatements("reservation_system_dev", password));
  assert.throws(() => runtimeRoleStatements("production", password));
  assert.throws(() => runtimeRoleStatements("reservation_system_dev", "weak"));
  assert.throws(() => runtimeRoleStatements("reservation_system_dev", "'; DROP DATABASE example; --"));
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { invitationEmailSchema, invitationPasswordSchema, invitationTokenSchema } from "../lib/administrator-invitations";
test("invitation inputs reject URL injection, malformed secrets and mismatched passwords", () => {
  assert.equal(invitationEmailSchema.parse(" staff@example.test "), "staff@example.test");
  for (const token of ["", "a".repeat(42), "a".repeat(44), "?token=" + "a".repeat(43), "https://foreign.test/"]) assert.equal(invitationTokenSchema.safeParse(token).success, false);
  assert.equal(invitationTokenSchema.safeParse("a".repeat(43)).success, true);
  for (const email of ["staff\n@example.test", "not-an-email", "a".repeat(255) + "@example.test"]) assert.equal(invitationEmailSchema.safeParse(email).success, false);
  assert.equal(invitationPasswordSchema.safeParse({ password: "password-123", confirmPassword: "different" }).success, false);
  assert.equal(invitationPasswordSchema.safeParse({ password: "short", confirmPassword: "short" }).success, false);
  assert.equal(invitationPasswordSchema.safeParse({ password: "password-123", confirmPassword: "password-123" }).success, true);
});

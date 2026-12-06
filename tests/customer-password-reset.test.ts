import assert from "node:assert/strict";
import { test } from "node:test";
import { zodResolver } from "@hookform/resolvers/zod";
import { customerPasswordResetSchema } from "../lib/customer-password-reset";

test("password reset validates only the email field and rejects empty or malformed addresses", async () => {
  const resolve = zodResolver(customerPasswordResetSchema);
  for (const [email, message] of [["   ", "メールアドレスを入力してください。"], ["invalid", "メールアドレスの形式を確認してください。"]]) {
    const result = await resolve({ email }, undefined, { fields: {}, shouldUseNativeValidation: false });
    assert.deepEqual(result.values, {});
    assert.equal(result.errors.email?.message, message);
    assert.deepEqual(Object.keys(result.errors), ["email"]);
  }
});

test("password reset trims the recipient and never includes the login password", () => {
  assert.deepEqual(customerPasswordResetSchema.parse({ email: " member@example.test ", password: "private-login-password" }), { email: "member@example.test" });
});

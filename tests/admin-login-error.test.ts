import assert from "node:assert/strict";
import { test } from "node:test";
import { adminLoginErrorMessage } from "../lib/admin-login-error";

test("Firebase throttling explains temporary restriction without inventing an unlock time", () => {
  const message = adminLoginErrorMessage({ code: "auth/too-many-requests" });
  assert.match(message, /一時的に制限/);
  assert.match(message, /時間をおいて/);
  assert.doesNotMatch(message, /\d|パスワードが正しくありません/);
});

test("credential failures do not reveal whether an account exists or is disabled", () => {
  const expected = "メールアドレスまたはパスワードが正しくありません。";
  for (const code of ["auth/invalid-credential", "auth/wrong-password", "auth/user-not-found", "auth/user-disabled"]) {
    assert.equal(adminLoginErrorMessage({ code, message: "private Firebase details" }), expected);
  }
});

test("network and bot-verification failures give distinct recovery instructions", () => {
  assert.match(adminLoginErrorMessage({ code: "auth/network-request-failed" }), /ネットワーク接続/);
  for (const code of ["auth/captcha-check-failed", "auth/missing-recaptcha-token", "auth/invalid-recaptcha-token"]) {
    assert.match(adminLoginErrorMessage({ code }), /画面を再読み込み/);
  }
});

test("unexpected Firebase responses never display raw errors or account details", () => {
  for (const error of [undefined, null, "private details", new Error("secret"), { code: "auth/internal-error", message: "token=private email=private@example.test" }, { code: 429 }]) {
    assert.equal(adminLoginErrorMessage(error), "ログインできませんでした。しばらく時間をおいてから、もう一度お試しください。");
  }
});

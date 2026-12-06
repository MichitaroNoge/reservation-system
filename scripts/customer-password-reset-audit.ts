import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, type Page } from "playwright-core";
import { base, isolate } from "./performance/browser-support";

// Run against the existing isolated fixture server; Firebase requests stay mocked.
async function main() {
  const folder = ".tmp/visual-audit/customer-password-reset";
  await mkdir(folder, { recursive: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const records: object[] = [];
  const capture = async (page: Page, name: string) => {
    await page.evaluate(() => document.fonts.ready);
    const width = page.viewportSize()!.width;
    const layout = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      clipped: [...document.querySelectorAll<HTMLElement>("button,h1,[role=dialog] h2")]
        .filter(el => el.offsetWidth > 2 && el.offsetHeight > 2)
        .filter(el => el.scrollWidth > el.clientWidth + 2).map(el => el.textContent),
    }));
    assert.ok(layout.scroll <= width + 1, `${name}: page overflow`);
    assert.deepEqual(layout.clipped, [], `${name}: clipped labels`);
    await page.screenshot({ path: `${folder}/${name}-${width}.png`, fullPage: true });
    records.push({ name, width, layout });
    await writeFile(`${folder}/results.json`, JSON.stringify(records, null, 2));
    console.log(`${name} ${width} OK`);
  };
  try {
    for (const width of [1280, 390, 320]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: "block" });
      await isolate(context);
      const requests: { email: string; requestType: string; password?: string }[] = [];
      let response: "success" | "error" | "hold" = "success";
      let logins = 0;
      let release = () => {};
      await context.route("https://identitytoolkit.googleapis.com/**", async route => {
        const body = route.request().postDataJSON() as typeof requests[number] | null;
        if (new URL(route.request().url()).pathname.endsWith(":signInWithPassword")) logins++;
        if (body?.requestType !== "PASSWORD_RESET") return route.fallback();
        requests.push(body);
        assert.equal(body.password, undefined, "reset request must not contain the login password");
        if (response === "hold") await new Promise<void>(resolve => { release = resolve; });
        await route.fulfill(response === "error"
          ? { status: 400, json: { error: { message: "TOO_MANY_ATTEMPTS_TRY_LATER" } } }
          : { json: {} });
      });
      const page = await context.newPage();
      page.setDefaultTimeout(25000); page.setDefaultNavigationTimeout(120000);
      page.on("dialog", dialog => void dialog.accept());
      const errors: string[] = [];
      page.on("pageerror", error => errors.push(error.message));
      const trigger = page.getByRole("button", { name: "パスワードをお忘れですか？", exact: true });
      const resetDialog = () => page.getByRole("dialog");
      const resetEmail = () => resetDialog().getByLabel(/^登録したメールアドレス/);
      await page.goto(base + "/login");
      await trigger.click();
      await resetEmail().waitFor();
      assert.equal(requests.length, 0, "opening the reset form must not send mail");
      assert.equal(await resetEmail().inputValue(), "");
      await resetDialog().getByRole("button", { name: "再設定メールを送信", exact: true }).click();
      await resetDialog().getByRole("alert").filter({ hasText: "メールアドレスを入力" }).waitFor();
      assert.equal(requests.length, 0);
      await capture(page, "required-email");
      await resetDialog().getByRole("button", { name: "戻る", exact: true }).click();
      assert.equal(await trigger.evaluate(el => el === document.activeElement), true);
      const loginEmail = page.getByLabel(/^メールアドレス/);
      const loginPassword = page.getByLabel(/^パスワード/);
      await loginEmail.fill("member@example.test"); await loginPassword.fill("kept-login-password");
      await trigger.click();
      assert.equal(await resetEmail().inputValue(), "member@example.test");
      await resetEmail().fill("invalid");
      await resetDialog().getByRole("button", { name: "再設定メールを送信", exact: true }).click();
      await resetDialog().getByRole("alert").filter({ hasText: "形式を確認" }).waitFor();
      assert.equal(requests.length, 0);
      await capture(page, "invalid-email");
      await resetEmail().fill(" reset@example.test ");
      response = "hold";
      await resetDialog().getByRole("button", { name: "再設定メールを送信", exact: true }).click();
      const sending = resetDialog().getByRole("button", { name: "送信中…", exact: true });
      await sending.waitFor();
      assert.equal(await sending.isDisabled(), true);
      await page.waitForFunction(() => document.querySelector('[role=dialog] form')?.getAttribute("aria-busy") === "true");
      assert.equal(requests.length, 1);
      assert.equal(requests[0].email, "reset@example.test");
      await sending.evaluate(button => (button as HTMLButtonElement).click());
      await page.keyboard.press("Escape"); await page.mouse.click(2, 2);
      assert.equal(await resetDialog().count(), 1, "sending cannot be dismissed");
      assert.equal(requests.length, 1, "double submit must not send twice");
      await capture(page, "sending");
      release();
      await resetDialog().getByRole("heading", { name: "再設定メールを送信しました", exact: true }).waitFor();
      await capture(page, "sent");
      await resetDialog().getByRole("button", { name: "入力し直す", exact: true }).click();
      assert.equal((await resetEmail().inputValue()).trim(), "reset@example.test");
      await resetEmail().fill("retry@example.test");
      response = "error";
      await resetDialog().getByRole("button", { name: "再設定メールを送信", exact: true }).click();
      await resetDialog().getByRole("alert").filter({ hasText: /制限|送信回数/ }).waitFor();
      assert.equal(await resetEmail().inputValue(), "retry@example.test");
      assert.equal(requests.length, 2);
      await capture(page, "send-error");
      response = "success";
      await resetDialog().getByRole("button", { name: "再設定メールを送信", exact: true }).click();
      await resetDialog().getByRole("heading", { name: "再設定メールを送信しました", exact: true }).waitFor();
      assert.equal(requests.length, 3);
      await resetDialog().getByRole("button", { name: "ログインに戻る", exact: true }).click();
      assert.equal(await loginEmail.inputValue(), "member@example.test");
      assert.equal(await loginPassword.inputValue(), "kept-login-password");
      assert.equal(logins, 0, "reset submission must not submit the parent login form");
      await trigger.click();
      assert.equal(await resetEmail().inputValue(), "member@example.test");
      assert.equal(requests.length, 3, "reopening must not resend");
      await page.keyboard.press("Escape");
      await page.goto(base + "/reserve");
      await page.getByRole("button", { name: "次へ", exact: true }).click();
      await page.getByRole("button", { name: "次へ", exact: true }).click();
      await page.getByLabel(/^利用日/).fill("2099-12-15");
      await page.getByLabel(/^開始時間/).selectOption("12:15"); await page.getByLabel(/^人数/).fill("8");
      await page.getByRole("button", { name: "次へ", exact: true }).click();
      await trigger.click(); await resetEmail().waitFor();
      assert.equal(requests.length, 3);
      await capture(page, "booking-reset");
      await resetDialog().getByRole("button", { name: "戻る", exact: true }).click();
      await page.getByRole("button", { name: "戻る", exact: true }).click();
      assert.equal(await page.getByLabel(/^利用日/).inputValue(), "2099-12-15");
      assert.equal(await page.getByLabel(/^開始時間/).inputValue(), "12:15");
      assert.equal(await page.getByLabel(/^人数/).inputValue(), "8");
      await page.goto(base + "/login");
      await page.getByLabel(/^メールアドレス/).fill("member@example.test");
      await page.getByLabel(/^パスワード/).fill("fixture-password");
      await page.getByRole("button", { name: "ログイン", exact: true }).last().click();
      await context.route("**/api/accounts/me/login-methods", route => route.fulfill({ json: { password: true, google: false, googleEmail: null, canLinkWithoutPassword: false } }));
      await page.getByRole("button", { name: "お客様情報・パスワード変更", exact: true }).click();
      await trigger.click(); await resetEmail().waitFor();
      assert.equal(await resetEmail().inputValue(), "member@example.test");
      assert.equal(await resetEmail().getAttribute("readonly"), "");
      assert.equal(await resetDialog().locator("[data-field-requirement]").count(), 0);
      await capture(page, "settings-reset");
      await resetDialog().getByRole("button", { name: "再設定メールを送信", exact: true }).click();
      await resetDialog().getByRole("button", { name: "設定に戻る", exact: true }).waitFor();
      assert.equal(requests.length, 4);
      await resetDialog().getByRole("button", { name: "設定に戻る", exact: true }).click();
      assert.deepEqual(errors, []);
      await context.close();
    }
    console.log(JSON.stringify({ checks: records.length, issues: 0 }));
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });

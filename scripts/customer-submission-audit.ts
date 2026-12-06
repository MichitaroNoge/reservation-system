import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, type Page, type Route } from "playwright-core";
import { base, isolate } from "./performance/browser-support";

/** npm run perf -- server development 100 --visual (isolated PGlite and synthetic identities). */
async function main() {
  const folder = ".tmp/visual-audit/customer-submission";
  await mkdir(folder, { recursive: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const records: object[] = [];
  const capture = async (page: Page, name: string, width: number) => {
    const dialog = page.getByRole("dialog");
    await dialog.waitFor();
    const layout = await dialog.evaluate(el => {
      const r = el.getBoundingClientRect();
      return { x: r.x, right: r.right, top: r.top, bottom: r.bottom, overflow: el.scrollWidth > el.clientWidth, buttons: [...el.querySelectorAll("footer button")].map(b => { const r = b.getBoundingClientRect(); return { height: r.height, x: r.x, right: r.right }; }) };
    });
    assert.ok(layout.x >= 0 && layout.right <= width && layout.top >= 0 && layout.bottom <= 900 && !layout.overflow, `${name}/${width}: dialog fits`);
    assert.ok(layout.buttons.every(b => b.height >= 44 && b.x >= 0 && b.right <= width));
    assert.ok(layout.buttons[0].right < layout.buttons[1].x, "back is left of submit");
    await page.screenshot({ path: `${folder}/${name}-${width}.png` });
    const content = dialog.getByRole("region", { name: "確認する内容", exact: true });
    await content.focus();
    await content.evaluate(el => { el.scrollTop = el.scrollHeight; });
    assert.ok(await content.evaluate(el => el.scrollHeight - el.scrollTop <= el.clientHeight + 1), "all reviewed content can be scrolled into view");
    const footer = await dialog.locator("footer").boundingBox();
    const region = await content.boundingBox();
    assert.ok(footer && region && region.y + region.height <= footer.y + 1, "content does not overlap actions");
    await page.screenshot({ path: `${folder}/${name}-end-${width}.png` });
    records.push({ name, width, layout });
  };
  try {
    for (const width of [390, 1280, 320, 768]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: "block" });
      await isolate(context);
      const page = await context.newPage();
      page.setDefaultTimeout(60000); page.setDefaultNavigationTimeout(120000);
      const posts: { path: string; body: Record<string, unknown> }[] = [];
      let respond: ((route: Route) => Promise<void>) | null = null;
      await page.route("**/api/**", async route => {
        if (route.request().method() !== "POST") return route.fallback();
        posts.push({ path: new URL(route.request().url()).pathname, body: route.request().postDataJSON() });
        if (respond) return respond(route);
        return route.fallback();
      });
      await page.goto(base + "/login");
      await page.getByLabel(/^メールアドレス/).fill("member@example.test");
      await page.getByLabel(/^パスワード/).fill("fixture-password");
      await page.getByRole("button", { name: "ログイン", exact: true }).last().click();
      await page.getByRole("heading", { name: "お手続きを選択", exact: true }).waitFor();

      // A review and its back/escape actions never send a request.
      await page.getByRole("button", { name: /予約確認・変更・キャンセル/ }).click();
      await page.getByRole("button", { name: "予約内容変更申請", exact: true, disabled: false }).first().click();
      await page.getByLabel(/^変更理由/).fill("変更理由の一行目\n二行目と長文" + "確認".repeat(100));
      const people = page.getByLabel(/^人数/);
      const originalPeople = Number(await people.inputValue());
      await people.fill(String(originalPeople + 1));
      const before = posts.length;
      await page.getByRole("button", { name: "申請内容を確認", exact: true }).click();
      await page.getByRole("dialog").getByText("変更希望内容", { exact: true }).waitFor();
      assert.ok((await page.getByRole("dialog").innerText()).includes(`${originalPeople + 1}名`));
      await capture(page, "change", width);
      await page.getByRole("dialog").getByRole("button", { name: "戻る", exact: true }).click();
      assert.equal(await people.inputValue(), String(originalPeople + 1));
      assert.equal(await page.evaluate(() => document.activeElement?.textContent), "申請内容を確認");
      await people.fill(String(originalPeople + 2));
      await page.getByRole("button", { name: "申請内容を確認", exact: true }).click();
      assert.ok((await page.getByRole("dialog").innerText()).includes(`${originalPeople + 2}名`));
      await page.keyboard.press("Escape");
      assert.equal(posts.length, before);

      if ([390, 1280].includes(width)) {
        await page.getByRole("button", { name: "申請内容を確認", exact: true }).click();
        // A delayed failure exercises duplicate-click protection and blocks back/escape.
        let release!: () => void;
        const hold = new Promise<void>(resolve => { release = resolve; });
        respond = async route => { await hold; await route.fulfill({ status: 503, json: { error: "検証用の送信失敗。もう一度お試しください。" } }); };
        await page.getByRole("dialog").getByRole("button", { name: "変更を申請", exact: true }).click();
        await page.waitForFunction(() => !!document.querySelector('[role="dialog"] footer button:disabled'));
        await page.keyboard.press("Escape");
        assert.equal(await page.getByRole("dialog").count(), 1);
        assert.equal(posts.length, before + 1);
        release();
        await page.getByRole("dialog").getByRole("alert").waitFor();
        await capture(page, "change-failure", width);
        respond = null;
        await page.getByRole("dialog").getByRole("button", { name: "変更を申請", exact: true }).click();
        await page.getByRole("heading", { name: "予約内容変更申請を受け付けました", exact: true }).waitFor();
        assert.equal(posts.at(-1)?.body.requestedPeople, originalPeople + 2);

        await page.goto(base + "/customer/reservations");
        await page.getByRole("button", { name: "本予約への変更申請", exact: true, disabled: false }).first().click();
        assert.equal(await page.getByRole("button", { name: "申請内容を確認", exact: true }).isDisabled(), true);
        await page.getByRole("checkbox").check();
        const count = posts.length;
        await page.getByRole("button", { name: "申請内容を確認", exact: true }).click();
        await page.getByRole("dialog").getByText("仮予約から本予約への変更", { exact: true }).waitFor();
        await capture(page, "confirmed-change", width);
        assert.equal(posts.length, count);
        // Keep the single temporary fixture available at every viewport.
        respond = async route => route.fulfill({ json: { reservation: { id: route.request().postDataJSON().reservationId } } });
        await page.getByRole("dialog").getByRole("button", { name: "本予約への変更を申請", exact: true }).click();
        await page.getByRole("heading", { name: "本予約への変更申請を受け付けました", exact: true }).waitFor();
        respond = null;
        assert.equal((posts.at(-1)?.body.cancellationPolicyAgreement as { accepted: boolean }).accepted, true);

        await page.goto(base + "/customer/reservations");
        await page.getByRole("button", { name: "キャンセル申請", exact: true, disabled: false }).first().click();
        await page.getByRole("button", { name: "申請内容を確認", exact: true }).click();
        await page.getByRole("dialog").getByText("この予約のキャンセル", { exact: true }).waitFor();
        await capture(page, "cancellation", width);
        const feeWarning = await page.getByRole("dialog").getByRole("alert").count();
        await page.getByRole("dialog").getByRole("button", { name: /確認して申請|キャンセルを申請/ }).click();
        await page.getByRole("heading", { name: "キャンセル申請を受け付けました", exact: true }).waitFor();
        assert.equal(posts.at(-1)?.body.cancellationFeeAcknowledged, !!feeWarning);

        for (const group of [false, true]) {
          await page.goto(base + "/reserve");
          if (group) await page.getByRole("button", { name: /旅行会社様専用 団体予約/ }).click();
          await page.getByRole("button", { name: "次へ", exact: true }).click();
          await page.getByRole("button", { name: "次へ", exact: true }).click();
          await page.getByLabel(/^利用日/).fill("2099-12-15");
          await page.getByLabel(/^開始時間/).selectOption("12:15");
          await page.getByLabel(/^人数/).fill("8");
          await page.getByRole("button", { name: "次へ", exact: true }).click();
          await page.getByRole("heading", { name: "お客様情報", exact: true }).waitFor();
          if (group) {
            for (const [label, value] of [["予約担当者名", "担当者テスト"], ["当日責任者名", "当日テスト"], ["当日責任者携帯番号", "09000000001"], ["団体名", "確認旅行団体"], ["団体ふりがな", "かくにんりょこうだんたい"], ["T/C", "2"], ["D/G", "1"]]) await page.getByLabel(new RegExp("^" + label)).fill(value);
            await page.getByLabel(/^団体種別/).selectOption("企業・法人");
          }
          await page.getByLabel(/^備考/).fill("確認用備考\n改行あり");
          await page.getByRole("checkbox").check();
          const count = posts.length;
          await page.getByRole("button", { name: "申請内容を確認", exact: true }).click();
          await page.getByRole("dialog").getByText("同意済み", { exact: true }).waitFor();
          if (group) await page.getByRole("dialog").getByText("確認旅行団体", { exact: true }).waitFor();
          await capture(page, group ? "group-booking" : "booking", width);
          assert.equal(posts.length, count);
          await page.getByRole("dialog").getByRole("button", { name: "戻る", exact: true }).click();
          assert.equal(await page.getByLabel(/^備考/).inputValue(), "確認用備考\n改行あり");
          await page.getByRole("button", { name: "申請内容を確認", exact: true }).click();
          await page.getByRole("dialog").getByRole("button", { name: "予約を申請", exact: true }).click();
          await page.getByRole("heading", { name: "予約申請を受け付けました", exact: true }).waitFor();
        }
      }

      await page.goto(base + "/contact");
      await page.locator("#email").fill(`review-${width}@example.test`);
      await page.locator("#category").selectOption("other");
      await page.locator("#subject").fill("最終確認テスト");
      await page.locator("#body").fill("送信前の確認\n二行目" + "長い文章".repeat(100));
      const count = posts.length;
      await page.getByRole("button", { name: "送信内容を確認", exact: true }).click();
      await page.getByRole("dialog").getByText("最終確認テスト", { exact: true }).waitFor();
      await capture(page, "inquiry", width);
      assert.equal(posts.length, count);
      await page.getByRole("dialog").getByRole("button", { name: "戻る", exact: true }).click();
      assert.equal(await page.locator("#subject").inputValue(), "最終確認テスト");
      await page.locator("#subject").fill("修正後の件名");
      await page.getByRole("button", { name: "送信内容を確認", exact: true }).click();
      respond = async route => route.fulfill({ status: 503, json: { error: "検証用のお問い合わせ送信失敗" } });
      await page.getByRole("dialog").getByRole("button", { name: "問い合わせを送信", exact: true }).click();
      await page.getByRole("dialog").getByRole("alert").waitFor();
      const failed = posts.at(-1)!;
      respond = null;
      await page.getByRole("dialog").getByRole("button", { name: "同じ内容で再試行", exact: true }).click();
      await page.getByRole("heading", { name: "お問い合わせを受け付けました", exact: true }).waitFor();
      assert.equal(posts.at(-1)?.body.requestKey, failed.body.requestKey);
      assert.equal(posts.at(-1)?.body.subject, "修正後の件名");

      if ([390, 1280].includes(width)) {
        await page.goto(base + "/contact");
        await page.locator("#category").selectOption("availability");
        await page.locator("#meal-date").fill("2099-12-20");
        await page.locator("#meal-start-time").fill("13:15");
        await page.locator("#inquiry-people").fill("12");
        await page.getByRole("button", { name: "送信内容を確認", exact: true }).click();
        await page.getByRole("dialog").getByText("12名", { exact: true }).waitFor();
        await capture(page, "availability-inquiry", width);
        await page.keyboard.press("Escape");
        assert.equal(await page.locator("#meal-date").inputValue(), "2099-12-20");

        await page.goto(base + "/customer/reservations");
        await page.getByRole("link", { name: "この予約について問い合わせる", exact: true }).first().click();
        await page.locator("#subject").fill("予約についての確認");
        await page.locator("#body").fill("予約番号と内容を確認します。");
        await page.getByRole("button", { name: "送信内容を確認", exact: true }).click();
        await page.getByRole("dialog").getByText("予約番号", { exact: true }).waitFor();
        await capture(page, "reservation-inquiry", width);

        const anonymous = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: "block" });
        await isolate(anonymous);
        const guest = await anonymous.newPage();
        guest.setDefaultTimeout(60000);
        await guest.goto(base + "/contact");
        await guest.locator("#name").fill("未ログインの確認者");
        await guest.locator("#email").fill(`anonymous-${width}@example.test`);
        await guest.locator("#category").selectOption("other");
        await guest.locator("#subject").fill("未ログインの問い合わせ");
        await guest.locator("#body").fill("入力内容の最終確認です。");
        await guest.getByRole("button", { name: "送信内容を確認", exact: true }).click();
        await capture(guest, "anonymous-inquiry", width);
        await guest.getByRole("dialog").getByRole("button", { name: "問い合わせを送信", exact: true }).click();
        await guest.getByRole("heading", { name: "お問い合わせを受け付けました", exact: true }).waitFor();
        await anonymous.close();
      }
      await context.close();
    }
  } finally {
    await writeFile(`${folder}/results.json`, JSON.stringify(records, null, 2));
    await browser.close();
  }
  console.log(`Passed ${records.length} submission review screen checks.`);
}
void main().catch(error => { console.error(error); process.exitCode = 1; });

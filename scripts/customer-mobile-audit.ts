import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, type Page } from "playwright-core";
import { base, isolate } from "./performance/browser-support";
import { measureFormLayout } from "./visual-audit-layout";

/** Uses the existing isolated fixture server: npm run perf -- server development 100 --visual. */
async function main() {
  const folder = ".tmp/visual-audit/customer-mobile";
  await mkdir(folder, { recursive: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const records: object[] = [];
  const capture = async (page: Page, name: string, width: number) => {
    await page.evaluate(() => document.fonts.ready);
    await page.getByRole("contentinfo", { name: "画面の操作" }).waitFor();
    const layout = await page.evaluate(() => {
      const footer = document.querySelector<HTMLElement>('footer[aria-label="画面の操作"]')!;
      const buttons = [...footer.querySelectorAll<HTMLElement>("button,a")].map(el => {
        const r = el.getBoundingClientRect();
        return { text: el.textContent, x: r.x, y: r.y, right: r.right, height: r.height };
      });
      const scrollers = [...document.querySelectorAll<HTMLElement>("main *,section *,[role=dialog] *")].filter(el => {
        const r = el.getBoundingClientRect();
        return r.width && r.height && /auto|scroll/.test(getComputedStyle(el).overflowX) && el.scrollWidth > el.clientWidth + 1;
      }).map(el => el.tagName + "." + el.className);
      const inputs = [...document.querySelectorAll<HTMLElement>("input:not([type=checkbox]):not([type=radio]),select,textarea")].filter(el => el.getBoundingClientRect().width).map(el => parseFloat(getComputedStyle(el).fontSize));
      return { width: innerWidth, scrollWidth: document.documentElement.scrollWidth, buttons, scrollers, inputs };
    });
    assert.ok(layout.scrollWidth <= width, `${name}/${width}: page overflow`);
    assert.deepEqual(layout.scrollers, [], `${name}/${width}: nested horizontal scrolling`);
    assert.deepEqual(await page.evaluate(measureFormLayout), [], `${name}/${width}: form boundary`);
    for (const b of layout.buttons) {
      assert.ok(b.height >= 44 && b.x >= 0 && b.right <= width, `${name}/${width}: button size/position`);
    }
    if (layout.buttons.length === 2) {
      assert.equal(layout.buttons[0].text, "戻る");
      assert.ok(layout.buttons[0].right < layout.buttons[1].x, `${name}/${width}: back left, primary right`);
    }
    if (width < 640) for (const size of layout.inputs) assert.ok(size >= 16, `${name}/${width}: mobile input font`);
    await page.screenshot({ path: `${folder}/${name}-${width}.png`, fullPage: true });
    records.push({ name, ...layout });
  };
  try {
    for (const width of [320, 390, 639, 640, 767, 768, 1280]) {
      const context = await browser.newContext({ viewport: { width, height: width < 640 ? 844 : 900 }, serviceWorkers: "block" });
      await isolate(context);
      const page = await context.newPage();
      page.setDefaultTimeout(60000); page.setDefaultNavigationTimeout(120000);
      await page.goto(base + "/reserve");
      await page.getByRole("heading", { name: "利用者区分を選択", exact: true }).waitFor();
      await capture(page, "booking-category", width);
      await page.getByRole("button", { name: "次へ", exact: true }).click();
      await page.getByRole("heading", { name: "予約種別を選択", exact: true }).waitFor();
      await capture(page, "booking-type", width);
      await page.getByRole("button", { name: "次へ", exact: true }).click();
      await page.getByRole("heading", { name: "日時と人数", exact: true }).waitFor();
      await page.getByRole("button", { name: "次へ", exact: true }).waitFor();
      await page.waitForFunction(() => !document.querySelector<HTMLButtonElement>('button[form="customer-booking-schedule"]')?.disabled);
      await page.getByRole("button", { name: "次へ", exact: true }).click();
      assert.equal(await page.locator('#customer-booking-schedule [aria-invalid="true"]').count(), 3);
      await capture(page, "schedule-errors", width);
      await page.getByLabel(/^利用日/).fill("2099-12-15");
      await page.getByLabel(/^開始時間/).selectOption("12:15");
      await page.getByLabel(/^人数/).fill("8");
      await capture(page, "schedule", width);
      await page.getByRole("button", { name: "次へ", exact: true }).click();
      await page.getByRole("button", { name: "ログイン", exact: true }).last().waitFor();
      await capture(page, "booking-login", width);
      await page.getByRole("button", { name: "戻る", exact: true }).click();
      assert.equal(await page.getByLabel(/^利用日/).inputValue(), "2099-12-15");
      assert.equal(await page.getByLabel(/^人数/).inputValue(), "8");

      await page.goto(base + "/login");
      await page.getByLabel(/^メールアドレス/).fill("member@example.test");
      await page.getByLabel(/^パスワード/).fill("fixture-password");
      await page.getByRole("button", { name: "ログイン", exact: true }).last().click();
      await page.getByRole("heading", { name: "お手続きを選択", exact: true }).waitFor();
      await page.getByRole("button", { name: /予約確認・変更・キャンセル/ }).click();
      await page.getByRole("button", { name: /^RSV-\d+の予約内容の詳細$/ }).first().waitFor();
      await capture(page, "reservations", width);
      await page.getByRole("button", { name: /^RSV-\d+の予約内容の詳細$/ }).first().click();
      await page.getByRole("dialog").waitFor();
      assert.ok(await page.getByRole("dialog").evaluate(el => el.scrollWidth <= el.clientWidth));
      await page.screenshot({ path: `${folder}/reservation-detail-${width}.png` });
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "キャンセル申請", exact: true, disabled: false }).first().click();
      await page.getByRole("heading", { name: "キャンセル申請", exact: true }).waitFor();
      await capture(page, "cancellation", width);
      await page.getByRole("button", { name: "キャンセルを申請", exact: true }).click();
      await page.getByRole("dialog").waitFor();
      await page.getByRole("dialog").getByRole("button", { name: "戻る", exact: true }).click();
      await page.getByRole("button", { name: "戻る", exact: true }).click();

      await page.goto(base + "/contact/history");
      const detailLink = page.getByRole("link", { name: width < 768 ? /詳細を見る/ : /^INQ-/ }).first();
      await detailLink.waitFor();
      await capture(page, "inquiry-history", width);
      assert.equal(await page.getByRole("table").count(), width < 768 ? 0 : 1);
      await detailLink.click();
      await page.getByRole("heading", { name: "問い合わせ詳細", exact: true }).waitFor();
      await page.getByText("やり取りの履歴", { exact: true }).waitFor();
      await capture(page, "inquiry-detail", width);
      await page.getByRole("button", { name: "戻る", exact: true }).click();
      await page.getByRole("heading", { name: "問い合わせ履歴", exact: true }).waitFor();

      await page.goto(base + "/contact");
      await page.locator("#category").selectOption("other");
      await page.locator("#subject").fill("入力保持の確認");
      await page.locator("#body").fill("架空の問い合わせ内容");
      await capture(page, "inquiry-form", width);
      await page.getByRole("button", { name: "戻る", exact: true }).click();
      await page.getByRole("dialog", { name: "入力を破棄して戻りますか？" }).waitFor();
      await page.getByRole("button", { name: "入力を続ける", exact: true }).click();
      assert.equal(await page.locator("#subject").inputValue(), "入力保持の確認");
      await page.locator("#body").scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      const body = await page.locator("#body").boundingBox();
      const footer = await page.getByRole("contentinfo", { name: "画面の操作" }).boundingBox();
      assert.ok(body && footer && body.y + body.height <= footer.y, "last input must not be covered by footer");

      if ([390, 768, 1280].includes(width)) {
        for (const [mode, heading, field] of [
          ["settings", "お客様情報・パスワード変更", "#additional-contact-email"],
          ["emailChange", "メールアドレス変更", "#customer-email-email"],
          ["accountDeletion", "アカウント削除", "#account-deletion-password"],
        ]) {
          await page.goto(`${base}/?customerMode=${mode}`);
          await page.getByRole("heading", { name: heading, exact: true }).waitFor();
          await page.locator(field).waitFor();
          await capture(page, mode, width);
        }
        await page.goto(base + "/reserve");
        await page.getByRole("button", { name: /旅行会社様専用 団体予約/ }).click();
        await page.getByRole("button", { name: "次へ", exact: true }).click();
        await page.getByRole("button", { name: "次へ", exact: true }).click();
        await page.getByLabel(/^利用日/).fill("2099-12-15");
        await page.getByLabel(/^開始時間/).selectOption("12:15");
        await page.getByLabel(/^人数/).fill("8");
        await page.getByRole("button", { name: "次へ", exact: true }).click();
        await page.getByRole("heading", { name: "お客様情報", exact: true }).waitFor();
        await capture(page, "group-booking-final", width);
        await page.getByRole("button", { name: "戻る", exact: true }).click();
        assert.equal(await page.getByLabel(/^人数/).inputValue(), "8");
      }
      await context.close();
    }
  } finally {
    await writeFile(`${folder}/results.json`, JSON.stringify(records, null, 2));
    await browser.close();
  }
  console.log(`Passed ${records.length} customer screen checks across 7 widths.`);
}
void main().catch(error => { console.error(error); process.exitCode = 1; });

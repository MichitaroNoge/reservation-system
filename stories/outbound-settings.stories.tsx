import { useMemo } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { AdminInteractionProvider } from "@/components/ui/admin-interactions";
import { OutboundSettingsManagement, type OutboundSettingsClient } from "@/app/reservations/components/outbound-settings-management";
import { defaultOutboundSettings } from "@/lib/outbound-settings";

function Fixture({ scenario = "stopped" }: { scenario?: "stopped" | "active" | "loadError" | "saveError" }) {
  const client = useMemo<OutboundSettingsClient>(() => {
    let settings = { ...defaultOutboundSettings(), notificationEmailsEnabled: scenario === "active", googleCalendarSyncEnabled: scenario === "active" };
    return {
      load: async () => { if (scenario === "loadError") throw new Error("設定を読み込めませんでした。再読み込みしてください。"); return { supported: true, settings: { ...settings } }; },
      save: async next => { if (scenario === "saveError") throw new Error("設定を保存できませんでした。再読み込みしてから変更してください。"); if (next.revision !== settings.revision) throw new Error("他の画面で設定が更新されました。"); settings = { ...next, revision: next.revision + 1 }; return { supported: true, settings: { ...settings } }; },
    };
  }, [scenario]);
  return <AdminInteractionProvider><OutboundSettingsManagement getAdminToken={async () => "storybook-only"} client={client} /></AdminInteractionProvider>;
}
const meta = { title: "Patterns/通知・外部連携", component: Fixture, parameters: { layout: "padded" }, args: { scenario: "stopped" } } satisfies Meta<typeof Fixture>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Stopped: Story = {};
export const Active: Story = { args: { scenario: "active" } };
export const Mobile: Story = { globals: { viewport: { value: "mobile", isRotated: false } } };
export const LoadError: Story = { args: { scenario: "loadError" } };
export const SaveError: Story = { args: { scenario: "saveError" }, play: async ({ canvasElement }) => {
  const canvas = within(canvasElement), body = within(canvasElement.ownerDocument.body);
  await userEvent.click(await canvas.findByRole("button", { name: "予約・問い合わせの通知メールを再開する" }));
  const dialog = within(await body.findByRole("dialog"));
  await userEvent.click(dialog.getByRole("checkbox")); await userEvent.click(dialog.getByRole("button", { name: "確認して再開する" }));
  await expect(await dialog.findByRole("alert")).toHaveTextContent("設定を保存できませんでした");
} };
export const Toggle: Story = { play: async ({ canvasElement }) => {
  const canvas = within(canvasElement), body = within(canvasElement.ownerDocument.body);
  await userEvent.click(await canvas.findByRole("button", { name: "予約・問い合わせの通知メールを再開する" }));
  let dialog = within(await body.findByRole("dialog"));
  await expect(dialog.getByRole("button", { name: "確認して再開する" })).toBeDisabled();
  await userEvent.click(dialog.getByRole("button", { name: "戻る" }));
  await expect(canvas.getByRole("button", { name: "予約・問い合わせの通知メールを再開する" })).toBeEnabled();
  await userEvent.click(canvas.getByRole("button", { name: "予約・問い合わせの通知メールを再開する" }));
  dialog = within(await body.findByRole("dialog"));
  await userEvent.click(dialog.getByRole("checkbox")); await userEvent.click(dialog.getByRole("button", { name: "確認して再開する" }));
  await expect(await canvas.findByRole("button", { name: "予約・問い合わせの通知メールを停止する" })).toBeEnabled();
  await expect(canvas.getByRole("button", { name: "Googleカレンダーへの反映を再開する" })).toBeEnabled();
  await userEvent.click(canvas.getByRole("button", { name: "予約・問い合わせの通知メールを停止する" }));
  dialog = within(await body.findByRole("dialog")); await userEvent.click(dialog.getByRole("button", { name: "停止する" }));
  await expect(await canvas.findByRole("button", { name: "予約・問い合わせの通知メールを再開する" })).toBeEnabled();
} };

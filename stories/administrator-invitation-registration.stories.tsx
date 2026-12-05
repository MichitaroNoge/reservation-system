import { useMemo } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { AdministratorInvitationPage, type InvitationRegistrationClient } from "@/app/admin-invitation/registration";

function Fixture({ scenario = "existing" }: { scenario?: "existing" | "new" | "expired" | "other" | "error" }) {
  const client = useMemo<InvitationRegistrationClient>(() => {
    const email = "staff@example.test";
    let notify: (session: { uid: string; email: string; verified: boolean } | null) => void = () => {};
    return {
      preview: async () => { if (scenario === "expired") throw new Error("expired"); return { email, expiresAt: "2026-12-05T10:00:00Z" }; },
      observe: listener => { notify = listener; listener(scenario === "other" ? { uid: "other", email: "other@example.test", verified: true } : null); return () => {}; },
      register: async () => { const session = { uid: "staff", email, verified: false }; notify(session); return session; },
      login: async () => { if (scenario === "error") throw new Error("ログインできませんでした。"); const session = { uid: "staff", email, verified: true }; notify(session); return session; },
      verify: async () => {}, reset: async () => {}, logout: async () => { notify(null); }, accept: async () => {}, finish: async () => {},
    };
  }, [scenario]);
  return <AdministratorInvitationPage client={client} initialToken={"a".repeat(43)} />;
}
const meta = { title: "Patterns/管理者の招待登録", component: Fixture, parameters: { layout: "fullscreen", nextjs: { appDirectory: true } } } satisfies Meta<typeof Fixture>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Existing: Story = {};
export const Mobile: Story = { globals: { viewport: { value: "mobile", isRotated: false } } };
export const Expired: Story = { args: { scenario: "expired" } };
export const OtherAccount: Story = { args: { scenario: "other" } };
export const Accept: Story = { play: async ({ canvasElement }) => {
  const canvas = within(canvasElement), body = within(canvasElement.ownerDocument.body);
  await userEvent.type(await canvas.findByLabelText(/^パスワード/), "storybook-password");
  await userEvent.click(body.getByRole("button", { name: "確認して管理者登録を完了" }));
  await expect(await canvas.findByText(/管理者登録が完了しました/)).toBeVisible();
} };
export const NewRegistration: Story = { args: { scenario: "new" }, play: async ({ canvasElement }) => {
  const canvas = within(canvasElement), body = within(canvasElement.ownerDocument.body);
  await userEvent.click(await canvas.findByRole("button", { name: "初めて登録する方" }));
  await userEvent.type(canvas.getByLabelText(/設定するパスワード/), "storybook-password");
  await userEvent.type(canvas.getByLabelText(/パスワード（確認）/), "mismatch");
  await userEvent.click(body.getByRole("button", { name: "アカウントを作成して確認メールを送信" }));
  await expect(await canvas.findByText("パスワードが一致しません。")).toBeVisible();
  await userEvent.clear(canvas.getByLabelText(/パスワード（確認）/));
  await userEvent.type(canvas.getByLabelText(/パスワード（確認）/), "storybook-password");
  await userEvent.click(body.getByRole("button", { name: "アカウントを作成して確認メールを送信" }));
  await expect(await canvas.findByText(/アカウントを作成しました/)).toBeVisible();
  await expect(canvas.getByRole("button", { name: "確認メールを再送" })).toBeEnabled();
} };

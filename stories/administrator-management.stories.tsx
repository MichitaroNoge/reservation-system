import { useMemo } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { AdminInteractionProvider } from "@/components/ui/admin-interactions";
import { AdministratorManagement, type AdministratorClient } from "@/app/reservations/components/administrator-management";
import type { Administrator } from "@/lib/administrator-management";
import type { AdministratorInvitation } from "@/lib/administrator-invitations";

function Fixture({ scenario = "normal" }: { scenario?: "normal" | "loadError" | "saveError" | "passwordError" }) {
  const client = useMemo<AdministratorClient>(() => {
    const base = { disabled: false, emailVerified: true, passwordEnabled: true, allowListed: false, self: false, displayName: null };
    const users: Administrator[] = [{ ...base, uid: "actor", email: "owner@example.test", admin: true, self: true }, { ...base, uid: "target", email: "staff@example.test", admin: true }, { ...base, uid: "fallback", email: "fallback@example.test", admin: true, allowListed: true }];
    let candidate: Administrator = { ...base, uid: "new-staff", email: "new-staff@example.test", admin: false };
    const invitations: AdministratorInvitation[] = [{ id: "pending-invitation", email: "invited@example.test", revision: 1, issuedAt: "2026-12-04T10:00:00Z", expiresAt: "2026-12-05T10:00:00Z", status: "pending", mailStatus: "sent" }];
    return {
      load: async () => { if (scenario === "loadError") throw new Error("管理者を読み込めませんでした。再読み込みしてください。"); return { supported: true, users: [...users], actorUid: "actor", invitations: { items: [...invitations], page: 1, pageSize: 20, total: invitations.length } }; },
      invite: async email => { const invitation: AdministratorInvitation = { id: "storybook-invitation", email, revision: 1, issuedAt: new Date().toISOString(), expiresAt: new Date(Date.now()+86400000).toISOString(), status: "pending", mailStatus: "sent" }; invitations.push(invitation); return { invitation }; },
      updateInvitation: async (invitation, action) => { const next: AdministratorInvitation = { ...invitation, status: action === "cancel" ? "cancelled" : "pending", revision: invitation.revision + (action === "resend" ? 1 : 0) }; invitations.splice(invitations.findIndex(row => row.id === invitation.id), 1, next); return { invitation: next }; },
      reauthenticate: async password => { if (scenario === "passwordError" || password !== "storybook-only") throw new Error("invalid password"); return "storybook-only-token"; },
      change: async input => {
        if (scenario === "saveError") throw new Error("管理者権限は解除しましたが、セッションの失効に失敗しました。対象を変えずに、もう一度解除を実行してください。");
        const user = users.find(user => user.uid === input.uid) ?? candidate;
        const next = { ...user, admin: input.action === "grant" };
        const index = users.findIndex(user => user.uid === input.uid); if (index >= 0) users.splice(index, 1); if (next.admin) users.push(next);
        if (candidate.uid === input.uid) candidate = next;
        return { user: next };
      },
    };
  }, [scenario]);
  return <AdminInteractionProvider><AdministratorManagement getAdminToken={async () => "storybook-only"} client={client} /></AdminInteractionProvider>;
}
const meta = { title: "Patterns/管理者管理", component: Fixture, parameters: { layout: "padded" } } satisfies Meta<typeof Fixture>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Mobile: Story = { globals: { viewport: { value: "mobile", isRotated: false } } };
export const LoadError: Story = { args: { scenario: "loadError" } };
export const Invite: Story = { play: async ({ canvasElement }) => {
  const canvas = within(canvasElement), body = within(canvasElement.ownerDocument.body);
  await userEvent.type(await canvas.findByLabelText(/招待先のメールアドレス/), "new-staff@example.test");
  await userEvent.click(await canvas.findByRole("button", { name: "管理者を招待" }));
  const dialog = within(await body.findByRole("dialog"));
  await expect(dialog.getByRole("button", { name: "招待メールを送信" })).toBeDisabled();
  await userEvent.type(dialog.getByLabelText(/あなたの現在のパスワード/), "storybook-only");
  await userEvent.click(dialog.getByRole("checkbox"));
  await userEvent.click(dialog.getByRole("button", { name: "招待メールを送信" }));
  await expect(await canvas.findByText(/招待メールを送信しました/)).toBeVisible();
} };
export const SaveError: Story = { args: { scenario: "saveError" }, play: async ({ canvasElement }) => {
  const canvas = within(canvasElement), body = within(canvasElement.ownerDocument.body);
  await userEvent.click(await canvas.findByRole("button", { name: "管理者を解除" }));
  const dialog = within(await body.findByRole("dialog"));
  await userEvent.type(dialog.getByLabelText(/あなたの現在のパスワード/), "storybook-only");
  await userEvent.click(dialog.getByRole("checkbox"));
  await userEvent.click(dialog.getByRole("button", { name: "管理者権限を解除する" }));
  await expect(await dialog.findByRole("alert")).toHaveTextContent("セッションの失効に失敗しました");
  await expect(dialog.getByRole("button", { name: "管理者権限を解除する" })).toBeEnabled();
} };
export const PasswordError: Story = { args: { scenario: "passwordError" }, play: async ({ canvasElement }) => {
  const canvas = within(canvasElement), body = within(canvasElement.ownerDocument.body);
  await userEvent.click(await canvas.findByRole("button", { name: "管理者を解除" }));
  const dialog = within(await body.findByRole("dialog"));
  await userEvent.type(dialog.getByLabelText(/あなたの現在のパスワード/), "incorrect");
  await userEvent.click(dialog.getByRole("checkbox"));
  await userEvent.click(dialog.getByRole("button", { name: "管理者権限を解除する" }));
  await expect(await dialog.findByRole("alert")).toHaveTextContent("本人確認に失敗しました");
} };
export const ResendAndCancel: Story = { play: async ({ canvasElement }) => {
  const canvas = within(canvasElement), body = within(canvasElement.ownerDocument.body);
  await userEvent.click(await canvas.findByRole("button", { name: "invited@example.testに再送" }));
  let dialog = within(await body.findByRole("dialog"));
  await userEvent.type(dialog.getByLabelText(/あなたの現在のパスワード/), "storybook-only");
  await userEvent.click(dialog.getByRole("checkbox")); await userEvent.click(dialog.getByRole("button", { name: "招待メールを再送" }));
  await expect(await canvas.findByText(/招待メールを送信しました/)).toBeVisible();
  await userEvent.click(await canvas.findByRole("button", { name: "invited@example.testの招待を取り消す" }));
  dialog = within(await body.findByRole("dialog"));
  await userEvent.type(dialog.getByLabelText(/あなたの現在のパスワード/), "storybook-only");
  await userEvent.click(dialog.getByRole("checkbox")); await userEvent.click(dialog.getByRole("button", { name: "招待を取り消す" }));
  await expect(await canvas.findByText("取り消し済み")).toBeVisible();
} };

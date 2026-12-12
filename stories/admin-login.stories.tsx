import { useRef, useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { AdminLogin } from "@/app/reservations/components/auth";

function Fixture({ scenario = "default" }: { scenario?: "default" | "restricted" | "credentials" | "network" | "captcha" | "pending" }) {
  const calls = useRef(0);
  const [success, setSuccess] = useState(false);
  const login = async () => {
    calls.current++;
    if (scenario === "pending") return new Promise<void>(() => {});
    const codes = { restricted: "auth/too-many-requests", credentials: "auth/invalid-credential", network: "auth/network-request-failed", captcha: "auth/captcha-check-failed" };
    if (scenario !== "default" && calls.current === 1) throw { code: codes[scenario], message: "Internal details must not be displayed" };
    setSuccess(true);
  };
  return success ? <p role="status">ログインしました。</p> : <AdminLogin onLogin={login} onCustomer={() => {}} error="" />;
}

const meta = { title: "Patterns/管理者ログイン", component: Fixture, parameters: { layout: "fullscreen" } } satisfies Meta<typeof Fixture>;
export default meta;
type Story = StoryObj<typeof meta>;
const submit = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  await userEvent.type(canvas.getByLabelText(/メールアドレス/), "admin@example.test");
  await userEvent.type(canvas.getByLabelText(/パスワード/), "storybook-only");
  await userEvent.click(canvas.getByRole("button", { name: "ログイン" }));
  return canvas;
};

export const Default: Story = {};
export const Restricted: Story = { args: { scenario: "restricted" }, play: async ({ canvasElement }) => {
  const canvas = await submit(canvasElement);
  await expect(await canvas.findByRole("alert")).toHaveTextContent("一時的に制限されています");
  await expect(canvas.getByLabelText(/メールアドレス/)).toHaveValue("admin@example.test");
  await expect(canvas.getByLabelText(/パスワード/)).toHaveValue("storybook-only");
  await expect(canvas.getByRole("button", { name: "ログイン" })).toBeEnabled();
} };
export const Credentials: Story = { args: { scenario: "credentials" }, play: async ({ canvasElement }) => {
  const canvas = await submit(canvasElement);
  await expect(await canvas.findByRole("alert")).toHaveTextContent("メールアドレスまたはパスワードが正しくありません。");
} };
export const Network: Story = { args: { scenario: "network" }, play: async ({ canvasElement }) => {
  const canvas = await submit(canvasElement);
  await expect(await canvas.findByRole("alert")).toHaveTextContent("ネットワーク接続");
} };
export const BotVerification: Story = { args: { scenario: "captcha" }, play: async ({ canvasElement }) => {
  const canvas = await submit(canvasElement);
  await expect(await canvas.findByRole("alert")).toHaveTextContent("画面を再読み込み");
} };
export const Pending: Story = { args: { scenario: "pending" }, play: async ({ canvasElement }) => {
  const canvas = await submit(canvasElement);
  await expect(canvas.getByRole("button", { name: "確認中..." })).toBeDisabled();
  await expect(canvas.getByLabelText(/メールアドレス/)).toBeDisabled();
  await expect(canvas.getByLabelText(/パスワード/)).toBeDisabled();
  await expect(canvas.getByRole("button", { name: "予約フォーム" })).toBeDisabled();
} };
export const Retry: Story = { args: { scenario: "restricted" }, play: async ({ canvasElement }) => {
  const canvas = await submit(canvasElement);
  await canvas.findByRole("alert");
  await userEvent.click(canvas.getByRole("button", { name: "ログイン" }));
  await expect(await canvas.findByRole("status")).toHaveTextContent("ログインしました。");
} };

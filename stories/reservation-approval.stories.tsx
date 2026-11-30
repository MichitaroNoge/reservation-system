import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { ReservationApprovalDialog } from "@/app/reservations/components/reservation-approval-dialog";
import { AdminInteractionProvider } from "@/components/ui/admin-interactions";
import { Button } from "@/components/ui/button";
import { reservationAvailability } from "@/lib/reservation-availability";
import type { Reservation } from "@/lib/domain";

type Scenario = "both" | "capacity" | "priority" | "clear" | "conversion" | "blocked" | "unset" | "unavailable" | "changed" | "saveFailure";
const reservation: Reservation = { id: "RSV-1087", customer: "青葉観光（架空）", status: "temporary_requested", people: 50, date: "2099-12-31", startTime: "18:00", endTime: "19:30", received: "2099-11-28T01:00:00Z", menuItems: ["団体ディナー"], totalAmount: 100000, store: null, phone: "09000000000", email: "example@example.test", remarks: "窓側の席を希望。", revision: 1 };
function fixture(scenario: Scenario) {
  const count = ["priority", "clear"].includes(scenario) ? 20 : 50;
  const rows: Reservation[] = [
    { ...reservation, id: "RSV-1078", customer: "さくら旅行（架空）", people: count, status: "temporary_confirmed" },
    { ...reservation, id: "RSV-1081", customer: "東都トラベル（架空）", people: count, status: "temporary_confirmed" },
  ];
  if (!["capacity", "clear", "unset"].includes(scenario)) rows.push({ ...reservation, id: "RSV-1086", customer: "みなと観光（架空）", status: "confirmed_requested", ...(scenario === "conversion" ? { requestType: "confirmed_from_temporary" as const } : {}) });
  return { reservation, rows, availability: reservationAvailability(reservation, rows, scenario === "unset" ? null : 100, [], scenario === "blocked" ? [{ start: "2099-12-31T18:00", end: "2099-12-31T20:00", reason: "設備点検（架空）" }] : []) };
}

function ApprovalExample({ scenario }: { scenario: Scenario }) {
  const [open, setOpen] = useState(true), [result, setResult] = useState("");
  return <AdminInteractionProvider><div className="p-5"><Button variant="outline" onClick={() => { setOpen(true); setResult(""); }}>予約承認を開く</Button>{result && <p role="status" className="mt-4 text-sm text-success">{result}</p>}
    {open && <ReservationApprovalDialog reservation={reservation} getAdminToken={async () => "storybook-dummy-token"} onClose={() => setOpen(false)} onDecision={async (_id, status) => { if (scenario === "saveFailure") return false; setResult("確認した処理：" + status + "（保存・通知なし）"); return true; }} />}
  </div></AdminInteractionProvider>;
}

const meta = {
  title: "Patterns/ReservationApproval", component: ApprovalExample, tags: ["!autodocs"], args: { scenario: "both" },
  argTypes: { scenario: { control: "select", options: ["both", "capacity", "priority", "clear", "conversion", "blocked", "unset", "unavailable", "changed", "saveFailure"] } },
  parameters: { layout: "fullscreen" },
  beforeEach: ({ args }) => {
    const previous = globalThis.fetch, data = fixture(args.scenario);
    let availabilityRequests = 0;
    const mockFetch: typeof fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input), window.location.href);
      if (url.origin !== window.location.origin) throw new Error("外部通信は検証対象外です。");
      if (!url.pathname.startsWith("/api/")) return previous(input, init);
      if (init?.method && init.method !== "GET") throw new Error("Storyでは書き込みを行いません。");
      if (url.pathname === "/api/reservations/RSV-1087/availability") {
        availabilityRequests++;
        if (args.scenario === "unavailable") return Response.json({ error: "受入状況を取得できませんでした。" }, { status: 503 });
        return Response.json({ reservation: { ...data.reservation, revision: args.scenario === "changed" && availabilityRequests > 1 ? 2 : 1 }, availability: data.availability });
      }
      const selected = data.rows.find(row => "/api/reservations/" + row.id === url.pathname);
      if (selected) return Response.json({ reservation: selected });
      throw new Error("未定義の検証用リクエスト：" + url.pathname);
    };
    globalThis.fetch = mockFetch;
    return () => { if (globalThis.fetch === mockFetch) globalThis.fetch = previous; };
  },
} satisfies Meta<typeof ApprovalExample>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const CapacityOnly: Story = { args: { scenario: "capacity" } };
export const PendingConfirmedOnly: Story = { args: { scenario: "priority" } };
export const Available: Story = { args: { scenario: "clear" } };
export const Conversion: Story = { args: { scenario: "conversion" } };
export const Blocked: Story = { args: { scenario: "blocked" } };
export const UnsetCapacity: Story = { args: { scenario: "unset" } };
export const LoadFailure: Story = { args: { scenario: "unavailable" } };
export const ChangedBeforeApproval: Story = { args: { scenario: "changed" } };
export const SaveFailure: Story = { args: { scenario: "saveFailure" } };
export const Mobile: Story = { globals: { viewport: { value: "mobile", isRotated: false } } };
export const ConfirmWarnings: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const body = within(canvasElement.ownerDocument.body);
    const approve = await body.findByRole("button", { name: "承認内容を確認" });
    await expect(await body.findByText("他に未承認の本予約が1件あります")).toBeVisible();
    await expect(approve).toBeEnabled();
    await expect(body.getByRole("table", { name: "未承認の重なる予約" })).toHaveTextContent("みなと観光");
    await expect(body.getByRole("table", { name: "承認済みの重なる予約" })).not.toHaveTextContent("みなと観光");
    await userEvent.click(approve);
    const confirmation = within(await body.findByRole("dialog", { name: "承認前の最終確認" }));
    await expect(confirmation.getByText("受入上限を50名超過します。")).toBeVisible();
    await expect(confirmation.getByText("他に未承認の本予約が1件あります。")).toBeVisible();
    await userEvent.click(confirmation.getByRole("button", { name: "戻る" }));
    await expect(approve).toBeEnabled();
    await expect(approve).toHaveFocus();
  },
};

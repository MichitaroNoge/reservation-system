import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { CustomerBookingSchedule } from "@/app/reservations/components/customer-booking-schedule";
import { BookingSteps } from "@/components/ui/booking-steps";
import { Button } from "@/components/ui/button";
import { CustomerPageFrame, CustomerPageActions } from "@/components/ui/customer-page-layout";

function ScheduleExample({ date = "2026-12-18", busy = false }: { date?: string; busy?: boolean }) {
  const [value, setValue] = useState({ date, startTime: "12:00", people: 2 });
  const [complete, setComplete] = useState(false);
  return <main className="min-h-screen bg-background">
    <CustomerPageFrame>
      <BookingSteps currentStep={3} />
      <div className="form-body narrow">
        <h1>日時と人数</h1>
        <CustomerBookingSchedule value={value} minimumDate="2026-12-18" busy={busy} onChange={next => { setValue(current => ({ ...current, ...next })); setComplete(false); }} onNext={() => setComplete(true)} />
        {complete && <p role="status">入力内容を確認しました。</p>}
        <CustomerPageActions onBack={() => {}} busy={busy}>
          <Button type="submit" form="customer-booking-schedule" disabled={busy}>次へ</Button>
        </CustomerPageActions>
      </div>
    </CustomerPageFrame>
  </main>;
}

const meta = { title: "Patterns/CustomerBookingSchedule", component: ScheduleExample, parameters: { layout: "fullscreen", nextjs: { appDirectory: true } } } satisfies Meta<typeof ScheduleExample>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const EmptyDate: Story = { args: { date: "" } };
export const InvalidDate: Story = { args: { date: "2026-12-17" }, play: async ({ canvasElement }) => {
  const canvas = within(canvasElement), body = within(canvasElement.ownerDocument.body);
  await userEvent.click(await body.findByRole("button", { name: "次へ" }));
  await expect(await canvas.findByRole("alert")).toHaveTextContent("2026-12-18以降");
  await expect(canvas.getByLabelText(/利用日/)).toHaveAttribute("aria-invalid", "true");
} };
export const Busy: Story = { args: { busy: true } };
export const Continue: Story = { play: async ({ canvasElement }) => {
  const canvas = within(canvasElement), body = within(canvasElement.ownerDocument.body);
  await userEvent.click(await body.findByRole("button", { name: "次へ" }));
  await expect(await canvas.findByRole("status")).toHaveTextContent("入力内容を確認しました。");
  await expect(canvas.getByLabelText(/利用日/)).toHaveValue("2026-12-18");
} };

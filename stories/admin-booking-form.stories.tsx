import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { AdminBookingForm } from "@/app/reservations/components/admin-booking-form";
import { emptyReservationForm } from "@/app/reservations/reservation-shared";
import { Button } from "@/components/ui/button";
import type { BookingForm } from "@/app/reservations/types";

function BookingExample({ creating }: { creating: boolean }) {
  const [value, setValue] = useState<BookingForm>(() => ({ ...emptyReservationForm("temporary_requested"),
    bookingType: "travel_agency_group" as const, accountType: "travel_agency" as const,
    name: "架空旅行", companyBranchName: "架空旅行", email: "example@example.test", phone: "09000000000",
    date: "2099-12-15", startTime: "12:00", people: 20,
  }));
  const [saved, setSaved] = useState(false);
  return <div className="mx-auto max-w-customer-form space-y-5 p-5" onChange={() => setSaved(false)}>
    <h1 className="text-xl font-semibold">{creating ? "管理者の団体予約登録" : "過去の団体予約の編集"}</h1>
    <p className="text-sm text-muted-foreground">架空データを使用します。保存・API通信は行いません。</p>
    <AdminBookingForm id="example-admin-booking" value={value} onChange={setValue} menuCatalog={[]} busy={false} creating={creating} onSubmit={async () => { setSaved(true); }} />
    <Button type="submit" form="example-admin-booking">入力を確認</Button>
    {saved && <p role="status" className="text-success">入力を確認しました。保存・送信は行いません。</p>}
  </div>;
}

const meta = { title: "Patterns/AdminBookingForm", component: BookingExample, args: { creating: true },
  parameters: { docs: { description: { component: "同じ団体情報でも、新規登録と過去予約の編集では既存の必須条件が異なります。必須・任意と入力エラーを確認できます。" } } },
} satisfies Meta<typeof BookingExample>;
export default meta;
type Story = StoryObj<typeof meta>;
export const NewGroup: Story = {};
export const HistoricalGroup: Story = { args: { creating: false } };

"use client";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/ui/form-field";
import { Button } from "@/components/ui/button";
import {
  defaultPaymentCondition,
  paymentConditionLabel,
  paymentConditions
} from "@/lib/domain";
import {
  useId,
  type Dispatch,
  type SetStateAction
} from "react";
import { Check } from "lucide-react";
import { groupMenusByCategory } from "@/lib/menu-categories";
import { FieldRequirement } from "@/components/ui/field-requirement";
import {
  STATUS,
  VISIT_MENU_NAME
} from "./constants";
import type {
BookingForm,
Menu,
Reservation,
Status
} from "./types";


const isConfirmedReservationChangeRequest = (reservation: Reservation) =>
  reservation.status === STATUS.confirmedRequested &&
  reservation.requestType === "confirmed_from_temporary";


const groupTypeOptions = [
  "保育園・幼稚園",
  "小学校",
  "中学校",
  "高等学校",
  "専門学校",
  "大学・短期大学",
  "その他教育機関",
  "企業・法人",
  "社員旅行",
  "研修・視察",
  "自治体・行政",
  "自治会・町内会",
  "スポーツ団体",
  "文化・サークル",
  "福祉施設",
  "医療関係",
  "宗教団体",
  "その他団体",
  "その他",
];


const paymentConditionOptions = paymentConditions.map((value) => ({
  value,
  label: paymentConditionLabel(value),
}));


const isGroupBooking = (form: Pick<BookingForm, "bookingType">) =>
  form.bookingType === "travel_agency_group";


const emptyReservationForm = (status: Status): BookingForm => ({
  menuItems: [],
  date: "",
  startTime: "",
  people: 0,
  name: "",
  email: "",
  phone: "",
  address: "",
  accountType: "individual",
  bookingType: "individual",
  tcCount: 0,
  dgCount: 0,
  paymentCondition: defaultPaymentCondition,
  remarks: "",
  status,
});


function MenuPicker({
  menuCatalog,
  selected,
  onChange,
  loading = false,
  error = "",
  onRetry,
}: {
  menuCatalog: Menu[];
  selected: string[];
  onChange: (items: string[]) => void;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
}) {
  const categoryId = useId();
  const groups = groupMenusByCategory(menuCatalog);
  const toggle = (name: string) => {
    if (name === VISIT_MENU_NAME) {
      onChange(selected.includes(name) ? [] : [name]);
      return;
    }
    const withoutVisitMenu = selected.filter(
      (item) => item !== VISIT_MENU_NAME,
    );
    onChange(
      selected.includes(name)
        ? withoutVisitMenu.filter((item) => item !== name)
        : [...withoutVisitMenu, name],
    );
  };
  return (
    <fieldset className="mt-5 min-w-0">
      <legend className="mb-3 text-sm font-medium">メニュー<FieldRequirement required={false} /><span className="ml-2 text-xs font-normal text-muted-foreground">複数選択可</span></legend>
      {loading ? <p role="status" className="py-4 text-sm text-muted-foreground">メニューを読み込み中…</p> : error ? <div role="alert" className="flex flex-wrap items-center gap-3 py-3 text-sm text-destructive"><p>{error}</p>{onRetry && <Button type="button" variant="outline" onClick={onRetry}>再読み込み</Button>}</div> : menuCatalog.length === 0 ? <p role="status" className="py-4 text-sm text-muted-foreground">現在選択できるメニューはありません。メニュー未確定のままお進みいただけます。</p> : <div className="grid gap-6">
      {groups.map(group => <section key={group.category} aria-labelledby={`${categoryId}-${group.category}`} className="min-w-0">
        <h3 id={`${categoryId}-${group.category}`} className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-border pb-2 text-sm font-semibold">
          {group.label}<span className="text-xs font-normal text-muted-foreground">{group.menus.length}件・選択中 {group.menus.filter(menu => selected.includes(menu.name)).length}件</span>
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {group.menus.map(menu => {
            const checked = selected.includes(menu.name);
            return <Button type="button" variant="outline" key={menu.name} aria-pressed={checked} onClick={() => toggle(menu.name)} className={`h-auto min-h-28 min-w-0 flex-col items-stretch justify-start gap-2 whitespace-normal rounded-lg p-4 text-left ${checked ? "border-primary bg-accent text-accent-foreground ring-1 ring-primary" : ""}`}>
              <span className="flex items-start justify-between gap-3"><strong className="break-words text-sm">{menu.name}</strong><span aria-hidden="true" className={`flex size-5 shrink-0 items-center justify-center rounded border ${checked ? "border-primary bg-primary text-primary-foreground" : "border-input"}`}>{checked && <Check className="size-4" />}</span></span>
              {menu.description && <span className="break-words text-xs font-normal leading-relaxed text-muted-foreground">{menu.description}</span>}
              <strong className="mt-auto text-sm">¥{menu.price.toLocaleString()}</strong>
            </Button>;
          })}
        </div>
      </section>)}
    </div>}
    </fieldset>
  );
}


function GroupReservationContactFields({
  form,
  setForm,
}: {
  form: BookingForm;
  setForm: Dispatch<SetStateAction<BookingForm>>;
}) {
  return (
    <div className="grid min-w-0 gap-4">
      <FormField label="予約担当者名" required>
        <Input
          value={form.bookingContactName ?? ""}
          onChange={(event) =>
            setForm((current) => ({
              ...current,
              bookingContactName: event.target.value,
              contactPersonName: event.target.value,
            }))
          }
        />
      </FormField>
      <FormField label="当日責任者名" required>
        <Input
          value={form.dayContactName ?? ""}
          onChange={(event) =>
            setForm((current) => ({
              ...current,
              dayContactName: event.target.value,
            }))
          }
        />
      </FormField>
      <FormField label="当日責任者携帯番号" required>
        <Input
          value={form.dayContactPhone ?? ""}
          onChange={(event) =>
            setForm((current) => ({
              ...current,
              dayContactPhone: event.target.value,
            }))
          }
        />
      </FormField>
    </div>
  );
}


function GroupReservationPeopleFields({
  form,
  setForm,
}: {
  form: BookingForm;
  setForm: Dispatch<SetStateAction<BookingForm>>;
}) {
  const tcHelpId = useId();
  const dgHelpId = useId();
  return (
    <div className="grid min-w-0 gap-4">
      <FormField label="T/C">
        <Input
          aria-describedby={tcHelpId}
          type="number"
          min="0"
          max="999"
          value={form.tcCount ?? 0}
          onChange={(event) =>
            setForm((current) => ({
              ...current,
              tcCount: Number(event.target.value),
            }))
          }
        />
        <small id={tcHelpId} className="text-xs font-normal leading-relaxed text-muted-foreground">
          添乗員・通訳ガイド様の現地でのお食事。（同食、同額となります。）該当しない場合は0のままにしてください。
        </small>
      </FormField>
      <FormField label="D/G">
        <Input
          aria-describedby={dgHelpId}
          type="number"
          min="0"
          max="999"
          value={form.dgCount ?? 0}
          onChange={(event) =>
            setForm((current) => ({
              ...current,
              dgCount: Number(event.target.value),
            }))
          }
        />
        <small id={dgHelpId} className="text-xs font-normal leading-relaxed text-muted-foreground">
          ドライバー・ガイド様の持ち帰り弁当1,000円（税込）（店舗にとりに来ていただくようになります。）該当しない場合は0のままにしてください。
        </small>
      </FormField>
    </div>
  );
}


function GroupReservationFields({
  form,
  setForm,
}: {
  form: BookingForm;
  setForm: Dispatch<SetStateAction<BookingForm>>;
}) {
  return (
    <div className="group-reservation-fields">
      <p className="section-label">団体情報</p>
      <div className="grid min-w-0 gap-4">
        <FormField label="団体名" required>
          <Input
            value={form.groupName ?? ""}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                groupName: event.target.value,
              }))
            }
          />
        </FormField>
        <FormField label="団体ふりがな">
          <Input
            value={form.groupNameKana ?? ""}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                groupNameKana: event.target.value,
              }))
            }
          />
        </FormField>
        <FormField label="団体種別" required>
          <Select
            value={form.groupType ?? ""}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                groupType: event.target.value,
              }))
            }
          >
            <option value="">選択してください</option>
            {groupTypeOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </Select>
        </FormField>
        {form.groupType === "その他" && (
          <FormField label="団体種別 その他">
            <Input
              value={form.groupTypeOther ?? ""}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  groupTypeOther: event.target.value,
                }))
              }
            />
          </FormField>
        )}
      </div>
    </div>
  );
}


function PaymentAndRemarksFields({
  form,
  setForm,
}: {
  form: BookingForm;
  setForm: Dispatch<SetStateAction<BookingForm>>;
}) {
  return (
    <div className="grid min-w-0 gap-4">
      <FormField label="支払条件">
        <Select
          value={form.paymentCondition ?? defaultPaymentCondition}
          onChange={(event) =>
            setForm((current) => ({
              ...current,
              paymentCondition: event.target
                .value as BookingForm["paymentCondition"],
            }))
          }
        >
          {paymentConditionOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField label="備考">
        <Textarea
          value={form.remarks ?? ""}
          onChange={(event) =>
            setForm((current) => ({ ...current, remarks: event.target.value }))
          }
        />
      </FormField>
    </div>
  );
}


type CustomerPortalMode =
  | "home"
  | "login"
  | "register"
  | "account"
  | "settings"
  | "emailChange"
  | "accountDeletion"
  | "reservation"
  | "confirmedChange"
  | "change"
  | "cancellation";
export { emptyReservationForm,GroupReservationContactFields,GroupReservationFields,GroupReservationPeopleFields,groupTypeOptions,isConfirmedReservationChangeRequest,isGroupBooking,MenuPicker,PaymentAndRemarksFields,paymentConditionOptions,type CustomerPortalMode };

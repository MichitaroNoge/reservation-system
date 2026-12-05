export type ReservationStatus =
  | "temporary_requested"
  | "temporary_confirmed"
  | "temporary_rejected"
  | "confirmed_requested"
  | "confirmed"
  | "confirmed_rejected"
  | "waiting_for_visit"
  | "visited"
  | "cancellation_requested"
  | "cancelled";

export type ReservationRequestType = "confirmed_from_temporary";
export type ApprovalEmailType = "reservation_approved" | "confirmed_change_approved" | "reservation_change_approved" | "cancellation_approved";
export type ApprovalEmailDelivery = {
  id?: string;
  deliveryKey: string;
  reservationId: string;
  type: ApprovalEmailType;
  referenceId?: string | null;
  snapshotKey?: string | null;
  nextAttemptAt?: string | null;
  stoppedAt?: string | null;
  requestedAt: string;
  sentAt?: string | null;
  lastAttemptAt?: string | null;
  retryCount: number;
  lastError?: string | null;
};
export type EmailTemplate = {
  id?: string;
  templateKey: string;
  name: string;
  subject: string;
  body: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
};
export type EmailDelivery = {
  id?: string;
  deliveryKey: string;
  reservationId?: string | null;
  templateKey: string;
  recipient: string;
  subject: string;
  body: string;
  status: "pending" | "sent" | "failed";
  requestedAt: string;
  sentAt?: string | null;
  lastError?: string | null;
};
export type EmailSettings = {
  id?: string;
  settingKey: "default";
  senderName: string;
  fromEmail: string;
  replyToEnabled: boolean;
  replyToEmail?: string | null;
  updatedAt?: string;
};
export type AccountType = "individual" | "travel_agency";
export type CustomerAccountType = AccountType;
export type ReservationBookingType = "individual" | "travel_agency_group";
export type PaymentCondition = "onsite_cash" | "onsite_card" | "onsite_cashless" | "invoice" | "prepaid" | "other";

export const paymentConditions = ["onsite_cash", "onsite_card", "onsite_cashless", "invoice", "prepaid", "other"] as const satisfies readonly PaymentCondition[];
export const defaultPaymentCondition: PaymentCondition = "onsite_cash";
export const paymentConditionLabels: Record<PaymentCondition, string> = {
  onsite_cash: "現地払い（現金）",
  onsite_card: "現地払い（クレジットカード）",
  onsite_cashless: "現地払い（電子マネー・QR）",
  invoice: "請求書払い",
  prepaid: "事前決済",
  other: "その他",
};
export function normalizePaymentCondition(value: unknown): PaymentCondition {
  return typeof value === "string" && paymentConditions.includes(value as PaymentCondition) ? value as PaymentCondition : defaultPaymentCondition;
}
export function paymentConditionLabel(value: PaymentCondition | undefined) { return paymentConditionLabels[normalizePaymentCondition(value)]; }
export function normalizeReservationRequestType(value: unknown): ReservationRequestType | null { return value === "confirmed_from_temporary" ? value : null; }

export const reservationStatuses = ["temporary_requested","temporary_confirmed","temporary_rejected","confirmed_requested","confirmed","confirmed_rejected","waiting_for_visit","visited","cancellation_requested","cancelled"] as const satisfies readonly ReservationStatus[];
export const defaultReservationStatus: ReservationStatus = "temporary_requested";
export const reservationStatusCodes = {
  temporaryRequested: "temporary_requested",
  temporaryConfirmed: "temporary_confirmed",
  temporaryRejected: "temporary_rejected",
  confirmedRequested: "confirmed_requested",
  confirmed: "confirmed",
  confirmedRejected: "confirmed_rejected",
  waitingForVisit: "waiting_for_visit",
  visited: "visited",
  cancellationRequested: "cancellation_requested",
  cancelled: "cancelled",
} as const satisfies Record<string, ReservationStatus>;
export const reservationStatusLabels: Record<ReservationStatus, string> = {
  temporary_requested: "仮予約申請中", temporary_confirmed: "仮予約確定", temporary_rejected: "仮予約却下",
  confirmed_requested: "本予約申請中", confirmed: "本予約確定", confirmed_rejected: "本予約却下",
  waiting_for_visit: "来店待ち", visited: "来店済み", cancellation_requested: "キャンセル申請中", cancelled: "キャンセル確定",
};

export type ReservationStatusTransitionReason = "approve_temporary"|"reject_temporary"|"approve_confirmed"|"reject_confirmed"|"request_confirmed"|"request_cancellation"|"ready_for_visit"|"readiness_incomplete"|"record_visit"|"confirm_cancellation";
export type ReservationStatusTransition = { from: ReservationStatus; to: ReservationStatus; reason: ReservationStatusTransitionReason; label: string; automatic?: boolean };
export const reservationStatusTransitions = [
  { from: "temporary_requested", to: "temporary_confirmed", reason: "approve_temporary", label: "仮予約を承認する" },
  { from: "temporary_requested", to: "temporary_rejected", reason: "reject_temporary", label: "仮予約を却下する" },
  { from: "temporary_confirmed", to: "confirmed_requested", reason: "request_confirmed", label: "本予約への変更を申請する" },
  { from: "confirmed_requested", to: "confirmed", reason: "approve_confirmed", label: "本予約を承認する" },
  { from: "confirmed_requested", to: "confirmed_rejected", reason: "reject_confirmed", label: "本予約を却下する" },
  { from: "confirmed_requested", to: "temporary_confirmed", reason: "reject_confirmed", label: "本予約への変更申請を却下する" },
  { from: "temporary_requested", to: "cancellation_requested", reason: "request_cancellation", label: "キャンセルを申請する" },
  { from: "temporary_confirmed", to: "cancellation_requested", reason: "request_cancellation", label: "キャンセルを申請する" },
  { from: "confirmed_requested", to: "cancellation_requested", reason: "request_cancellation", label: "キャンセルを申請する" },
  { from: "confirmed", to: "cancellation_requested", reason: "request_cancellation", label: "キャンセルを申請する" },
  { from: "waiting_for_visit", to: "cancellation_requested", reason: "request_cancellation", label: "キャンセルを申請する" },
  { from: "confirmed", to: "waiting_for_visit", reason: "ready_for_visit", label: "来店待ちに進める", automatic: true },
  { from: "waiting_for_visit", to: "confirmed", reason: "readiness_incomplete", label: "本予約確定に戻す", automatic: true },
  { from: "waiting_for_visit", to: "visited", reason: "record_visit", label: "来店済みにする" },
  { from: "cancellation_requested", to: "cancelled", reason: "confirm_cancellation", label: "キャンセルを確定する" },
] as const satisfies readonly ReservationStatusTransition[];

export type DataConnectReservationStatus = "TEMPORARY_REQUESTED"|"TEMPORARY_CONFIRMED"|"TEMPORARY_REJECTED"|"CONFIRMED_REQUESTED"|"CONFIRMED"|"CONFIRMED_REJECTED"|"WAITING_FOR_VISIT"|"VISITED"|"CANCELLATION_REQUESTED"|"CANCELLED";
export const dataConnectReservationStatusMap: Record<ReservationStatus, DataConnectReservationStatus> = {
  temporary_requested:"TEMPORARY_REQUESTED", temporary_confirmed:"TEMPORARY_CONFIRMED", temporary_rejected:"TEMPORARY_REJECTED", confirmed_requested:"CONFIRMED_REQUESTED", confirmed:"CONFIRMED", confirmed_rejected:"CONFIRMED_REJECTED", waiting_for_visit:"WAITING_FOR_VISIT", visited:"VISITED", cancellation_requested:"CANCELLATION_REQUESTED", cancelled:"CANCELLED"
};
const reservationStatusByDataConnectStatus: Record<DataConnectReservationStatus, ReservationStatus> = Object.fromEntries(Object.entries(dataConnectReservationStatusMap).map(([k,v])=>[v,k])) as Record<DataConnectReservationStatus, ReservationStatus>;
const legacyReservationStatusMap: Record<string, ReservationStatus> = {"仮予約申請中":"temporary_requested","仮予約確定":"temporary_confirmed","仮予約却下":"temporary_rejected","本予約申請中":"confirmed_requested","本予約確定":"confirmed","本予約却下":"confirmed_rejected","来店待ち":"waiting_for_visit","来店済":"visited","来店済み":"visited","キャンセル申請中":"cancellation_requested","キャンセル確定":"cancelled"};
export function normalizeReservationStatus(status: unknown): ReservationStatus { if(typeof status!=="string") return defaultReservationStatus; if(reservationStatuses.includes(status as ReservationStatus)) return status as ReservationStatus; if(status in reservationStatusByDataConnectStatus) return reservationStatusByDataConnectStatus[status as DataConnectReservationStatus]; return legacyReservationStatusMap[status] ?? defaultReservationStatus; }
export function toDataConnectReservationStatus(status: ReservationStatus): DataConnectReservationStatus { return dataConnectReservationStatusMap[status]; }
export function reservationStatusLabel(status: ReservationStatus) { return reservationStatusLabels[status] ?? status; }
export function getReservationStatusTransitions(from: ReservationStatus) { return reservationStatusTransitions.filter(t=>t.from===from); }
export function canTransitionReservationStatus(from: ReservationStatus,to:ReservationStatus,options?:{manual?:boolean}) { if(from===to) return true; if(options?.manual) return reservationStatuses.includes(to); return reservationStatusTransitions.some(t=>t.from===from&&t.to===to); }
export function assertReservationStatusTransition(from: ReservationStatus,to:ReservationStatus,options?:{manual?:boolean}) { if(!canTransitionReservationStatus(from,to,options)) throw new Error(`Invalid reservation status transition: ${reservationStatusLabel(from)} -> ${reservationStatusLabel(to)}`); }

export type Account = {
  id?: string;
  firebaseUid?: string;
  name: string;
  contact: string;
  phone?: string;
  address?: string;
  accountType?: AccountType;
  companyBranchName?: string;
  contactPersonName?: string;
  active?: boolean;
  lifecycleStatus?: "disabled" | "deleting" | "deleted";
  reactivationBlockedReason?: string;
};
export type AccountContactEmail = {
  id: string;
  accountId: string;
  email: string;
  verifiedAt?: string | null;
  verificationTokenHash?: string;
  verificationExpiresAt?: string;
  createdAt?: string;
};
export type SaveAccountInput = Omit<Account,"active" | "lifecycleStatus" | "reactivationBlockedReason">;
/** @deprecated Compatibility alias. New code should use Account. */
export type Customer = Account & { count?: number; last?: string };
/** @deprecated Compatibility alias. */
export type SaveCustomerInput = SaveAccountInput & { originalContact?: string };

export type Reservation = {
  id: string;
  accountType?: AccountType;
  companyBranchName?: string;
  contactPersonName?: string;
  accountId?: string | null;
  customer: string;
  email?: string;
  address?: string;
  bookingType?: ReservationBookingType;
  bookingContactName?: string;
  dayContactName?: string;
  dayContactPhone?: string;
  groupName?: string;
  groupNameKana?: string;
  groupType?: string;
  groupTypeOther?: string;
  tcCount?: number;
  dgCount?: number;
  paymentCondition?: PaymentCondition;
  remarks?: string;
  date: string;
  startTime?: string;
  endTime?: string;
  people: number;
  /** Immutable party size at first completed booking; null for unknown legacy history. */
  initialConfirmedPeople?: number | null;
  menu?: string;
  menuItems: string[];
  totalAmount: number;
  store: string | null;
  storeAssignments?: StoreAssignment[];
  status: ReservationStatus;
  requestType?: ReservationRequestType | null;
  policyAgreement?: PolicyAgreement;
  policyConsents?: import("./cancellation-policy-consent").CancellationPolicyConsent[];
  confirmationContactedAt?: string | null;
  confirmationEmailGeneration?: number;
  receiptEmailNextAttemptAt?: string | null;
  cancellationPreviousStatus?: ReservationStatus | null;
  revision?: number;
  receiptEmailRequestedAt?: string | null;
  receiptEmailSentAt?: string | null;
  receiptEmailLastAttemptAt?: string | null;
  receiptEmailRetryCount?: number;
  receiptEmailLastError?: string | null;
  received: string;
  phone: string;
};

export type ReservationChangeRequestStatus = "requested"|"approved"|"rejected";
export const reservationChangeRequestStatuses = ["requested","approved","rejected"] as const satisfies readonly ReservationChangeRequestStatus[];
export type ReservationChangeFeeAcknowledgement = { context: string; acceptedAt: string };
export type ReservationChangeRequest = { id:string; reservationId:string; customer:string; email?:string; phone:string; currentDate:string; currentStartTime:string; currentPeople:number; currentMenuItems:string[]; requestedDate:string; requestedStartTime:string; requestedPeople:number; requestedMenuItems:string[]; reason?:string; status:ReservationChangeRequestStatus; requestedAt:string; reviewedAt?:string|null; baseRevision?:number; feeAcknowledgement?: ReservationChangeFeeAcknowledgement | null };
export type CreateReservationChangeRequestInput = { expectedRevision?:number; reservationId:string; email?:string; phone?:string; requestedDate:string; requestedStartTime:string; requestedPeople:number; requestedMenuItems:string[]; reason?:string; /** Server-derived only; never copied from the request body. */ feeAcknowledgement?: ReservationChangeFeeAcknowledgement | null };
export type PolicyAgreement = { kind:"temporary"|"confirmed"; acceptedAt:string };
export type StoreAssignment = { store:string; people:number };
export function duplicateAssignmentStores(assignments: readonly StoreAssignment[]) {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const assignment of assignments) {
    const store = assignment.store.trim();
    if (!store) continue;
    if (seen.has(store)) duplicates.add(store);
    seen.add(store);
  }
  return [...duplicates];
}
export type Store = { id?:string; name:string; displayOrder:number; capacity?:number|null };
export type SaveStoreInput = Store;
export type Menu = { id?:string; name:string; description:string; price:number; duration:string; displayOrder:number; active?:boolean; category?:import("./menu-categories").MenuCategory };
export type SaveMenuInput = Menu;

export type CreateReservationInput = {
  menu?:string; menuItems?:string[]; status?:ReservationStatus; requestType?:ReservationRequestType|null; policyAgreement?:PolicyAgreement;
  accountFirebaseUid?: string;
  /** @deprecated Use accountFirebaseUid. */ customerFirebaseUid?: string;
  customerAccountMode?: "account"|"admin";
  cancellationPolicyAgreement?: import("./cancellation-policy-consent").CancellationPolicyAgreementInput;
  date:string; startTime?:string; endTime?:string; people:number; name:string; email:string; phone:string; address?:string;
  accountType?:AccountType; companyBranchName?:string; contactPersonName?:string; bookingType?:ReservationBookingType; bookingContactName?:string;
  dayContactName?:string; dayContactPhone?:string; groupName?:string; groupNameKana?:string; groupType?:string; groupTypeOther?:string;
  tcCount?:number; dgCount?:number; paymentCondition?:PaymentCondition; remarks?:string;
  receiptEmailRequestedAt?: string;
};
export type UpdateReservationInput = Partial<Pick<Reservation,"date"|"startTime"|"endTime"|"people"|"menuItems"|"customer"|"email"|"phone"|"address"|"bookingType"|"bookingContactName"|"dayContactName"|"dayContactPhone"|"groupName"|"groupNameKana"|"groupType"|"groupTypeOther"|"tcCount"|"dgCount"|"paymentCondition"|"remarks">>;
export type UpdateStoreAssignmentsInput = { assignments:StoreAssignment[] };

export const defaultReservationDurationMinutes = 45;
export function menuDurationMinutes(menu: Pick<Menu,"duration">){ if(menu.duration==="来店後") return 0; const match=menu.duration.match(/\d+/); return match?Number(match[0]):0; }
export function reservationDurationMinutes(menuItems:string[]|undefined,menus:Pick<Menu,"name"|"duration">[]){ const selected=menus.filter(m=>menuItems?.includes(m.name)); const configured=selected.map(menuDurationMinutes).filter(v=>v>0); return configured.length?Math.max(...configured):defaultReservationDurationMinutes; }
export function addMinutesToTime(time:string|undefined,minutes:number){ const source=time||"10:00"; const match=source.match(/^(\d{2}):(\d{2})$/); if(!match) return source; const total=Number(match[1])*60+Number(match[2])+minutes; return `${String(Math.floor(total/60)%24).padStart(2,"0")}:${String(total%60).padStart(2,"0")}`; }
export function calculateReservationEndTime(startTime:string|undefined,menuItems:string[]|undefined,menus:Pick<Menu,"name"|"duration">[]){ return addMinutesToTime(startTime,reservationDurationMinutes(menuItems,menus)); }

type ReservationReadinessInput = Pick<Reservation, "status" | "store" | "storeAssignments" | "people" | "confirmationContactedAt"> & { menuItems?: string[] };

export function reservationAssignments(reservation: Pick<Reservation, "store" | "storeAssignments" | "people">): StoreAssignment[] {
  return reservation.storeAssignments?.length
    ? reservation.storeAssignments
    : reservation.store
      ? [{ store: reservation.store, people: reservation.people }]
      : [];
}

export function shouldResetConfirmationContact(reservation: Reservation, input: UpdateReservationInput) {
  if (!reservation.confirmationContactedAt) return false;
  return (input.date !== undefined && input.date !== reservation.date)
    || (input.startTime !== undefined && input.startTime !== reservation.startTime)
    || (input.endTime !== undefined && input.endTime !== reservation.endTime)
    || (input.people !== undefined && input.people !== reservation.people)
    || (input.email !== undefined && input.email !== reservation.email)
    || (input.menuItems !== undefined && !sameStringItems(input.menuItems, reservation.menuItems ?? []));
}

export function shouldResetConfirmationContactForAssignments(reservation: Reservation, assignments: StoreAssignment[]) {
  if (!reservation.confirmationContactedAt) return false;
  const current = reservationAssignments(reservation).map(assignmentKey).sort();
  const next = assignments.map(assignmentKey).sort();
  return !sameStringItems(current, next);
}

function assignmentKey(assignment: StoreAssignment) {
  return `${assignment.store}\u0000${assignment.people}`;
}

function sameStringItems(left: string[], right: string[]) {
  if (left.length !== right.length) return false;
  const sortedLeft = [...left].sort();
  const sortedRight = [...right].sort();
  return sortedLeft.every((value, index) => value === sortedRight[index]);
}

export function isConfirmedReservationStatus(status: ReservationStatus) {
  return status === "confirmed" || status === "waiting_for_visit";
}

export function isConfirmedReservation(reservation: Pick<Reservation, "status">) {
  return isConfirmedReservationStatus(reservation.status);
}

export function isVisitReadyReservation(reservation: ReservationReadinessInput) {
  const assignments = reservationAssignments(reservation);
  return isConfirmedReservation(reservation)
    && Boolean(reservation.menuItems?.length)
    && assignments.length > 0
    && assignments.every(item => Number.isSafeInteger(item.people) && item.people > 0)
    && assignments.reduce((total, item) => total + item.people, 0) === reservation.people
    && Boolean(reservation.confirmationContactedAt);
}

export function assertReservationChangeAllowed(status: ReservationStatus) {
  const allowed: ReservationStatus[] = ["temporary_requested", "temporary_confirmed", "confirmed_requested", "confirmed", "waiting_for_visit"];
  if (!allowed.includes(status)) throw Object.assign(new Error("この予約は現在のステータスでは変更を承認できません。最新の予約情報を確認してください。"), { statusCode: 409 });
}

export function getPendingVisitReadinessActions(reservation: Omit<ReservationReadinessInput, "status">) {
  return [
    !reservation.menuItems?.length && "メニュー確定",
    !reservationAssignments(reservation).length && "店舗割当",
    !reservation.confirmationContactedAt && "確認連絡",
  ].filter(Boolean) as string[];
}

export function getAutomaticReservationStatus(reservation: ReservationReadinessInput): ReservationStatus {
  if (reservation.status === "confirmed" && isVisitReadyReservation(reservation)) return "waiting_for_visit";
  if (reservation.status === "waiting_for_visit" && !isVisitReadyReservation(reservation)) return "confirmed";
  return reservation.status;
}

export function daysUntilVisit(date: string, todayIso: string) {
  const visitDate = new Date(`${date}T00:00:00`);
  const today = new Date(`${todayIso}T00:00:00`);
  if (Number.isNaN(visitDate.getTime()) || Number.isNaN(today.getTime())) return Number.POSITIVE_INFINITY;
  return Math.ceil((visitDate.getTime() - today.getTime()) / 86400000);
}

export function isConfirmationContactDue(reservation: Pick<Reservation, "status" | "date" | "confirmationContactedAt">, windowDays: number, todayIso: string) {
  const days = daysUntilVisit(reservation.date, todayIso);
  return reservation.status === "confirmed" && !reservation.confirmationContactedAt && days >= 0 && days < windowDays;
}

function addCalendarMonths(date: Date, months: number) {
  const result = new Date(date);
  const day = result.getDate();
  result.setDate(1);
  result.setMonth(result.getMonth() + months);
  const lastDay = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
  result.setDate(Math.min(day, lastDay));
  return result;
}

export function isTemporaryReservationExpired(reservation: Pick<Reservation, "status" | "date">, todayIso: string) {
  if (reservation.status !== "temporary_confirmed") return false;
  const visitDate = new Date(`${reservation.date}T00:00:00`);
  if (Number.isNaN(visitDate.getTime())) return false;
  return visitDate < addCalendarMonths(new Date(`${todayIso}T00:00:00`), 1);
}

export function reservationDisplayStatusLabel(reservation: ReservationReadinessInput & Pick<Reservation, "date">, todayIso: string) {
  if (isTemporaryReservationExpired(reservation, todayIso)) return "仮予約確定（期限切れ）";
  return isVisitReadyReservation(reservation) ? "本予約確定（来店待ち）" : reservationStatusLabel(reservation.status);
}

export type AcceptanceBlock = { start: string; end: string; reason: string };
export type SystemSettings = { revision?: number; acceptanceCapacity: number | null; reservationLeadDays?: number; blockedPeriods?: AcceptanceBlock[] };

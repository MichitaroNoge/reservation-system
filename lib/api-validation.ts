import { duplicateAssignmentStores, normalizeReservationStatus, paymentConditions, reservationStatuses, type CreateReservationInput, type PaymentCondition, type ReservationStatus, type SaveCustomerInput, type SaveMenuInput, type SaveStoreInput, type StoreAssignment, type UpdateReservationInput } from "./domain";

import type { CreateReservationChangeRequestInput, CustomerAccountType, ReservationBookingType } from "./domain";
import { menuCategories } from "./menu-categories";
import { isLoginEmailConstraintError, loginEmailConflictMessage } from "./login-email";
import { ZodError } from "zod";

export class ApiValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApiValidationError";
  }
}

export function apiErrorResponse(error: unknown) {
  if (isLoginEmailConstraintError(error)) return Response.json({ error: loginEmailConflictMessage }, { status: 409 });
  const message = error instanceof Error ? error.message : "Unexpected error";
  // Provider exceptions may carry statusCode too; it is not a guarantee of a public message.
  if (isStructuredDataConnectError(error)) return dataConnectErrorResponse();
  const databaseCode = postgresErrorCode(error);
  if (databaseCode) {
    // Drizzle exceptions include SQL values. Never expose personal data or connection details.
    if (databaseCode === "23505") return Response.json({ error: "同じ識別情報のデータが既に登録されています。" }, { status: 409 });
    if (databaseCode === "23503") return Response.json({ error: "関連するデータが見つからないか、他のデータから参照されています。" }, { status: 409 });
    if (["23502", "22001", "22P02", "22007", "22008"].includes(databaseCode)) return Response.json({ error: "入力内容がデータベースの制約を満たしていません。" }, { status: 400 });
    console.error("PostgreSQL operation failed:", databaseCode);
    return Response.json({ error: "データベースに接続できないか、処理に失敗しました。" }, { status: 503 });
  }
  if (error instanceof Error && "statusCode" in error && typeof error.statusCode === "number") {
    if (!Number.isInteger(error.statusCode) || error.statusCode < 400 || error.statusCode > 599) return internalErrorResponse();
    return Response.json({ error: message }, { status: error.statusCode, headers: "retryAfter" in error ? { "Retry-After": String(error.retryAfter) } : undefined });
  }
  if (error instanceof ApiValidationError) return Response.json({ error: message }, { status: 400 });
  if (error instanceof ZodError) return Response.json({ error: error.issues[0]?.message ?? "入力内容を確認してください。", fields: error.flatten().fieldErrors }, { status: 400 });
  if (/Invalid reservation status transition/i.test(message)) return Response.json({ error: message }, { status: 400 });
  if (isDataConnectError(error)) return dataConnectErrorResponse();
  if (/Could not load the default credentials|invalid-credential|credential/i.test(message)) {
    console.error(JSON.stringify({ event: "firebase_admin_credentials_unavailable" }));
    return Response.json({ error: "Firebase Admin SDKの認証情報が未設定です。FIREBASE_SERVICE_ACCOUNT_KEY または Google Application Default Credentials を設定してください。" }, { status: 503 });
  }
  if (/not found/i.test(message)) return Response.json({ error: "対象のデータが見つかりません。内容を確認してください。" }, { status: 404 });
  if (/already exists/i.test(message)) return Response.json({ error: "同じ識別情報のデータが既に登録されています。" }, { status: 409 });
  return internalErrorResponse();
}

function internalErrorResponse() {
  console.error(JSON.stringify({ event: "api_operation_failed" }));
  return Response.json({ error: "Internal server error" }, { status: 500 });
}

function dataConnectErrorResponse() {
  console.error(JSON.stringify({ event: "dataconnect_operation_failed" }));
  return Response.json({ error: "データの取得または保存に失敗しました。時間をおいて再度お試しください。" }, { status: 502 });
}

function postgresErrorCode(error: unknown): string | undefined {
  let current = error;
  let queryFailure = false;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth++) {
    if ("query" in current && "params" in current) queryFailure = true;
    if ("code" in current && typeof current.code === "string" && (/^[0-9A-Z]{5}$/.test(current.code) || ["ECONNREFUSED", "ENOTFOUND", "ETIMEDOUT"].includes(current.code))) return current.code;
    current = "cause" in current ? current.cause : null;
  }
  if (error instanceof Error && /timeout exceeded when trying to connect|connection terminated due to connection timeout/i.test(error.message)) return "ETIMEDOUT";
  if (queryFailure) return "DB_QUERY_FAILED";
  return undefined;
}

function isDataConnectError(error: unknown): error is Error {
  return isStructuredDataConnectError(error) || error instanceof Error && /DataConnect|data connect|partial-error|unauthorized|operation .+ not found/i.test(`${error.name} ${error.message}`);
}

function isStructuredDataConnectError(error: unknown): error is Error {
  return error instanceof Error && (/DataConnect/i.test(error.name)
    || "code" in error && typeof error.code === "string" && error.code.startsWith("data-connect/"));
}

export async function readJsonObject(request: Request) {
  try {
    const maxBytes = 64 * 1024;
    const tooLarge = () => Object.assign(new ApiValidationError("Request body must be 64 KiB or smaller."), { statusCode: 413 });
    if (Number(request.headers.get("content-length")) > maxBytes) throw tooLarge();
    const reader = request.body?.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    if (reader) {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > maxBytes) { await reader.cancel(); throw tooLarge(); }
          chunks.push(value);
        }
      } finally { reader.releaseLock(); }
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    const body: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    if (!isRecord(body)) throw new ApiValidationError("Request body must be a JSON object.");
    return body;
  } catch (error) {
    if (error instanceof ApiValidationError) throw error;
    throw new ApiValidationError("Request body must be valid JSON.");
  }
}

export function validateCreateReservationInput(body: Record<string, unknown>): CreateReservationInput {
  const menuItems = optionalStringArray(body.menuItems, "menuItems");
  const status = body.status === undefined ? undefined : validateReservationStatus(body.status);
  const bookingType = validateReservationBookingType(body.bookingType);
  const input: CreateReservationInput = {
    date: requireIsoDate(body.date, "date"),
    startTime: body.startTime === undefined ? undefined : requireTime(body.startTime, "startTime"),
    endTime: body.endTime === undefined ? undefined : requireTime(body.endTime, "endTime"),
    people: requireInteger(body.people, "people", { min: 1, max: 999 }),
    name: requireNonEmptyString(body.name, "name", 100),
    email: requireEmail(body.email, "email"),
    phone: requirePhone(body.phone, "phone"),
    address: optionalTrimmedString(body.address, "address", 500),
    accountType: validateCustomerAccountType(body.accountType),
    companyBranchName: optionalTrimmedString(body.companyBranchName, "companyBranchName", 100),
    contactPersonName: optionalTrimmedString(body.contactPersonName, "contactPersonName", 100),
    bookingType,
    bookingContactName: optionalTrimmedString(body.bookingContactName, "bookingContactName", 100),
    dayContactName: optionalTrimmedString(body.dayContactName, "dayContactName", 100),
    dayContactPhone: body.dayContactPhone === undefined || body.dayContactPhone === "" ? undefined : requirePhone(body.dayContactPhone, "dayContactPhone"),
    groupName: optionalTrimmedString(body.groupName, "groupName", 100),
    groupNameKana: optionalTrimmedString(body.groupNameKana, "groupNameKana", 100),
    groupType: optionalTrimmedString(body.groupType, "groupType", 100),
    groupTypeOther: optionalTrimmedString(body.groupTypeOther, "groupTypeOther", 100),
    tcCount: optionalInteger(body.tcCount, "tcCount", { min: 0, max: 999 }),
    dgCount: optionalInteger(body.dgCount, "dgCount", { min: 0, max: 999 }),
    paymentCondition: validatePaymentCondition(body.paymentCondition),
    remarks: optionalTrimmedString(body.remarks, "remarks", 1000),
    menu: body.menu === undefined ? undefined : requireNonEmptyString(body.menu, "menu", 100),
    menuItems,
    status,
    policyAgreement: validatePolicyAgreement(body.policyAgreement),
    cancellationPolicyAgreement: validateCancellationPolicyAgreement(body.cancellationPolicyAgreement),
    customerAccountMode: validateCustomerAccountMode(body.customerAccountMode),
  };
  assertGroupReservationFields(input);
  return input;
}

function validateCustomerAccountMode(value: unknown) {
  if (value === undefined) return undefined;
  if (value === "account" || value === "admin") return value;
  throw new ApiValidationError("customerAccountMode must be account or admin.");
}

export function validateReservationRevision(value: unknown) {
  return requireInteger(value, "expectedRevision", { min: 0, max: 2147483647 });
}

export function validateUpdateReservationInput(body: Record<string, unknown>): UpdateReservationInput {
  const input: UpdateReservationInput = {};
  if (body.date !== undefined) input.date = requireIsoDate(body.date, "date");
  if (body.startTime !== undefined) input.startTime = requireTime(body.startTime, "startTime");
  if (body.endTime !== undefined) input.endTime = requireTime(body.endTime, "endTime");
  if (body.people !== undefined) input.people = requireInteger(body.people, "people", { min: 1, max: 999 });
  if (body.menuItems !== undefined) input.menuItems = optionalStringArray(body.menuItems, "menuItems") ?? [];
  if (body.customer !== undefined) input.customer = requireNonEmptyString(body.customer, "customer", 100);
  if (body.email !== undefined) input.email = requireEmail(body.email, "email");
  if (body.phone !== undefined) input.phone = requirePhone(body.phone, "phone");
    if (body.address !== undefined) input.address = requireString(body.address, "address", 500).trim();
  if (body.bookingType !== undefined) input.bookingType = validateReservationBookingType(body.bookingType);
    if (body.bookingContactName !== undefined) input.bookingContactName = requireString(body.bookingContactName, "bookingContactName", 100).trim();
    if (body.dayContactName !== undefined) input.dayContactName = requireString(body.dayContactName, "dayContactName", 100).trim();
    if (body.dayContactPhone !== undefined) input.dayContactPhone = body.dayContactPhone === "" ? "" : requirePhone(body.dayContactPhone, "dayContactPhone");
    if (body.groupName !== undefined) input.groupName = requireString(body.groupName, "groupName", 100).trim();
    if (body.groupNameKana !== undefined) input.groupNameKana = requireString(body.groupNameKana, "groupNameKana", 100).trim();
    if (body.groupType !== undefined) input.groupType = requireString(body.groupType, "groupType", 100).trim();
    if (body.groupTypeOther !== undefined) input.groupTypeOther = requireString(body.groupTypeOther, "groupTypeOther", 100).trim();
  if (body.tcCount !== undefined) input.tcCount = optionalInteger(body.tcCount, "tcCount", { min: 0, max: 999 }) ?? 0;
  if (body.dgCount !== undefined) input.dgCount = optionalInteger(body.dgCount, "dgCount", { min: 0, max: 999 }) ?? 0;
  if (body.paymentCondition !== undefined) input.paymentCondition = validatePaymentCondition(body.paymentCondition);
  if (body.remarks !== undefined) input.remarks = requireString(body.remarks, "remarks", 1000).trim();
  if (!Object.keys(input).length) throw new ApiValidationError("At least one reservation field is required.");
  return input;
}

export function validateCancellationRequestInput(body: Record<string, unknown>, options?: { allowMissingContact?: boolean }) {
  const reservationId = requireNonEmptyString(body.reservationId, "reservationId", 30);
  const email = body.email === undefined || body.email === "" ? undefined : requireEmail(body.email, "email");
  const phone = body.phone === undefined || body.phone === "" ? undefined : requirePhone(body.phone, "phone");
  if (!options?.allowMissingContact && !email && !phone) throw new ApiValidationError("email or phone is required.");
  return { reservationId, email, phone };
}

export function validateConfirmedReservationRequestInput(body: Record<string, unknown>, options?: { allowMissingContact?: boolean }) {
  const reservationId = requireNonEmptyString(body.reservationId, "reservationId", 30);
  const email = body.email === undefined || body.email === "" ? undefined : requireEmail(body.email, "email");
  const phone = body.phone === undefined || body.phone === "" ? undefined : requirePhone(body.phone, "phone");
  if (!options?.allowMissingContact && !email && !phone) throw new ApiValidationError("email or phone is required.");
  return { reservationId, email, phone };
}

export function validateReservationChangeRequestInput(body: Record<string, unknown>, options?: { allowMissingContact?: boolean }): CreateReservationChangeRequestInput {
  const reservationId = requireNonEmptyString(body.reservationId, "reservationId", 30);
  const email = body.email === undefined || body.email === "" ? undefined : requireEmail(body.email, "email");
  const phone = body.phone === undefined || body.phone === "" ? undefined : requirePhone(body.phone, "phone");
  if (!options?.allowMissingContact && !email && !phone) throw new ApiValidationError("email or phone is required.");
  return {
    reservationId,
    expectedRevision: body.expectedRevision === undefined ? undefined : requireInteger(body.expectedRevision, "expectedRevision", { min: 0, max: 2147483647 }),
    email,
    phone,
    requestedDate: requireIsoDate(body.requestedDate, "requestedDate"),
    requestedStartTime: requireTime(body.requestedStartTime, "requestedStartTime"),
    requestedPeople: requireInteger(body.requestedPeople, "requestedPeople", { min: 1, max: 999 }),
    requestedMenuItems: optionalStringArray(body.requestedMenuItems, "requestedMenuItems") ?? [],
    reason: body.reason === undefined || body.reason === "" ? undefined : requireString(body.reason, "reason", 1000).trim(),
  };
}

export function validateReservationStatus(value: unknown): ReservationStatus {
  if (typeof value !== "string" || !reservationStatuses.includes(value as ReservationStatus)) {
    throw new ApiValidationError("status must be a valid reservation status code.");
  }
  return normalizeReservationStatus(value);
}

export function validateConfirmationContactedAt(value: unknown) {
  if (value === null || value === undefined) return null;
  return requireIsoDateTime(value, "contactedAt");
}

export function validateStoreAssignments(body: Record<string, unknown>, expectedPeople: number): StoreAssignment[] {
  const rawAssignments = body.assignments ?? (body.store ? [{ store: body.store, people: body.people ?? expectedPeople }] : []);
  if (!Array.isArray(rawAssignments)) throw new ApiValidationError("assignments must be an array.");
  if (rawAssignments.length > 50) throw new ApiValidationError("assignments must contain 50 items or fewer.");
  const assignments = rawAssignments.map((item, index) => {
    if (!isRecord(item)) throw new ApiValidationError(`assignments[${index}] must be an object.`);
    return {
      store: requireNonEmptyString(item.store, `assignments[${index}].store`, 100),
      people: requireInteger(item.people, `assignments[${index}].people`, { min: 1, max: 999 }),
    };
  });
  const duplicates = duplicateAssignmentStores(assignments);
  if (duplicates.length) throw new ApiValidationError(`同じ店舗を複数行に割り当てることはできません：${duplicates.join("、")}`);
  const assignedPeople = assignments.reduce((total, assignment) => total + assignment.people, 0);
  if (assignments.length > 0 && assignedPeople !== expectedPeople) {
    throw new ApiValidationError(`Assigned people must equal reservation people: ${expectedPeople}.`);
  }
  return assignments;
}

export function validateCustomerInput(body: Record<string, unknown>): SaveCustomerInput {
  return {
    id: body.id === undefined ? undefined : requireNonEmptyString(body.id, "id", 64),
    name: requireNonEmptyString(body.name, "name", 100),
    contact: requireEmail(body.contact, "contact"),
    phone: requirePhone(body.phone, "phone"),
    address: optionalTrimmedString(body.address, "address", 500),
    accountType: validateCustomerAccountType(body.accountType),
    companyBranchName: optionalTrimmedString(body.companyBranchName, "companyBranchName", 100),
    contactPersonName: optionalTrimmedString(body.contactPersonName, "contactPersonName", 100),
    originalContact: body.originalContact === undefined ? undefined : requireEmail(body.originalContact, "originalContact"),
  };
}

function validateCustomerAccountType(value: unknown): CustomerAccountType | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (value === "individual" || value === "travel_agency") return value;
  throw new ApiValidationError("accountType must be individual or travel_agency.");
}

function validateReservationBookingType(value: unknown): ReservationBookingType | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (value === "individual" || value === "travel_agency_group") return value;
  throw new ApiValidationError("bookingType must be individual or travel_agency_group.");
}

function validatePaymentCondition(value: unknown): PaymentCondition | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value === "string" && paymentConditions.includes(value as PaymentCondition)) return value as PaymentCondition;
  throw new ApiValidationError("paymentCondition must be a valid payment condition code.");
}

function assertGroupReservationFields(input: CreateReservationInput) {
  if (input.bookingType !== "travel_agency_group") return;
  if (!input.companyBranchName && !input.name) throw new ApiValidationError("companyBranchName is required for travel agency group reservations.");
  if (!input.bookingContactName) throw new ApiValidationError("bookingContactName is required for travel agency group reservations.");
  if (!input.dayContactName) throw new ApiValidationError("dayContactName is required for travel agency group reservations.");
  if (!input.dayContactPhone) throw new ApiValidationError("dayContactPhone is required for travel agency group reservations.");
  if (!input.groupName) throw new ApiValidationError("groupName is required for travel agency group reservations.");
  if (!input.groupType) throw new ApiValidationError("groupType is required for travel agency group reservations.");
}

export function validateStoreInput(body: Record<string, unknown>): SaveStoreInput {
  return {
    ...(body.capacity === undefined ? {} : { capacity: body.capacity === null ? null : requireInteger(body.capacity, "capacity", { min: 0, max: 99999 }) }),
    id: body.id === undefined ? undefined : requireNonEmptyString(body.id, "id", 64),
    name: requireNonEmptyString(body.name, "name", 100),
    displayOrder: body.displayOrder === undefined ? 0 : requireInteger(body.displayOrder, "displayOrder", { min: 0, max: 9999 }),
  };
}

export function validateMenuInput(body: Record<string, unknown>): SaveMenuInput {
  return {
    name: requireNonEmptyString(body.name, "name", 100),
    category: body.category === undefined ? "uncategorized" : requireOneOf(body.category, "category", menuCategories),
    description: body.description === undefined ? "" : requireString(body.description, "description", 1000),
    price: requireInteger(body.price, "price", { min: 0, max: 9999999 }),
    duration: body.duration === undefined ? "来店後" : requireNonEmptyString(body.duration, "duration", 30),
    displayOrder: body.displayOrder === undefined ? 0 : requireInteger(body.displayOrder, "displayOrder", { min: 0, max: 9999 }),
  };
}

function validatePolicyAgreement(value: unknown): CreateReservationInput["policyAgreement"] {
  if (value === undefined || value === null) return undefined;
  if (!isRecord(value)) throw new ApiValidationError("policyAgreement must be an object.");
  return {
    kind: requireOneOf(value.kind, "policyAgreement.kind", ["temporary", "confirmed"]),
    acceptedAt: requireIsoDateTime(value.acceptedAt, "policyAgreement.acceptedAt"),
  };
}

function requireString(value: unknown, field: string, maxLength: number) {
  if (typeof value !== "string") throw new ApiValidationError(`${field} must be a string.`);
  if (value.length > maxLength) throw new ApiValidationError(`${field} must be ${maxLength} characters or fewer.`);
  return value;
}

function requireNonEmptyString(value: unknown, field: string, maxLength: number) {
  const text = requireString(value, field, maxLength).trim();
  if (!text) throw new ApiValidationError(`${field} is required.`);
  return text;
}

function optionalTrimmedString(value: unknown, field: string, maxLength: number) {
  if (value === undefined || value === null) return undefined;
  const text = requireString(value, field, maxLength).trim();
  return text || undefined;
}

function optionalStringArray(value: unknown, field: string) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) throw new ApiValidationError(`${field} must be an array.`);
  if (value.length > 50) throw new ApiValidationError(`${field} must contain 50 items or fewer.`);
  return value.map((item, index) => requireNonEmptyString(item, `${field}[${index}]`, 100));
}

function optionalInteger(value: unknown, field: string, options: { min: number; max: number }) {
  if (value === undefined || value === null || value === "") return undefined;
  return requireInteger(value, field, options);
}

function requireInteger(value: unknown, field: string, options: { min: number; max: number }) {
  if (typeof value !== "number" || !Number.isInteger(value)) throw new ApiValidationError(`${field} must be an integer.`);
  if (value < options.min || value > options.max) throw new ApiValidationError(`${field} must be between ${options.min} and ${options.max}.`);
  return value;
}

function requireEmail(value: unknown, field: string) {
  const email = requireNonEmptyString(value, field, 255);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiValidationError(`${field} must be a valid email address.`);
  return email;
}

function requirePhone(value: unknown, field: string) {
  const phone = requireNonEmptyString(value, field, 30);
  if (!/^[0-9+\-()\s]{8,30}$/.test(phone)) throw new ApiValidationError(`${field} must be a valid phone number.`);
  return phone;
}

function requireIsoDate(value: unknown, field: string) {
  const date = requireNonEmptyString(value, field, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new ApiValidationError(`${field} must be YYYY-MM-DD.`);
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) throw new ApiValidationError(`${field} must be a valid date.`);
  return date;
}

function requireTime(value: unknown, field: string) {
  const time = requireNonEmptyString(value, field, 5);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new ApiValidationError(`${field} must be HH:mm.`);
  return time;
}

function requireIsoDateTime(value: unknown, field: string) {
  const dateTime = requireNonEmptyString(value, field, 50);
  if (Number.isNaN(new Date(dateTime).getTime())) throw new ApiValidationError(`${field} must be a valid ISO date time.`);
  return dateTime;
}

function requireOneOf<const T extends readonly string[]>(value: unknown, field: string, values: T): T[number] {
  if (typeof value !== "string" || !values.includes(value)) throw new ApiValidationError(`${field} must be one of: ${values.join(", ")}.`);
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function validateFeeAcknowledgement(value: unknown) {
  if (value !== undefined && typeof value !== "boolean") throw new ApiValidationError("キャンセル料の確認内容が不正です。");
  return value === true;
}

export function validateCancellationPolicyAgreement(value: unknown): import("./cancellation-policy-consent").CancellationPolicyAgreementInput | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value) || value.accepted !== true) throw new ApiValidationError("キャンセルポリシーを確認し、同意にチェックを入れてください。");
  return { accepted: true, version: requireNonEmptyString(value.version, "cancellationPolicyAgreement.version", 64) };
}

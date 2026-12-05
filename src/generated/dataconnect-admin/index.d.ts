import { ConnectorConfig, DataConnect, OperationOptions, ExecuteOperationResponse } from 'firebase-admin/data-connect';

export const connectorConfig: ConnectorConfig;

export type TimestampString = string;
export type UUIDString = string;
export type Int64String = string;
export type DateString = string;

export enum BillingStatus {
  UNBILLED = "UNBILLED",
  INVOICED = "INVOICED",
  PAID = "PAID",
  VOIDED = "VOIDED",
}
export enum BillingType {
  USAGE = "USAGE",
  CANCELLATION = "CANCELLATION",
}
export enum ReservationChangeRequestStatus {
  REQUESTED = "REQUESTED",
  APPROVED = "APPROVED",
  REJECTED = "REJECTED",
}
export enum ReservationStatus {
  TEMPORARY_REQUESTED = "TEMPORARY_REQUESTED",
  TEMPORARY_CONFIRMED = "TEMPORARY_CONFIRMED",
  TEMPORARY_REJECTED = "TEMPORARY_REJECTED",
  CONFIRMED_REQUESTED = "CONFIRMED_REQUESTED",
  CONFIRMED = "CONFIRMED",
  CONFIRMED_REJECTED = "CONFIRMED_REJECTED",
  WAITING_FOR_VISIT = "WAITING_FOR_VISIT",
  VISITED = "VISITED",
  CANCELLATION_REQUESTED = "CANCELLATION_REQUESTED",
  CANCELLED = "CANCELLED",
}

export interface AccountContactEmail_Key {
  id: UUIDString;
  __typename?: 'AccountContactEmail_Key';
}

export interface Account_Key {
  id: UUIDString;
  __typename?: 'Account_Key';
}

export interface AddReservationDetailData {
  reservationDetail_insert: ReservationDetail_Key;
}

export interface AddReservationDetailVariables {
  reservationId: UUIDString;
  menuId: UUIDString;
  quantity: number;
  unitPrice: number;
}

export interface ApprovalEmailDelivery_Key {
  id: UUIDString;
  __typename?: 'ApprovalEmailDelivery_Key';
}

export interface AssignStoreData {
  storeAssignment_insert: StoreAssignment_Key;
}

export interface AssignStoreVariables {
  reservationId: UUIDString;
  storeId: UUIDString;
  people: number;
}

export interface Billing_Key {
  id: UUIDString;
  __typename?: 'Billing_Key';
}

export interface ClearConfirmationContactData {
  reservation_update?: Reservation_Key | null;
}

export interface ClearConfirmationContactVariables {
  id: UUIDString;
}

export interface CreateAccountContactEmailData {
  accountContactEmail_insert: AccountContactEmail_Key;
}

export interface CreateAccountContactEmailVariables {
  accountId: UUIDString;
  email: string;
  verificationTokenHash: string;
  verificationExpiresAt: TimestampString;
}

export interface CreateAccountData {
  account_insert: Account_Key;
}

export interface CreateAccountVariables {
  firebaseUid: string;
  name: string;
  phone?: string | null;
  email: string;
  address?: string | null;
  accountType?: string | null;
  companyBranchName?: string | null;
  contactPersonName?: string | null;
}

export interface CreateApprovalEmailDeliveryData {
  approvalEmailDelivery_insert: ApprovalEmailDelivery_Key;
}

export interface CreateApprovalEmailDeliveryVariables {
  deliveryKey: string;
  reservationId: UUIDString;
  emailType: string;
  referenceId?: string | null;
  requestedAt: TimestampString;
}

export interface CreateEmailDeliveryData {
  emailDelivery_insert: EmailDelivery_Key;
}

export interface CreateEmailDeliveryVariables {
  deliveryKey: string;
  reservationId?: UUIDString | null;
  templateKey: string;
  recipient: string;
  subject: string;
  body: string;
  status: string;
  requestedAt: TimestampString;
}

export interface CreateEmailSettingsData {
  emailSenderSetting_insert: EmailSenderSetting_Key;
}

export interface CreateEmailSettingsVariables {
  senderName: string;
  fromEmail: string;
  replyToEnabled: boolean;
  replyToEmail?: string | null;
}

export interface CreateEmailTemplateData {
  emailTemplate_insert: EmailTemplate_Key;
}

export interface CreateEmailTemplateVariables {
  templateKey: string;
  name: string;
  subject: string;
  body: string;
  isActive: boolean;
}

export interface CreateMenuData {
  menu_insert: Menu_Key;
}

export interface CreateMenuVariables {
  name: string;
  category?: string;
  description?: string | null;
  standardPrice: number;
  durationMinutes: number;
  displayOrder?: number | null;
  active: boolean;
}

export interface CreateReservationChangeRequestData {
  reservationChangeRequest_insert: ReservationChangeRequest_Key;
}

export interface CreateReservationChangeRequestVariables {
  reservationId: UUIDString;
  requestedDate: DateString;
  requestedTime: string;
  requestedPeople: number;
  requestedMenuItemsJson: string;
  reason?: string | null;
}

export interface CreateReservationData {
  reservation_insert: Reservation_Key;
}

export interface CreateReservationVariables {
  reservationCode: string;
  accountId?: UUIDString | null;
  reserverName?: string | null;
  reserverEmail?: string | null;
  reserverPhone?: string | null;
  reserverAddress?: string | null;
  reserverAccountType?: string | null;
  reserverCompanyBranchName?: string | null;
  reserverContactPersonName?: string | null;
  usageDate: DateString;
  usageTime: string;
  usageEndTime?: string | null;
  expectedPeople: number;
  status: ReservationStatus;
  requestType?: string | null;
  bookingType?: string | null;
  bookingContactName?: string | null;
  dayContactName?: string | null;
  dayContactPhone?: string | null;
  groupName?: string | null;
  groupNameKana?: string | null;
  groupType?: string | null;
  groupTypeOther?: string | null;
  tcCount?: number | null;
  dgCount?: number | null;
  paymentCondition?: string | null;
  remarks?: string | null;
  policyAgreementKind?: string | null;
  policyAgreementAcceptedAt?: TimestampString | null;
  receiptEmailRequestedAt?: TimestampString | null;
}

export interface CreateStoreData {
  store_insert: Store_Key;
}

export interface CreateStoreVariables {
  name: string;
  displayOrder?: number | null;
  active: boolean;
}

export interface Customer_Key {
  id: UUIDString;
  __typename?: 'Customer_Key';
}

export interface DeactivateAccountData {
  account_update?: Account_Key | null;
}

export interface DeactivateAccountVariables {
  id: UUIDString;
}

export interface DeactivateMenuData {
  menu_update?: Menu_Key | null;
}

export interface DeactivateMenuVariables {
  id: UUIDString;
}

export interface DeactivateStoreData {
  store_update?: Store_Key | null;
}

export interface DeactivateStoreVariables {
  id: UUIDString;
}

export interface DeleteAccountContactEmailData {
  accountContactEmail_delete?: AccountContactEmail_Key | null;
}

export interface DeleteAccountContactEmailVariables {
  id: UUIDString;
}

export interface DeleteReservationDetailData {
  reservationDetail_delete?: ReservationDetail_Key | null;
}

export interface DeleteReservationDetailVariables {
  id: UUIDString;
}

export interface DeleteStoreAssignmentData {
  storeAssignment_delete?: StoreAssignment_Key | null;
}

export interface DeleteStoreAssignmentVariables {
  id: UUIDString;
}

export interface EmailDelivery_Key {
  id: UUIDString;
  __typename?: 'EmailDelivery_Key';
}

export interface EmailSenderSetting_Key {
  id: UUIDString;
  __typename?: 'EmailSenderSetting_Key';
}

export interface EmailTemplate_Key {
  id: UUIDString;
  __typename?: 'EmailTemplate_Key';
}

export interface GetAccountByFirebaseUidData {
  accounts: ({
    id: UUIDString;
    firebaseUid: string;
    name: string;
    phone?: string | null;
    email: string;
    address?: string | null;
    accountType?: string | null;
    companyBranchName?: string | null;
    contactPersonName?: string | null;
    active: boolean;
  } & Account_Key)[];
}

export interface GetAccountByFirebaseUidVariables {
  firebaseUid: string;
}

export interface GetAccountByIdData {
  account?: {
    id: UUIDString;
    firebaseUid: string;
    name: string;
    phone?: string | null;
    email: string;
    address?: string | null;
    accountType?: string | null;
    companyBranchName?: string | null;
    contactPersonName?: string | null;
    active: boolean;
  } & Account_Key;
}

export interface GetAccountByIdVariables {
  id: UUIDString;
}

export interface GetAccountContactEmailByTokenData {
  accountContactEmails: ({
    id: UUIDString;
    email: string;
    verifiedAt?: TimestampString | null;
    verificationTokenHash: string;
    verificationExpiresAt: TimestampString;
    createdAt: TimestampString;
    account: {
      id: UUIDString;
      firebaseUid: string;
      email: string;
      name: string;
    } & Account_Key;
  } & AccountContactEmail_Key)[];
}

export interface GetAccountContactEmailByTokenVariables {
  verificationTokenHash: string;
}

export interface GetEmailDeliveryByKeyData {
  emailDeliveries: ({
    id: UUIDString;
    deliveryKey: string;
    templateKey: string;
    recipient: string;
    subject: string;
    body: string;
    status: string;
    requestedAt: TimestampString;
    sentAt?: TimestampString | null;
    lastError?: string | null;
    reservation?: {
      reservationCode: string;
    };
  } & EmailDelivery_Key)[];
}

export interface GetEmailDeliveryByKeyVariables {
  deliveryKey: string;
}

export interface GetEmailSettingsData {
  emailSenderSettings: ({
    id: UUIDString;
    settingKey: string;
    senderName: string;
    fromEmail: string;
    replyToEnabled: boolean;
    replyToEmail?: string | null;
    updatedAt: TimestampString;
  } & EmailSenderSetting_Key)[];
}

export interface GetEmailTemplateByKeyData {
  emailTemplates: ({
    id: UUIDString;
    templateKey: string;
    name: string;
    subject: string;
    body: string;
    isActive: boolean;
    createdAt: TimestampString;
    updatedAt: TimestampString;
  } & EmailTemplate_Key)[];
}

export interface GetEmailTemplateByKeyVariables {
  templateKey: string;
}

export interface GetMenuByNameData {
  menus: ({
    id: UUIDString;
    name: string;
    category: string;
    description?: string | null;
    standardPrice: number;
    durationMinutes: number;
    displayOrder: number;
    active: boolean;
  } & Menu_Key)[];
}

export interface GetMenuByNameVariables {
  name: string;
}

export interface GetReservationByCodeData {
  reservations: ({
    id: UUIDString;
    reservationCode: string;
    usageDate: DateString;
    usageTime: string;
    usageEndTime?: string | null;
    status: ReservationStatus;
    requestType?: string | null;
    bookingType?: string | null;
    bookingContactName?: string | null;
    dayContactName?: string | null;
    dayContactPhone?: string | null;
    groupName?: string | null;
    groupNameKana?: string | null;
    groupType?: string | null;
    groupTypeOther?: string | null;
    tcCount: number;
    dgCount: number;
    paymentCondition?: string | null;
    remarks?: string | null;
    expectedPeople: number;
    policyAgreementKind?: string | null;
    policyAgreementAcceptedAt?: TimestampString | null;
    confirmationContactedAt?: TimestampString | null;
    receiptEmailRequestedAt?: TimestampString | null;
    receiptEmailSentAt?: TimestampString | null;
    receiptEmailLastAttemptAt?: TimestampString | null;
    receiptEmailRetryCount: number;
    receiptEmailLastError?: string | null;
    receivedAt: TimestampString;
    updatedAt: TimestampString;
    reserverName?: string | null;
    reserverEmail?: string | null;
    reserverPhone?: string | null;
    reserverAddress?: string | null;
    reserverAccountType?: string | null;
    reserverCompanyBranchName?: string | null;
    reserverContactPersonName?: string | null;
    account?: {
      id: UUIDString;
      firebaseUid: string;
      email: string;
      name: string;
      phone?: string | null;
      address?: string | null;
      accountType?: string | null;
      companyBranchName?: string | null;
      contactPersonName?: string | null;
      active: boolean;
    } & Account_Key;
    reservationDetails_on_reservation: ({
      id: UUIDString;
      quantity: number;
      unitPrice: number;
      menu: {
        id: UUIDString;
        name: string;
        description?: string | null;
        standardPrice: number;
        durationMinutes: number;
        displayOrder: number;
      } & Menu_Key;
    } & ReservationDetail_Key)[];
    storeAssignments_on_reservation: ({
      id: UUIDString;
      people: number;
      assignedAt: TimestampString;
      store: {
        id: UUIDString;
        name: string;
        displayOrder: number;
      } & Store_Key;
    } & StoreAssignment_Key)[];
  } & Reservation_Key)[];
}

export interface GetReservationByCodeVariables {
  reservationCode: string;
}

export interface GetReservationData {
  reservation?: {
    id: UUIDString;
    reservationCode: string;
    usageDate: DateString;
    usageTime: string;
    usageEndTime?: string | null;
    status: ReservationStatus;
    requestType?: string | null;
    bookingType?: string | null;
    bookingContactName?: string | null;
    dayContactName?: string | null;
    dayContactPhone?: string | null;
    groupName?: string | null;
    groupNameKana?: string | null;
    groupType?: string | null;
    groupTypeOther?: string | null;
    tcCount: number;
    dgCount: number;
    paymentCondition?: string | null;
    remarks?: string | null;
    expectedPeople: number;
    policyAgreementKind?: string | null;
    policyAgreementAcceptedAt?: TimestampString | null;
    confirmationContactedAt?: TimestampString | null;
    receiptEmailRequestedAt?: TimestampString | null;
    receiptEmailSentAt?: TimestampString | null;
    receiptEmailLastAttemptAt?: TimestampString | null;
    receiptEmailRetryCount: number;
    receiptEmailLastError?: string | null;
    receivedAt: TimestampString;
    updatedAt: TimestampString;
    reserverName?: string | null;
    reserverEmail?: string | null;
    reserverPhone?: string | null;
    reserverAddress?: string | null;
    reserverAccountType?: string | null;
    reserverCompanyBranchName?: string | null;
    reserverContactPersonName?: string | null;
    account?: {
      id: UUIDString;
      firebaseUid: string;
      email: string;
      name: string;
      phone?: string | null;
      address?: string | null;
      accountType?: string | null;
      companyBranchName?: string | null;
      contactPersonName?: string | null;
      active: boolean;
    } & Account_Key;
    reservationDetails_on_reservation: ({
      id: UUIDString;
      quantity: number;
      unitPrice: number;
      menu: {
        id: UUIDString;
        name: string;
        description?: string | null;
        standardPrice: number;
        durationMinutes: number;
        displayOrder: number;
      } & Menu_Key;
    } & ReservationDetail_Key)[];
    storeAssignments_on_reservation: ({
      id: UUIDString;
      people: number;
      assignedAt: TimestampString;
      store: {
        id: UUIDString;
        name: string;
        displayOrder: number;
      } & Store_Key;
    } & StoreAssignment_Key)[];
    visitRecord_on_reservation?: {
      id: UUIDString;
      visitedAt: TimestampString;
      actualPeople: number;
    } & VisitRecord_Key;
    billings_on_reservation: ({
      id: UUIDString;
      billingType: BillingType;
      amount: number;
      billingDate: DateString;
      status: BillingStatus;
    } & Billing_Key)[];
  } & Reservation_Key;
}

export interface GetReservationVariables {
  id: UUIDString;
}

export interface GetStoreByIdData {
  store?: {
    id: UUIDString;
    name: string;
    displayOrder: number;
    active: boolean;
  } & Store_Key;
}

export interface GetStoreByIdVariables {
  id: UUIDString;
}

export interface GetStoreByNameData {
  stores: ({
    id: UUIDString;
    name: string;
    displayOrder: number;
    active: boolean;
  } & Store_Key)[];
}

export interface GetStoreByNameVariables {
  name: string;
}

export interface Invoice_Key {
  id: UUIDString;
  __typename?: 'Invoice_Key';
}

export interface ListAccountContactEmailsData {
  accountContactEmails: ({
    id: UUIDString;
    email: string;
    verifiedAt?: TimestampString | null;
    verificationTokenHash: string;
    verificationExpiresAt: TimestampString;
    createdAt: TimestampString;
    account: {
      id: UUIDString;
    } & Account_Key;
  } & AccountContactEmail_Key)[];
}

export interface ListAccountContactEmailsVariables {
  accountId: UUIDString;
}

export interface ListAccountsData {
  accounts: ({
    id: UUIDString;
    firebaseUid: string;
    name: string;
    phone?: string | null;
    email: string;
    address?: string | null;
    accountType?: string | null;
    companyBranchName?: string | null;
    contactPersonName?: string | null;
    active: boolean;
    createdAt: TimestampString;
    updatedAt: TimestampString;
    reservations_on_account: ({
      id: UUIDString;
      reservationCode: string;
      usageDate: DateString;
      status: ReservationStatus;
    } & Reservation_Key)[];
  } & Account_Key)[];
}

export interface ListApprovalEmailDeliveriesData {
  approvalEmailDeliveries: ({
    id: UUIDString;
    deliveryKey: string;
    emailType: string;
    referenceId?: string | null;
    requestedAt: TimestampString;
    sentAt?: TimestampString | null;
    lastAttemptAt?: TimestampString | null;
    retryCount: number;
    lastError?: string | null;
    reservation: {
      reservationCode: string;
    };
  } & ApprovalEmailDelivery_Key)[];
}

export interface ListBillingRecordsData {
  billings: ({
    id: UUIDString;
    billingType: BillingType;
    amount: number;
    billingDate: DateString;
    status: BillingStatus;
    reservation: {
      id: UUIDString;
      reservationCode: string;
      reserverName?: string | null;
    } & Reservation_Key;
    invoice_on_billing?: {
      id: UUIDString;
      invoiceNumber: string;
      issuedAt: TimestampString;
    } & Invoice_Key;
  } & Billing_Key)[];
}

export interface ListEmailTemplatesData {
  emailTemplates: ({
    id: UUIDString;
    templateKey: string;
    name: string;
    subject: string;
    body: string;
    isActive: boolean;
    createdAt: TimestampString;
    updatedAt: TimestampString;
  } & EmailTemplate_Key)[];
}

export interface ListInactiveAccountsData {
  accounts: ({
    id: UUIDString;
    firebaseUid: string;
    name: string;
    phone?: string | null;
    email: string;
    address?: string | null;
    accountType?: string | null;
    companyBranchName?: string | null;
    contactPersonName?: string | null;
    active: boolean;
    createdAt: TimestampString;
    updatedAt: TimestampString;
    reservations_on_account: ({
      id: UUIDString;
      reservationCode: string;
      usageDate: DateString;
      status: ReservationStatus;
    } & Reservation_Key)[];
  } & Account_Key)[];
}

export interface ListInactiveMenusData {
  menus: ({
    id: UUIDString;
    name: string;
    category: string;
    description?: string | null;
    standardPrice: number;
    durationMinutes: number;
    displayOrder: number;
    active: boolean;
  } & Menu_Key)[];
}

export interface ListInactiveStoresData {
  stores: ({
    id: UUIDString;
    name: string;
    displayOrder: number;
    active: boolean;
  } & Store_Key)[];
}

export interface ListMenusData {
  menus: ({
    id: UUIDString;
    name: string;
    category: string;
    description?: string | null;
    standardPrice: number;
    durationMinutes: number;
    displayOrder: number;
    active: boolean;
  } & Menu_Key)[];
}

export interface ListReservationChangeRequestsData {
  reservationChangeRequests: ({
    id: UUIDString;
    requestedDate: DateString;
    requestedTime: string;
    requestedPeople: number;
    requestedMenuItemsJson: string;
    reason?: string | null;
    status: ReservationChangeRequestStatus;
    requestedAt: TimestampString;
    reviewedAt?: TimestampString | null;
    reservation: {
      id: UUIDString;
      reservationCode: string;
      usageDate: DateString;
      usageTime: string;
      expectedPeople: number;
      reserverName?: string | null;
      reserverEmail?: string | null;
      reserverPhone?: string | null;
      reserverAddress?: string | null;
      account?: {
        id: UUIDString;
        firebaseUid: string;
      } & Account_Key;
      reservationDetails_on_reservation: ({
        quantity: number;
        menu: {
          name: string;
        };
      })[];
    } & Reservation_Key;
  } & ReservationChangeRequest_Key)[];
}

export interface ListReservationsData {
  reservations: ({
    id: UUIDString;
    reservationCode: string;
    usageDate: DateString;
    usageTime: string;
    usageEndTime?: string | null;
    status: ReservationStatus;
    requestType?: string | null;
    bookingType?: string | null;
    bookingContactName?: string | null;
    dayContactName?: string | null;
    dayContactPhone?: string | null;
    groupName?: string | null;
    groupNameKana?: string | null;
    groupType?: string | null;
    groupTypeOther?: string | null;
    tcCount: number;
    dgCount: number;
    paymentCondition?: string | null;
    remarks?: string | null;
    expectedPeople: number;
    policyAgreementKind?: string | null;
    policyAgreementAcceptedAt?: TimestampString | null;
    confirmationContactedAt?: TimestampString | null;
    receiptEmailRequestedAt?: TimestampString | null;
    receiptEmailSentAt?: TimestampString | null;
    receiptEmailLastAttemptAt?: TimestampString | null;
    receiptEmailRetryCount: number;
    receiptEmailLastError?: string | null;
    receivedAt: TimestampString;
    updatedAt: TimestampString;
    reserverName?: string | null;
    reserverEmail?: string | null;
    reserverPhone?: string | null;
    reserverAddress?: string | null;
    reserverAccountType?: string | null;
    reserverCompanyBranchName?: string | null;
    reserverContactPersonName?: string | null;
    account?: {
      id: UUIDString;
      firebaseUid: string;
      email: string;
      name: string;
      phone?: string | null;
      address?: string | null;
      accountType?: string | null;
      companyBranchName?: string | null;
      contactPersonName?: string | null;
      active: boolean;
    } & Account_Key;
    reservationDetails_on_reservation: ({
      id: UUIDString;
      quantity: number;
      unitPrice: number;
      menu: {
        id: UUIDString;
        name: string;
        description?: string | null;
        standardPrice: number;
        durationMinutes: number;
        displayOrder: number;
      } & Menu_Key;
    } & ReservationDetail_Key)[];
    storeAssignments_on_reservation: ({
      id: UUIDString;
      people: number;
      assignedAt: TimestampString;
      store: {
        id: UUIDString;
        name: string;
        displayOrder: number;
      } & Store_Key;
    } & StoreAssignment_Key)[];
  } & Reservation_Key)[];
}

export interface ListStoresData {
  stores: ({
    id: UUIDString;
    name: string;
    displayOrder: number;
    active: boolean;
  } & Store_Key)[];
}

export interface Menu_Key {
  id: UUIDString;
  __typename?: 'Menu_Key';
}

export interface ReactivateAccountData {
  account_update?: Account_Key | null;
}

export interface ReactivateAccountVariables {
  id: UUIDString;
}

export interface ReactivateMenuData {
  menu_update?: Menu_Key | null;
}

export interface ReactivateMenuVariables {
  id: UUIDString;
}

export interface ReactivateStoreData {
  store_update?: Store_Key | null;
}

export interface ReactivateStoreVariables {
  id: UUIDString;
}

export interface RecordVisitData {
  visitRecord_insert: VisitRecord_Key;
  reservation_update?: Reservation_Key | null;
}

export interface RecordVisitVariables {
  reservationId: UUIDString;
  visitedAt: TimestampString;
  actualPeople: number;
}

export interface ReservationChangeRequest_Key {
  id: UUIDString;
  __typename?: 'ReservationChangeRequest_Key';
}

export interface ReservationDetail_Key {
  id: UUIDString;
  __typename?: 'ReservationDetail_Key';
}

export interface Reservation_Key {
  id: UUIDString;
  __typename?: 'Reservation_Key';
}

export interface StoreAssignment_Key {
  id: UUIDString;
  __typename?: 'StoreAssignment_Key';
}

export interface Store_Key {
  id: UUIDString;
  __typename?: 'Store_Key';
}

export interface UpdateAccountData {
  account_update?: Account_Key | null;
}

export interface UpdateAccountVariables {
  id: UUIDString;
  name: string;
  phone?: string | null;
  email: string;
  address?: string | null;
  accountType?: string | null;
  companyBranchName?: string | null;
  contactPersonName?: string | null;
}

export interface UpdateApprovalEmailDeliveryData {
  approvalEmailDelivery_update?: ApprovalEmailDelivery_Key | null;
}

export interface UpdateApprovalEmailDeliveryVariables {
  id: UUIDString;
  sentAt?: TimestampString | null;
  lastAttemptAt: TimestampString;
  retryCount: number;
  lastError?: string | null;
}

export interface UpdateConfirmationContactData {
  reservation_update?: Reservation_Key | null;
}

export interface UpdateConfirmationContactVariables {
  id: UUIDString;
  confirmationContactedAt?: TimestampString | null;
}

export interface UpdateEmailDeliveryData {
  emailDelivery_update?: EmailDelivery_Key | null;
}

export interface UpdateEmailDeliveryVariables {
  id: UUIDString;
  status: string;
  sentAt?: TimestampString | null;
  lastError?: string | null;
}

export interface UpdateEmailSettingsData {
  emailSenderSetting_update?: EmailSenderSetting_Key | null;
}

export interface UpdateEmailSettingsVariables {
  id: UUIDString;
  senderName: string;
  fromEmail: string;
  replyToEnabled: boolean;
  replyToEmail?: string | null;
}

export interface UpdateEmailTemplateData {
  emailTemplate_update?: EmailTemplate_Key | null;
}

export interface UpdateEmailTemplateVariables {
  id: UUIDString;
  name: string;
  subject: string;
  body: string;
  isActive: boolean;
}

export interface UpdateMenuData {
  menu_update?: Menu_Key | null;
}

export interface UpdateMenuVariables {
  id: UUIDString;
  name: string;
  category?: string;
  description?: string | null;
  standardPrice: number;
  durationMinutes: number;
  displayOrder?: number | null;
  active: boolean;
}

export interface UpdateReceiptEmailDeliveryData {
  reservation_update?: Reservation_Key | null;
}

export interface UpdateReceiptEmailDeliveryVariables {
  id: UUIDString;
  sentAt?: TimestampString | null;
  lastAttemptAt: TimestampString;
  retryCount: number;
  lastError?: string | null;
}

export interface UpdateReservationChangeRequestStatusData {
  reservationChangeRequest_update?: ReservationChangeRequest_Key | null;
}

export interface UpdateReservationChangeRequestStatusVariables {
  id: UUIDString;
  status: ReservationChangeRequestStatus;
  reviewedAt?: TimestampString | null;
}

export interface UpdateReservationData {
  reservation_update?: Reservation_Key | null;
}

export interface UpdateReservationStatusData {
  reservation_update?: Reservation_Key | null;
}

export interface UpdateReservationStatusVariables {
  id: UUIDString;
  status: ReservationStatus;
  requestType?: string | null;
}

export interface UpdateReservationVariables {
  id: UUIDString;
  reserverName?: string | null;
  reserverEmail?: string | null;
  reserverPhone?: string | null;
  reserverAddress?: string | null;
  usageDate: DateString;
  usageTime: string;
  usageEndTime?: string | null;
  expectedPeople: number;
  bookingType?: string | null;
  bookingContactName?: string | null;
  dayContactName?: string | null;
  dayContactPhone?: string | null;
  groupName?: string | null;
  groupNameKana?: string | null;
  groupType?: string | null;
  groupTypeOther?: string | null;
  tcCount?: number | null;
  dgCount?: number | null;
  paymentCondition?: string | null;
  remarks?: string | null;
}

export interface UpdateStoreData {
  store_update?: Store_Key | null;
}

export interface UpdateStoreVariables {
  id: UUIDString;
  name: string;
  displayOrder?: number | null;
  active: boolean;
}

export interface VerifyAccountContactEmailData {
  accountContactEmail_update?: AccountContactEmail_Key | null;
}

export interface VerifyAccountContactEmailVariables {
  id: UUIDString;
  verifiedAt: TimestampString;
}

export interface VisitDetail_Key {
  id: UUIDString;
  __typename?: 'VisitDetail_Key';
}

export interface VisitRecord_Key {
  id: UUIDString;
  __typename?: 'VisitRecord_Key';
}

/** Generated Node Admin SDK operation action function for the 'CreateAccount' Mutation. Allow users to execute without passing in DataConnect. */
export function createAccount(dc: DataConnect, vars: CreateAccountVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateAccountData>>;
/** Generated Node Admin SDK operation action function for the 'CreateAccount' Mutation. Allow users to pass in custom DataConnect instances. */
export function createAccount(vars: CreateAccountVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateAccountData>>;

/** Generated Node Admin SDK operation action function for the 'UpdateAccount' Mutation. Allow users to execute without passing in DataConnect. */
export function updateAccount(dc: DataConnect, vars: UpdateAccountVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<UpdateAccountData>>;
/** Generated Node Admin SDK operation action function for the 'UpdateAccount' Mutation. Allow users to pass in custom DataConnect instances. */
export function updateAccount(vars: UpdateAccountVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<UpdateAccountData>>;

/** Generated Node Admin SDK operation action function for the 'CreateAccountContactEmail' Mutation. Allow users to execute without passing in DataConnect. */
export function createAccountContactEmail(dc: DataConnect, vars: CreateAccountContactEmailVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateAccountContactEmailData>>;
/** Generated Node Admin SDK operation action function for the 'CreateAccountContactEmail' Mutation. Allow users to pass in custom DataConnect instances. */
export function createAccountContactEmail(vars: CreateAccountContactEmailVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateAccountContactEmailData>>;

/** Generated Node Admin SDK operation action function for the 'VerifyAccountContactEmail' Mutation. Allow users to execute without passing in DataConnect. */
export function verifyAccountContactEmail(dc: DataConnect, vars: VerifyAccountContactEmailVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<VerifyAccountContactEmailData>>;
/** Generated Node Admin SDK operation action function for the 'VerifyAccountContactEmail' Mutation. Allow users to pass in custom DataConnect instances. */
export function verifyAccountContactEmail(vars: VerifyAccountContactEmailVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<VerifyAccountContactEmailData>>;

/** Generated Node Admin SDK operation action function for the 'DeleteAccountContactEmail' Mutation. Allow users to execute without passing in DataConnect. */
export function deleteAccountContactEmail(dc: DataConnect, vars: DeleteAccountContactEmailVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DeleteAccountContactEmailData>>;
/** Generated Node Admin SDK operation action function for the 'DeleteAccountContactEmail' Mutation. Allow users to pass in custom DataConnect instances. */
export function deleteAccountContactEmail(vars: DeleteAccountContactEmailVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DeleteAccountContactEmailData>>;

/** Generated Node Admin SDK operation action function for the 'DeactivateAccount' Mutation. Allow users to execute without passing in DataConnect. */
export function deactivateAccount(dc: DataConnect, vars: DeactivateAccountVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DeactivateAccountData>>;
/** Generated Node Admin SDK operation action function for the 'DeactivateAccount' Mutation. Allow users to pass in custom DataConnect instances. */
export function deactivateAccount(vars: DeactivateAccountVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DeactivateAccountData>>;

/** Generated Node Admin SDK operation action function for the 'ReactivateAccount' Mutation. Allow users to execute without passing in DataConnect. */
export function reactivateAccount(dc: DataConnect, vars: ReactivateAccountVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ReactivateAccountData>>;
/** Generated Node Admin SDK operation action function for the 'ReactivateAccount' Mutation. Allow users to pass in custom DataConnect instances. */
export function reactivateAccount(vars: ReactivateAccountVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ReactivateAccountData>>;

/** Generated Node Admin SDK operation action function for the 'CreateReservation' Mutation. Allow users to execute without passing in DataConnect. */
export function createReservation(dc: DataConnect, vars: CreateReservationVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateReservationData>>;
/** Generated Node Admin SDK operation action function for the 'CreateReservation' Mutation. Allow users to pass in custom DataConnect instances. */
export function createReservation(vars: CreateReservationVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateReservationData>>;

/** Generated Node Admin SDK operation action function for the 'UpdateReservation' Mutation. Allow users to execute without passing in DataConnect. */
export function updateReservation(dc: DataConnect, vars: UpdateReservationVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<UpdateReservationData>>;
/** Generated Node Admin SDK operation action function for the 'UpdateReservation' Mutation. Allow users to pass in custom DataConnect instances. */
export function updateReservation(vars: UpdateReservationVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<UpdateReservationData>>;

/** Generated Node Admin SDK operation action function for the 'AddReservationDetail' Mutation. Allow users to execute without passing in DataConnect. */
export function addReservationDetail(dc: DataConnect, vars: AddReservationDetailVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<AddReservationDetailData>>;
/** Generated Node Admin SDK operation action function for the 'AddReservationDetail' Mutation. Allow users to pass in custom DataConnect instances. */
export function addReservationDetail(vars: AddReservationDetailVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<AddReservationDetailData>>;

/** Generated Node Admin SDK operation action function for the 'DeleteReservationDetail' Mutation. Allow users to execute without passing in DataConnect. */
export function deleteReservationDetail(dc: DataConnect, vars: DeleteReservationDetailVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DeleteReservationDetailData>>;
/** Generated Node Admin SDK operation action function for the 'DeleteReservationDetail' Mutation. Allow users to pass in custom DataConnect instances. */
export function deleteReservationDetail(vars: DeleteReservationDetailVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DeleteReservationDetailData>>;

/** Generated Node Admin SDK operation action function for the 'UpdateReservationStatus' Mutation. Allow users to execute without passing in DataConnect. */
export function updateReservationStatus(dc: DataConnect, vars: UpdateReservationStatusVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<UpdateReservationStatusData>>;
/** Generated Node Admin SDK operation action function for the 'UpdateReservationStatus' Mutation. Allow users to pass in custom DataConnect instances. */
export function updateReservationStatus(vars: UpdateReservationStatusVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<UpdateReservationStatusData>>;

/** Generated Node Admin SDK operation action function for the 'UpdateConfirmationContact' Mutation. Allow users to execute without passing in DataConnect. */
export function updateConfirmationContact(dc: DataConnect, vars: UpdateConfirmationContactVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<UpdateConfirmationContactData>>;
/** Generated Node Admin SDK operation action function for the 'UpdateConfirmationContact' Mutation. Allow users to pass in custom DataConnect instances. */
export function updateConfirmationContact(vars: UpdateConfirmationContactVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<UpdateConfirmationContactData>>;

/** Generated Node Admin SDK operation action function for the 'ClearConfirmationContact' Mutation. Allow users to execute without passing in DataConnect. */
export function clearConfirmationContact(dc: DataConnect, vars: ClearConfirmationContactVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ClearConfirmationContactData>>;
/** Generated Node Admin SDK operation action function for the 'ClearConfirmationContact' Mutation. Allow users to pass in custom DataConnect instances. */
export function clearConfirmationContact(vars: ClearConfirmationContactVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ClearConfirmationContactData>>;

/** Generated Node Admin SDK operation action function for the 'UpdateReceiptEmailDelivery' Mutation. Allow users to execute without passing in DataConnect. */
export function updateReceiptEmailDelivery(dc: DataConnect, vars: UpdateReceiptEmailDeliveryVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<UpdateReceiptEmailDeliveryData>>;
/** Generated Node Admin SDK operation action function for the 'UpdateReceiptEmailDelivery' Mutation. Allow users to pass in custom DataConnect instances. */
export function updateReceiptEmailDelivery(vars: UpdateReceiptEmailDeliveryVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<UpdateReceiptEmailDeliveryData>>;

/** Generated Node Admin SDK operation action function for the 'CreateApprovalEmailDelivery' Mutation. Allow users to execute without passing in DataConnect. */
export function createApprovalEmailDelivery(dc: DataConnect, vars: CreateApprovalEmailDeliveryVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateApprovalEmailDeliveryData>>;
/** Generated Node Admin SDK operation action function for the 'CreateApprovalEmailDelivery' Mutation. Allow users to pass in custom DataConnect instances. */
export function createApprovalEmailDelivery(vars: CreateApprovalEmailDeliveryVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateApprovalEmailDeliveryData>>;

/** Generated Node Admin SDK operation action function for the 'UpdateApprovalEmailDelivery' Mutation. Allow users to execute without passing in DataConnect. */
export function updateApprovalEmailDelivery(dc: DataConnect, vars: UpdateApprovalEmailDeliveryVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<UpdateApprovalEmailDeliveryData>>;
/** Generated Node Admin SDK operation action function for the 'UpdateApprovalEmailDelivery' Mutation. Allow users to pass in custom DataConnect instances. */
export function updateApprovalEmailDelivery(vars: UpdateApprovalEmailDeliveryVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<UpdateApprovalEmailDeliveryData>>;

/** Generated Node Admin SDK operation action function for the 'CreateEmailTemplate' Mutation. Allow users to execute without passing in DataConnect. */
export function createEmailTemplate(dc: DataConnect, vars: CreateEmailTemplateVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateEmailTemplateData>>;
/** Generated Node Admin SDK operation action function for the 'CreateEmailTemplate' Mutation. Allow users to pass in custom DataConnect instances. */
export function createEmailTemplate(vars: CreateEmailTemplateVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateEmailTemplateData>>;

/** Generated Node Admin SDK operation action function for the 'UpdateEmailTemplate' Mutation. Allow users to execute without passing in DataConnect. */
export function updateEmailTemplate(dc: DataConnect, vars: UpdateEmailTemplateVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<UpdateEmailTemplateData>>;
/** Generated Node Admin SDK operation action function for the 'UpdateEmailTemplate' Mutation. Allow users to pass in custom DataConnect instances. */
export function updateEmailTemplate(vars: UpdateEmailTemplateVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<UpdateEmailTemplateData>>;

/** Generated Node Admin SDK operation action function for the 'CreateEmailDelivery' Mutation. Allow users to execute without passing in DataConnect. */
export function createEmailDelivery(dc: DataConnect, vars: CreateEmailDeliveryVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateEmailDeliveryData>>;
/** Generated Node Admin SDK operation action function for the 'CreateEmailDelivery' Mutation. Allow users to pass in custom DataConnect instances. */
export function createEmailDelivery(vars: CreateEmailDeliveryVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateEmailDeliveryData>>;

/** Generated Node Admin SDK operation action function for the 'UpdateEmailDelivery' Mutation. Allow users to execute without passing in DataConnect. */
export function updateEmailDelivery(dc: DataConnect, vars: UpdateEmailDeliveryVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<UpdateEmailDeliveryData>>;
/** Generated Node Admin SDK operation action function for the 'UpdateEmailDelivery' Mutation. Allow users to pass in custom DataConnect instances. */
export function updateEmailDelivery(vars: UpdateEmailDeliveryVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<UpdateEmailDeliveryData>>;

/** Generated Node Admin SDK operation action function for the 'CreateEmailSettings' Mutation. Allow users to execute without passing in DataConnect. */
export function createEmailSettings(dc: DataConnect, vars: CreateEmailSettingsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateEmailSettingsData>>;
/** Generated Node Admin SDK operation action function for the 'CreateEmailSettings' Mutation. Allow users to pass in custom DataConnect instances. */
export function createEmailSettings(vars: CreateEmailSettingsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateEmailSettingsData>>;

/** Generated Node Admin SDK operation action function for the 'UpdateEmailSettings' Mutation. Allow users to execute without passing in DataConnect. */
export function updateEmailSettings(dc: DataConnect, vars: UpdateEmailSettingsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<UpdateEmailSettingsData>>;
/** Generated Node Admin SDK operation action function for the 'UpdateEmailSettings' Mutation. Allow users to pass in custom DataConnect instances. */
export function updateEmailSettings(vars: UpdateEmailSettingsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<UpdateEmailSettingsData>>;

/** Generated Node Admin SDK operation action function for the 'AssignStore' Mutation. Allow users to execute without passing in DataConnect. */
export function assignStore(dc: DataConnect, vars: AssignStoreVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<AssignStoreData>>;
/** Generated Node Admin SDK operation action function for the 'AssignStore' Mutation. Allow users to pass in custom DataConnect instances. */
export function assignStore(vars: AssignStoreVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<AssignStoreData>>;

/** Generated Node Admin SDK operation action function for the 'DeleteStoreAssignment' Mutation. Allow users to execute without passing in DataConnect. */
export function deleteStoreAssignment(dc: DataConnect, vars: DeleteStoreAssignmentVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DeleteStoreAssignmentData>>;
/** Generated Node Admin SDK operation action function for the 'DeleteStoreAssignment' Mutation. Allow users to pass in custom DataConnect instances. */
export function deleteStoreAssignment(vars: DeleteStoreAssignmentVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DeleteStoreAssignmentData>>;

/** Generated Node Admin SDK operation action function for the 'CreateReservationChangeRequest' Mutation. Allow users to execute without passing in DataConnect. */
export function createReservationChangeRequest(dc: DataConnect, vars: CreateReservationChangeRequestVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateReservationChangeRequestData>>;
/** Generated Node Admin SDK operation action function for the 'CreateReservationChangeRequest' Mutation. Allow users to pass in custom DataConnect instances. */
export function createReservationChangeRequest(vars: CreateReservationChangeRequestVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateReservationChangeRequestData>>;

/** Generated Node Admin SDK operation action function for the 'UpdateReservationChangeRequestStatus' Mutation. Allow users to execute without passing in DataConnect. */
export function updateReservationChangeRequestStatus(dc: DataConnect, vars: UpdateReservationChangeRequestStatusVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<UpdateReservationChangeRequestStatusData>>;
/** Generated Node Admin SDK operation action function for the 'UpdateReservationChangeRequestStatus' Mutation. Allow users to pass in custom DataConnect instances. */
export function updateReservationChangeRequestStatus(vars: UpdateReservationChangeRequestStatusVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<UpdateReservationChangeRequestStatusData>>;

/** Generated Node Admin SDK operation action function for the 'CreateStore' Mutation. Allow users to execute without passing in DataConnect. */
export function createStore(dc: DataConnect, vars: CreateStoreVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateStoreData>>;
/** Generated Node Admin SDK operation action function for the 'CreateStore' Mutation. Allow users to pass in custom DataConnect instances. */
export function createStore(vars: CreateStoreVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateStoreData>>;

/** Generated Node Admin SDK operation action function for the 'UpdateStore' Mutation. Allow users to execute without passing in DataConnect. */
export function updateStore(dc: DataConnect, vars: UpdateStoreVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<UpdateStoreData>>;
/** Generated Node Admin SDK operation action function for the 'UpdateStore' Mutation. Allow users to pass in custom DataConnect instances. */
export function updateStore(vars: UpdateStoreVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<UpdateStoreData>>;

/** Generated Node Admin SDK operation action function for the 'DeactivateStore' Mutation. Allow users to execute without passing in DataConnect. */
export function deactivateStore(dc: DataConnect, vars: DeactivateStoreVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DeactivateStoreData>>;
/** Generated Node Admin SDK operation action function for the 'DeactivateStore' Mutation. Allow users to pass in custom DataConnect instances. */
export function deactivateStore(vars: DeactivateStoreVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DeactivateStoreData>>;

/** Generated Node Admin SDK operation action function for the 'ReactivateStore' Mutation. Allow users to execute without passing in DataConnect. */
export function reactivateStore(dc: DataConnect, vars: ReactivateStoreVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ReactivateStoreData>>;
/** Generated Node Admin SDK operation action function for the 'ReactivateStore' Mutation. Allow users to pass in custom DataConnect instances. */
export function reactivateStore(vars: ReactivateStoreVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ReactivateStoreData>>;

/** Generated Node Admin SDK operation action function for the 'CreateMenu' Mutation. Allow users to execute without passing in DataConnect. */
export function createMenu(dc: DataConnect, vars: CreateMenuVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateMenuData>>;
/** Generated Node Admin SDK operation action function for the 'CreateMenu' Mutation. Allow users to pass in custom DataConnect instances. */
export function createMenu(vars: CreateMenuVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<CreateMenuData>>;

/** Generated Node Admin SDK operation action function for the 'UpdateMenu' Mutation. Allow users to execute without passing in DataConnect. */
export function updateMenu(dc: DataConnect, vars: UpdateMenuVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<UpdateMenuData>>;
/** Generated Node Admin SDK operation action function for the 'UpdateMenu' Mutation. Allow users to pass in custom DataConnect instances. */
export function updateMenu(vars: UpdateMenuVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<UpdateMenuData>>;

/** Generated Node Admin SDK operation action function for the 'DeactivateMenu' Mutation. Allow users to execute without passing in DataConnect. */
export function deactivateMenu(dc: DataConnect, vars: DeactivateMenuVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DeactivateMenuData>>;
/** Generated Node Admin SDK operation action function for the 'DeactivateMenu' Mutation. Allow users to pass in custom DataConnect instances. */
export function deactivateMenu(vars: DeactivateMenuVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<DeactivateMenuData>>;

/** Generated Node Admin SDK operation action function for the 'ReactivateMenu' Mutation. Allow users to execute without passing in DataConnect. */
export function reactivateMenu(dc: DataConnect, vars: ReactivateMenuVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ReactivateMenuData>>;
/** Generated Node Admin SDK operation action function for the 'ReactivateMenu' Mutation. Allow users to pass in custom DataConnect instances. */
export function reactivateMenu(vars: ReactivateMenuVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ReactivateMenuData>>;

/** Generated Node Admin SDK operation action function for the 'RecordVisit' Mutation. Allow users to execute without passing in DataConnect. */
export function recordVisit(dc: DataConnect, vars: RecordVisitVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<RecordVisitData>>;
/** Generated Node Admin SDK operation action function for the 'RecordVisit' Mutation. Allow users to pass in custom DataConnect instances. */
export function recordVisit(vars: RecordVisitVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<RecordVisitData>>;

/** Generated Node Admin SDK operation action function for the 'ListReservations' Query. Allow users to execute without passing in DataConnect. */
export function listReservations(dc: DataConnect, options?: OperationOptions): Promise<ExecuteOperationResponse<ListReservationsData>>;
/** Generated Node Admin SDK operation action function for the 'ListReservations' Query. Allow users to pass in custom DataConnect instances. */
export function listReservations(options?: OperationOptions): Promise<ExecuteOperationResponse<ListReservationsData>>;

/** Generated Node Admin SDK operation action function for the 'GetReservation' Query. Allow users to execute without passing in DataConnect. */
export function getReservation(dc: DataConnect, vars: GetReservationVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<GetReservationData>>;
/** Generated Node Admin SDK operation action function for the 'GetReservation' Query. Allow users to pass in custom DataConnect instances. */
export function getReservation(vars: GetReservationVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<GetReservationData>>;

/** Generated Node Admin SDK operation action function for the 'GetReservationByCode' Query. Allow users to execute without passing in DataConnect. */
export function getReservationByCode(dc: DataConnect, vars: GetReservationByCodeVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<GetReservationByCodeData>>;
/** Generated Node Admin SDK operation action function for the 'GetReservationByCode' Query. Allow users to pass in custom DataConnect instances. */
export function getReservationByCode(vars: GetReservationByCodeVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<GetReservationByCodeData>>;

/** Generated Node Admin SDK operation action function for the 'ListReservationChangeRequests' Query. Allow users to execute without passing in DataConnect. */
export function listReservationChangeRequests(dc: DataConnect, options?: OperationOptions): Promise<ExecuteOperationResponse<ListReservationChangeRequestsData>>;
/** Generated Node Admin SDK operation action function for the 'ListReservationChangeRequests' Query. Allow users to pass in custom DataConnect instances. */
export function listReservationChangeRequests(options?: OperationOptions): Promise<ExecuteOperationResponse<ListReservationChangeRequestsData>>;

/** Generated Node Admin SDK operation action function for the 'ListApprovalEmailDeliveries' Query. Allow users to execute without passing in DataConnect. */
export function listApprovalEmailDeliveries(dc: DataConnect, options?: OperationOptions): Promise<ExecuteOperationResponse<ListApprovalEmailDeliveriesData>>;
/** Generated Node Admin SDK operation action function for the 'ListApprovalEmailDeliveries' Query. Allow users to pass in custom DataConnect instances. */
export function listApprovalEmailDeliveries(options?: OperationOptions): Promise<ExecuteOperationResponse<ListApprovalEmailDeliveriesData>>;

/** Generated Node Admin SDK operation action function for the 'ListEmailTemplates' Query. Allow users to execute without passing in DataConnect. */
export function listEmailTemplates(dc: DataConnect, options?: OperationOptions): Promise<ExecuteOperationResponse<ListEmailTemplatesData>>;
/** Generated Node Admin SDK operation action function for the 'ListEmailTemplates' Query. Allow users to pass in custom DataConnect instances. */
export function listEmailTemplates(options?: OperationOptions): Promise<ExecuteOperationResponse<ListEmailTemplatesData>>;

/** Generated Node Admin SDK operation action function for the 'GetEmailTemplateByKey' Query. Allow users to execute without passing in DataConnect. */
export function getEmailTemplateByKey(dc: DataConnect, vars: GetEmailTemplateByKeyVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<GetEmailTemplateByKeyData>>;
/** Generated Node Admin SDK operation action function for the 'GetEmailTemplateByKey' Query. Allow users to pass in custom DataConnect instances. */
export function getEmailTemplateByKey(vars: GetEmailTemplateByKeyVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<GetEmailTemplateByKeyData>>;

/** Generated Node Admin SDK operation action function for the 'GetEmailDeliveryByKey' Query. Allow users to execute without passing in DataConnect. */
export function getEmailDeliveryByKey(dc: DataConnect, vars: GetEmailDeliveryByKeyVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<GetEmailDeliveryByKeyData>>;
/** Generated Node Admin SDK operation action function for the 'GetEmailDeliveryByKey' Query. Allow users to pass in custom DataConnect instances. */
export function getEmailDeliveryByKey(vars: GetEmailDeliveryByKeyVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<GetEmailDeliveryByKeyData>>;

/** Generated Node Admin SDK operation action function for the 'GetEmailSettings' Query. Allow users to execute without passing in DataConnect. */
export function getEmailSettings(dc: DataConnect, options?: OperationOptions): Promise<ExecuteOperationResponse<GetEmailSettingsData>>;
/** Generated Node Admin SDK operation action function for the 'GetEmailSettings' Query. Allow users to pass in custom DataConnect instances. */
export function getEmailSettings(options?: OperationOptions): Promise<ExecuteOperationResponse<GetEmailSettingsData>>;

/** Generated Node Admin SDK operation action function for the 'ListAccounts' Query. Allow users to execute without passing in DataConnect. */
export function listAccounts(dc: DataConnect, options?: OperationOptions): Promise<ExecuteOperationResponse<ListAccountsData>>;
/** Generated Node Admin SDK operation action function for the 'ListAccounts' Query. Allow users to pass in custom DataConnect instances. */
export function listAccounts(options?: OperationOptions): Promise<ExecuteOperationResponse<ListAccountsData>>;

/** Generated Node Admin SDK operation action function for the 'ListInactiveAccounts' Query. Allow users to execute without passing in DataConnect. */
export function listInactiveAccounts(dc: DataConnect, options?: OperationOptions): Promise<ExecuteOperationResponse<ListInactiveAccountsData>>;
/** Generated Node Admin SDK operation action function for the 'ListInactiveAccounts' Query. Allow users to pass in custom DataConnect instances. */
export function listInactiveAccounts(options?: OperationOptions): Promise<ExecuteOperationResponse<ListInactiveAccountsData>>;

/** Generated Node Admin SDK operation action function for the 'GetAccountById' Query. Allow users to execute without passing in DataConnect. */
export function getAccountById(dc: DataConnect, vars: GetAccountByIdVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<GetAccountByIdData>>;
/** Generated Node Admin SDK operation action function for the 'GetAccountById' Query. Allow users to pass in custom DataConnect instances. */
export function getAccountById(vars: GetAccountByIdVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<GetAccountByIdData>>;

/** Generated Node Admin SDK operation action function for the 'GetAccountByFirebaseUid' Query. Allow users to execute without passing in DataConnect. */
export function getAccountByFirebaseUid(dc: DataConnect, vars: GetAccountByFirebaseUidVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<GetAccountByFirebaseUidData>>;
/** Generated Node Admin SDK operation action function for the 'GetAccountByFirebaseUid' Query. Allow users to pass in custom DataConnect instances. */
export function getAccountByFirebaseUid(vars: GetAccountByFirebaseUidVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<GetAccountByFirebaseUidData>>;

/** Generated Node Admin SDK operation action function for the 'ListAccountContactEmails' Query. Allow users to execute without passing in DataConnect. */
export function listAccountContactEmails(dc: DataConnect, vars: ListAccountContactEmailsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ListAccountContactEmailsData>>;
/** Generated Node Admin SDK operation action function for the 'ListAccountContactEmails' Query. Allow users to pass in custom DataConnect instances. */
export function listAccountContactEmails(vars: ListAccountContactEmailsVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<ListAccountContactEmailsData>>;

/** Generated Node Admin SDK operation action function for the 'GetAccountContactEmailByToken' Query. Allow users to execute without passing in DataConnect. */
export function getAccountContactEmailByToken(dc: DataConnect, vars: GetAccountContactEmailByTokenVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<GetAccountContactEmailByTokenData>>;
/** Generated Node Admin SDK operation action function for the 'GetAccountContactEmailByToken' Query. Allow users to pass in custom DataConnect instances. */
export function getAccountContactEmailByToken(vars: GetAccountContactEmailByTokenVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<GetAccountContactEmailByTokenData>>;

/** Generated Node Admin SDK operation action function for the 'ListStores' Query. Allow users to execute without passing in DataConnect. */
export function listStores(dc: DataConnect, options?: OperationOptions): Promise<ExecuteOperationResponse<ListStoresData>>;
/** Generated Node Admin SDK operation action function for the 'ListStores' Query. Allow users to pass in custom DataConnect instances. */
export function listStores(options?: OperationOptions): Promise<ExecuteOperationResponse<ListStoresData>>;

/** Generated Node Admin SDK operation action function for the 'ListInactiveStores' Query. Allow users to execute without passing in DataConnect. */
export function listInactiveStores(dc: DataConnect, options?: OperationOptions): Promise<ExecuteOperationResponse<ListInactiveStoresData>>;
/** Generated Node Admin SDK operation action function for the 'ListInactiveStores' Query. Allow users to pass in custom DataConnect instances. */
export function listInactiveStores(options?: OperationOptions): Promise<ExecuteOperationResponse<ListInactiveStoresData>>;

/** Generated Node Admin SDK operation action function for the 'GetStoreByName' Query. Allow users to execute without passing in DataConnect. */
export function getStoreByName(dc: DataConnect, vars: GetStoreByNameVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<GetStoreByNameData>>;
/** Generated Node Admin SDK operation action function for the 'GetStoreByName' Query. Allow users to pass in custom DataConnect instances. */
export function getStoreByName(vars: GetStoreByNameVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<GetStoreByNameData>>;

/** Generated Node Admin SDK operation action function for the 'GetStoreById' Query. Allow users to execute without passing in DataConnect. */
export function getStoreById(dc: DataConnect, vars: GetStoreByIdVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<GetStoreByIdData>>;
/** Generated Node Admin SDK operation action function for the 'GetStoreById' Query. Allow users to pass in custom DataConnect instances. */
export function getStoreById(vars: GetStoreByIdVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<GetStoreByIdData>>;

/** Generated Node Admin SDK operation action function for the 'ListMenus' Query. Allow users to execute without passing in DataConnect. */
export function listMenus(dc: DataConnect, options?: OperationOptions): Promise<ExecuteOperationResponse<ListMenusData>>;
/** Generated Node Admin SDK operation action function for the 'ListMenus' Query. Allow users to pass in custom DataConnect instances. */
export function listMenus(options?: OperationOptions): Promise<ExecuteOperationResponse<ListMenusData>>;

/** Generated Node Admin SDK operation action function for the 'ListInactiveMenus' Query. Allow users to execute without passing in DataConnect. */
export function listInactiveMenus(dc: DataConnect, options?: OperationOptions): Promise<ExecuteOperationResponse<ListInactiveMenusData>>;
/** Generated Node Admin SDK operation action function for the 'ListInactiveMenus' Query. Allow users to pass in custom DataConnect instances. */
export function listInactiveMenus(options?: OperationOptions): Promise<ExecuteOperationResponse<ListInactiveMenusData>>;

/** Generated Node Admin SDK operation action function for the 'GetMenuByName' Query. Allow users to execute without passing in DataConnect. */
export function getMenuByName(dc: DataConnect, vars: GetMenuByNameVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<GetMenuByNameData>>;
/** Generated Node Admin SDK operation action function for the 'GetMenuByName' Query. Allow users to pass in custom DataConnect instances. */
export function getMenuByName(vars: GetMenuByNameVariables, options?: OperationOptions): Promise<ExecuteOperationResponse<GetMenuByNameData>>;

/** Generated Node Admin SDK operation action function for the 'ListBillingRecords' Query. Allow users to execute without passing in DataConnect. */
export function listBillingRecords(dc: DataConnect, options?: OperationOptions): Promise<ExecuteOperationResponse<ListBillingRecordsData>>;
/** Generated Node Admin SDK operation action function for the 'ListBillingRecords' Query. Allow users to pass in custom DataConnect instances. */
export function listBillingRecords(options?: OperationOptions): Promise<ExecuteOperationResponse<ListBillingRecordsData>>;


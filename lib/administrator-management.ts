export type Administrator = {
  uid: string;
  email: string | null;
  displayName: string | null;
  admin: boolean;
  disabled: boolean;
  emailVerified: boolean;
  passwordEnabled: boolean;
  allowListed: boolean;
  self: boolean;
};
export type AdministratorPage = { supported: boolean; users: Administrator[]; nextPageToken?: string; actorUid: string };
export type AdministratorChange = { uid: string; email: string; action: "grant" | "revoke"; confirmed: true };

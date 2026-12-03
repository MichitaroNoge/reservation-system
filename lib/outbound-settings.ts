import { z } from "zod";
export const outboundSettingsSchema = z.object({
  revision: z.number().int().nonnegative(),
  notificationEmailsEnabled: z.boolean(),
  googleCalendarSyncEnabled: z.boolean(),
}).strict();
export type OutboundSettings = z.infer<typeof outboundSettingsSchema>;
export const defaultOutboundSettings = (): OutboundSettings => ({ revision: 0, notificationEmailsEnabled: false, googleCalendarSyncEnabled: false });

import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { apiErrorResponse } from "@/lib/api-validation";
import { repositoryProvider } from "@/lib/db/environment";
import { readOutboundSettings, saveOutboundSettings } from "@/lib/db/outbound-settings-store";
import { outboundSettingsSchema } from "@/lib/outbound-settings";
import { readBody, sameOrigin } from "@/lib/inquiries/http";
export const runtime = "nodejs";
const input = outboundSettingsSchema.extend({ confirmed: z.literal(true) });
const json = (data: unknown) => Response.json(data, { headers: { "Cache-Control": "private, no-store" } });
export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    if (repositoryProvider() !== "drizzle") return json({ supported: false });
    return json({ supported: true, settings: await readOutboundSettings() });
  } catch (error) { return apiErrorResponse(error); }
}
export async function PUT(request: Request) {
  try {
    const admin = await requireAdmin(request);
    sameOrigin(request);
    if (repositoryProvider() !== "drizzle") throw Object.assign(new Error("この設定はPostgreSQL / Drizzle構成で利用できます。"), { statusCode: 409 });
    const { confirmed, ...settings } = input.parse(await readBody(request));
    void confirmed;
    const saved = await saveOutboundSettings(settings);
    console.info(JSON.stringify({ event: "outbound_settings_updated", actor: admin.uid, notificationEmailsEnabled: saved.notificationEmailsEnabled, googleCalendarSyncEnabled: saved.googleCalendarSyncEnabled }));
    return json({ supported: true, settings: saved });
  } catch (error) { return apiErrorResponse(error); }
}

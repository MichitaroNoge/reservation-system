import "server-only";
import { eq, sql } from "drizzle-orm";
import { getDatabase } from "./client";
import { outboundSettings } from "./schema";
import type { ReservationDatabase } from "../repositories/drizzle-reservation-repository";
import { defaultOutboundSettings, type OutboundSettings } from "../outbound-settings";
export async function readOutboundSettings(database?: ReservationDatabase): Promise<OutboundSettings> {
  const db = database ?? await getDatabase();
  const [row] = await db.select({ revision: outboundSettings.revision, notificationEmailsEnabled: outboundSettings.notificationEmailsEnabled, googleCalendarSyncEnabled: outboundSettings.googleCalendarSyncEnabled }).from(outboundSettings).where(eq(outboundSettings.settingKey, "default"));
  return row ?? defaultOutboundSettings();
}
export async function saveOutboundSettings(input: OutboundSettings, database?: ReservationDatabase): Promise<OutboundSettings> {
  const db = database ?? await getDatabase();
  return db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('outbound-settings',0))`);
    const current = await readOutboundSettings(tx as unknown as ReservationDatabase);
    if (current.revision !== input.revision) throw Object.assign(new Error("他の画面で設定が更新されました。再読み込みしてから変更してください。"), { statusCode: 409 });
    const next = { ...input, revision: current.revision + 1 };
    await tx.insert(outboundSettings).values({ settingKey: "default", ...next }).onConflictDoUpdate({ target: outboundSettings.settingKey, set: next });
    return next;
  });
}

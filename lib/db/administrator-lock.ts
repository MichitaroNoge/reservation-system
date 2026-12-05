import "server-only";
import { eq, sql } from "drizzle-orm";
import { getDatabase } from "./client";
import { accountDeletion } from "./schema";
import { adminManagementError } from "../services/administrator-service";
import type { ReservationDatabase } from "../repositories/drizzle-reservation-repository";

export async function withAdministratorLock<T>(uid: string, granting: boolean, work: (db: ReservationDatabase) => Promise<T>, database?: ReservationDatabase) {
  const db = database ?? await getDatabase();
  return db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('administrator-access', 0))`);
    // Same key as account deletion and Google custom-claim updates.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`account:${uid}`}, 0))`);
    if (granting && (await tx.select().from(accountDeletion).where(eq(accountDeletion.firebaseUid, uid))).length) throw adminManagementError("削除中・削除済みのアカウントには権限を追加できません。");
    return work(tx as unknown as ReservationDatabase);
  });
}

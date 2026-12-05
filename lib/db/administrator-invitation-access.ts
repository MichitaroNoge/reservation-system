import "server-only";
import { eq } from "drizzle-orm";
import type { UserRecord } from "firebase-admin/auth";
import type { ReservationDatabase } from "../repositories/drizzle-reservation-repository";
import { getDatabase } from "./client";
import { administratorInvitation } from "./schema";

/** A late/ambiguous Firebase response must not revive a locally cancelled invitation. */
export async function isAdministratorInvitationCurrent(user: Pick<UserRecord, "uid" | "customClaims">, database?: ReservationDatabase) {
  const marker = user.customClaims?.adminInvitation;
  if (marker === undefined) return true;
  if (typeof marker !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:[1-9][0-9]*$/i.test(marker)) return false;
  const [id, revision] = marker.split(":"), db = database ?? await getDatabase();
  const [row] = await db.select().from(administratorInvitation).where(eq(administratorInvitation.id, id));
  // Another DB using the same Firebase project retains its existing Firebase-based authorization.
  if (!row) return true;
  return row.revision === Number(revision) && row.acceptingUid === user.uid && !!row.acceptedAt && !row.cancelledAt && !row.cleanupPending;
}

import { z } from "zod";
import { getAuth } from "firebase-admin/auth";
import { assertRecentPasswordAuthentication, getFirebaseAdminApp, requireAdmin } from "@/lib/auth";
import { apiErrorResponse } from "@/lib/api-validation";
import { repositoryProvider } from "@/lib/db/environment";
import { withAdministratorLock } from "@/lib/db/administrator-lock";
import { administratorView, changeAdministrator } from "@/lib/services/administrator-service";
import { json, readBody, sameOrigin } from "@/lib/inquiries/http";

export const runtime = "nodejs";
const changeInput = z.object({ uid: z.string().min(1).max(128), email: z.email().max(254), action: z.enum(["grant", "revoke"]), confirmed: z.literal(true) }).strict();
const pageInput = z.object({ pageToken: z.string().min(1).max(4096).optional() }).strict();
function failure(error: unknown) {
  const response = apiErrorResponse(error);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export async function GET(request: Request) {
  try {
    const actor = await requireAdmin(request);
    if (repositoryProvider() !== "drizzle") return json({ supported: false, users: [], actorUid: actor.uid });
    const { pageToken } = pageInput.parse(Object.fromEntries(new URL(request.url).searchParams));
    const result = await getAuth(getFirebaseAdminApp()).listUsers(1000, pageToken);
    const users = result.users.map(user => administratorView(user, actor.uid)).filter(user => user.admin);
    return json({ supported: true, users, nextPageToken: result.pageToken, actorUid: actor.uid });
  } catch (error) { return failure(error); }
}
export async function PUT(request: Request) {
  try {
    const actor = await requireAdmin(request);
    sameOrigin(request);
    assertRecentPasswordAuthentication(actor);
    if (repositoryProvider() !== "drizzle") return json({ error: "この機能はPostgreSQL / Drizzle構成で利用できます。" }, 409);
    const input = changeInput.parse(await readBody(request));
    const user = await withAdministratorLock(input.uid, input.action === "grant", () => changeAdministrator(getAuth(getFirebaseAdminApp()), actor, input));
    return json({ user });
  } catch (error) { return failure(error); }
}

import { z } from "zod";
import { getAuth } from "firebase-admin/auth";
import { assertRecentPasswordAuthentication, getFirebaseAdminApp, requireAdmin } from "@/lib/auth";
import { apiErrorResponse } from "@/lib/api-validation";
import { repositoryProvider } from "@/lib/db/environment";
import { getAdministratorInvitations } from "@/lib/db/administrator-invitations";
import { invitationEmailSchema } from "@/lib/administrator-invitations";
import { sendAdministratorInvitation } from "@/lib/services/administrator-invitation-mail";
import { json, readBody, sameOrigin } from "@/lib/inquiries/http";
export const runtime = "nodejs";
const createInput = z.object({ email: invitationEmailSchema, confirmed: z.literal(true) }).strict();
const updateInput = z.object({ id: z.uuid(), revision: z.number().int().positive(), action: z.enum(["resend", "cancel"]), confirmed: z.literal(true) }).strict();
async function context(request: Request) {
  const actor = await requireAdmin(request); sameOrigin(request); assertRecentPasswordAuthentication(actor);
  if (repositoryProvider() !== "drizzle") throw Object.assign(new Error("この機能はPostgreSQL / Drizzle構成で利用できます。"), { statusCode: 409 });
  return { actor, store: await getAdministratorInvitations(getAuth(getFirebaseAdminApp())) };
}
function failure(error: unknown) { const response = apiErrorResponse(error); response.headers.set("Cache-Control", "private, no-store"); return response; }
export async function POST(request: Request) {
  try {
    const { actor, store } = await context(request), input = createInput.parse(await readBody(request));
    return json(await sendAdministratorInvitation(store, await store.issue(actor, input), new URL(request.url).origin));
  } catch (error) { return failure(error); }
}
export async function PATCH(request: Request) {
  try {
    const { actor, store } = await context(request), input = updateInput.parse(await readBody(request));
    if (input.action === "cancel") return json({ invitation: await store.cancel(actor, input.id, input.revision) });
    return json(await sendAdministratorInvitation(store, await store.issue(actor, input), new URL(request.url).origin));
  } catch (error) { return failure(error); }
}

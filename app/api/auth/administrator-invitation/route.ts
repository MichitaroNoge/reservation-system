import { z } from "zod";
import { isIP } from "node:net";
import { consumeLimits } from "@/lib/abuse-limits";
import { getAuth } from "firebase-admin/auth";
import { getFirebaseAdminApp, requireVerifiedFirebaseUser } from "@/lib/auth";
import { apiErrorResponse } from "@/lib/api-validation";
import { getAdministratorInvitations } from "@/lib/db/administrator-invitations";
import { repositoryProvider } from "@/lib/db/environment";
import { invitationTokenSchema } from "@/lib/administrator-invitations";
import { json, readBody, sameOrigin } from "@/lib/inquiries/http";
export const runtime = "nodejs";
const input = z.object({ token: invitationTokenSchema }).strict();
function assertContext(request: Request) {
  sameOrigin(request);
  if (repositoryProvider() !== "drizzle") throw Object.assign(new Error("この環境では招待登録を利用できません。"), { statusCode: 409 });
}
function failure(error: unknown) { const response = apiErrorResponse(error); response.headers.set("Cache-Control", "private, no-store"); response.headers.set("Referrer-Policy", "no-referrer"); return response; }
export async function POST(request: Request) {
  try {
    assertContext(request);
    const { token } = input.parse(await readBody(request));
    const trustedHeader = process.env.RATE_LIMIT_TRUSTED_IP_HEADER;
    const ip = trustedHeader ? request.headers.get(trustedHeader)?.trim() : undefined;
    await consumeLimits([{ key: `administrator-invitation-preview:${ip && isIP(ip) ? ip : "unknown"}`, max: 60, seconds: 60 }]);
    const store = await getAdministratorInvitations(getAuth(getFirebaseAdminApp()));
    return json(await store.preview(token));
  } catch (error) { return failure(error); }
}
export async function PUT(request: Request) {
  try {
    assertContext(request);
    const proof = await requireVerifiedFirebaseUser(request);
    const { token } = input.parse(await readBody(request));
    const store = await getAdministratorInvitations(getAuth(getFirebaseAdminApp()));
    return json(await store.accept(token, proof));
  } catch (error) { return failure(error); }
}

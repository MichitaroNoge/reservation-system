import { z } from "zod";
import { getAuth } from "firebase-admin/auth";
import { getFirebaseAdminApp, requireAdmin } from "@/lib/auth";
import { apiErrorResponse } from "@/lib/api-validation";
import { findAdministrator } from "@/lib/services/administrator-service";
import { json, readBody, sameOrigin } from "@/lib/inquiries/http";
export const runtime = "nodejs";
const input = z.object({ email: z.string().trim().max(254).pipe(z.email()) }).strict();
export async function POST(request: Request) {
  try {
    const actor = await requireAdmin(request);
    sameOrigin(request);
    const { email } = input.parse(await readBody(request));
    return json({ user: await findAdministrator(getAuth(getFirebaseAdminApp()), email, actor.uid) });
  } catch (error) {
    const response = apiErrorResponse(error);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
}

import { requireAdmin } from "@/lib/auth";
import { apiErrorResponse } from "@/lib/api-validation";
import { json, sameOrigin } from "@/lib/inquiries/http";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    await requireAdmin(request);
    sameOrigin(request);
    return json({ error: "管理者の追加は招待方式に変更されました。画面を再読み込みしてください。" }, 410);
  } catch (error) {
    const response = apiErrorResponse(error);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
}

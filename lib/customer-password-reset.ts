import { z } from "zod";

export const customerPasswordResetSchema = z.object({
  email: z.string().trim().min(1, "メールアドレスを入力してください。").email("メールアドレスの形式を確認してください。"),
});

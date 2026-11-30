/** Read-only checks shared by local startup and db:check. */
export async function assertLocalAccountSchema(query: (text: string) => Promise<{ rows: { ready?: boolean }[] }>) {
  // Ordinary reads work without 0021, but profile writes require this function.
  await query("select normalize_login_email('')");
  const index = await query("select indisvalid and indisunique as ready from pg_index where indexrelid = to_regclass('public.account_active_login_email_unique')");
  if (index.rows[0]?.ready !== true) throw new Error("ログイン用メールアドレスのマイグレーションが未適用です。npm run db:migrate を実行してください。");
  await query("select id from reservation_application_history limit 0");
}

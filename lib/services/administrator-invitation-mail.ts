import type { AdministratorInvitations } from "../db/administrator-invitations";
import type { AdministratorInvitation } from "../administrator-invitations";
import { getReservationRepository } from "../repositories";
import { repositoryEmailClient } from "../email/email-sender-settings";
import { buildEmailContent } from "../email/email-layout";

export async function sendAdministratorInvitation(store: AdministratorInvitations, issued: { invitation: AdministratorInvitation; token: string }, origin: string) {
  const { invitation, token } = issued;
  // Fragments are not sent in HTTP requests or Referer headers. Never persist/log the raw secret.
  const link = `${origin}/admin-invitation#token=${token}`;
  let status: AdministratorInvitation["mailStatus"] = "failed";
  try {
    const client = await repositoryEmailClient(await getReservationRepository(), undefined, "authentication");
    const content = buildEmailContent("管理者への招待", `予約システムの管理者として招待されました。\n\n次のリンクからメール確認・パスワード設定またはログインを行い、招待を受け入れてください。\n${link}\n\n招待先：${invitation.email}\n有効期限：${new Date(invitation.expiresAt).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" })}（日本時間）\nリンクは1回限り有効です。再送した場合は以前のリンクが無効になります。\n心当たりがない場合は登録せず、このメールを破棄してください。`);
    await client.send({ to: invitation.email, ...content, idempotencyKey: `administrator-invitation/${invitation.id}/${invitation.revision}` });
    status = process.env.RESEND_TEST_RECIPIENT ? "redirected" : "sent";
  } catch { console.error(JSON.stringify({ event: "administrator_invitation_mail_failed", invitation: invitation.id, revision: invitation.revision })); }
  await store.recordMail(invitation.id, invitation.revision, status);
  return { invitation: { ...invitation, mailStatus: status } };
}

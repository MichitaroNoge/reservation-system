/** Display only known, public messages; Firebase errors can contain internal details. */
export function adminLoginErrorMessage(error: unknown): string {
  const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
  switch (code) {
    case "auth/too-many-requests":
      return "ログインの試行回数が多いため、一時的に制限されています。しばらく時間をおいてから、もう一度お試しください。";
    case "auth/network-request-failed":
      return "通信できませんでした。ネットワーク接続を確認して、もう一度お試しください。";
    case "auth/captcha-check-failed":
    case "auth/missing-recaptcha-token":
    case "auth/invalid-recaptcha-token":
      return "ログインの安全確認が完了しませんでした。画面を再読み込みして、もう一度お試しください。";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
    case "auth/user-disabled":
      return "メールアドレスまたはパスワードが正しくありません。";
    default:
      return "ログインできませんでした。しばらく時間をおいてから、もう一度お試しください。";
  }
}

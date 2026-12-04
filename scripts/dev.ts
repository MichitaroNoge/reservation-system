import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { spawn } from "node:child_process";
import { loadEnvConfig } from "@next/env";
import { repositoryProvider } from "../lib/db/environment";
import { loadDevelopmentEnvironment } from "./db-environment";
import { developmentOptions } from "./development-options";
import { Pool } from "pg";
import { assertDevelopmentSchema } from "./development-schema";
import { assertRuntimeRolePrivileges, runtimeRoleQuery, type RuntimeRolePrivileges } from "../lib/db/runtime-role";

async function main() {
  const { target, production, workers, nextArgs } = developmentOptions(process.argv.slice(2));
  if (production && !existsSync(resolve(".next", "BUILD_ID"))) throw new Error("ビルドがありません。npm run build を実行してから npm run start:local を実行してください。");
  loadEnvConfig(process.cwd(), !production);
  const url = loadDevelopmentEnvironment(target);
  if (repositoryProvider() !== "drizzle") throw new Error("Local startup requires DB_PROVIDER=drizzle.");
  console.log(`Development DB: ${target} / ${url.hostname} / ${url.pathname.slice(1)}. Workers: ${workers ? "enabled" : "disabled"}.`);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 10000, max: 1 });
  try {
    if (target === "neon") assertRuntimeRolePrivileges((await pool.query<RuntimeRolePrivileges>(runtimeRoleQuery)).rows[0]);
    await assertDevelopmentSchema(text => pool.query(text)); }
  catch { throw new Error(target === "neon" ? "Neon開発DBの接続・アプリ用ロールの権限・マイグレーションを確認してください。.env.neonには管理用でなく制限されたアプリ用接続を設定し、npm run db:neon -- checkを実行してください。" : "開発DBに接続できないか、必要なマイグレーションが未適用です。Docker Desktopを起動し、npm run db:up と npm run db:migrate を実行してから再度 npm run dev:local を実行してください。"); }
  finally { await pool.end(); }
  if (production) Object.assign(process.env, { NODE_ENV: "production" });
  // Pass the checked environment explicitly so .env.local cannot silently switch the database backend.
  const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", production ? "start" : "dev", "--hostname", "127.0.0.1", ...nextArgs], { stdio:"inherit", env:process.env });
  const calendarWorker = workers ? spawn(process.execPath, ["--conditions=react-server", "--import", "tsx", "scripts/google-calendar-worker.ts"], { stdio: "inherit", env: process.env }) : undefined;
  const approvalWorker = workers ? spawn(process.execPath, ["--conditions=react-server", "--import", "tsx", "scripts/approval-email-worker.ts"], { stdio: "inherit", env: process.env }) : undefined;
  approvalWorker?.on("error", () => console.error("承認通知メールの再試行を起動できませんでした。"));
  calendarWorker?.on("error", () => console.error("Googleカレンダーの自動連携を起動できませんでした。"));
  child.on("exit", code => { calendarWorker?.kill("SIGTERM"); approvalWorker?.kill("SIGTERM"); process.exitCode=code ?? 1; });
  process.on("SIGINT", () => { child.kill("SIGINT"); calendarWorker?.kill("SIGINT"); approvalWorker?.kill("SIGINT"); });
  process.on("SIGTERM", () => { child.kill("SIGTERM"); calendarWorker?.kill("SIGTERM"); approvalWorker?.kill("SIGTERM"); });
}
void main().catch(error => { console.error(error instanceof Error ? error.message : "Local development startup failed."); process.exitCode = 1; });

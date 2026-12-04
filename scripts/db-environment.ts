import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseEnv } from "node:util";
import { assertLocalDatabase, assertNeonDevelopmentDatabase, type DatabaseEnvironment } from "../lib/db/environment";

const databaseKeys = ["DB_PROVIDER", "DB_TARGET", "APP_ENV", "DATABASE_URL", "POSTGRES_DB", "POSTGRES_USER", "POSTGRES_PASSWORD", "POSTGRES_PORT", "DEV_SEED_FIREBASE_UID", "TEST_DATABASE_URL", "CLOUD_SQL_CONNECTION_NAME", "CLOUD_SQL_DATABASE", "CLOUD_SQL_USER", "CLOUD_SQL_IP_TYPE"];

/** Both Docker Compose and database tools read this explicit, ignored development file. */
export function loadLocalEnvironment() {
  const file = resolve(process.env.DB_ENV_FILE ?? ".env.development");
  const parsed = parseEnv(readFileSync(file, "utf8"));
  // Only DB settings are exported. Next.js keeps its normal .env.local precedence for Auth/Resend.
  for (const [key, value] of Object.entries(parsed)) if (databaseKeys.includes(key) && process.env[key] === undefined) process.env[key] = value;
}

/** The selected file owns DB settings; stale shell/.env.local settings cannot switch targets. */
export function loadDevelopmentEnvironment(target: "docker" | "neon", env: DatabaseEnvironment = process.env, directory = process.cwd()) {
  const file = resolve(directory, env.DB_ENV_FILE || (target === "neon" ? ".env.neon" : ".env.development"));
  let parsed: DatabaseEnvironment;
  try { parsed = parseEnv(readFileSync(file, "utf8")); }
  catch { throw new Error(target === "neon" ? "Neon設定を読み込めません。.env.neon.exampleを.env.neonへコピーし、開発専用DBの接続先を設定してください。" : "Docker設定を読み込めません。.env.developmentを確認してください。"); }
  if (parsed.APP_ENV !== "development" || parsed.DB_PROVIDER !== "drizzle" || (parsed.DB_TARGET || "docker") !== target) {
    throw new Error("The selected DB profile must use APP_ENV=development, DB_PROVIDER=drizzle and the requested DB_TARGET.");
  }
  const selected = Object.fromEntries(databaseKeys.map(key => [key, parsed[key] ?? ""]));
  selected.DB_TARGET = target;
  const checked = { ...env, ...selected };
  if (target === "neon") assertNeonDevelopmentDatabase(checked);
  else {
    if (selected.CLOUD_SQL_CONNECTION_NAME || selected.CLOUD_SQL_DATABASE || selected.CLOUD_SQL_USER || selected.CLOUD_SQL_IP_TYPE) throw new Error("Docker development cannot be combined with Cloud SQL settings.");
    assertLocalDatabase(checked);
  }
  // Empty values also prevent Next.js from reloading a different DB from .env.local.
  Object.assign(env, selected, { DB_ENV_FILE: file });
  return target === "neon" ? assertNeonDevelopmentDatabase(env) : assertLocalDatabase(env);
}

/** Maintenance never falls back to the runtime profile, even with DB_ENV_FILE inherited. */
export function loadNeonMaintenanceEnvironment(env: DatabaseEnvironment = process.env, directory = process.cwd()) {
  const selected = { ...env, DB_ENV_FILE: env.DB_ADMIN_ENV_FILE || ".env.neon.admin" };
  let url: URL;
  try { url = loadDevelopmentEnvironment("neon", selected, directory); }
  catch { throw new Error("Neon保守用設定を読み込めません。.env.neon.admin.exampleを参考に.env.neon.adminを設定してください。アプリ用接続には戻しません。"); }
  Object.assign(env, selected);
  return url;
}

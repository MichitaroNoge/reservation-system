import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { parseArgs, parseEnv } from "node:util";
import { Pool } from "pg";
import { loadNeonMaintenanceEnvironment } from "./db-environment";
import { neonDatabaseCommand } from "./neon-db-safety";
import { neonRuntimeRole, runtimeRoleStatements } from "./neon-runtime-role";
import { assertRuntimeRolePrivileges, runtimeRoleQuery, type RuntimeRolePrivileges } from "../lib/db/runtime-role";
import { assertDevelopmentSchema } from "./development-schema";

async function main() {
  let stage = "configuration";
  const { values } = parseArgs({ options: { confirm: { type: "string" } } });
  const url = loadNeonMaintenanceEnvironment();
  neonDatabaseCommand("migrate", values.confirm, url);
  const runtimeFile = resolve(".env.neon");
  const pendingFile = resolve(".env.neon.pending");
  if (existsSync(pendingFile)) throw new Error(".env.neon.pendingが存在します。前回の作成結果を確認してください。上書きしません。");
  if (existsSync(runtimeFile)) {
    const previous = parseEnv(readFileSync(runtimeFile, "utf8"));
    if (previous.DATABASE_URL !== url.toString()) throw new Error("既存の.env.neonが保守用接続と異なります。既存のアプリ用設定を上書きしません。");
  }
  const pool = new Pool({ connectionString: url.toString(), max: 1, connectionTimeoutMillis: 10000, options: "-c statement_timeout=10000 -c lock_timeout=10000" });
  try {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      try {
        stage = "schema-preflight";
        await client.query("select pg_advisory_xact_lock(hashtextextended('reservation-system-neon-development', 0))");
        const existing = await client.query("select 1 from pg_roles where rolname=$1", [neonRuntimeRole]);
        if (existing.rowCount) throw new Error("The application role already exists; its password and grants were not changed.");
        await assertDevelopmentSchema(text => client.query(text));
        const owners = await client.query("select 1 from pg_tables where schemaname='public' and tableowner<>current_user limit 1");
        if (owners.rowCount) throw new Error("Run setup as the role that owns and migrates all application tables.");
        const password = randomBytes(32).toString("hex");
        // A non-superuser creator needs SET membership to check the new role in this transaction.
        // The application itself receives no membership in the maintenance/admin role.
        stage = "role-creation";
        await client.query("SET LOCAL createrole_self_grant = 'set'");
        const statements = runtimeRoleStatements("reservation_system_dev", password);
        for (const [index, sql] of statements.entries()) {
          stage = `role-statement-${index + 1}`;
          await client.query(sql);
        }
        stage = "runtime-permissions";
        await client.query(`SET LOCAL ROLE ${neonRuntimeRole}`);
        assertRuntimeRolePrivileges((await client.query<RuntimeRolePrivileges>(runtimeRoleQuery)).rows[0]);
        await assertDevelopmentSchema(text => client.query(text));
        await client.query("RESET ROLE");
        stage = "private-profile";
        const runtime = new URL(url);
        runtime.username = neonRuntimeRole;
        runtime.password = password;
        // Persist a recovery copy before COMMIT; keep it on failure rather than lose the password.
        writeFileSync(pendingFile, `# Application-only credential; keep this file private.\nDB_PROVIDER=drizzle\nDB_TARGET=neon\nAPP_ENV=development\nDATABASE_URL=${runtime}\n`, { flag: "wx", mode: 0o600 });
        stage = "commit-role";
        await client.query("COMMIT");
        stage = "runtime-login";
        const verification = new Pool({ connectionString: runtime.toString(), max: 1, connectionTimeoutMillis: 10000, options: "-c default_transaction_read_only=on -c statement_timeout=10000" });
        try { assertRuntimeRolePrivileges((await verification.query<RuntimeRolePrivileges>(runtimeRoleQuery)).rows[0]); }
        finally { await verification.end(); }
        stage = "activate-profile";
        renameSync(pendingFile, runtimeFile);
        console.log("Neon runtime role created and .env.neon updated. Maintenance remains in .env.neon.admin. Restart the app and update Vercel DATABASE_URL. No credentials were displayed.");
      } catch (error) {
        await client.query("ROLLBACK");
        const code = (error as { code?: unknown }).code;
        console.error(`Neon setup stage: ${stage}; code: ${typeof code === "string" && /^[A-Z0-9]{5}$/.test(code) ? code : "validation"}.`);
        throw new Error("Neon role setup failed. Existing data and maintenance credentials were preserved. If .env.neon.pending exists, keep it private and inspect the role before retrying. Connection details were suppressed.");
      }
    } finally { client.release(); }
  } finally { await pool.end(); }
}
void main().catch(() => { console.error("Neon role setup could not complete. Check .env.neon.admin, the exact --confirm host/database, existing role and .env.neon.pending. No existing role/password is overwritten. Connection details were suppressed."); process.exitCode = 1; });

import { parseArgs } from "node:util";
import { resolve } from "node:path";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { readMigrationFiles } from "drizzle-orm/migrator";
import * as schema from "../lib/db/schema";
import { seedDatabase } from "../lib/db/seed";
import { loadDevelopmentEnvironment, loadNeonMaintenanceEnvironment } from "./db-environment";
import { assertDevelopmentSchema } from "./development-schema";
import { assertRuntimeRolePrivileges, runtimeRoleQuery, type RuntimeRolePrivileges } from "../lib/db/runtime-role";
import { assertNeonMigrationHistory, neonDatabaseCommand } from "./neon-db-safety";

async function main() {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: { confirm: { type: "string" } } });
  if (positionals.length > 1) throw new Error("Specify one Neon command: check, migrate, seed.");
  const command = positionals[0] ?? "check";
  if (!["check", "migrate", "seed"].includes(command)) throw new Error("Specify check, migrate or seed.");
  const url = command === "check" ? loadDevelopmentEnvironment("neon") : loadNeonMaintenanceEnvironment();
  const target = neonDatabaseCommand(command, values.confirm, url);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1, connectionTimeoutMillis: 10000, options: "-c statement_timeout=60000 -c lock_timeout=10000" });
  try {
    const client = await pool.connect();
    try {
      const current = await client.query("select current_database() as name");
      if (current.rows[0].name !== "reservation_system_dev") throw new Error("Unexpected database.");
      const db = drizzle(client, { schema });
      if (command === "check") {
        await client.query("BEGIN READ ONLY");
        try {
          assertRuntimeRolePrivileges((await client.query<RuntimeRolePrivileges>(runtimeRoleQuery)).rows[0]);
          await assertDevelopmentSchema(text => client.query(text));
          const size = await client.query("select pg_database_size(current_database())::text as bytes");
          console.log(`Neon check: ${target}; database size ${size.rows[0].bytes} bytes.`);
        } finally { await client.query("ROLLBACK"); }
      } else {
        // A direct endpoint and one session keep migrations/seeding serialized across invocations.
        await client.query("select pg_advisory_lock(hashtextextended('reservation-system-neon-development', 0))");
        try {
          const tables = await client.query("select tablename from pg_tables where schemaname='public'");
          const journal = await client.query("select to_regclass('drizzle.__drizzle_migrations') is not null as present");
          const history = journal.rows[0].present ? (await client.query("select hash, created_at::text from drizzle.__drizzle_migrations order by created_at")).rows : [];
          const migrations = readMigrationFiles({ migrationsFolder: resolve("drizzle") });
          assertNeonMigrationHistory(tables.rows.map(row => row.tablename), history, migrations);
          if (command === "migrate") await migrate(db, { migrationsFolder: resolve("drizzle") });
          else {
            if (history.length !== migrations.length) throw new Error("Apply all migrations before seeding.");
            await assertDevelopmentSchema(text => client.query(text));
            await seedDatabase(db, process.env.DEV_SEED_FIREBASE_UID || undefined);
          }
        } finally { await client.query("select pg_advisory_unlock(hashtextextended('reservation-system-neon-development', 0))"); }
        console.log(`Neon ${command} completed: ${target}.`);
      }
    } finally { client.release(); }
  } catch {
    // PostgreSQL errors may contain connection strings or input data.
    throw new Error("Neon DB operation failed. Check connectivity, schema/migration history and permissions. Connection details were suppressed.");
  } finally { await pool.end(); }
}
void main().catch(error => { console.error(error instanceof Error ? error.message : "Neon development command failed."); process.exitCode = 1; });

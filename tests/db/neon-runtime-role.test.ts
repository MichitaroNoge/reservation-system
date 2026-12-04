import assert from "node:assert/strict";
import { test } from "node:test";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { runtimeRoleStatements, neonRuntimeRole } from "../../scripts/neon-runtime-role";
import { assertDevelopmentSchema } from "../../scripts/development-schema";

test("runtime role operates migrated tables, functions, locks and future tables without ownership or DDL", async () => {
  // In-memory only: do not use the real Neon credential or reset an external DB.
  const db = new PGlite();
  try {
    await migrate(drizzle(db), { migrationsFolder: resolve("drizzle") });
    // PGlite emulates shared catalogs (pg_database); test real role ACLs on its existing database.
    // The full catalog-based runtime guard is checked separately against real Neon, read-only.
    for (const sql of runtimeRoleStatements("reservation_system_dev", "a".repeat(64))) {
      await db.exec(sql.replace("CONNECT ON DATABASE reservation_system_dev", "CONNECT ON DATABASE postgres"));
    }
    await db.exec("CREATE TABLE public.runtime_role_fixture (id serial primary key, value text not null)");
    await db.exec(`SET SESSION AUTHORIZATION ${neonRuntimeRole}`);
    await assertDevelopmentSchema(text => db.query(text));
    const missing = await db.query<{ count: number }>(`select count(*)::int as count from pg_tables where schemaname='public'
      and not (has_table_privilege(current_user, quote_ident(schemaname)||'.'||quote_ident(tablename), 'SELECT')
        and has_table_privilege(current_user, quote_ident(schemaname)||'.'||quote_ident(tablename), 'INSERT')
        and has_table_privilege(current_user, quote_ident(schemaname)||'.'||quote_ident(tablename), 'UPDATE')
        and has_table_privilege(current_user, quote_ident(schemaname)||'.'||quote_ident(tablename), 'DELETE'))`);
    assert.equal(missing.rows[0].count, 0);
    await db.exec("BEGIN; SELECT pg_advisory_xact_lock(12345); INSERT INTO runtime_role_fixture(value) VALUES ('before'); COMMIT;");
    await db.exec("UPDATE runtime_role_fixture SET value='after'");
    assert.deepEqual((await db.query("SELECT id,value FROM runtime_role_fixture")).rows, [{ id: 1, value: "after" }]);
    assert.equal((await db.query<{ email: string }>("SELECT normalize_login_email(' User@Example.COM ') as email")).rows[0].email, "user@example.com");
    await db.exec("DELETE FROM runtime_role_fixture");
    for (const sql of [
      "CREATE TABLE public.forbidden(id int)", "ALTER TABLE runtime_role_fixture ADD COLUMN forbidden int",
      "DROP TABLE runtime_role_fixture", "TRUNCATE runtime_role_fixture",
      "CREATE SCHEMA forbidden", "CREATE ROLE forbidden", "ALTER ROLE reservation_system_app CREATEDB",
      "SELECT * FROM drizzle.__drizzle_migrations", "SELECT setval('runtime_role_fixture_id_seq',999)",
      "SET ROLE postgres",
    ]) {
      await assert.rejects(db.exec(sql), (error: { code?: string }) => error.code === "42501", sql);
    }
    assert.equal((await db.query<{ allowed: boolean }>("SELECT has_table_privilege(current_user, 'runtime_role_fixture', 'SELECT WITH GRANT OPTION') as allowed")).rows[0].allowed, false);
  } finally { await db.close(); }
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { loadDevelopmentEnvironment, loadNeonMaintenanceEnvironment } from "../scripts/db-environment";
import { developmentOptions } from "../scripts/development-options";
import { assertNeonMigrationHistory, neonDatabaseCommand } from "../scripts/neon-db-safety";

const docker = "DB_PROVIDER=drizzle\nAPP_ENV=development\nDATABASE_URL=postgresql://dev:local@127.0.0.1:5433/reservation_system_dev\n";
const neonUrl = "postgresql://dev:fixture@ep-example-123.ap-southeast-1.aws.neon.tech/reservation_system_dev?sslmode=verify-full";
const neon = `DB_PROVIDER=drizzle\nDB_TARGET=neon\nAPP_ENV=development\nDATABASE_URL=${neonUrl}\n`;

test("Neon maintenance uses its own explicit profile and never falls back to application credentials", () => {
  const directory = mkdtempSync(join(tmpdir(), "reservation-maintenance-profile-"));
  try {
    writeFileSync(join(directory, ".env.neon"), neon);
    const env: Record<string, string | undefined> = { DB_ENV_FILE: ".env.neon", DATABASE_URL: "keep-runtime", RESEND_API_KEY: "keep-mail" };
    assert.throws(() => loadNeonMaintenanceEnvironment(env, directory), /env.neon.admin/);
    assert.equal(env.DATABASE_URL, "keep-runtime");
    const admin = neon.replace("//dev:", "//owner:");
    writeFileSync(join(directory, ".env.neon.admin"), admin);
    loadNeonMaintenanceEnvironment(env, directory);
    assert.equal(new URL(env.DATABASE_URL!).username, "owner");
    assert.equal(env.DB_ENV_FILE, resolve(directory, ".env.neon.admin"));
    assert.equal(env.RESEND_API_KEY, "keep-mail");
    assert.equal(loadDevelopmentEnvironment("neon", {}, directory).username, "dev");
    writeFileSync(join(directory, "custom-admin"), admin.replace("//owner:", "//migrator:"));
    assert.equal(loadNeonMaintenanceEnvironment({ DB_ADMIN_ENV_FILE: "custom-admin" }, directory).username, "migrator");
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test("explicit DB profiles override stale shell settings without changing auth or the other profile", () => {
  const directory = mkdtempSync(join(tmpdir(), "reservation-db-profile-"));
  try {
    writeFileSync(join(directory, ".env.development"), docker);
    writeFileSync(join(directory, ".env.neon"), neon);
    const env: Record<string, string | undefined> = {
      APP_ENV: "production", DB_PROVIDER: "dataconnect", DATABASE_URL: "postgresql://stale@remote.example/live",
      CLOUD_SQL_CONNECTION_NAME: "stale:region:instance", NEXT_PUBLIC_FIREBASE_PROJECT_ID: "keep-auth",
      RESEND_API_KEY: "keep-mail", TEST_DATABASE_URL: "postgresql://stale@remote.example/test",
    };
    assert.equal(loadDevelopmentEnvironment("neon", env, directory).hostname, "ep-example-123.ap-southeast-1.aws.neon.tech");
    assert.equal(env.DATABASE_URL, neonUrl);
    assert.equal(env.APP_ENV, "development");
    assert.equal(env.CLOUD_SQL_CONNECTION_NAME, "");
    assert.equal(env.TEST_DATABASE_URL, "");
    assert.equal(env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, "keep-auth");
    assert.equal(env.RESEND_API_KEY, "keep-mail");
    assert.equal(env.DB_ENV_FILE, resolve(directory, ".env.neon"));
    // The running server must be stopped; a fresh command then selects the Docker profile.
    delete env.DB_ENV_FILE;
    assert.equal(loadDevelopmentEnvironment("docker", env, directory).hostname, "127.0.0.1");
    assert.equal(env.DB_TARGET, "docker");
    assert.equal(env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, "keep-auth");
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test("missing, mismatched and unsafe DB profiles fail without silently falling back", () => {
  const directory = mkdtempSync(join(tmpdir(), "reservation-db-profile-"));
  try {
    assert.throws(() => loadDevelopmentEnvironment("neon", {}, directory), /env.neon/);
    writeFileSync(join(directory, ".env.neon"), docker);
    const env: Record<string, string | undefined> = { DATABASE_URL: "keep-original" };
    assert.throws(() => loadDevelopmentEnvironment("neon", env, directory), /DB_TARGET/);
    assert.equal(env.DATABASE_URL, "keep-original");
    writeFileSync(join(directory, ".env.neon"), neon.replace("APP_ENV=development", "APP_ENV=production"));
    assert.throws(() => loadDevelopmentEnvironment("neon", env, directory), /APP_ENV/);
    writeFileSync(join(directory, ".env.neon"), neon);
    assert.throws(() => loadDevelopmentEnvironment("neon", { VERCEL: "1" }, directory));
    assert.throws(() => loadDevelopmentEnvironment("docker", { DB_ENV_FILE: ".env.neon" }, directory), /DB_TARGET/);
    writeFileSync(join(directory, ".env.development"), docker + "CLOUD_SQL_CONNECTION_NAME=unexpected:region:instance\n");
    assert.throws(() => loadDevelopmentEnvironment("docker", {}, directory), /Cloud SQL/);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test("startup keeps Docker defaults, disables Neon background polling and passes Next.js arguments", () => {
  assert.equal(developmentOptions([]).target, "docker");
  assert.equal(developmentOptions([]).workers, true);
  const selected = developmentOptions(["--database=neon", "--production", "--port", "3100"]);
  assert.equal(selected.target, "neon");
  assert.equal(selected.production, true);
  assert.equal(selected.workers, false);
  assert.deepEqual(selected.nextArgs, ["--port", "3100"]);
  assert.equal(developmentOptions(["--database=neon", "--workers"]).workers, true);
  assert.equal(developmentOptions(["--no-workers"]).workers, false);
  for (const args of [["--database=production"], ["--database", "neon"], ["--database=docker", "--database=neon"], ["--workers", "--no-workers"]]) {
    assert.throws(() => developmentOptions(args));
  }
});

test("Neon maintenance requires the exact host/database for writes and never offers reset", () => {
  const url = new URL(neonUrl);
  const target = `${url.hostname}/reservation_system_dev`;
  assert.equal(neonDatabaseCommand("check", undefined, url), target);
  for (const command of ["migrate", "seed"]) {
    assert.throws(() => neonDatabaseCommand(command, undefined, url), /--confirm/);
    assert.throws(() => neonDatabaseCommand(command, "other/reservation_system_dev", url));
    assert.equal(neonDatabaseCommand(command, target, url), target);
  }
  assert.throws(() => neonDatabaseCommand("reset", target, url), /not supported/);
  const migrations = [{ hash: "first", folderMillis: 1 }, { hash: "second", folderMillis: 2 }];
  assert.doesNotThrow(() => assertNeonMigrationHistory([], [], migrations));
  assert.doesNotThrow(() => assertNeonMigrationHistory(["account"], [{ hash: "first", created_at: "1" }], migrations));
  assert.throws(() => assertNeonMigrationHistory(["account"], [], migrations), /no migration history/);
  assert.throws(() => assertNeonMigrationHistory(["account"], [{ hash: "foreign", created_at: "1" }], migrations), /does not match/);
  assert.throws(() => assertNeonMigrationHistory(["account"], [{ hash: "second", created_at: "2" }], migrations), /does not match/);
});

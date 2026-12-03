export type DatabaseEnvironment = Record<string, string | undefined>;

/** NODE_ENV is deliberately not the deployment environment: next build sets it to production. */
export function databaseUrl(env: DatabaseEnvironment = process.env) {
  const value = env.DATABASE_URL;
  if (!value) throw new Error("DATABASE_URL is required for the Drizzle repository.");
  let url: URL;
  try { url = new URL(value); } catch { throw new Error("DATABASE_URL is not a valid PostgreSQL URL."); }
  if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.hostname || !url.username || !url.pathname.slice(1)) {
    throw new Error("DATABASE_URL must specify a PostgreSQL host, user and database.");
  }
  if (!env.APP_ENV || !["development", "test", "staging", "production"].includes(env.APP_ENV)) {
    throw new Error("APP_ENV must explicitly identify the database environment.");
  }
  if (env.APP_ENV === "development" && env.DB_TARGET === "neon") assertNeonDevelopmentDatabase(env);
  else if (env.APP_ENV === "development" || env.APP_ENV === "test") assertLocalDatabase(env);
  if (["staging", "production"].includes(env.APP_ENV) && url.searchParams.get("sslmode") !== "verify-full") {
    throw new Error("Remote PostgreSQL connections require sslmode=verify-full or the Cloud SQL IAM connector.");
  }
  return value;
}

export function databaseConnection(env: DatabaseEnvironment = process.env) {
  if (env.DB_TARGET === "neon") assertNeonDevelopmentDatabase(env);
  if (!env.CLOUD_SQL_CONNECTION_NAME) return { kind: "url" as const, connectionString: databaseUrl(env) };
  if (!["staging", "production"].includes(env.APP_ENV ?? "")) throw new Error("Cloud SQL requires APP_ENV=staging or production; local tools cannot connect to it.");
  if (env.DATABASE_URL) throw new Error("Select either DATABASE_URL or CLOUD_SQL_CONNECTION_NAME, not both.");
  if (!/^[a-z0-9-]+:[a-z0-9-]+:[a-z0-9-]+$/.test(env.CLOUD_SQL_CONNECTION_NAME)) throw new Error("CLOUD_SQL_CONNECTION_NAME must be project:region:instance.");
  if (!env.CLOUD_SQL_DATABASE || !/^[a-zA-Z0-9_-]{1,63}$/.test(env.CLOUD_SQL_DATABASE)) throw new Error("CLOUD_SQL_DATABASE is required and must be an explicit database name.");
  if (!env.CLOUD_SQL_USER || env.CLOUD_SQL_USER.length > 256) throw new Error("CLOUD_SQL_USER must identify the existing IAM database user.");
  const ipType = env.CLOUD_SQL_IP_TYPE ?? "PUBLIC";
  if (ipType !== "PUBLIC" && ipType !== "PRIVATE") throw new Error("CLOUD_SQL_IP_TYPE must be PUBLIC or PRIVATE.");
  return { kind: "cloud-sql" as const, instanceConnectionName: env.CLOUD_SQL_CONNECTION_NAME, database: env.CLOUD_SQL_DATABASE, user: env.CLOUD_SQL_USER, ipType };
}

/** All migration, seed, backup and reset commands in this change are LOCAL ONLY. */
export function assertLocalDatabase(env: DatabaseEnvironment = process.env) {
  if (env.DB_TARGET && env.DB_TARGET !== "docker") throw new Error("Local database tools require DB_TARGET=docker (or unset).");
  if (!["development", "test"].includes(env.APP_ENV ?? "") || env.VERCEL || env.CI_PRODUCTION) {
    throw new Error("Database tools are restricted to an explicitly selected local development/test environment.");
  }
  const value = env.DATABASE_URL;
  if (!value) throw new Error("DATABASE_URL is required.");
  let url: URL;
  try { url = new URL(value); } catch { throw new Error("Invalid DATABASE_URL."); }
  const allowedHosts = ["localhost", "127.0.0.1", "[::1]"];
  const expectedDb = env.APP_ENV === "test" ? "reservation_system_test" : "reservation_system_dev";
  if (!["postgres:", "postgresql:"].includes(url.protocol) || !allowedHosts.includes(url.hostname) || decodeURIComponent(url.pathname.slice(1)) !== expectedDb) {
    throw new Error(`Local database tools require a loopback host and database ${expectedDb}.`);
  }
  // pg accepts host overrides through URL query parameters; do not allow these to bypass the check.
  const allowedParameters = new Set(["sslmode", "application_name"]);
  for (const key of url.searchParams.keys()) {
    if (!allowedParameters.has(key)) throw new Error(`Unsupported DATABASE_URL parameter: ${key}`);
  }
  return url;
}

/** Explicit opt-in for a dedicated Neon development database; never used by reset/test tools. */
export function assertNeonDevelopmentDatabase(env: DatabaseEnvironment = process.env) {
  if (env.DB_TARGET !== "neon" || env.DB_PROVIDER !== "drizzle" || env.APP_ENV !== "development" || env.VERCEL || env.CI_PRODUCTION) {
    throw new Error("Neon development requires DB_TARGET=neon, DB_PROVIDER=drizzle and APP_ENV=development on a development PC.");
  }
  if (["CLOUD_SQL_CONNECTION_NAME", "CLOUD_SQL_DATABASE", "CLOUD_SQL_USER", "CLOUD_SQL_IP_TYPE"].some(key => env[key])) {
    throw new Error("Neon development cannot be combined with Cloud SQL settings.");
  }
  let url: URL;
  try { url = new URL(env.DATABASE_URL ?? ""); } catch { throw new Error("Set a valid Neon DATABASE_URL in .env.neon."); }
  if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.username || !url.password ||
    !/^ep-[a-z0-9-]+\.[a-z0-9.-]+\.neon\.tech$/.test(url.hostname) || url.hostname.includes("-pooler.") ||
    (url.port && url.port !== "5432") || url.pathname !== "/reservation_system_dev" || url.hash) {
    throw new Error("Neon development requires a direct ep-*.neon.tech endpoint on port 5432 and database reservation_system_dev.");
  }
  const allowed = new Set(["sslmode", "application_name", "channel_binding"]);
  const seen = new Set<string>();
  for (const key of url.searchParams.keys()) {
    if (!allowed.has(key) || seen.has(key)) throw new Error("Unsupported or duplicate Neon connection parameter.");
    seen.add(key);
  }
  if (url.searchParams.get("sslmode") !== "verify-full") throw new Error("Neon development requires sslmode=verify-full.");
  return url;
}

export function repositoryProvider(env: DatabaseEnvironment = process.env): "dataconnect" | "drizzle" {
  const provider = env.DB_PROVIDER ?? "dataconnect";
  if (provider !== "dataconnect" && provider !== "drizzle") throw new Error("DB_PROVIDER must be dataconnect or drizzle.");
  if (provider === "drizzle") databaseConnection(env);
  return provider;
}

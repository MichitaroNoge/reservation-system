export const neonRuntimeRole = "reservation_system_app";

/** Neon requires a password rather than a client-generated SCRAM verifier.
 * Only accept our random 256-bit hex password. Send over verified TLS and never log SQL/errors.
 */
export function runtimeRoleStatements(database: string, password: string) {
  if (database !== "reservation_system_dev") throw new Error("Role setup is restricted to reservation_system_dev.");
  if (!/^[a-f0-9]{64}$/.test(password)) throw new Error("Expected a random 32-byte hex password.");
  return [
    `CREATE ROLE ${neonRuntimeRole} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT PASSWORD '${password}'`,
    `GRANT CONNECT ON DATABASE reservation_system_dev TO ${neonRuntimeRole}`,
    `GRANT USAGE ON SCHEMA public TO ${neonRuntimeRole}`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${neonRuntimeRole}`,
    `GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO ${neonRuntimeRole}`,
    `GRANT EXECUTE ON FUNCTION public.normalize_login_email(text) TO ${neonRuntimeRole}`,
    `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${neonRuntimeRole}`,
    `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE ON SEQUENCES TO ${neonRuntimeRole}`,
  ];
}

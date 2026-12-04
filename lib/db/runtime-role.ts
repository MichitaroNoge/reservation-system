/** Check effective privileges, including roles reachable with SET ROLE. Never log credentials. */
export const runtimeRoleQuery = `
select
  exists (select 1 from pg_roles r where pg_has_role(current_user, r.oid, 'MEMBER')
    and (r.rolsuper or r.rolcreatedb or r.rolcreaterole or r.rolreplication or r.rolbypassrls
      or r.rolname = 'neon_superuser')) as administrative,
  pg_has_role(current_user, d.datdba, 'MEMBER') as database_owner,
  has_database_privilege(current_user, d.oid, 'CREATE') as database_create,
  exists (select 1 from pg_namespace n where n.nspname !~ '^pg_' and n.nspname <> 'information_schema'
    and (pg_has_role(current_user, n.nspowner, 'MEMBER')
      or has_schema_privilege(current_user, n.oid, 'CREATE'))) as schema_create_or_owner,
  exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname !~ '^pg_' and n.nspname <> 'information_schema'
      and pg_has_role(current_user, c.relowner, 'MEMBER')) as object_owner,
  exists (select 1 from pg_auth_members m join pg_roles r on r.oid = m.member
    where r.rolname = current_user) as role_memberships
from pg_database d where d.datname = current_database()`;

const privilegeKeys = ["administrative", "database_owner", "database_create", "schema_create_or_owner", "object_owner", "role_memberships"] as const;
export type RuntimeRolePrivileges = Record<typeof privilegeKeys[number], boolean>;

export function assertRuntimeRolePrivileges(privileges: RuntimeRolePrivileges | undefined) {
  if (!privileges || privilegeKeys.some(key => privileges[key] !== false)) {
    throw new Error("Neon requires a restricted application role. Use the runtime DATABASE_URL, not the owner/maintenance connection. See docs/development-database-switching.md.");
  }
}

export function isNeonConnection(connectionString: string) {
  return new URL(connectionString).hostname.endsWith(".neon.tech");
}

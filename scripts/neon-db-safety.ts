export function neonDatabaseCommand(command: string, confirmation: string | undefined, url: URL) {
  if (!["check", "migrate", "seed"].includes(command)) throw new Error("Neon commands: check, migrate, seed. Reset is not supported.");
  const target = `${url.hostname}/${url.pathname.slice(1)}`;
  if (command !== "check" && confirmation !== target) throw new Error(`Neon writes require --confirm ${target}. Use a dedicated development branch and take a snapshot before updating existing data.`);
  return target;
}

export function assertNeonMigrationHistory(tables: string[], history: { hash: string; created_at: string }[], migrations: { hash: string; folderMillis: number }[]) {
  if (tables.length && !history.length) throw new Error("Existing tables have no migration history. Review the schema manually; no baseline or reset is performed.");
  if (history.length > migrations.length || history.some((row, index) => row.hash !== migrations[index].hash || String(row.created_at) !== String(migrations[index].folderMillis))) {
    throw new Error("Neon migration history does not match the checked-in migrations. No changes were applied.");
  }
}

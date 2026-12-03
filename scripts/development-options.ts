export function developmentOptions(args: string[]) {
  const databaseArgs = args.filter(arg => arg.startsWith("--database"));
  if (databaseArgs.length > 1 || databaseArgs.some(arg => !["--database=docker", "--database=neon"].includes(arg))) {
    throw new Error("Use one of --database=docker or --database=neon.");
  }
  const target = databaseArgs[0] === "--database=neon" ? "neon" : "docker";
  if (args.includes("--workers") && args.includes("--no-workers")) throw new Error("Choose --workers or --no-workers.");
  return {
    target,
    production: args.includes("--production"),
    workers: !args.includes("--no-workers") && (target === "docker" || args.includes("--workers")),
    nextArgs: args.filter(arg => !["--production", "--workers", "--no-workers", ...databaseArgs].includes(arg)),
  } as const;
}

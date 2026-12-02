// Startup configuration validation (C-11, NFR-04).
// Error messages name the variable and the problem only. They never include the value.

export class ConfigError extends Error {
  constructor(public readonly problems: string[]) {
    super(`Invalid configuration: ${problems.join("; ")}`);
  }
}

export interface AppConfig {
  port: number;
}

export function validateConfig(env: NodeJS.ProcessEnv): AppConfig {
  const problems: string[] = [];

  const databaseUrl = env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    problems.push("DATABASE_URL is required");
  } else if (!/^postgres(ql)?:\/\/\S+$/i.test(databaseUrl)) {
    // Deliberately not parsed with new URL(): Cloud SQL socket URLs such as
    // postgresql://user:pass@/db?host=/cloudsql/... are valid for Prisma but not for URL.
    problems.push("DATABASE_URL must be a postgresql:// connection string");
  }

  const rawPort = env.PORT?.trim();
  let port = 3000;
  if (rawPort) {
    const parsed = Number(rawPort);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) {
      problems.push("PORT must be an integer between 0 and 65535");
    } else {
      port = parsed;
    }
  }

  if (problems.length > 0) throw new ConfigError(problems);
  return { port };
}

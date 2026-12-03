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

  const rawLoanDays = env.MAX_LOAN_DAYS?.trim();
  if (rawLoanDays && !LOAN_DAYS_PATTERN.test(rawLoanDays)) {
    problems.push("MAX_LOAN_DAYS must be a whole number of days between 1 and 999");
  }
  if (problems.length > 0) throw new ConfigError(problems);
  return { port };
}

// CHG-02 (BR-06): maximum loan duration in days. Defaults to 14. Read at call time so tests can set it.
const LOAN_DAYS_PATTERN = /^[1-9]\d{0,2}$/;
export const DEFAULT_MAX_LOAN_DAYS = 14;

export function getMaxLoanDays(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.MAX_LOAN_DAYS?.trim();
  return raw && LOAN_DAYS_PATTERN.test(raw) ? Number(raw) : DEFAULT_MAX_LOAN_DAYS;
}
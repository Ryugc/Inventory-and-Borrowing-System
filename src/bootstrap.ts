// Imported first by server.ts so configuration is checked before the app and database client load.
import { ConfigError, validateConfig } from "./config.js";

if (process.env.NODE_ENV !== "production") {
  // Local development reads .env; production gets its variables from the platform.
  try { (process as unknown as { loadEnvFile?: () => void }).loadEnvFile?.(); } catch { /* no .env file */ }
}

try {
  validateConfig(process.env);
} catch (error) {
  const detail = error instanceof ConfigError ? error.message : "Invalid configuration";
  console.error(`Startup aborted. ${detail}`);
  process.exit(1);
}

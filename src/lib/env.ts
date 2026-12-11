/** Public base URL of the app, without a trailing slash. */
export function appUrl(): string {
  // On Vercel, fall back to the project's production domain so a missing
  // APP_URL never sends OAuth or redirects to localhost.
  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const raw =
    process.env.APP_URL ||
    (vercelHost ? `https://${vercelHost}` : "http://localhost:3000");
  return raw.replace(/\/+$/, "");
}

export function isHttpsApp(): boolean {
  return appUrl().startsWith("https://");
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new ConfigError(`Missing required environment variable ${name}. See .env.example.`);
  }
  return value;
}

export function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) ? value : fallback;
}

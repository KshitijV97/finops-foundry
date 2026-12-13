import type { QboEnvironment } from "@atc/qbo-connector";

/**
 * Typed access to the instance's environment variables, all set per client by the provisioner
 * (ADR-0011). Errors name the missing variables and never print values: several are secrets.
 */
type Source = Record<string, string | undefined>;

export interface PublicEnv {
  supabaseUrl: string;
  supabaseAnonKey: string;
}

export interface ServerEnv extends PublicEnv {
  /** Bypasses RLS. Server-only: never import `lib/server/*` from a client component. */
  serviceRoleKey: string;
  slug: string;
  /** Audit/log target, e.g. "client:acme-construction". */
  target: string;
  qbo: {
    clientId: string;
    clientSecret: string;
    environment: QboEnvironment;
    webhookVerifier: string;
    /** Defaults to `<request origin>/api/qbo/callback` when unset. */
    redirectUri: string | undefined;
  };
}

function read(src: Source, names: readonly string[]): Record<string, string> {
  const missing = names.filter((n) => !src[n]);
  if (missing.length > 0) {
    throw new Error(`Missing environment variables: ${missing.join(", ")}`);
  }
  return Object.fromEntries(names.map((n) => [n, src[n] as string]));
}

export function publicEnv(src: Source = process.env): PublicEnv {
  const v = read(src, ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"]);
  return {
    supabaseUrl: v.NEXT_PUBLIC_SUPABASE_URL as string,
    supabaseAnonKey: v.NEXT_PUBLIC_SUPABASE_ANON_KEY as string,
  };
}

export function serverEnv(src: Source = process.env): ServerEnv {
  const v = read(src, [
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "ATC_INSTANCE_SLUG",
    "QBO_ENVIRONMENT",
    "QBO_CLIENT_ID",
    "QBO_CLIENT_SECRET",
    "QBO_WEBHOOK_VERIFIER",
  ]);
  const environment = v.QBO_ENVIRONMENT;
  if (environment !== "sandbox" && environment !== "production") {
    throw new Error("QBO_ENVIRONMENT must be 'sandbox' or 'production'");
  }
  const slug = v.ATC_INSTANCE_SLUG as string;
  return {
    supabaseUrl: v.NEXT_PUBLIC_SUPABASE_URL as string,
    supabaseAnonKey: v.NEXT_PUBLIC_SUPABASE_ANON_KEY as string,
    serviceRoleKey: v.SUPABASE_SERVICE_ROLE_KEY as string,
    slug,
    target: `client:${slug}`,
    qbo: {
      clientId: v.QBO_CLIENT_ID as string,
      clientSecret: v.QBO_CLIENT_SECRET as string,
      environment,
      webhookVerifier: v.QBO_WEBHOOK_VERIFIER as string,
      redirectUri: src.QBO_REDIRECT_URI || undefined,
    },
  };
}

/**
 * Builds the GitHub Actions matrix for the migration fan-out (S-08) from
 * `infra/instances.json`. Every value ends up in a workflow, so each entry is validated
 * strictly: a malformed or malicious registry entry fails the build instead of reaching a
 * shell or the wrong database.
 */
export interface MigrationTarget {
  slug: string;
  /** Supabase project ref: 20 lowercase letters. */
  supabaseRef: string;
  /** Name of the GitHub secret holding this instance's database password. */
  secret: string;
}

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const PROJECT_REF = /^[a-z]{20}$/;

export function dbPasswordSecretName(slug: string): string {
  return `DB_PASSWORD_${slug.toUpperCase().replaceAll("-", "_")}`;
}

export function buildMigrationMatrix(registryJson: string): MigrationTarget[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(registryJson);
  } catch {
    throw new Error("infra/instances.json is not valid JSON");
  }
  if (!Array.isArray(parsed)) throw new Error("infra/instances.json must be an array");

  const slugs = new Set<string>();
  const refs = new Set<string>();
  return parsed.map((raw, i) => {
    const e = (raw ?? {}) as { slug?: unknown; supabaseRef?: unknown };
    if (typeof e.slug !== "string" || !SLUG.test(e.slug) || e.slug.length > 40) {
      throw new Error(`entry ${i}: slug must be kebab-case (lowercase letters, digits, dashes)`);
    }
    if (typeof e.supabaseRef !== "string" || !PROJECT_REF.test(e.supabaseRef)) {
      throw new Error(`entry ${i} (${e.slug}): supabaseRef must be 20 lowercase letters`);
    }
    if (slugs.has(e.slug)) throw new Error(`duplicate slug ${e.slug}`);
    if (refs.has(e.supabaseRef)) throw new Error(`duplicate supabaseRef for ${e.slug}`);
    slugs.add(e.slug);
    refs.add(e.supabaseRef);
    return { slug: e.slug, supabaseRef: e.supabaseRef, secret: dbPasswordSecretName(e.slug) };
  });
}

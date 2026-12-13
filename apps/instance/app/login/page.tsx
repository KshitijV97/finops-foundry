import { safeNextPath } from "../../lib/routes.js";
import { sendMagicLink } from "./actions.js";

type Search = Promise<Record<string, string | string[] | undefined>>;

const ERRORS: Record<string, string> = {
  email: "Enter a valid email address.",
  link: "That sign-in link is invalid or has expired. Request a new one.",
};

export default async function LoginPage({ searchParams }: { searchParams: Search }) {
  const params = await searchParams;
  const one = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : undefined);
  const error = ERRORS[one("error") ?? ""];
  const next = safeNextPath(one("next"));

  return (
    <main>
      <div className="card login">
        <h1>Sign in</h1>
        <p className="muted">We'll email you a one-time sign-in link. No password needed.</p>
        {one("sent") ? (
          <output className="notice ok">
            If that address has access, a sign-in link is on its way. Check your inbox.
          </output>
        ) : null}
        {error ? (
          <p className="notice warn" role="alert">
            {error}
          </p>
        ) : null}
        <form action={sendMagicLink}>
          <input type="hidden" name="next" value={next} />
          <label htmlFor="email">Work email</label>
          <input id="email" name="email" type="email" autoComplete="email" required />
          <p>
            <button className="button" type="submit">
              Email me a sign-in link
            </button>
          </p>
        </form>
      </div>
    </main>
  );
}

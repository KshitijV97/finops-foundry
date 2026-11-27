export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/** JSON request helper. Returns null on 404 so "ensure" methods can branch on existence. */
export async function requestJson<T>(
  fetchFn: FetchLike,
  url: string,
  token: string,
  init: RequestInit = {},
): Promise<T | null> {
  const res = await fetchFn(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(init.headers as Record<string, string> | undefined),
    },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${init.method ?? "GET"} ${new URL(url).pathname} -> ${res.status}`);
  const text = await res.text();
  return (text ? JSON.parse(text) : {}) as T;
}

/** One HogQL query, with the personal API key (scope query:read). */
export async function hogql(query: string, name: string): Promise<unknown[][]> {
  const key = process.env.PERSONAL_API_KEY_POSTHOG;
  if (!key) throw new Error("clé PERSONAL_API_KEY_POSTHOG absente");

  const response = await fetch(`${posthogHost()}/api/projects/@current/query/`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: { kind: "HogQLQuery", query }, name: `admin ${name}` }),
    signal: AbortSignal.timeout(40_000),
    cache: "no-store",
  });
  if (!response.ok) {
    console.error(`admin: PostHog ${name} ${response.status}`, (await response.text()).slice(0, 300));
    throw new Error(`PostHog répond ${response.status}`);
  }
  const { results } = (await response.json()) as { results?: unknown[][] };
  if (!Array.isArray(results)) throw new Error("PostHog ne renvoie pas de résultat");
  return results;
}

/** The app talks to the ingestion host (eu.i.posthog.com); queries go to eu.posthog.com. */
export const posthogHost = () => (process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://eu.i.posthog.com").replace(".i.", ".");

/** PostHog refuses too many queries at once on one project: run them a few at a time. */
export async function inTurn<T extends readonly (() => Promise<unknown>)[]>(
  tasks: T,
  max = 3,
): Promise<{ -readonly [K in keyof T]: Awaited<ReturnType<T[K]>> }> {
  const results: unknown[] = [];
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const i = next++;
      results[i] = await tasks[i]();
    }
  };
  await Promise.all(Array.from({ length: Math.min(max, tasks.length) }, worker));
  return results as { -readonly [K in keyof T]: Awaited<ReturnType<T[K]>> };
}

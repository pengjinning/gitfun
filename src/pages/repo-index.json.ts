import { buildRepoIndex } from "../lib/load";

/**
 * `/repo-index.json` — every repo ever seen, keyed by `owner/repo`.
 * Consumed at runtime by the favourites and history islands so they can
 * turn stored IDs into cards without shipping every snapshot to the client.
 */
export async function GET() {
  const index = buildRepoIndex();
  return new Response(JSON.stringify(index), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

import rss from "@astrojs/rss";
import type { APIContext } from "astro";
import { latestSnapshot } from "../lib/load";

/**
 * RSS feed of the newest daily trending snapshot. Readers get one item per
 * repo so they can open anything interesting straight from their feed reader.
 */
export async function GET(context: APIContext) {
  const data = latestSnapshot("daily", null);
  const snapshot = data?.snapshot;
  // `context.site` omits `base`; prepend it so feed links resolve under /gitfun/.
  const base = new URL(import.meta.env.BASE_URL, context.site ?? "https://pengjinning.github.io/");

  const items = (snapshot?.repos ?? []).map((r) => ({
    title: `#${r.rank} ${r.fullName}${r.starsToday !== null ? ` (+${r.starsToday})` : ""}`,
    description: r.description ?? `${r.fullName} on GitHub Trending`,
    link: r.url,
    pubDate: snapshot ? new Date(snapshot.fetchedAt) : new Date(),
    categories: r.language ? [r.language] : [],
  }));

  return rss({
    title: "gitfun · GitHub Trending",
    description: "定期同步的 GitHub Trending 每日榜单",
    site: base,
    items,
    customData: "<language>zh-cn</language>",
    stylesheet: false,
  });
}

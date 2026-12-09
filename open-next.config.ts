import { defineCloudflareConfig } from "@opennextjs/cloudflare";

/**
 * No R2 here on purpose: the account has no payment method on file, and R2
 * will not enable without one. Music comes from the NetEase picker instead
 * (letters store a song id; the playable link is resolved at open time), and
 * pages use the default dummy incremental cache — every request re-runs the
 * Worker's full render (~500ms TTFB far from the origin), which is fine for
 * this site.
 */
export default defineCloudflareConfig({});

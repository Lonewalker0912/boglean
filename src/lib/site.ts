/** Public identity of the site, used by metadata, the sitemap and the manifest. */
export const SITE_NAME = "Boglean";
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://boglean.vercel.app").replace(/\/$/, "");
export const SITE_DESCRIPTION =
  "A multi-agent AI research desk for 16 large NSE stocks: calibrated 4-week forecasts, every claim cited and checked, rumours and prompt injections blocked, and a risk-managed paper portfolio. Education, not investment advice.";

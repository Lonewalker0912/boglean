/** The data snapshot (built by `npm run ingest`), typed. */
import type { Doc } from "./core/types";
import type { AssetInfo } from "./core/portfolio";
import { annualisedVol } from "./core/portfolio";
import docsJson from "../../data/snapshot/docs.json";
import companiesJson from "../../data/snapshot/companies.json";
import pricesJson from "../../data/snapshot/prices.json";
import metaJson from "../../data/snapshot/meta.json";

export interface CompanyInfo {
  symbol: string;
  name: string;
  sector: string;
  industry: string;
  price: number;
  currency: string;
  marketCap?: number;
  pe: number | null;
  high52?: number;
  low52?: number;
  ret1m: number;
  ret3m: number;
  ret12m: number;
  idxRet1m: number;
  idxRet3m: number;
}

export const docs = docsJson as Doc[];
export const companies = companiesJson as CompanyInfo[];
export const prices = pricesJson as Record<string, { date: string; close: number }[]>;
export const meta = metaJson as { asOf: string; index: { symbol: string; name: string }; sources: string[] };

let assetCache: Record<string, AssetInfo> | undefined;

/** Sector and annualised volatility for every company (computed once, then cached). */
export function assetInfo(): Record<string, AssetInfo> {
  assetCache ??= Object.fromEntries(companies.map((c) => [c.symbol, { sector: c.sector, vol: annualisedVol((prices[c.symbol] ?? []).map((p) => p.close)) }]));
  return assetCache;
}

import type { CompanyAnalysis } from "./agents/pipeline";
import type { Portfolio } from "./core/portfolio";
import resultsJson from "../../data/results/analysis.json";

export interface Results {
  generatedAt: string | null;
  snapshotAsOf: string | null;
  model: string | null;
  usage: { calls: number; inputTokens: number; outputTokens: number; seconds: number } | null;
  portfolio: Portfolio;
  lookback: { days: number; portfolioReturn: number; indexReturn: number | null; sharpe: number; maxDrawdown: number } | null;
  companies: Record<string, CompanyAnalysis>;
}

export const results = resultsJson as unknown as Results;

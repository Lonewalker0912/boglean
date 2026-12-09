/** Shared domain types for the research desk. */

export type DocType = "filing" | "transcript" | "results" | "news" | "social" | "macro" | "price" | "other";

export interface Doc {
  id: string;
  type: DocType;
  company?: string; // NSE symbol, e.g. "TCS"; absent for market-wide items
  source: string; // publisher / account / feed name
  date: string; // ISO date (YYYY-MM-DD) of publication
  title?: string;
  text: string;
  url?: string; // where the document can be checked
}

export interface Passage {
  docId: string;
  passageId: string; // `${docId}#p${n}`
  text: string;
}

export interface Citation {
  docId?: string; // derived from passageId when checked
  passageId: string;
  quote: string; // verbatim span the claim relies on
}

export interface Claim {
  text: string;
  citations: Citation[];
}

export type Direction = "outperform" | "underperform";

export interface Forecast {
  company: string;
  direction: Direction;
  probability: number; // P(direction happens) in [0,1]
  horizonWeeks: number;
  thesis: string;
  claims: Claim[];
}

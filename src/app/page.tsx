import Dashboard from "@/components/Dashboard";
import { companies, docs, meta } from "@/lib/data";
import { results } from "@/lib/results";

export default function Home() {
  const sources = Object.fromEntries(docs.map((d) => [d.id, { source: d.source, url: d.url, title: d.title, date: d.date, type: d.type }]));
  return <Dashboard results={results} companies={companies} sources={sources} meta={meta} />;
}

import { format } from "@/lib/dashboard/format";

export function SectionTitle({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return <div className="titlebar"><div className="eyebrow">{eyebrow}</div><h2>{title}</h2><p className="desc">{description}</p></div>;
}
export function Kpi({ label, value, detail }: { label: string; value: React.ReactNode; detail?: React.ReactNode }) {
  return <div className="card kpi"><div className="label">{label}</div><div className="value">{value}</div>{detail && <div className="small">{detail}</div>}</div>;
}
export function Card({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return <article className="card"><h3>{title}</h3>{description && <p className="desc">{description}</p>}{children}</article>;
}
export function Bars({ items, limit = 12, value = "value", label = "label" }: { items: any[]; limit?: number; value?: string; label?: string }) {
  const rows = (items || []).slice(0, limit);
  const maximum = Math.max(1, ...rows.map((item) => Number(item[value] ?? item.count) || 0));
  if (!rows.length) return <div className="empty">Aucune donnée exploitable dans cet export.</div>;
  return <div className="chart">{rows.map((item, index) => { const amount = Number(item[value] ?? item.count) || 0; return <div className="barrow" key={`${item[label]}-${index}`}><div className="barlabel" title={String(item[label])}>{String(item[label])}</div><div className="bartrack"><div className="barfill" style={{ width: `${Math.max(1, amount / maximum * 100)}%` }} /></div><div className="barvalue">{format(amount)}</div></div>; })}</div>;
}
export function DataTable({ headers, rows }: { headers: string[]; rows: React.ReactNode[][] }) {
  return <div className="tablewrap"><table><thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>)}</tbody></table></div>;
}
export const asBars = (items: any[], label = "label", value = "value") => (items || []).map((item) => ({ label: item[label], value: item[value] ?? item.count ?? 0 }));

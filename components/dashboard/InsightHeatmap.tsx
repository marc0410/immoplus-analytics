"use client";

import { useState } from "react";

export type HeatCell = { value: number; label: string; detail: string };

export function InsightHeatmap({ rows, columns, cell, ariaLabel, columnMinWidth = 88 }: {
  rows: string[];
  columns: string[];
  cell: (row: string, column: string) => HeatCell;
  ariaLabel: string;
  columnMinWidth?: number;
}) {
  const [selected, setSelected] = useState<{ row: string; column: string } | null>(null);
  const values = rows.flatMap((row) => columns.map((column) => cell(row, column).value));
  const maximum = Math.max(1, ...values);
  const current = selected && rows.includes(selected.row) && columns.includes(selected.column) ? cell(selected.row, selected.column) : null;
  return <>
    <div className="insight-matrix-scroll">
      <div className="insight-matrix" role="group" aria-label={ariaLabel} style={{ gridTemplateColumns: `minmax(120px, 1.5fr) repeat(${columns.length}, minmax(${columnMinWidth}px, 1fr))` }}>
        <span />{columns.map((column) => <strong className="insight-matrix-head" key={column}>{column}</strong>)}
        {rows.map((row) => <div className="insight-matrix-row" style={{ gridColumn: `1 / span ${columns.length + 1}`, gridTemplateColumns: `minmax(120px, 1.5fr) repeat(${columns.length}, minmax(${columnMinWidth}px, 1fr))` }} key={row}>
          <strong className="insight-matrix-name" title={row}>{row}</strong>
          {columns.map((column) => { const item = cell(row, column); const active = selected?.row === row && selected?.column === column; return <button type="button" key={column} className={active ? "active" : ""} style={{ backgroundColor: `color-mix(in srgb, var(--brand) ${Math.round(item.value / maximum * 55)}%, var(--panel2))` }} onClick={() => setSelected({ row, column })} aria-pressed={active} aria-label={`${row}, ${column} : ${item.detail}`}>{item.label}</button>; })}
        </div>)}
      </div>
    </div>
    <div className="insight-matrix-detail" aria-live="polite">{current && selected ? <><strong>{selected.row} · {selected.column}</strong><span>{current.detail}</span></> : <span>Sélectionnez une case pour voir son détail.</span>}</div>
  </>;
}

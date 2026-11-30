const numberFormat = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
export const format = (value: unknown) => numberFormat.format(Number(value) || 0);
export const xof = (value: unknown) => `${format(Math.round(Number(value) || 0))} FCFA`;
export const percent = (value: unknown) => value == null ? "—" : `${format(Number(value) * 100)} %`;

export function downloadCsv(filename: string, rows: unknown[][]) {
  const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? "").replaceAll('"', '""')}"`).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

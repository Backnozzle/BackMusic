export function formatCleanScore(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  if (Number.isNaN(num) || num <= 0) return '0';
  const rounded = Math.round(num * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

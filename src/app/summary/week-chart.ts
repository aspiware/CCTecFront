export function weekChartScale(days: readonly { total: number }[] = []): number {
  return Math.max(1, ...days.map(({ total }) => Math.abs(Number(total)) || 0));
}

export function weekBarWidth(total: number, scale: number): string {
  return `${(Math.abs(Number(total)) || 0) / scale * 100}%`;
}

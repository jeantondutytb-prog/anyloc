/** Round marks for an axis from 0: at most 5, the last one at or above the highest value. */
export function marks(highest: number): number[] {
  const rough = Math.max(highest, 1) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max([1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough && (s >= 10 || Number.isInteger(s))) ?? 10 * power, 1);
  return Array.from({ length: Math.ceil(Math.max(highest, 1) / step) + 1 }, (_, i) => i * step);
}

/** A smooth line through the points that never goes above or below them (monotone cubic). */
export function curve(points: [x: number, y: number][]): string {
  if (!points.length) return "";
  const slope = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  const tangent = points.map((_, i) => {
    const [a, b] = [slope[i - 1], slope[i]];
    if (a == null || b == null) return a ?? b ?? 0;
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  const n = (v: number) => +v.toFixed(2);
  return points.reduce((path, [x, y], i) => {
    if (!i) return `M${n(x)} ${n(y)}`;
    const [px, py] = points[i - 1];
    const third = (x - px) / 3;
    return `${path}C${n(px + third)} ${n(py + tangent[i - 1] * third)} ${n(x - third)} ${n(y - tangent[i] * third)} ${n(x)} ${n(y)}`;
  }, "");
}

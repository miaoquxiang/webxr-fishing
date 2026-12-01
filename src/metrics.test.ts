import { expect, it } from 'vitest';
import { FrameMetrics } from './metrics';
it('keeps full mode counts, percentiles, long stalls and over-budget intervals', () => {
  const metrics = new FrameMetrics();
  for (let i = 0; i < 100; i++) metrics.record('desktop', 10, 2, 16.67);
  metrics.record('desktop', 1000, 3, 16.67); metrics.record('xr', 11, 4, 11.11);
  const snapshot = metrics.snapshot() as Record<string, any>;
  expect(snapshot.desktop.interval.count).toBe(101); expect(snapshot.desktop.interval.p95).toBe(10);
  expect(snapshot.desktop.interval.max).toBe(1000); expect(snapshot.desktop.overBudget).toBe(1);
  expect(snapshot.xr.interval.count).toBe(1); expect(snapshot.xr.cpuSubmission.p95).toBe(4);
  expect(metrics.record('xr', NaN, 0, 11)).toBe(false); expect(metrics.invalid).toBe(1);
});

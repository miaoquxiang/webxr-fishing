class Distribution {
  count = 0; sum = 0; max = 0;
  private buckets = new Uint32Array(2001);
  add(value: number) {
    this.count++; this.sum += value; this.max = Math.max(this.max, value);
    this.buckets[Math.min(2000, Math.ceil(value * 4))]++;
  }
  percentile(percent: number) {
    const target = Math.ceil(this.count * percent); let count = 0;
    for (let i = 0; i < this.buckets.length; i++) { count += this.buckets[i]; if (count >= target) return i === 2000 ? Math.max(500, this.max) : i / 4; }
    return 0;
  }
  snapshot() { return { count: this.count, mean: this.count ? this.sum / this.count : 0, p50: this.percentile(0.5), p95: this.percentile(0.95), p99: this.percentile(0.99), max: this.max }; }
}
export class FrameMetrics {
  private modes = {
    desktop: { interval: new Distribution(), cpu: new Distribution(), overBudget: 0 },
    xr: { interval: new Distribution(), cpu: new Distribution(), overBudget: 0 },
  };
  invalid = 0;
  record(mode: 'desktop' | 'xr', interval: number, cpu: number, budget: number) {
    if (![interval, cpu, budget].every(Number.isFinite) || interval < 0 || cpu < 0 || budget <= 0) { this.invalid++; return false; }
    const entry = this.modes[mode]; entry.interval.add(interval); entry.cpu.add(cpu);
    if (interval > budget * 1.5) entry.overBudget++;
    return true;
  }
  snapshot() { return Object.fromEntries(Object.entries(this.modes).map(([mode, data]) => [mode, { interval: data.interval.snapshot(), cpuSubmission: data.cpu.snapshot(), overBudget: data.overBudget }])); }
}

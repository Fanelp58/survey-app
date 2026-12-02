/**
 * Deterministic / seedable random number generator (Mulberry32).
 */
export class Rng {
  public readonly seed: number | null;
  private state: number;

  constructor(seed: number | null = null) {
    this.seed = seed;
    if (seed !== null) {
      this.state = seed >>> 0;
    } else {
      this.state = (Math.random() * 0xffffffff) >>> 0;
    }
  }

  /** Uniform float in [0.0, 1.0). */
  float(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Uniform integer in [min, max] inclusive. */
  int(min: number, max: number): number {
    return min + Math.floor(this.float() * (max - min + 1));
  }

  /** Fisher-Yates shuffle returning a new array. */
  shuffle<T>(items: readonly T[]): T[] {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = this.int(0, i);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  /** Draw k distinct items without replacement. */
  sampleWithoutReplacement<T>(items: readonly T[], k: number): T[] {
    if (k <= 0) return [];
    return this.shuffle(items).slice(0, k);
  }

  /** Draw k items with replacement (duplicates preserved). */
  sampleWithReplacement<T>(items: readonly T[], k: number): T[] {
    const count = items.length;
    if (count === 0 || k <= 0) return [];
    const drawn: T[] = [];
    for (let i = 0; i < k; i++) {
      drawn.push(items[this.int(0, count - 1)]);
    }
    return drawn;
  }
}

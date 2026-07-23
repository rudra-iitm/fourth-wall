export class AnimatedValue {
  private current: number;
  private target: number;

  constructor(initial = 0, private readonly smoothing = 0.16) {
    this.current = initial;
    this.target = initial;
  }

  set(next: number): void {
    this.target = next;
  }

  snap(next: number): void {
    this.current = next;
    this.target = next;
  }

  tick(): number {
    const delta = this.target - this.current;
    if (Math.abs(delta) < 1e-4) {
      this.current = this.target;
    } else {
      this.current += delta * this.smoothing;
    }
    return this.current;
  }

  get value(): number {
    return this.current;
  }
}

export function formatFixed(digits: number, suffix = ""): (value: number) => string {
  return (value: number) => `${value.toFixed(digits)}${suffix}`;
}

/** One metre occupancy raster for *illustrative* street furniture and missing massing.
 * Existing geography always wins. Fill by scanline, including the outer pixels. */
export class LotGrid {
  private cells: Uint8Array;
  constructor(private radius: number) {
    this.cells = new Uint8Array(4 * radius * radius);
  }
  private spans(p: number[], visit: (start: number, end: number) => boolean) {
    const r = this.radius;
    let low = r,
      high = -r;
    for (let i = 1; i < p.length; i += 2) {
      low = Math.min(low, p[i]);
      high = Math.max(high, p[i]);
    }
    for (let z = Math.max(-r, Math.floor(low)); z < Math.min(r, high); z++) {
      const hits: number[] = [];
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
        const a = p[i + 1],
          b = p[j + 1];
        if (a > z + 0.5 !== b > z + 0.5) hits.push(p[i] + ((z + 0.5 - a) * (p[j] - p[i])) / (b - a));
      }
      hits.sort((a, b) => a - b);
      const row = (z + r) * 2 * r + r;
      for (let i = 0; i < hits.length; i += 2) {
        const a = Math.max(-r, Math.floor(hits[i])),
          b = Math.min(r, Math.ceil(hits[i + 1]));
        if (a < b && !visit(row + a, row + b)) return false;
      }
    }
    return true;
  }
  blockPolygon(p: number[]) {
    this.spans(p, (a, b) => {
      this.cells.fill(1, a, b);
      return true;
    });
  }
  blockLine(p: number[], width: number) {
    for (let i = 2; i < p.length; i += 2) {
      const ax = p[i - 2],
        az = p[i - 1],
        bx = p[i],
        bz = p[i + 1],
        dx = bx - ax,
        dz = bz - az;
      const l = Math.hypot(dx, dz);
      if (!l) continue;
      this.blockPolygon(rectangle((ax + bx) / 2, (az + bz) / 2, l + width, width, Math.atan2(dz, dx)));
    }
  }
  /** Test a footprint without reserving the lot. */
  overlaps(p: number[]) {
    return !this.spans(p, (start, end) => {
      for (let i = start; i < end; i++) if (this.cells[i]) return false;
      return true;
    });
  }
  claim(x: number, z: number, w: number, d: number, a: number) {
    const p = rectangle(x, z, w + 1, d + 1, a);
    if (p.some((n) => Math.abs(n) >= this.radius)) return false;
    if (this.overlaps(p)) return false;
    this.blockPolygon(p);
    return true;
  }
}
export function rectangle(x: number, z: number, w: number, d: number, a: number) {
  const u = (Math.cos(a) * w) / 2,
    v = (Math.sin(a) * w) / 2,
    m = (-Math.sin(a) * d) / 2,
    n = (Math.cos(a) * d) / 2;
  return [x - u - m, z - v - n, x + u - m, z + v - n, x + u + m, z + v + n, x - u + m, z - v + n];
}

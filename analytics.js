export function decode(data, w, h, threshold) {
  const boxes = [],
    scale = 416 / Math.max(w, h);
  let i = 0;
  for (const stride of [8, 16, 32]) {
    for (let y = 0; y < 416 / stride; y++)
      for (let x = 0; x < 416 / stride; x++, i += 85) {
        let score = data[i + 4] * data[i + 5];
        if (
          score < threshold ||
          data.subarray(i + 6, i + 85).some((p) => p > data[i + 5])
        )
          continue;
        const cx = ((x + data[i]) * stride) / scale / w,
          cy = ((y + data[i + 1]) * stride) / scale / h,
          dx = (Math.exp(data[i + 2]) * stride) / scale / w / 2,
          dy = (Math.exp(data[i + 3]) * stride) / scale / h / 2;
        const l = Math.max(0, cx - dx),
          r = Math.min(1, cx + dx),
          t = Math.max(0, cy - dy),
          b = Math.min(1, cy + dy);
        if (r > l && b > t)
          boxes.push({ l, r, t, b, score, area: (r - l) * (b - t) });
      }
  }
  const keep = [];
  for (const a of boxes.sort((a, b) => b.score - a.score)) {
    if (
      !keep.some((b) => {
        const intersection =
          Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) *
          Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
        return intersection / (a.area + b.area - intersection) > 0.45;
      })
    )
      keep.push(a);
  }
  return keep;
}
export function inside([x, y], points) {
  let hit = false;
  points.forEach(([a, b], i) => {
    const [c, d] = points[(i + 1) % points.length];
    if (b > y != d > y && x < ((c - a) * (y - b)) / (d - b) + a) hit = !hit;
  });
  return hit;
}
export function aggregate(boxes, areas) {
  const cells = {},
    zones = Object.create(null);
  for (const z of areas) if (z.kind !== "Line") zones[z.name] = 0;
  for (const { l, r, b } of boxes) {
    const p = [(l + r) / 2, b],
      k =
        Math.min(11, Math.floor(12 * b)) * 20 +
        Math.min(19, Math.floor(20 * p[0]));
    cells[k] = (cells[k] || 0) + 1;
    for (const z of areas)
      if (z.kind !== "Line" && inside(p, z.points)) zones[z.name]++;
  }
  return { cells, zones, count: boxes.length };
}
export function heat(samples) {
  const cells = Array(240).fill(0);
  for (const s of samples)
    for (const [k, v] of Object.entries(s.cells)) cells[k] += v;
  return cells;
}
// Match only adjacent frames. Discard positions after one step.
export function crossings(previous, current, lines) {
  const points = (boxes) => boxes.map((b) => [(b.l + b.r) / 2, b.b]);
  const old = points(previous),
    changes = {};
  for (const line of lines) changes[line.name] = { entries: 0, exits: 0 };
  const side = ([a, b], [c, d], [x, y]) =>
    (c - a) * (y - b) - (d - b) * (x - a);
  for (const p of points(current)) {
    let nearest = -1,
      distance = 0.15;
    old.forEach(([x, y], i) => {
      const d = Math.hypot(x - p[0], y - p[1]);
      if (d < distance) {
        nearest = i;
        distance = d;
      }
    });
    if (nearest < 0) continue;
    const [q] = old.splice(nearest, 1);
    for (const {
      points: [a, b],
      name,
    } of lines) {
      if (
        side(a, b, q) * side(a, b, p) < 0 &&
        side(p, q, a) * side(p, q, b) < 0
      )
        changes[name][side(a, b, p) > 0 ? "entries" : "exits"]++;
    }
  }
  return changes;
}

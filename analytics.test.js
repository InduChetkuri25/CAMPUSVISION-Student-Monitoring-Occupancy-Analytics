import test from "node:test";
import assert from "node:assert/strict";
import { aggregate, heat, decode } from "./analytics.js";
test("bottom center zone and boundary cell", () => {
  const s = aggregate(
    [{ l: 0.1, r: 0.2, b: 1 }],
    [
      {
        name: "Lab",
        points: [
          [0, 0],
          [1, 0],
          [1, 0.5],
          [0, 0.5],
        ],
      },
    ],
  );
  assert.equal(s.zones.Lab, 0);
  assert.equal(heat([s, s])[223], 2);
});
test("person filtering and suppression", () => {
  const d = new Float32Array(3549 * 85);
  d.set([2, 2, 1, 1, 1, 0.8]);
  d.set([1, 2, 1, 1, 1, 0.7], 85);
  d.set([4, 2, 1, 1, 1, 0.8, 0.9], 170);
  assert.equal(decode(d, 416, 416, 0.5).length, 1);
});
import { crossings } from "./analytics.js";
test("line crossings expire after one frame", () => {
  const a = [{ l: 0.4, r: 0.6, b: 0.45 }],
    b = [{ l: 0.4, r: 0.6, b: 0.55 }],
    line = [
      {
        name: "door",
        points: [
          [0, 0.5],
          [1, 0.5],
        ],
      },
    ];
  assert.equal(crossings(a, b, line).door.entries, 1);
  assert.equal(crossings(b, a, line).door.exits, 1);
  assert.equal(crossings([], a, line).door.entries, 0);
});

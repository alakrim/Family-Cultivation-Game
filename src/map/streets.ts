import { createRng } from '../../vendor/atlas/src/core/rng.js';
import type { Point } from './landscape.ts';

export const unit = 0.00019;
export interface Street {
  points: Point[];
  width: number;
}
export function district(seed: number, county: number) {
  const turn = createRng(seed + '/alignment/' + county).range(-0.55, 0.55);
  const c = Math.cos(turn),
    s = Math.sin(turn);
  const rotate = ({ x, y }: Point) => ({ x: c * x - s * y, y: s * x + c * y });
  return {
    turn,
    rotate,
    local: (p: Point, centre: Point) => {
      const x = (2 * (p.x - centre.x)) / unit,
        y = (2 * (p.y - centre.y)) / unit;
      return { x: c * x + s * y, y: c * y - s * x };
    },
  };
}

// From the administrative centre, leave by the south gate, turn onto
// the market street, then follow the side of the compound facing the
// incoming road. The county endpoint remains exact for the journey clock.
export function approach(points: Point[], seed: number, id: number) {
  const { rotate, local } = district(seed, id);
  const origin = points[0];
  const index = points.findIndex((p) => Math.hypot(p.x - origin.x, p.y - origin.y) > 0.0049);
  if (index < 0 || index > points.length - 3) return points;
  const to = local(points[index], origin);
  const side = Math.sign(to.x) || 1;
  const exit: Point[] = [{ x: 0, y: 23 }];
  const sx = side * 22;
  let normal: Point;
  if (Math.abs(to.x) > Math.abs(to.y)) {
    const y = Math.min(23, Math.max(-21, (22 * to.y) / Math.abs(to.x)));
    exit.push({ x: sx, y: 23 });
    if (y < 22) exit.push({ x: sx, y });
    normal = { x: side, y: 0 };
  } else if (to.y < 0) {
    exit.push({ x: sx, y: 23 }, { x: sx, y: -21 });
    if (Math.abs(to.x / to.y) < 0.96) exit.push({ x: (-to.x * 21) / to.y, y: -21 });
    normal = { x: 0, y: -1 };
  } else {
    if (Math.abs(to.x / to.y) > 0.05) exit.push({ x: (to.x * 22) / to.y, y: 23 });
    normal = { x: 0, y: 1 };
  }
  const last = exit.at(-1)!;
  // Ease off the frontage and meet the original bank tangent.
  const before = local(points[index - 1], origin);
  const bend = { x: last.x + 23 * normal.x, y: last.y + 23 * normal.y };
  for (let k = 1; k < 10; k++) {
    const t = k / 10,
      u = 1 - t;
    const at = (d: 'x' | 'y') =>
      u ** 3 * last[d] + 3 * u * u * t * bend[d] + 3 * u * t * t * before[d] + t ** 3 * to[d];
    exit.push({ x: at('x'), y: at('y') });
  }
  return [
    origin,
    ...exit.map(rotate).map(({ x, y }) => ({ x: origin.x + x * unit * 0.5, y: origin.y + y * unit * 0.5 })),
    ...points.slice(index),
  ];
}

export function distanceToStreet(p: Point, street: Street) {
  const path = street.points;
  let d = Infinity;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i];
    const x = b.x - a.x,
      y = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.y - a.y) * y) / (x * x + y * y || 1)));
    d = Math.min(d, (p.x - a.x - t * x) ** 2 + (p.y - a.y - t * y) ** 2);
  }
  return Math.sqrt(d) - street.width * 0.5;
}

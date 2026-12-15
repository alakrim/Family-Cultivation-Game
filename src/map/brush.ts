import { cursor } from '../sim/util.ts';

// Paint twelve silhouettes once. The joints follow the trunk, then break
// into lateral fans and finally small clusters of wet and dry brush marks.
export function brushTrees() {
  const page = document.createElement('canvas');
  page.width = 1024;
  page.height = 768;
  const c = page.getContext('2d')!;
  const pigments = [
    ['#132f2c', '#204638', '#3b6445', '#6a8551', '#9aae64'],
    ['#102e2e', '#164237', '#2f6148', '#497957', '#84a36c'],
    ['#223526', '#5c3622', '#98391c', '#c65622', '#f2983a'],
    ['#633d43', '#a04f4e', '#d98074', '#eead95', '#ffddbf'],
  ];
  for (let k = 0; k < 12; k++) {
    const rng = cursor(413, 'pine', k),
      r = () => rng.next() / 4294967296;
    const slender = k >= 4 && k < 8,
      flower = k > 7;
    const colours = pigments[k < 8 ? k % 2 : k < 10 ? 2 : 3];
    c.save();
    c.translate((k % 4) * 256, Math.floor(k / 4) * 256);
    c.beginPath();
    c.rect(3, 3, 250, 250);
    c.clip();
    c.lineCap = 'round';
    const washes: { x: number; y: number; size: number }[] = [];
    function bough(x: number, y: number, dx: number, dy: number, w: number, order: number) {
      const u = x + dx,
        v = y + dy,
        bow = (r() - 0.5) * Math.abs(dy) * 0.8;
      const mx = x + dx * 0.42 + bow,
        my = y + dy * 0.57;
      for (let j = 0; j < 2; j++) {
        c.strokeStyle = j ? '#806345' : '#302b23';
        c.lineWidth = j ? w * 0.28 : w;
        c.beginPath();
        c.moveTo(x - j * w * 0.23, y);
        c.quadraticCurveTo(mx - j * w * 0.23, my, u, v);
        c.stroke();
      }
      if (order) {
        for (let j = 0; j < 3; j++) {
          const a = (j - 1) * 0.86 + (r() - 0.5) * 0.49;
          bough(
            u,
            v,
            0.44 * dx + Math.sin(a) * 20 * order,
            (r() * 0.63 + 0.41) * dy * 0.63 - 4,
            w * 0.49,
            order - 1,
          );
        }
      } else washes.push({ x: u, y: v, size: (slender ? 12 : 19) * (r() * 0.54 + 0.74) });
    }
    let x = 128,
      y = 248;
    const lean = (r() - 0.5) * 4;
    for (let b = 0; b < 10; b++) {
      const side = b % 2 ? 1 : -1;
      const dx = lean + side * r() * (slender ? 2 : 6);
      bough(x, y, dx, -19, 10 - b * 0.91, 0);
      washes.pop();
      x += dx;
      y -= 19;
      if (b < (slender ? 1 : 3)) continue;
      const reach = (slender ? 32 : 71) * (1 - (b - 2) * 0.105) * (0.67 + r() * 0.44);
      bough(x, y, side * reach, -(flower ? 17 : 5) - r() * 15, 4 - b * 0.28, slender ? 1 : 2);
    }
    bough(x, y, (r() - 0.5) * 23, -16, 2, 1);
    washes.sort((a, b) => b.y - a.y);
    for (const { x, y, size } of washes) {
      const squash = flower ? 0.83 : 0.55;
      for (let i = 0; i < 34; i++) {
        const t = 6.28 * r(),
          radius = Math.sqrt(r()) * size;
        const dx = radius * Math.cos(t),
          dy = radius * Math.sin(t) * squash;
        const shade = Math.min(
          4,
          Math.max(0, Math.floor((1.15 - dy / size - (dx / size) * 0.28 - y / 280 + r() * 0.52) * 2.1)),
        );
        c.fillStyle = colours[shade];
        c.globalAlpha = 0.6 + r() * 0.4;
        c.beginPath();
        const s = i < 9 ? size * (0.32 + r() * 0.42) : 0.9 + r() * 3.8;
        c.ellipse(x + dx, y + dy, s, s * (0.42 + 0.47 * r()), (r() - 0.5) * 1.5, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.restore();
  }
  return page;
}

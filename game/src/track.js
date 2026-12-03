// Bayline Street Circuit: a closed loop through a day-time city.
// The track is a Catmull-Rom spline through control points, sampled into a
// dense polyline with an arc-length table so cars, laps and the minimap all
// share one notion of "how far around the circuit".

const Track = (() => {
  const CONTROL = [
    [420, 1380], [900, 1420], [1420, 1380], [1900, 1330], [2220, 1180],
    [2340, 900], [2300, 600], [2120, 380], [1780, 300], [1420, 330],
    [1180, 250], [880, 300], [560, 270], [330, 420], [250, 700],
    [280, 1000], [330, 1220],
  ];
  const HALF_WIDTH = 54;
  const WORLD_W = 2600;
  const WORLD_H = 1700;
  const SEGMENTS_PER_SPAN = 28;

  // Catmull-Rom sample of one span, p1 -> p2.
  function catmullRom(p0, p1, p2, p3, t) {
    const t2 = t * t;
    const t3 = t2 * t;
    return [
      0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
      0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
    ];
  }

  // Dense centreline points (closed loop) and per-point arc lengths.
  const points = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let s = 0; s < SEGMENTS_PER_SPAN; s++) {
      points.push(catmullRom(p0, p1, p2, p3, s / SEGMENTS_PER_SPAN));
    }
  }
  const count = points.length;
  const cumLen = new Float64Array(count + 1);
  for (let i = 0; i < count; i++) {
    const a = points[i];
    const b = points[(i + 1) % count];
    cumLen[i + 1] = cumLen[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const totalLength = cumLen[count];

  // Sharp-corner flags: used for red/white curbs and AI braking.
  const corner = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    const a = points[(i - 6 + count) % count];
    const b = points[(i + 6) % count];
    const angA = Math.atan2(points[i][1] - a[1], points[i][0] - a[0]);
    const angB = Math.atan2(b[1] - points[i][1], b[0] - points[i][0]);
    let d = angB - angA;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    corner[i] = Math.abs(d) > 0.28 ? 1 : 0;
  }

  // Gate arc positions: start/finish at 0, then quarters of the lap.
  const gates = [0.25 * totalLength, 0.5 * totalLength, 0.75 * totalLength];

  function pointAt(u) {
    let uu = u % totalLength;
    if (uu < 0) uu += totalLength;
    let lo = 0;
    let hi = count;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (cumLen[mid] <= uu) lo = mid; else hi = mid;
    }
    const segLen = cumLen[lo + 1] - cumLen[lo];
    const f = segLen > 0 ? (uu - cumLen[lo]) / segLen : 0;
    const a = points[lo];
    const b = points[(lo + 1) % count];
    const x = a[0] + (b[0] - a[0]) * f;
    const y = a[1] + (b[1] - a[1]) * f;
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    return { x, y, angle, index: lo };
  }

  function wrapIndex(i) {
    let r = i % count;
    if (r < 0) r += count;
    return r;
  }

  // Nearest centreline segment to (x, y), searched around a hint index so it
  // stays cheap and stable while a car moves along the loop.
  function nearest(x, y, hint) {
    let bestDist = Infinity;
    let best = null;
    for (let k = -14; k <= 14; k++) {
      const i = wrapIndex(hint + k);
      const a = points[i];
      const b = points[(i + 1) % count];
      const abx = b[0] - a[0];
      const aby = b[1] - a[1];
      const len2 = abx * abx + aby * aby;
      let t = len2 > 0 ? ((x - a[0]) * abx + (y - a[1]) * aby) / len2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = a[0] + abx * t;
      const py = a[1] + aby * t;
      const d = Math.hypot(x - px, y - py);
      if (d < bestDist) {
        bestDist = d;
        best = { index: i, dist: d, px, py, u: cumLen[i] + t * Math.sqrt(len2) };
      }
    }
    return best;
  }

  // Full scan, used only when the local window has lost the car.
  function nearestFull(x, y) {
    let bestDist = Infinity;
    let best = null;
    for (let i = 0; i < count; i++) {
      const a = points[i];
      const b = points[(i + 1) % count];
      const abx = b[0] - a[0];
      const aby = b[1] - a[1];
      const len2 = abx * abx + aby * aby;
      let t = len2 > 0 ? ((x - a[0]) * abx + (y - a[1]) * aby) / len2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = a[0] + abx * t;
      const py = a[1] + aby * t;
      const d = Math.hypot(x - px, y - py);
      if (d < bestDist) {
        bestDist = d;
        best = { index: i, dist: d, px, py, u: cumLen[i] + t * Math.sqrt(len2) };
      }
    }
    return best;
  }

  // Deterministic city: a fixed hash of grid coordinates decides each block,
  // so the city never changes between runs and needs no random numbers.
  function hash2(ix, iy) {
    let h = (ix * 374761393 + iy * 668265263) ^ 0x5bf03635;
    h = (h ^ (h >> 13)) * 1274126177;
    return ((h ^ (h >> 16)) >>> 0) / 4294967295;
  }

  const BUILDING_COLORS = ['#7d8aa0', '#8a7f72', '#6e7f8c', '#93857a', '#7a7468', '#5f7486'];
  const buildings = [];
  const parks = [];
  const CELL = 170;
  for (let gx = 0; gx < Math.ceil(WORLD_W / CELL); gx++) {
    for (let gy = 0; gy < Math.ceil(WORLD_H / CELL); gy++) {
      const cx = gx * CELL + CELL / 2;
      const cy = gy * CELL + CELL / 2;
      // Coarse full scan once at load: keep blocks clear of the road.
      let minD = Infinity;
      for (let i = 0; i < count; i += 4) {
        const d = Math.hypot(points[i][0] - cx, points[i][1] - cy);
        if (d < minD) minD = d;
      }
      if (minD < 150) continue;
      const r = hash2(gx, gy);
      if (r < 0.16) {
        parks.push({ x: cx - 58, y: cy - 48, w: 116, h: 96 });
      } else {
        const w = 62 + hash2(gx + 31, gy) * 52;
        const h = 52 + hash2(gx, gy + 17) * 46;
        buildings.push({
          x: cx - w / 2, y: cy - h / 2, w, h,
          color: BUILDING_COLORS[Math.floor(hash2(gx + 7, gy + 3) * BUILDING_COLORS.length)],
          roof: hash2(gx + 11, gy + 5) > 0.5,
        });
      }
    }
  }

  return {
    points, count, cumLen, totalLength, corner, gates,
    HALF_WIDTH, WORLD_W, WORLD_H,
    pointAt, nearest, nearestFull, wrapIndex, buildings, parks,
    startPoint: points[0],
    startAngle: Math.atan2(points[1][1] - points[0][1], points[1][0] - points[0][0]),
  };
})();

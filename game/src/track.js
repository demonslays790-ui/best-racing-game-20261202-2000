// The circuit: a closed Catmull-Rom spline through the control points,
// sampled into a dense polyline with a distance table, plus everything the
// race needs to know about the loop — nearest point, curvature ahead,
// checkpoints, boost pads and the start/finish grid.
import { BOOST_LENGTH, BOOST_SPOTS, CHECKPOINT_COUNT, TRACK_HALF_WIDTH, TRACK_POINTS, TRACK_SAMPLES } from './config.js';

/** One Catmull-Rom segment between p1 and p2, eased by p0 and p3. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples() {
  const points = [];
  const n = TRACK_POINTS.length;
  const per = Math.max(4, Math.floor(TRACK_SAMPLES / n));
  for (let i = 0; i < n; i += 1) {
    const p0 = TRACK_POINTS[(i - 1 + n) % n];
    const p1 = TRACK_POINTS[i];
    const p2 = TRACK_POINTS[(i + 1) % n];
    const p3 = TRACK_POINTS[(i + 2) % n];
    for (let k = 0; k < per; k += 1) points.push(catmullRom(p0, p1, p2, p3, k / per));
  }
  // Cumulative distance along the loop, so progress is measured in pixels.
  const dist = [0];
  for (let i = 1; i <= points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i % points.length];
    dist.push(dist[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  return { points, dist, length: dist[points.length] };
}

export function createTrack() {
  const { points, dist, length } = buildSamples();
  const count = points.length;

  // Heading of the centreline at each sample, from its neighbours.
  const heading = points.map((_, i) => {
    const a = points[(i - 2 + count) % count];
    const b = points[(i + 2) % count];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  });

  // Curvature ahead: the heading change over the next ~260 px, signed.
  // The AI brakes on it; the renderer uses it to place tyre stacks.
  function curvatureAhead(index, aheadPx) {
    const ahead = Math.max(8, Math.round((aheadPx / length) * count));
    let turn = heading[(index + ahead) % count] - heading[index];
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    return turn;
  }

  // Nearest sample to (x, y), searching a window around a previous index
  // (cars move continuously, so the window is always right) with a full
  // scan only when no hint is given.
  function nearest(x, y, hint) {
    if (hint === undefined || hint === null) {
      let best = 0;
      let bestD = Infinity;
      for (let i = 0; i < count; i += 1) {
        const dx = points[i][0] - x;
        const dy = points[i][1] - y;
        const d = dx * dx + dy * dy;
        if (d < bestD) { bestD = d; best = i; }
      }
      return { index: best, distance: Math.sqrt(bestD) };
    }
    let best = hint;
    let bestD = Infinity;
    for (let k = -60; k <= 60; k += 1) {
      const i = (hint + k + count) % count;
      const dx = points[i][0] - x;
      const dy = points[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
    return { index: best, distance: Math.sqrt(bestD) };
  }

  // Signed distance from the centreline: positive to the left of travel.
  function signedOffset(x, y, index) {
    const h = heading[index];
    const dx = x - points[index][0];
    const dy = y - points[index][1];
    return -dx * Math.sin(h) + dy * Math.cos(h);
  }

  const checkpoints = [];
  for (let c = 0; c < CHECKPOINT_COUNT; c += 1) {
    checkpoints.push(Math.floor((c / CHECKPOINT_COUNT) * count));
  }
  const boosts = BOOST_SPOTS.map((f) => ({
    start: Math.floor(f * count),
    lengthPx: BOOST_LENGTH,
  }));

  // Grid slots: two columns behind the start line, player at the back so
  // the start shot shows the field ahead of the camera car.
  function gridSlot(slot) {
    const row = Math.floor(slot / 2);
    const col = slot % 2;
    const back = 70 + row * 62;
    const side = col === 0 ? -46 : 46;
    const s = ((-back / length) * count + count) % count;
    const idx = Math.floor(s);
    const h = heading[idx];
    const px = points[idx][0] + Math.cos(h + Math.PI / 2) * side;
    const py = points[idx][1] + Math.sin(h + Math.PI / 2) * side;
    return { x: px, y: py, angle: h };
  }

  return {
    points, dist, length, count, heading, halfWidth: TRACK_HALF_WIDTH,
    checkpoints, boosts,
    nearest, signedOffset, curvatureAhead, gridSlot,
    pointAt(index) { return points[((index % count) + count) % count]; },
    distanceAt(index) { return dist[((index % count) + count) % count]; },
  };
}

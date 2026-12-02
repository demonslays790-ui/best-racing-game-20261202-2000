// The rival drivers and the screenshot autopilot: the same steering brain
// drives both. It looks ahead along the centreline, aims for a point past
// the next corner, brakes for the bend it can see coming, and holds a
// per-car racing line offset so the field spreads across the track.
import { CAR } from './config.js';

/** Wrap an angle difference to (-PI, PI]. */
function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

/**
 * Drive `car` around `track` for one step. `offset` is the car's lateral
 * racing-line offset in pixels; `pace` scales its corner speed. Returns a
 * drive command { throttle, brake, steer, drift } for stepCar.
 */
export function driveCar(car, track, offset, pace) {
  const lookPx = 190 + car.speed * 0.55;
  const lookSamples = Math.max(6, Math.round((lookPx / track.length) * track.count));
  const targetIndex = (car.nearestIndex + lookSamples) % track.count;
  const target = track.pointAt(targetIndex);
  const h = track.heading[targetIndex];
  // The racing line stays well inside the asphalt: a target past the kerb
  // would steer the car off the track on the inside of a corner.
  const line = Math.max(-55, Math.min(55, offset));
  const tx = target[0] + Math.cos(h + Math.PI / 2) * line;
  const ty = target[1] + Math.sin(h + Math.PI / 2) * line;

  const want = Math.atan2(ty - car.y, tx - car.x);
  const diff = wrapAngle(want - car.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Corner speed: the sharper the bend ahead, the slower the target.
  const bend = Math.abs(track.curvatureAhead(car.nearestIndex, 320));
  const cornerSpeed = 640 - Math.min(430, bend * 620);
  const targetSpeed = Math.min(CAR.maxSpeed * car.skill, cornerSpeed) * pace;
  const forward = car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);

  let throttle = 0;
  let brake = 0;
  if (forward < targetSpeed) throttle = 1;
  else if (forward > targetSpeed + 40) brake = 0.85;

  // Drift the hairpin: handbrake when the bend is sharp and we are quick.
  const drift = bend > 0.62 && forward > 330 && Math.abs(diff) > 0.25;
  return { throttle, brake, steer, drift };
}

/**
 * A per-car racing line: each rival holds a different offset so they do
 * not stack on the centreline, with a little weave on the straights.
 */
export function lineOffset(car, seedOffset, time) {
  const weave = Math.sin(time * 0.7 + seedOffset * 3.1) * 12;
  return seedOffset + weave;
}

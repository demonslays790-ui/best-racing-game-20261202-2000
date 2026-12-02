// One race car: position, heading and a velocity vector, driven by arcade
// physics. Forward speed is the velocity along the nose; sideways speed is
// scrubbed by grip, weakly while drifting, so a handbrake turn slides the
// tail out and leaves skid marks. Off the asphalt the car bogs down; the
// track edge is a soft wall that bounces the car back onto the circuit.
import { BOOST_TIME, CAR } from './config.js';

export function createCar(racer, x, y, angle) {
  return {
    name: racer.name,
    number: racer.number,
    color: racer.color,
    dark: racer.dark,
    skill: racer.skill,
    x, y, angle,
    vx: 0, vy: 0,
    steer: 0,
    drifting: false,
    offTrack: false,
    boostTimer: 0,
    boostReady: true,
    lap: 0,
    checkpoint: 0,
    nearestIndex: 0,
    progress: 0,
    finished: false,
    finishTime: 0,
    lapStart: 0,
    lapTimes: [],
    bestLap: 0,
    wrongWay: false,
    speed: 0,
  };
}

/**
 * Advance one car one fixed step.
 * `drive` is { throttle: 0..1, brake: 0..1, steer: -1..1, drift: boolean }.
 * `track` supplies nearest() and signedOffset(). Returns events the world
 * cares about: whether the car is skidding, and whether it just hit a wall.
 */
export function stepCar(car, drive, track, dt) {
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  let forward = car.vx * fx + car.vy * fy;
  let lateral = -car.vx * fy + car.vy * fx;

  const near = track.nearest(car.x, car.y, car.nearestIndex);
  car.nearestIndex = near.index;
  const offset = track.signedOffset(car.x, car.y, near.index);
  car.offTrack = Math.abs(offset) > track.halfWidth - 18;

  // Steering: sharper at low speed, steadier at full tilt; drifting swings
  // the nose faster while the velocity keeps its old line.
  const speedFactor = Math.min(1, Math.abs(forward) / 240 + 0.25);
  const steerRate = CAR.turnRate * speedFactor * (drive.drift ? 1.45 : 1);
  car.angle += drive.steer * steerRate * dt * (forward >= 0 ? 1 : -1);
  car.steer = drive.steer;
  car.drifting = drive.drift && Math.abs(forward) > 200;

  const maxSpeed = car.boostTimer > 0 ? CAR.boostMaxSpeed : CAR.maxSpeed * car.skill;
  if (car.boostTimer > 0) car.boostTimer -= dt;

  // Engine and brakes along the nose.
  if (drive.throttle > 0 && forward < maxSpeed) {
    const accel = car.boostTimer > 0 ? CAR.boostAccel : CAR.accel;
    forward += accel * drive.throttle * dt * (1 - Math.max(0, forward) / (maxSpeed * 1.15));
  }
  if (drive.brake > 0) {
    if (forward > 20) forward -= CAR.brake * drive.brake * dt;
    else forward -= CAR.accel * 0.45 * drive.brake * dt; // reverse
    if (forward < -CAR.reverseMax) forward = -CAR.reverseMax;
  }

  // Drag, heavier off the asphalt, and a hard cap on grass speed.
  const drag = CAR.drag + (car.offTrack ? CAR.offTrackDrag : 0);
  forward -= forward * drag * dt;
  if (car.offTrack && forward > CAR.offTrackMaxSpeed) {
    forward -= (forward - CAR.offTrackMaxSpeed) * 4 * dt;
  }

  // Grip kills sideways velocity; drifting lets it live, which is the slide.
  const grip = car.drifting ? CAR.driftGrip : CAR.grip;
  lateral -= lateral * Math.min(1, grip * dt);

  const nx = Math.cos(car.angle);
  const ny = Math.sin(car.angle);
  car.vx = nx * forward - ny * lateral;
  car.vy = ny * forward + nx * lateral;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);

  // Track edge: a soft wall just past the kerb. Push the car back inside
  // and bleed the outward velocity, so hitting the edge costs speed.
  const after = track.nearest(car.x, car.y, car.nearestIndex);
  car.nearestIndex = after.index;
  const off2 = track.signedOffset(car.x, car.y, after.index);
  const limit = track.halfWidth + 85;
  let hitWall = false;
  if (Math.abs(off2) > limit) {
    const h = track.heading[after.index];
    const px = -Math.sin(h);
    const py = Math.cos(h);
    const excess = Math.abs(off2) - limit;
    const sign = off2 > 0 ? 1 : -1;
    car.x -= px * sign * excess;
    car.y -= py * sign * excess;
    const outward = car.vx * px * sign + car.vy * py * sign;
    if (outward > 0) {
      car.vx -= px * sign * outward * 1.4;
      car.vy -= py * sign * outward * 1.4;
      hitWall = true;
    }
  }

  const skidding = car.drifting || (Math.abs(lateral) > 140 && car.speed > 260);
  return { skidding, hitWall, offTrack: car.offTrack };
}

/** A boost pad under the car: refill the timer and light the HUD. */
export function giveBoost(car) {
  car.boostTimer = BOOST_TIME;
}

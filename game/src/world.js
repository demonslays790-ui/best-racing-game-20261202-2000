// The race itself: the grid, the countdown, laps, checkpoints, boost pads,
// car-to-car bumps, positions and the clock. It owns every car and the
// effects (skid marks, smoke, sparks) the renderer draws.
import { CAR, CHECKPOINT_COUNT, RACER_COUNT, RACERS, TOTAL_LAPS } from './config.js';
import { createCar, giveBoost, stepCar } from './car.js';
import { createTrack } from './track.js';
import { driveCar, lineOffset } from './ai.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_FINISH = 'finish';

const COUNTDOWN_SECONDS = 3;
const MAX_SKIDS = 900;
const PLAYER_INDEX = 5;

export function createWorld(random) {
  const track = createTrack();
  const state = {
    track,
    cars: [],
    screen: SCREEN_TITLE,
    countdown: 0,
    countdownShown: 4,
    time: 0,
    raceTime: 0,
    message: '',
    messageTimer: 0,
    skids: [],
    smoke: [],
    sparks: [],
    positions: [],
    playerFinished: false,
    playerFinishTime: 0,
    results: [],
  };

  // Grid order is fixed: rivals ahead, the player last, so the opening
  // shot shows the field the player has to chase down.
  function placeOnGrid() {
    const order = [1, 2, 3, 4, 5, 0];
    state.cars = order.map((racerIndex, slot) => {
      const def = RACERS[racerIndex];
      const pose = track.gridSlot(slot);
      const car = createCar(def, pose.x, pose.y, pose.angle);
      car.nearestIndex = track.count - 1;
      car.progress = -slot * 62;
      return car;
    });
  }

  function reset() {
    state.skids = [];
    state.smoke = [];
    state.sparks = [];
    state.positions = [];
    state.results = [];
    state.raceTime = 0;
    state.time = 0;
    state.message = '';
    state.messageTimer = 0;
    state.playerFinished = false;
    state.playerFinishTime = 0;
    state.countdown = 0;
    state.countdownShown = 4;
    placeOnGrid();
    state.screen = SCREEN_TITLE;
  }

  function startCountdown() {
    for (const car of state.cars) {
      car.lap = 0;
      car.checkpoint = 0;
      car.finished = false;
      car.finishTime = 0;
      car.lapTimes = [];
      car.bestLap = 0;
      car.lapStart = 0;
      car.vx = 0;
      car.vy = 0;
      car.boostTimer = 0;
    }
    state.countdown = COUNTDOWN_SECONDS;
    state.countdownShown = 4;
    state.screen = SCREEN_COUNTDOWN;
    state.raceTime = 0;
  }

  function showMessage(text, seconds) {
    state.message = text;
    state.messageTimer = seconds;
  }

  /** Total race progress: laps done plus distance along the current lap.
   *  A finished car's progress freezes at the flag, so the places behind
   *  the results table never shuffle while the field comes home. */
  function carProgress(car) {
    if (car.finished) return car.finishProgress;
    return car.lap * track.length + track.distanceAt(car.nearestIndex);
  }

  function updatePositions() {
    // Finished cars rank by finish time (the order they took the flag);
    // the rest rank by race progress. That keeps the HUD place and the
    // results table in agreement once cars start finishing.
    const ranked = [...state.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return carProgress(b) - carProgress(a);
    });
    state.positions = ranked.map((car) => car.name);
    for (let i = 0; i < ranked.length; i += 1) ranked[i].place = i + 1;
  }

  function carAtBoost(car) {
    const s = track.distanceAt(car.nearestIndex);
    for (const pad of track.boosts) {
      const startDist = track.distanceAt(pad.start);
      const rel = (s - startDist + track.length) % track.length;
      if (rel < pad.lengthPx && car.boostTimer <= 0) return true;
    }
    return false;
  }

  /** Pass the next checkpoint gate when the car drives through it. */
  function crossCheckpoint(car) {
    const next = track.checkpoints[car.checkpoint % CHECKPOINT_COUNT];
    const diff = (car.nearestIndex - next + track.count) % track.count;
    if (diff < 40) car.checkpoint += 1;
  }

  function finishCar(car) {
    car.finished = true;
    car.finishTime = state.raceTime;
    car.finishProgress = car.lap * track.length + track.distanceAt(car.nearestIndex);
    if (car.name === 'YOU') {
      state.playerFinished = true;
      state.playerFinishTime = state.raceTime;
      updatePositions();
      showMessage(`FINISH — P${car.place} / ${RACER_COUNT}`, 3);
    }
  }

  /** A lap counts only after every checkpoint gate, then the start line. */
  function checkLap(car) {
    const s = track.distanceAt(car.nearestIndex);
    if (car.checkpoint < CHECKPOINT_COUNT || s >= 120) return;
    const lapTime = state.raceTime - car.lapStart;
    if (car.lapStart > 0 && lapTime > 10 && lapTime < 300) {
      car.lapTimes.push(lapTime);
      if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
    }
    car.lap += 1;
    car.checkpoint = 0;
    car.lapStart = state.raceTime;
    if (car.lap >= TOTAL_LAPS) {
      finishCar(car);
    } else if (car === state.cars[PLAYER_INDEX]) {
      if (car.lap === TOTAL_LAPS - 1) showMessage('FINAL LAP', 2.2);
      else showMessage(`LAP ${car.lap + 1} / ${TOTAL_LAPS}`, 1.6);
    }
  }

  function stepRace(drive, dt) {
    state.raceTime += dt;
    state.time += dt;
    if (state.messageTimer > 0) state.messageTimer -= dt;

    const player = state.cars[PLAYER_INDEX];
    for (let i = 0; i < state.cars.length; i += 1) {
      const car = state.cars[i];
      let cmd;
      if (i === PLAYER_INDEX) {
        // After finishing, the player car cruises on autopilot while the
        // rest of the field comes home.
        cmd = car.finished
          ? driveCar(car, track, 0, 0.85)
          : drive;
      } else {
        if (car.finished) continue;
        const offset = lineOffset(car, (i - 2.5) * 16, state.time);
        // Rubber-band: a rival far behind gets a nudge, one far ahead eases.
        const gap = carProgress(player) - carProgress(car);
        const pace = gap > 900 ? 1.04 : gap < -900 ? 0.97 : 1;
        cmd = driveCar(car, track, offset, pace);
      }
      const beforeX = car.x;
      const beforeY = car.y;
      const ev = stepCar(car, cmd, track, dt);
      if (ev.skidding) {
        const bx = car.x - Math.cos(car.angle) * (CAR.length / 2 - 4);
        const by = car.y - Math.sin(car.angle) * (CAR.length / 2 - 4);
        state.skids.push({ x1: beforeX, y1: beforeY, x2: bx, y2: by, life: 1 });
        if (state.skids.length > MAX_SKIDS) state.skids.splice(0, state.skids.length - MAX_SKIDS);
        if (state.smoke.length < 240 && random.next() < 0.5) {
          state.smoke.push({
            x: bx, y: by,
            vx: (random.next() - 0.5) * 30, vy: (random.next() - 0.5) * 30,
            life: 0.7, size: 5 + random.next() * 7,
          });
        }
      }
      if (ev.hitWall && state.sparks.length < 120) {
        for (let k = 0; k < 6; k += 1) {
          state.sparks.push({
            x: car.x, y: car.y,
            vx: (random.next() - 0.5) * 260, vy: (random.next() - 0.5) * 260,
            life: 0.35,
          });
        }
      }
      if (i === PLAYER_INDEX && !car.finished && carAtBoost(car)) {
        giveBoost(car);
        showMessage('BOOST!', 0.9);
      }
    }

    // Car-to-car bumps: push overlapping cars apart and trade a little speed.
    for (let i = 0; i < state.cars.length; i += 1) {
      for (let j = i + 1; j < state.cars.length; j += 1) {
        const a = state.cars[i];
        const b = state.cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = 44;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const ux = dx / d;
          const uy = dy / d;
          a.x -= ux * push;
          a.y -= uy * push;
          b.x += ux * push;
          b.y += uy * push;
          const avx = a.vx;
          const avy = a.vy;
          a.vx = a.vx * 0.65 + b.vx * 0.35;
          a.vy = a.vy * 0.65 + b.vy * 0.35;
          b.vx = b.vx * 0.65 + avx * 0.35;
          b.vy = b.vy * 0.65 + avy * 0.35;
        }
      }
    }

    // Laps: a car must pass every checkpoint, then cross the start line.
    // Every second the nearest-sample lookup is re-anchored with a full
    // scan, so a car that bounces or cuts across the infield cannot latch
    // onto the wrong arm of the loop and miss its gates.
    state.stepCount = (state.stepCount || 0) + 1;
    if (state.stepCount % 60 === 0) {
      for (const car of state.cars) {
        if (!car.finished) car.nearestIndex = track.nearest(car.x, car.y, null).index;
      }
    }
    for (const car of state.cars) {
      if (car.finished) continue;
      crossCheckpoint(car);
      checkLap(car);
      // Wrong way: moving against the centreline heading while on track.
      const h = track.heading[car.nearestIndex];
      const fwd = car.vx * Math.cos(h) + car.vy * Math.sin(h);
      car.wrongWay = fwd < -120 && !car.offTrack;
    }

    // Fade effects.
    for (const skid of state.skids) skid.life -= dt * 0.05;
    state.skids = state.skids.filter((s) => s.life > 0.15);
    for (const p of state.smoke) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; p.size += 14 * dt; }
    state.smoke = state.smoke.filter((p) => p.life > 0);
    for (const p of state.sparks) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
    state.sparks = state.sparks.filter((p) => p.life > 0);

    updatePositions();
    const allDone = state.cars.every((c) => c.finished);
    const playerDoneLongAgo = state.playerFinished && state.raceTime > state.playerFinishTime + 25;
    if (allDone || playerDoneLongAgo) {
      state.screen = SCREEN_FINISH;
      state.message = '';
      state.messageTimer = 0;
      state.results = [...state.cars].sort((a, b) => (a.finishTime || Infinity) - (b.finishTime || Infinity));
    }
  }

  function step(drive, dt) {
    if (state.screen === SCREEN_COUNTDOWN) {
      state.countdown -= dt;
      state.countdownShown = Math.ceil(state.countdown);
      if (state.countdown <= 0) {
        state.screen = SCREEN_RACE;
        state.raceTime = 0;
        for (const car of state.cars) car.lapStart = 0;
        showMessage('GO!', 1.2);
      }
      return;
    }
    if (state.screen === SCREEN_RACE) stepRace(drive, dt);
  }

  reset();
  return {
    state,
    reset,
    startCountdown,
    step,
    showMessage,
    carProgress,
    updatePositions,
    player() { return state.cars[PLAYER_INDEX]; },
  };
}

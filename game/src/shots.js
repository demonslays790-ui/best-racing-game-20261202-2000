// The screenshot scenes behind ?shot=start|play|drift|finish. Each one
// plays the real race forward from a fresh grid with the autopilot driving
// the player car, so every frame is what a real race looks like — the same
// seed always stages the same frame.
import { STEP } from './config.js';
import { driveCar } from './ai.js';
import { SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_RACE } from './world.js';

const ZERO_DRIVE = { throttle: 0, brake: 0, steer: 0, drift: false };

/** Step the world through its countdown into the race. */
function runCountdown(world) {
  let guard = 0;
  while (world.state.screen === SCREEN_COUNTDOWN && guard < 600) {
    world.step(ZERO_DRIVE, STEP);
    guard += 1;
  }
}

/** One race step with the autopilot driving the player car. */
function autopilotStep(world) {
  const player = world.player();
  const drive = driveCar(player, world.state.track, 0, 1.0);
  world.step(drive, STEP);
}

export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'drift' && name !== 'finish') {
    // Start: the grid, two lights lit, the field ahead of the player.
    world.startCountdown();
    world.state.countdown = 2.4;
    world.state.countdownShown = 2;
    return { screen: SCREEN_COUNTDOWN, best: 0 };
  }

  world.startCountdown();
  runCountdown(world);
  if (name === 'play') {
    for (let i = 0; i < 26 / STEP; i += 1) autopilotStep(world);
    return { screen: SCREEN_RACE, best: world.player().bestLap };
  }

  if (name === 'drift') {
    // Find a sharp bend, then hold the handbrake through it with the
    // autopilot still steering, so the frame shows the slide and skid marks.
    for (let i = 0; i < 8 / STEP; i += 1) autopilotStep(world);
    let guard = 0;
    while (guard < 120 / STEP && world.state.screen === SCREEN_RACE) {
      autopilotStep(world);
      guard += 1;
      const player = world.player();
      const bend = Math.abs(world.state.track.curvatureAhead(player.nearestIndex, 320));
      if (bend > 0.55 && player.speed > 230) break;
    }
    if (world.state.screen === SCREEN_RACE) {
      for (let i = 0; i < 0.9 / STEP; i += 1) {
        const player = world.player();
        const drive = driveCar(player, world.state.track, 0, 1.0);
        world.step({ throttle: 0.8, brake: 0, steer: drive.steer, drift: true }, STEP);
      }
    }
    return { screen: SCREEN_RACE, best: world.player().bestLap };
  }

  // Finish: run the whole race until the results screen.
  let guard = 0;
  while (world.state.screen !== SCREEN_FINISH && guard < 420 / STEP) {
    autopilotStep(world);
    guard += 1;
  }
  return { screen: SCREEN_FINISH, best: world.player().bestLap };
}

// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps, and the renderer paints what is there. The game moves
// between title, countdown, race and finish screens, with a pause overlay.
// ?seed=N fixes the race. ?shot=start|play|drift|finish (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_RACE, SCREEN_TITLE } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas, createRandom(seed ^ 0x9e3779b9));
const audio = createAudio();

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts one visit.
  }
}

function runShot(name) {
  let scene;
  try {
    scene = stageShot(name, world);
  } catch (err) {
    window.__shotError = String(err && err.message ? err.message : err);
    return;
  }
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, world.player(), scene.best, 12.5);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let paused = false;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastCountdownShown = 4;
  let lastMessage = '';

  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    world.reset();
    world.startCountdown();
    screen = SCREEN_COUNTDOWN;
    lastCountdownShown = 4;
    accumulator = 0;
    audio.unlock();
    audio.countdownTick(false);
    announce('Countdown. Three lights, then go.');
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) {
      paused = false;
      startRace();
      return;
    }
    if (actions & ACTION_CONFIRM && screen === SCREEN_TITLE) {
      audio.unlock();
      startRace();
    } else if (actions & ACTION_CONFIRM && screen === SCREEN_FINISH) {
      startRace();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_RACE) {
      paused = !paused;
      announce(paused ? 'Paused.' : 'Racing.');
    }
    const click = input.takeClick();
    if (click && screen === SCREEN_TITLE) {
      audio.unlock();
      startRace();
    } else if (click && screen === SCREEN_FINISH) {
      startRace();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (!paused && (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE)) {
      while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE)) {
        world.step(input.drive(), STEP);
        accumulator -= STEP;
        if (screen === SCREEN_COUNTDOWN && world.state.countdownShown !== lastCountdownShown) {
          lastCountdownShown = world.state.countdownShown;
          audio.countdownTick(lastCountdownShown <= 0);
        }
        if (world.state.screen === SCREEN_RACE && screen === SCREEN_COUNTDOWN) {
          screen = SCREEN_RACE;
          audio.countdownTick(true);
          announce('Go! Lap 1 of 3.');
        }
        if (world.state.screen === SCREEN_FINISH && screen === SCREEN_RACE) {
          screen = SCREEN_FINISH;
          const player = world.player();
          if (player.bestLap > 0 && (best === 0 || player.bestLap < best)) {
            best = player.bestLap;
            saveBest(best);
          }
          announce(`Race complete. You finished position ${player.place} of 6.`);
        }
      }
    } else {
      accumulator = 0;
    }
    const player = world.player();
    audio.update(player.speed * 0.32, player.drifting, screen === SCREEN_RACE && !paused);
    if (world.state.message !== lastMessage) {
      lastMessage = world.state.message;
      if (lastMessage === 'BOOST!') audio.boost();
      else if (lastMessage.startsWith('LAP') || lastMessage === 'FINAL LAP') audio.checkpoint();
    }
    renderer.draw(world.state, screen, player, best, now / 1000);
    if (paused) renderer.drawPaused();
  }

  // Leaving the tab pauses a running race rather than letting rivals go on.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_RACE) paused = true;
  });

  announce('Ember Apex. Press Space or click to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

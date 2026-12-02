// Keyboard and mouse: arrows/WASD drive, Space drifts, P pauses, M mutes,
// R restarts, Enter/Space confirms on menus. Clicks land on canvas buttons
// (title and results screens). Actions are consumed once per frame.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'drift',
};

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let click = null;
  let clickTaken = false;

  function onKeyDown(event) {
    if (event.repeat) return;
    const name = KEYMAP[event.code];
    if (name) {
      keys.add(name);
      if (name === 'drift') actions |= ACTION_CONFIRM;
      event.preventDefault();
      return;
    }
    if (event.code === 'Enter') actions |= ACTION_CONFIRM;
    else if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    else if (event.code === 'KeyR') actions |= ACTION_RESTART;
    else if (event.code === 'KeyM') actions |= ACTION_MUTE;
  }
  function onKeyUp(event) {
    const name = KEYMAP[event.code];
    if (name) keys.delete(name);
  }
  function onPointerDown(event) {
    const rect = canvas.getBoundingClientRect();
    click = {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
    clickTaken = false;
    actions |= ACTION_CONFIRM;
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);

  return {
    /** The drive command for this frame from the held keys. */
    drive() {
      return {
        throttle: keys.has('up') ? 1 : 0,
        brake: keys.has('down') ? 1 : 0,
        steer: (keys.has('left') ? -1 : 0) + (keys.has('right') ? 1 : 0),
        drift: keys.has('drift'),
      };
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The last click in canvas pixels, once; null when none is waiting. */
    takeClick() {
      if (!click || clickTaken) return null;
      clickTaken = true;
      return click;
    },
    hasClick() {
      return click !== null && !clickTaken;
    },
  };
}

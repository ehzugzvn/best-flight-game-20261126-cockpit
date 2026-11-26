// input.js — keyboard state with edge-triggered toggles.
// Arrow keys: pitch / roll. W/S (or Shift/Ctrl): throttle.
// F flaps, G gear, C camera, P pause, M mute, R restart, Enter confirm.

export function createInput() {
  const keys = {};
  const pressed = {}; // edge-triggered, consumed by the game loop

  const input = {
    // continuous axes, -1..1
    pitch: 0,
    roll: 0,
    throttleUp: false,
    throttleDown: false,
    // edge-triggered actions, true for one frame after the keypress
    flaps: false,
    gear: false,
    camera: false,
    pause: false,
    mute: false,
    restart: false,
    confirm: false,
    missionKey: 0, // 1..3 when a number key was pressed
    anyKey: false,
  };

  function onKey(e, down) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
      e.preventDefault();
    }
    keys[e.key] = down;
    if (down) {
      pressed[e.key] = true;
      input.anyKey = true;
    }
  }
  window.addEventListener('keydown', (e) => onKey(e, true));
  window.addEventListener('keyup', (e) => onKey(e, false));
  window.addEventListener('blur', () => {
    for (const k in keys) keys[k] = false;
  });

  input.poll = function () {
    input.pitch = (keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0);
    input.roll = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0);
    input.throttleUp = !!(keys.w || keys.W || keys.Shift);
    input.throttleDown = !!(keys.s || keys.S || keys.Control);
    input.flaps = take('f') || take('F');
    input.gear = take('g') || take('G');
    input.camera = take('c') || take('C');
    input.pause = take('p') || take('P');
    input.mute = take('m') || take('M');
    input.restart = take('r') || take('R');
    input.confirm = take('Enter') || take(' ');
    input.missionKey = take('1') ? 1 : take('2') ? 2 : take('3') ? 3 : 0;
    return input;
  };

  function take(key) {
    if (pressed[key]) { pressed[key] = false; return true; }
    return false;
  }

  return input;
}

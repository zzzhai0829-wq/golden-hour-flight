// Keyboard and mouse controls. Arrows / WASD fly, Shift-Ctrl or the mouse
// wheel work the throttle, dragging the mouse steers like a stick, and the
// on-screen buttons mirror everything for mouse-only pilots.

export function createInput(canvas, onAction) {
  const keys = new Set();
  const mouse = { active: false, x: 0, y: 0 };
  const state = { pitch: 0, roll: 0, throttleDelta: 0, brake: false };

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    const actions = {
      KeyG: 'gear', KeyC: 'camera', KeyP: 'pause', KeyM: 'mute',
      KeyR: 'restart', Enter: 'confirm', Escape: 'menu',
      Digit1: 'mission1', Digit2: 'mission2', Digit3: 'mission3',
    };
    if (actions[e.code]) onAction(actions[e.code]);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));

  canvas.addEventListener('pointerdown', (e) => {
    mouse.active = true; mouse.x = e.clientX; mouse.y = e.clientY;
    onAction('pointer');
  });
  window.addEventListener('pointermove', (e) => {
    if (!mouse.active) return;
    mouse.dx = e.clientX - mouse.x;
    mouse.dy = e.clientY - mouse.y;
  });
  window.addEventListener('pointerup', () => { mouse.active = false; mouse.dx = 0; mouse.dy = 0; });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    state.wheel = (state.wheel || 0) + (e.deltaY < 0 ? 0.06 : -0.06);
  }, { passive: false });

  function poll(dt) {
    let pitch = 0, roll = 0;
    if (keys.has('ArrowUp') || keys.has('KeyW')) pitch += 1;
    if (keys.has('ArrowDown') || keys.has('KeyS')) pitch -= 1;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) roll -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) roll += 1;
    if (mouse.active) {
      roll += Math.max(-1, Math.min(1, (mouse.dx || 0) / 130));
      pitch += Math.max(-1, Math.min(1, -(mouse.dy || 0) / 130));
    }
    state.pitch = Math.max(-1, Math.min(1, pitch));
    state.roll = Math.max(-1, Math.min(1, roll));
    let td = 0;
    if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Equal')) td += 0.55;
    if (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('Minus')) td -= 0.55;
    if (state.wheel) { td += state.wheel / Math.max(dt, 0.001); state.wheel = 0; }
    state.throttleDelta = td;
    state.brake = keys.has('Space') || keys.has('KeyB');
    return state;
  }
  return { poll, keys };
}

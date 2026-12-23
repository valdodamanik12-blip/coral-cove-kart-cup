// Keyboard and mouse input. Arrows or WASD drive, Shift/Space drifts,
// E or Enter fires the item, P pauses, M mutes, R restarts. Mouse
// players can hold the on-screen pedals and click the item slot; the
// buttons are drawn by render.js and hit-tested here through the
// shared layout object main.js fills in each frame.

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const mouse = { down: false, x: 0, y: 0, clicked: false };
  const buttons = [];   // { id, x, y, w, h } in CSS pixels, set by render

  const DRIVE_KEYS = new Set([
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
    'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight',
  ]);

  addEventListener('keydown', (event) => {
    if (DRIVE_KEYS.has(event.code)) event.preventDefault();
    if (!event.repeat) pressed.add(event.code);
    keys.add(event.code);
  });
  addEventListener('keyup', (event) => keys.delete(event.code));
  addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointermove', (event) => {
    mouse.x = event.clientX; mouse.y = event.clientY;
  });
  canvas.addEventListener('pointerdown', (event) => {
    mouse.down = true; mouse.clicked = true;
    mouse.x = event.clientX; mouse.y = event.clientY;
  });
  addEventListener('pointerup', () => { mouse.down = false; });

  const held = (...codes) => codes.some((c) => keys.has(c));
  const tapped = (...codes) => codes.some((c) => pressed.has(c));
  const buttonHeld = (id) => mouse.down && buttons.some(
    (b) => b.id === id && mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h,
  );
  const buttonClicked = (id) => mouse.clicked && buttons.some(
    (b) => b.id === id && mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h,
  );

  return {
    buttons,
    mouse,
    drive() {
      let throttle = 0, steer = 0;
      if (held('ArrowUp', 'KeyW') || buttonHeld('gas')) throttle += 1;
      if (held('ArrowDown', 'KeyS') || buttonHeld('brake')) throttle -= 1;
      if (held('ArrowLeft', 'KeyA') || buttonHeld('left')) steer -= 1;
      if (held('ArrowRight', 'KeyD') || buttonHeld('right')) steer += 1;
      const drift = held('ShiftLeft', 'ShiftRight', 'Space') || buttonHeld('drift');
      return { throttle, steer, drift };
    },
    itemPressed: () => tapped('KeyE', 'Enter', 'KeyF', 'KeyX') || buttonClicked('item'),
    pausePressed: () => tapped('KeyP', 'Escape'),
    mutePressed: () => tapped('KeyM'),
    restartPressed: () => tapped('KeyR'),
    startPressed: () => tapped('Enter', 'Space', 'KeyE') || buttonClicked('start'),
    anyClick: () => mouse.clicked,
    endFrame() {
      pressed.clear();
      mouse.clicked = false;
    },
  };
}

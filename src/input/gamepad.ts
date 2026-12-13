// Gamepad (W3C "standard" mapping) to actions. Pure, so it is unit-tested without a browser.
export interface PadLike { axes: readonly number[]; buttons: readonly { pressed: boolean; value: number }[] }

export interface PadActions {
  moveX: number; moveY: number; lookX: number; lookY: number; run: boolean;
  jump: boolean; zoomStep: boolean; menu: boolean; map: boolean; up: boolean; down: boolean; accept: boolean; back: boolean;
}

const DEAD = 0.18;
const LOOK_SPEED = 2.6; // rad/s at full stick

/** Radial dead zone, rescaled so movement starts at 0 just past the dead zone. */
export function deadZone(x: number, y: number): [number, number] {
  const len = Math.hypot(x, y);
  if (len < DEAD) return [0, 0];
  const k = Math.min(1, (len - DEAD) / (1 - DEAD)) / len;
  return [x * k, y * k];
}

/** `prev` holds last frame's pressed state per button, for edge detection; it is updated in place. */
export function padActions(p: PadLike, prev: boolean[], dt: number): PadActions {
  const down = (i: number) => !!p.buttons[i]?.pressed;
  const edge = (i: number) => down(i) && !prev[i];
  const [mx, my] = deadZone(p.axes[0] ?? 0, p.axes[1] ?? 0);
  const [lx, ly] = deadZone(p.axes[2] ?? 0, p.axes[3] ?? 0);
  // Menu navigation also works from the left stick, firing once when it crosses half way.
  const stickUp = (p.axes[1] ?? 0) < -0.5, stickDown = (p.axes[1] ?? 0) > 0.5;
  const a: PadActions = {
    moveX: mx, moveY: -my, lookX: lx * LOOK_SPEED * dt, lookY: ly * LOOK_SPEED * 0.8 * dt,
    run: (p.buttons[7]?.value ?? 0) > 0.3 || down(10) || down(5),
    jump: edge(0), zoomStep: edge(3), menu: edge(9), map: edge(8),
    up: edge(12) || (stickUp && !prev[100]), down: edge(13) || (stickDown && !prev[101]), accept: edge(0), back: edge(1),
  };
  p.buttons.forEach((b, i) => (prev[i] = b.pressed));
  prev[100] = stickUp; prev[101] = stickDown;
  return a;
}

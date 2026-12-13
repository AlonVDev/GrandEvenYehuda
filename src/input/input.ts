// All devices (keyboard + mouse, touch, gamepad) merged into one set of actions per frame.
import { padActions } from './gamepad.ts';
import { TouchControls } from './touch.ts';

export type Device = 'keyboard' | 'touch' | 'gamepad';
export interface Actions {
  moveX: number; moveY: number;
  /** Radians this frame. */
  lookX: number; lookY: number;
  zoom: number; run: boolean; jump: boolean; zoomStep: boolean;
  /** Toggle the big map. Debug: toggle fly mode; hold to climb or sink while flying. */
  map: boolean; fly: boolean; ascend: boolean; descend: boolean;
  /** Open or close the pause menu (Esc without pointer lock, gamepad Start). */
  menu: boolean;
  /** Menu navigation (gamepad and arrow keys). */
  up: boolean; down: boolean; accept: boolean; back: boolean;
}

export class Input {
  private keys = new Set<string>();
  private pressed = new Set<string>();
  private mouse = [0, 0];
  private wheel = 0;
  private padPrev: boolean[] = [];
  readonly touch: TouchControls;
  device: Device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard';
  onDevice: (d: Device) => void = () => {};
  sensitivity = 1;
  invertY = false;

  constructor(private canvas: HTMLCanvasElement, touchRoot: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
      this.use('keyboard');
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === canvas) { this.mouse[0] += e.movementX; this.mouse[1] += e.movementY; this.use('keyboard'); }
    });
    canvas.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
    window.addEventListener('pointerdown', (e) => this.use(e.pointerType === 'mouse' ? 'keyboard' : 'touch'));
    this.touch = new TouchControls(touchRoot, () => this.use('touch'));
  }

  get locked() { return document.pointerLockElement === this.canvas; }
  lock() { if (this.device === 'keyboard' && !this.locked) this.canvas.requestPointerLock()?.catch?.(() => {}); }

  private use(d: Device) {
    if (d === this.device) return;
    this.device = d;
    this.onDevice(d);
  }

  /** Read and reset this frame's actions from every device. */
  read(dt: number): Actions {
    const k = (...c: string[]) => c.some((x) => this.keys.has(x));
    const p = (c: string) => this.pressed.has(c);
    const t = this.touch.read();
    const s = this.sensitivity, inv = this.invertY ? -1 : 1;
    const a: Actions = {
      moveX: (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0) + this.touch.move[0],
      moveY: (k('KeyW', 'ArrowUp') ? 1 : 0) - (k('KeyS', 'ArrowDown') ? 1 : 0) + this.touch.move[1],
      lookX: (this.mouse[0] * 0.0025 + t.look[0] * 0.006) * s,
      lookY: (this.mouse[1] * 0.0025 + t.look[1] * 0.006) * s * inv,
      zoom: this.wheel, run: k('ShiftLeft', 'ShiftRight') || t.run,
      jump: p('Space') || t.jump, zoomStep: p('KeyZ') || t.zoom,
      menu: p('Escape') && !this.locked,
      map: p('KeyM'), fly: p('KeyF') || t.fly, ascend: k('Space'), descend: k('KeyC'),
      up: p('ArrowUp'), down: p('ArrowDown'), accept: false, back: false,
    };
    this.mouse = [0, 0]; this.wheel = 0; this.pressed.clear();
    for (const pad of navigator.getGamepads?.() ?? []) {
      if (!pad || pad.mapping !== 'standard') continue;
      const g = padActions(pad, this.padPrev, dt);
      const used = g.moveX || g.moveY || g.lookX || g.lookY || pad.buttons.some((b) => b.pressed);
      if (used) this.use('gamepad');
      a.moveX += g.moveX; a.moveY += g.moveY;
      a.lookX += g.lookX * s; a.lookY += g.lookY * s * inv;
      a.run ||= g.run; a.jump ||= g.jump; a.zoomStep ||= g.zoomStep; a.menu ||= g.menu; a.map ||= g.map;
      a.up ||= g.up; a.down ||= g.down; a.accept ||= g.accept; a.back ||= g.back;
      break; // first standard pad only
    }
    const len = Math.hypot(a.moveX, a.moveY);
    if (len > 1) { a.moveX /= len; a.moveY /= len; }
    return a;
  }
}

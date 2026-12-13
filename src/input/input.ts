// Desktop input (keyboard + mouse) mapped to device-independent actions. Touch and gamepad join in M2.
export interface Actions { moveX: number; moveY: number; lookX: number; lookY: number; zoom: number; run: boolean; jump: boolean; zoomStep: boolean }

export class Input {
  private keys = new Set<string>();
  private pressed = new Set<string>();
  private look = [0, 0];
  private wheel = 0;

  constructor(private canvas: HTMLCanvasElement) {
    window.addEventListener('keydown', (e) => { if (!e.repeat) this.pressed.add(e.code); this.keys.add(e.code); });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('click', () => { if (document.pointerLockElement !== canvas) canvas.requestPointerLock(); });
    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === canvas) { this.look[0] += e.movementX; this.look[1] += e.movementY; }
    });
    canvas.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
  }

  /** Read and reset this frame's actions. */
  read(): Actions {
    const k = (...c: string[]) => c.some((x) => this.keys.has(x));
    const a: Actions = {
      moveX: (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0),
      moveY: (k('KeyW', 'ArrowUp') ? 1 : 0) - (k('KeyS', 'ArrowDown') ? 1 : 0),
      lookX: this.look[0], lookY: this.look[1], zoom: this.wheel,
      run: k('ShiftLeft', 'ShiftRight'), jump: this.pressed.has('Space'), zoomStep: this.pressed.has('KeyZ'),
    };
    this.look = [0, 0]; this.wheel = 0; this.pressed.clear();
    return a;
  }
}

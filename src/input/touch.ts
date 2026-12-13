// Touch controls: floating stick on the inline-start half (left in English, right in Hebrew),
// drag-to-look on the other half, and buttons on the look side.
const STICK_RADIUS = 60; // px for full deflection

export class TouchControls {
  move: [number, number] = [0, 0];
  private look: [number, number] = [0, 0];
  private jump = false;
  private zoom = false;
  private fly = false;
  private stickId: number | null = null;
  private lookId: number | null = null;
  private origin = [0, 0];
  private last = [0, 0];
  private base: HTMLElement;
  private knob: HTMLElement;

  constructor(private root: HTMLElement, onUse: () => void) {
    this.base = root.querySelector('#stick')!;
    this.knob = root.querySelector('#stick-knob')!;
    root.querySelector('#btn-jump')!.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.jump = true; });
    root.querySelector('#btn-zoom')!.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.zoom = true; });
    root.querySelector('#btn-fly')!.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.fly = true; });
    root.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      onUse();
      const rtl = document.documentElement.dir === 'rtl';
      const stickSide = rtl ? e.clientX > innerWidth / 2 : e.clientX < innerWidth / 2;
      if (stickSide && this.stickId === null) {
        this.stickId = e.pointerId; this.origin = [e.clientX, e.clientY];
        this.base.style.translate = `${e.clientX - STICK_RADIUS}px ${e.clientY - STICK_RADIUS}px`;
        this.base.hidden = false;
        this.knob.style.translate = '0 0';
      } else if (!stickSide && this.lookId === null) {
        this.lookId = e.pointerId; this.last = [e.clientX, e.clientY];
      }
    });
    root.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.stickId) {
        let dx = (e.clientX - this.origin[0]) / STICK_RADIUS, dy = (e.clientY - this.origin[1]) / STICK_RADIUS;
        const len = Math.hypot(dx, dy);
        if (len > 1) { dx /= len; dy /= len; }
        this.move = [dx, -dy];
        this.knob.style.translate = `${dx * STICK_RADIUS}px ${dy * STICK_RADIUS}px`;
      } else if (e.pointerId === this.lookId) {
        this.look[0] += e.clientX - this.last[0]; this.look[1] += e.clientY - this.last[1];
        this.last = [e.clientX, e.clientY];
      }
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId === this.stickId) { this.stickId = null; this.move = [0, 0]; this.base.hidden = true; }
      if (e.pointerId === this.lookId) this.lookId = null;
    };
    root.addEventListener('pointerup', end);
    root.addEventListener('pointercancel', end);
    root.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  show(on: boolean) { this.root.hidden = !on; }

  /** Pixel look deltas and button presses since the last read. */
  read() {
    const r = { look: this.look, jump: this.jump, zoom: this.zoom, fly: this.fly, run: Math.hypot(...this.move) > 0.92 };
    this.look = [0, 0]; this.jump = false; this.zoom = false; this.fly = false;
    return r;
  }
}

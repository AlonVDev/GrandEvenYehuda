// Built-in measurement for real devices (?debug, "Measure" button): runs a fixed route from the council street and
// shows the frame rate, the worst frames, draw calls, triangles and the graphics chip on one screen to photograph.
// Everything stays on the device; nothing is sent.
import type { WebGLRenderer } from 'three';
import { type Strings, t } from './i18n.ts';
import type { Actions } from './input/input.ts';
import { type FrameSample, type Result, steer, summarise } from './measureroute.ts';

const SECONDS = 30, MAX_WAIT = 25;

export interface MeasureHost {
  renderer: WebGLRenderer;
  /** Go to the route's start; resolves when the player stands there. */
  toStart(): Promise<void>;
  /** False while a menu is open. */
  playing(): boolean;
  /** The world around the player is loaded. */
  settled(): boolean;
  /** Freeze the settings that change the load (time of day, camera), and put them back. */
  hold(on: boolean): void;
  position(): { x: number; y: number };
  setYaw(yaw: number): void;
  /** Settings line for the result, e.g. "Low". */
  quality(): string;
}

export class Measure {
  state: 'idle' | 'wait' | 'run' = 'idle';
  private button = document.querySelector<HTMLButtonElement>('#btn-measure')!;
  private panel = document.querySelector<HTMLElement>('#measure')!;
  private frames: FrameSample[] = [];
  private next = 1; private time = 0; private yaw = 0;

  constructor(private host: MeasureHost) {
    this.button.hidden = false;
    this.button.addEventListener('click', () => this.start());
    this.panel.addEventListener('click', () => this.close());
  }

  async start() {
    if (this.state !== 'idle') return;
    this.state = 'wait'; this.time = 0; this.next = 1; this.frames = []; this.yaw = Math.PI / 2;
    this.panel.hidden = true; this.button.disabled = true;
    this.host.hold(true);
    await this.host.toStart();
  }

  /** Call every frame before the player moves: `ms` is the time since the last frame. Takes over the controls while running. */
  drive(ms: number, a: Actions) {
    if (this.state === 'idle') return;
    Object.assign(a, { moveX: 0, moveY: 0, lookX: 0, lookY: 0, zoom: 0, run: false, jump: false, zoomStep: false, map: false, fly: false });
    if (a.menu || !this.host.playing()) { a.menu = false; return this.finish(false); } // Esc or Menu stops it
    this.time += ms / 1000;
    if (this.state === 'wait') {
      this.host.setYaw(this.yaw);
      this.button.textContent = t('measure_wait');
      if (this.time > 3 && (this.host.settled() || this.time > MAX_WAIT)) { this.state = 'run'; this.time = 0; }
      return;
    }
    this.button.textContent = `${t('measure_run')} ${Math.max(0, Math.ceil(SECONDS - this.time))}`;
    const p = this.host.position(), s = steer(p.x, p.y, this.next);
    this.next = s.next;
    // The camera looks along the street and swings slowly to both sides, as a player would.
    const [dx, dy] = s.dir, dz = -dy;
    if (dx || dy) { const want = Math.atan2(-dx, -dz), diff = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)); this.yaw += diff * Math.min(1, ms / 500); }
    const yaw = this.yaw + Math.sin(this.time * 0.8) * 0.7;
    this.host.setYaw(yaw);
    a.moveY = -dx * Math.sin(yaw) - dz * Math.cos(yaw); a.moveX = dx * Math.cos(yaw) - dz * Math.sin(yaw); a.run = true;
  }

  /** Call every frame after rendering. */
  sample(ms: number) {
    if (this.state !== 'run') return;
    const i = this.host.renderer.info.render;
    if (this.time > 0.1) this.frames.push({ ms, calls: i.calls, tris: i.triangles });
    if (this.time >= SECONDS) this.finish(true);
  }

  private finish(show: boolean) {
    this.state = 'idle'; this.button.disabled = false; this.button.textContent = t('measure');
    this.host.hold(false);
    if (show) this.show(summarise(this.frames));
  }

  private show(r: Result) {
    const gl = this.host.renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
    const size = this.host.renderer.domElement, k = (n: number) => `${Math.round(n / 1000)}k`;
    const rows: [keyof Strings, string][] = [
      ['measure_fps', r.fps.toFixed(1)], ['measure_low', r.low.toFixed(1)], ['measure_worst', `${r.worst.toFixed(0)} ms`], ['measure_over', `${r.over} / ${r.frames}`],
      ['measure_calls', `${r.calls.toFixed(0)} (max ${r.maxCalls})`], ['measure_tris', `${k(r.tris)} (max ${k(r.maxTris)})`],
      ['measure_gpu', String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER))],
      ['measure_screen', `${size.width} × ${size.height}, ×${this.host.renderer.getPixelRatio()} (${devicePixelRatio})`], ['quality', this.host.quality()],
    ];
    const el = (tag: string, text: string) => Object.assign(document.createElement(tag), { textContent: text }), dl = document.createElement('dl');
    for (const [key, v] of rows) { const d = el('dd', v); d.dir = 'ltr'; dl.append(el('dt', t(key)), d); }
    this.panel.replaceChildren(el('h2', t('measure_title')), dl, el('p', t('measure_note')));
    this.panel.hidden = false;
    document.exitPointerLock?.(); // show the cursor so a click can close the panel
  }

  /** The result is on screen. */
  get open() { return !this.panel.hidden; }
  close() { this.panel.hidden = true; }
}

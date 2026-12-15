// Start, pause, settings and credits screens; help bar; settings saved in localStorage.
import { lang, setLang, t } from './i18n.ts';
import type { Actions, Device, Input } from './input/input.ts';
import type { CameraDistance } from './camera.ts';
import { TIME_SETTINGS, type TimeSetting } from './sky.ts';

export type Quality = 'auto' | 'low' | 'high';
export interface Settings { quality: Quality; invertY: boolean; sensitivity: number; camera: CameraDistance; time: TimeSetting }
const SENS = [0.5, 0.75, 1, 1.5, 2];
const QUALITY: Quality[] = ['auto', 'low', 'high'];

type Screen = 'title' | 'pause' | 'settings' | 'credits';

export class UI {
  state: 'menu' | 'playing' = 'menu';
  settings: Settings = { quality: 'auto', invertY: false, sensitivity: 1, camera: 'far', time: 'cycle', ...JSON.parse(localStorage.getItem('settings') ?? '{}') };
  onSettings: (s: Settings) => void = () => {};
  onLang: (l: typeof lang) => void = () => {};
  /** The big map frees the mouse on purpose; that must not pause the game. */
  mapOpen: () => boolean = () => false;
  private menu = document.querySelector<HTMLElement>('#menu')!;
  private help = document.querySelector<HTMLElement>('#help')!;
  private menuBtn = document.querySelector<HTMLElement>('#btn-menu')!;
  private screen: Screen = 'title';
  private backTo: Screen = 'title';
  private started = false;
  private helpTimer = 0;
  private pausedAt = 0;

  constructor(private input: Input, attribution: string[], tilesUrl: string) {
    setLang(lang);
    document.querySelector('#attribution')!.append(...attribution.map((line) => Object.assign(document.createElement('li'), { textContent: line })));
    Object.assign(document.querySelector<HTMLAnchorElement>('#tiles-link')!, { href: tilesUrl });
    this.menu.addEventListener('click', (e) => {
      const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
      if (act) this.act(act);
    });
    this.menuBtn.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.pause(); });
    document.addEventListener('pointerlockchange', () => { if (!input.locked && this.state === 'playing' && input.device === 'keyboard' && !this.mapOpen()) this.pause(); });
    document.querySelector('#game')!.addEventListener('click', () => { if (this.state === 'playing') input.lock(); });
    input.onDevice = () => this.refresh();
    this.refresh();
  }

  /** World is ready: enable Play. */
  ready() {
    document.querySelector('#loading')!.classList.add('done');
    document.querySelector<HTMLButtonElement>('[data-act="play"]')!.disabled = false;
  }

  private act(a: string) {
    const s = this.settings;
    if (a === 'play' || a === 'resume') return this.resume();
    if (a === 'settings' || a === 'credits') { this.backTo = this.screen; return this.show(a); }
    if (a === 'back') return this.show(this.backTo);
    if (a === 'lang') { setLang(lang === 'he' ? 'en' : 'he'); this.onLang(lang); }
    if (a === 'quality') s.quality = QUALITY[(QUALITY.indexOf(s.quality) + 1) % QUALITY.length];
    if (a === 'invert') s.invertY = !s.invertY;
    if (a === 'camera') s.camera = s.camera === 'far' ? 'near' : 'far';
    if (a === 'time') s.time = TIME_SETTINGS[(TIME_SETTINGS.indexOf(s.time) + 1) % TIME_SETTINGS.length];
    if (a === 'sens') s.sensitivity = SENS[(SENS.indexOf(s.sensitivity) + 1) % SENS.length] ?? 1;
    localStorage.setItem('settings', JSON.stringify(s));
    this.onSettings(s);
    this.refresh();
  }

  private show(s: Screen) {
    this.screen = s;
    for (const el of this.menu.querySelectorAll('section')) el.hidden = el.id !== `screen-${s}`;
    this.focus(0);
  }

  resume() {
    this.state = 'playing';
    this.menu.hidden = true;
    this.input.lock();
    if (!this.started && this.input.device === 'touch') document.documentElement.requestFullscreen?.().catch(() => {});
    this.started = true;
    this.helpTimer = 10; // seconds the help bar stays after (re)starting
    this.refresh();
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'menu';
    this.pausedAt = performance.now();
    this.menu.hidden = false;
    this.show('pause');
    this.refresh();
  }

  /** Gamepad and keyboard menu navigation, and the pause toggle. Call once per frame. */
  update(dt: number, a: Actions) {
    if (this.helpTimer > 0 && (this.helpTimer -= dt) <= 0) this.help.classList.add('fade');
    if (this.state === 'playing') { if (a.menu) this.pause(); return; }
    if (a.up || a.down) this.focus(a.up ? -1 : 1, true);
    if (a.accept) this.buttons()[this.focused]?.click();
    a.jump = false; // the A press that picks Resume must not also jump
    if ((a.back || a.menu) && performance.now() - this.pausedAt > 400) { // the Esc that paused must not also resume
      if (this.screen === 'settings' || this.screen === 'credits') this.show(this.backTo);
      else if (this.screen === 'pause') this.resume();
    }
  }

  private focused = 0;
  private buttons() { return [...this.menu.querySelectorAll<HTMLButtonElement>('section:not([hidden]) button:not(:disabled)')]; }
  private focus(step: number, relative = false) {
    const b = this.buttons();
    if (!b.length) return;
    this.focused = relative ? (this.focused + step + b.length) % b.length : 0;
    for (const x of b) x.classList.remove('focus');
    if (this.input.device === 'gamepad') { b[this.focused].classList.add('focus'); b[this.focused].focus({ preventScroll: false }); }
  }

  /** Re-render values, help text and device-dependent controls. */
  refresh() {
    const s = this.settings, d: Device = this.input.device;
    document.querySelector('#val-lang')!.textContent = t('langName');
    document.querySelector('[data-act="lang"].lang')!.textContent = lang === 'he' ? 'English' : 'עברית';
    document.querySelector('#val-quality')!.textContent = t(`quality_${s.quality}`);
    document.querySelector('#val-invert')!.textContent = t(s.invertY ? 'on' : 'off');
    document.querySelector('#val-time')!.textContent = t(`time_${s.time}`);
    document.querySelector('#val-camera')!.textContent = t(s.camera === 'near' ? 'camera_near' : 'camera_far');
    document.querySelector('#val-sens')!.textContent = `${s.sensitivity}×`;
    const rtl = document.documentElement.dir === 'rtl';
    this.help.textContent = t(d === 'touch' ? (rtl ? 'help_touch_rtl' : 'help_touch_ltr') : d === 'gamepad' ? 'help_gamepad' : 'help_keyboard');
    const playing = this.state === 'playing';
    this.help.hidden = !playing;
    if (playing && this.helpTimer > 0) this.help.classList.remove('fade');
    this.menuBtn.hidden = !(playing && d === 'touch');
    this.input.touch.show(playing && d === 'touch');
  }
}

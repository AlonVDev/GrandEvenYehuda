// Hebrew and English UI strings. Elements with data-i18n="key" get their text from here.
export type Lang = 'he' | 'en';

const en = {
  title: 'Grand Even Yehuda',
  subtitle: 'A free game set in the real town of Even Yehuda',
  play: 'Play',
  resume: 'Resume',
  paused: 'Paused',
  settings: 'Settings',
  credits: 'Credits',
  back: 'Back',
  loading: 'Loading Even Yehuda…',
  language: 'Language',
  langName: 'English',
  quality: 'Graphics',
  quality_auto: 'Auto',
  quality_low: 'Low (phones)',
  quality_high: 'High',
  invert: 'Invert look up/down',
  camera: 'Camera distance',
  time: 'Time of day',
  time_cycle: 'Day-night cycle',
  time_morning: 'Morning',
  time_afternoon: 'Afternoon',
  time_evening: 'Evening',
  time_night: 'Night',
  camera_near: 'Near',
  camera_far: 'Far',
  on: 'On',
  off: 'Off',
  sensitivity: 'Look sensitivity',
  help_keyboard: 'Click to look around · WASD / arrows move · Shift run · Space jump · Z camera view · M map · Esc menu',
  help_touch_ltr: 'Left side: move (push far to run) · Right side: look · buttons: jump, zoom, menu · tap the map to open it',
  help_touch_rtl: 'Right side: move (push far to run) · Left side: look · buttons: jump, zoom, menu · tap the map to open it',
  help_gamepad: 'Left stick move · Right stick look · A jump · RT run · Y camera view · Select map · Start menu',
  credits_map: 'Map data © OpenStreetMap contributors, under the Open Database License (ODbL) 1.0.',
  credits_dem: 'Terrain: contains modified Copernicus DEM GLO-30 data © European Union / ESA.',
  credits_odbl: 'The game’s map tiles are a derived database of OpenStreetMap under the ODbL, available here:',
  credits_code: 'Built with three.js (MIT) and Rapier (Apache-2.0).',
  credits_guess: 'Most building heights, roofs and colours are guesses until photos arrive. Trees are placeholders.',
  credits_original: 'Required attribution, original wording:',
  credits_fiction: 'This is a game. No real person, business or place is a target of any crime or fight in it.',
  btn_jump: 'Jump',
  btn_zoom: 'Zoom',
  btn_menu: 'Menu',
  btn_fly: 'Fly',
  close: 'Close',
  map_teleport: 'Debug: click a point to teleport there',
  edge_hint: 'Edge of the play area – turn back',
};
type Strings = typeof en;

const he: Strings = {
  title: 'גרנד אבן יהודה',
  subtitle: 'משחק חינמי במושבה האמיתית אבן יהודה',
  play: 'שחקו',
  resume: 'המשך',
  paused: 'המשחק מושהה',
  settings: 'הגדרות',
  credits: 'קרדיטים',
  back: 'חזרה',
  loading: 'טוען את אבן יהודה…',
  language: 'שפה',
  langName: 'עברית',
  quality: 'גרפיקה',
  quality_auto: 'אוטומטי',
  quality_low: 'נמוכה (טלפונים)',
  quality_high: 'גבוהה',
  invert: 'היפוך מבט למעלה/למטה',
  camera: 'מרחק מצלמה',
  time: 'שעה ביום',
  time_cycle: 'מחזור יום ולילה',
  time_morning: 'בוקר',
  time_afternoon: 'אחר הצהריים',
  time_evening: 'ערב',
  time_night: 'לילה',
  camera_near: 'קרוב',
  camera_far: 'רחוק',
  on: 'פועל',
  off: 'כבוי',
  sensitivity: 'רגישות מבט',
  help_keyboard: 'לחצו כדי להסתכל סביב · WASD / חיצים לתנועה · Shift לריצה · רווח לקפיצה · Z לתצוגת מצלמה · M למפה · Esc לתפריט',
  help_touch_ltr: 'צד שמאל: תנועה (דחיפה חזקה לריצה) · צד ימין: מבט · כפתורים: קפיצה, זום, תפריט · הקישו על המפה כדי לפתוח אותה',
  help_touch_rtl: 'צד ימין: תנועה (דחיפה חזקה לריצה) · צד שמאל: מבט · כפתורים: קפיצה, זום, תפריט · הקישו על המפה כדי לפתוח אותה',
  help_gamepad: 'סטיק שמאלי לתנועה · סטיק ימני למבט · A לקפיצה · RT לריצה · Y לתצוגת מצלמה · Select למפה · Start לתפריט',
  credits_map: 'נתוני המפה © תורמי OpenStreetMap, ברישיון Open Database License (ODbL) 1.0.',
  credits_dem: 'פני השטח: מכיל נתוני Copernicus DEM GLO-30 מעובדים © האיחוד האירופי / ESA.',
  credits_odbl: 'אריחי המפה של המשחק הם מסד נתונים נגזר מ-OpenStreetMap ברישיון ODbL, וזמינים כאן:',
  credits_code: 'נבנה עם three.js (רישיון MIT) ו-Rapier (רישיון Apache-2.0).',
  credits_guess: 'רוב הגבהים, הגגות והצבעים של הבניינים משוערים עד שיגיעו צילומים. העצים זמניים.',
  credits_original: 'נוסח הקרדיט המחייב, במקור:',
  credits_fiction: 'זהו משחק. שום אדם, עסק או מקום אמיתי אינו מטרה לפשע או לקטטה במשחק.',
  btn_jump: 'קפיצה',
  btn_zoom: 'זום',
  btn_menu: 'תפריט',
  btn_fly: 'טיסה',
  close: 'סגירה',
  map_teleport: 'מצב דיבאג: לחצו על נקודה כדי לקפוץ אליה',
  edge_hint: 'קצה אזור המשחק – חזרו אחורה',
};

const tables = { en, he };
export let lang: Lang = (localStorage.getItem('lang') as Lang) ?? (navigator.language.startsWith('he') ? 'he' : 'en');
export const t = (k: keyof Strings) => tables[lang][k];

export function setLang(l: Lang) {
  lang = l;
  localStorage.setItem('lang', l);
  document.documentElement.lang = l;
  document.documentElement.dir = l === 'he' ? 'rtl' : 'ltr';
  document.title = t('title');
  for (const el of document.querySelectorAll<HTMLElement>('[data-i18n]')) el.textContent = t(el.dataset.i18n as keyof Strings);
}

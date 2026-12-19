// Dev page: GovMap's official JS API with our token (VITE_GOVMAP_TOKEN, injected at build from the
// GOVMAP_TOKEN repo secret; GovMap only answers on the approved domains). Exposes window.gm for headless
// scripts; every call resolves to plain JSON. Cache answers on the caller's side and fetch nothing twice.
type Fn = (...a: unknown[]) => unknown;
declare global { interface Window { govmap?: Record<string, Fn>; gm: unknown } }

const token = import.meta.env.VITE_GOVMAP_TOKEN as string | undefined;
const status = document.querySelector('#status')!;
const MAX_RADIUS = 3000;

let ready: Promise<void> = Promise.reject(new Error('no token in this build (VITE_GOVMAP_TOKEN)'));
ready.catch(() => {});
if (token && window.govmap) {
  ready = new Promise((resolve, reject) => {
    try {
      window.govmap!.createMap('map', { token, layers: [], showXY: false, identifyOnClick: false, zoomButtons: false, background: 0, onLoad: () => resolve() });
      setTimeout(() => resolve(), 8000); // some API versions never call onLoad
    } catch (e) { reject(e); }
  });
}

/** Call any govmap.* function (own or prototype method); thenables (jQuery deferreds, promises) are awaited; the answer is plain JSON. */
async function call(name: string, ...args: unknown[]) {
  await ready;
  const f = window.govmap?.[name];
  if (typeof f !== 'function') throw new Error(`govmap.${name} is not a function`);
  const r = await Promise.resolve(f.apply(window.govmap, args) as PromiseLike<unknown>);
  return JSON.parse(JSON.stringify(r ?? null));
}

// GovMap's standalone functions take the token as an argument; the wrappers insert it so callers never see it.
window.gm = {
  ready: () => ready.then(() => true),
  call,
  getPublicLayers: (lang = 'he') => call('getPublicLayers', token, lang),
  getLayerFilterFields: (layer: string) => call('getLayerFilterFields', layer, token),
  /** geometry: WKT in ITM (EPSG:2039); radius metres (<= 3000 here); layers: [{ name, fields: [...] }] (fields required). */
  getLayerFeaturesByLocation: (params: { geometry: string; radius?: number; layers: { name: string; fields: string[] }[] }) => {
    if (params.radius != null && params.radius > MAX_RADIUS) return Promise.reject(new Error(`radius over ${MAX_RADIUS} m`));
    return call('getLayerFeaturesByLocation', params, token);
  },
  /** Features of the given layers at an ITM point. */
  identifyByXYAndLayer: (x: number, y: number, layers: string[]) => call('identifyByXYAndLayer', x, y, layers),
};
ready.then(() => { status.textContent = 'ready'; }, (e) => { status.textContent = `not ready: ${e.message}`; });
export {};

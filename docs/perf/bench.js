// Paste into the console of the game page opened with ?debug (needs window.game). Usage: await bench(3000)
// Measures rAF fps, frame time, CPU time in renderer.render, GPU time (EXT_disjoint_timer_query_webgl2), calls, triangles, heap.
window.bench = async (ms = 3000) => {
  const g = game, r = g.renderer, gl = r.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const orig = r.render, cpu = [], gpu = [], pending = []; let calls = 0, tris = 0;
  r.render = function (s, c) {
    let q; if (ext) { q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); }
    const t = performance.now(); orig.call(r, s, c); cpu.push(performance.now() - t);
    if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); pending.push(q); }
    calls = Math.max(calls, r.info.render.calls); tris = Math.max(tris, r.info.render.triangles);
    for (let i = pending.length - 1; i >= 0; i--) {
      const p = pending[i];
      if (gl.getQueryParameter(p, gl.QUERY_RESULT_AVAILABLE)) {
        if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) gpu.push(gl.getQueryParameter(p, gl.QUERY_RESULT) / 1e6);
        gl.deleteQuery(p); pending.splice(i, 1);
      }
    }
  };
  const ft = []; let last = performance.now(), run = true;
  const loop = (t) => { ft.push(t - last); last = t; if (run) requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  await new Promise((res) => setTimeout(res, ms)); run = false; r.render = orig;
  const st = (a) => { a = [...a].sort((x, y) => x - y); return a.length ? [+a[a.length >> 1].toFixed(2), +a[Math.floor(a.length * 0.95)].toFixed(2)] : null; };
  return { fps: +(1000 * ft.length / ms).toFixed(0), frame_p50_p95: st(ft.slice(1)), cpuRender: st(cpu), gpu: st(gpu), calls, ktris: (tris / 1000) | 0,
    heapMB: +(performance.memory.usedJSHeapSize / 1e6).toFixed(0), geo: r.info.memory.geometries, tex: r.info.memory.textures, tiles: g.world.loaded.size, canvas: [r.domElement.width, r.domElement.height] };
};
window.trees = (v) => game.world.root.traverse((o) => { if (o.isInstancedMesh) o.visible = v; });
window.cam = (d, p) => { game.follow.dist = d; game.follow.zoomIndex = d > 50 ? 2 : 0; if (p != null) game.follow.pitch = p; }; // cam(5,0.3) street, cam(70,0.9) aerial
// Moves the player in a straight line at `speed` m/s (teleport per frame) and reports frame-time spikes while tiles stream.
window.drive = async (speed = 20, secs = 10, dirx = -1, diry = 0) => {
  const ft = []; let last = performance.now(), { x, y } = game.pos, run = true;
  const loop = (t) => { const dt = (t - last) / 1000; ft.push(t - last); last = t; x += dirx * speed * dt; y += diry * speed * dt; game.player.teleport(x, game.player.position.y, -y); if (run) requestAnimationFrame(loop); };
  requestAnimationFrame(loop); await new Promise((r) => setTimeout(r, secs * 1000)); run = false;
  const s = ft.slice(1).sort((a, b) => a - b); return { p50: s[s.length >> 1], p99: s[Math.floor(s.length * 0.99)], max: s[s.length - 1], over33: s.filter((v) => v > 33).length };
};

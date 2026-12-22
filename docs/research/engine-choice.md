# Which base for the next Even Yehuda game?

Researched 2026-12-22. "Tested here" = run in our Linux cloud container (no GPU).
"UNVERIFIED" = not checked by me. Nothing was tested on a real phone.

## Recommendation

**Stay with Three.js in the browser, with Rapier.** Use the normal WebGL renderer
and try the WebGPU one as a phone experiment. It is the only choice that gives all
of: a link for friends on iPhone and Android, zero cost, and a Claude that can run
and screenshot the real thing. The mess in the last project came from the data and
the process, not from the engine ([KNOWLEDGE.md](../next-project/KNOWLEDGE.md)).

No engine makes a mid-range phone's chip faster. Native apps do run better than
web ([Godot docs](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html)
say "by a significant margin"), but cost iPhone friends real money or hassle.

## The three options

| | **A. Three.js, web** (recommended) | **B. Godot 4.8, native apps** | **C. Babylon.js or PlayCanvas, web** |
|---|---|---|---|
| Friends get it | A link | Android: APK file. iPhone: see below | A link |
| Look on a phone | Good if we build the effects ourselves | Likely the best of the three (UNVERIFIED) | About the same as A (UNVERIFIED) |
| Cities and streaming | Our own tiles; worked | Our own tiles, [background loading](https://docs.godotengine.org/en/stable/tutorials/io/background_loading.html) | Our own tiles |
| Driving | [Rapier vehicle](https://rapier.rs/javascript3d/classes/DynamicRayCastVehicleController.html) | [VehicleBody3D](https://docs.godotengine.org/en/stable/classes/class_vehiclebody3d.html): docs say "known issues", not realistic | Havok or ammo.js (vehicle quality UNVERIFIED) |
| Reuse | Data and much code | JSON and glTF data; all code rewritten | Data; rendering rewritten |
| Claude can test it | Yes, today | Yes, partly (below) | Yes (same browser) |

- **A:** WebGPU ships in [Safari 26 on iOS](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/)
  and [Chrome on many Android phones](https://web.dev/blog/webgpu-supported-major-browsers).
  Three.js's WebGPU renderer [falls back to WebGL 2](https://threejs.org/docs/pages/WebGPURenderer.html)
  by itself. Latest three is 0.188 (npm, 2026-12-21); we use 0.187.
- **B:** [Released 2026-12-10](https://godotengine.org/download/archive/4.8-stable/), free.
  Its **web** export is [WebGL 2 only, no C#](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html),
  so Godot-on-web gains little over A. Choose B only for native apps.
  iPhone builds [need a Mac with Xcode](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_ios.html).
- **C:** Both are free and current (npm: Babylon 9.40.0, PlayCanvas 2.25.0;
  [PlayCanvas is MIT](https://github.com/playcanvas/engine)). They give more
  built-in than Three.js, but not enough to justify a rewrite.

## Not recommended: Unity and Unreal

- **Unity 6:** free [up to $200,000 revenue or funding](https://unity.com/products/pricing-updates)
  (UNVERIFIED, search summary). The blocker: a free Personal licence can be activated
  [only through the Unity Hub app](https://docs.unity.com/en-us/engine/current/manual/get-started/install-and-upgrade/licenses-and-activation/license-activation-methods),
  not by command line, so Claude cannot set it up here. It does support
  [mobile browsers](https://docs.unity.com/en-us/engine/current/manual/platform-specific/webgl/intro/browsercompatibility).
- **Unreal 5:** free for hobby use ([EULA](https://www.unrealengine.com/eula/unrealengine),
  search summary only). Epic recommends [32 GB RAM and an RTX 2080-class GPU](https://dev.epicgames.com/documentation/en-us/unreal-engine/linux-development-requirements-for-unreal-engine)
  on Linux; we have 16 GB and no GPU. Source builds take 100+ GB
  ([forum report](https://forums.unrealengine.com/t/engine-5-5-0-taking-up-more-than-150gb-linux/2148381); we have 52 GB free). No browser export (UNVERIFIED).

## What decides it

**Getting it to friends**
- iPhone, free Apple account: installs [expire after 7 days, 3 devices](https://developer.apple.com/support/compare-memberships/).
  Not usable for friends. The paid program is [$99 a year](https://developer.apple.com/programs/whats-included/),
  which breaks zero spending. It gives [TestFlight](https://developer.apple.com/testflight/).
- Android: developer verification [expands worldwide in 2027](https://developer.android.com/developer-verification).
  A free hobby account covers [50 devices, no government ID](https://developer.android.com/developer-verification/guides/limited-distribution)
  (needs a Google payments profile).
- Web: none of this applies.

**Claude building and testing without a GPU**
- A: already done in this project (headless Chromium, smoke test, screenshots).
  Tested here: Chromium gives WebGL 2, and with software flags a WebGPU adapter
  (WebGPU drawing not tested).
- B: tested here: Godot 4.8 downloaded, ran under a virtual screen with software
  OpenGL and saved a screenshot with correct Hebrew and English. `--headless` alone
  is for [servers, scripts and export](https://docs.godotengine.org/en/stable/tutorials/editor/command_line_tutorial.html).
  Not tested: building an APK, the phone renderer.
- In every case the software screen says nothing about phone speed.

**Hebrew:** browsers handle right-to-left text natively
([`dir`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/dir)),
and our game already uses it. Godot [supports it too](https://docs.godotengine.org/en/stable/tutorials/i18n/internationalizing_games.html).
Unity needs its [newer text generator](https://discussions.unity.com/t/announcing-full-rtl-language-support/1544214).

**Phone speed, real examples** (single developers' reports, not controlled tests)
- Three.js driving world, a recent iPhone: [12-19 fps, then 60](https://hackernoon.com/how-i-built-a-multiplayer-3d-driving-world-in-threejs-with-no-bundler)
  after stopping per-frame work on fixed objects, merging them, and lighter settings.
- Three.js city flight game: [60 fps on an unnamed mid-range phone](https://dev.to/ppolydoras/a-whole-city-in-one-page-building-a-daily-flight-game-with-threejs-2144).
- Godot **native** 3D game, Pixel 8a: [20 fps, then 36-47](https://github.com/arabold/rogue-gauntlet/pull/239)
  after lowering 3D resolution. Native is not automatically fast either.
- I found no like-for-like comparison of the two on one phone.

**Multiplayer later:** web and Godot can both use
[WebSockets](https://docs.godotengine.org/en/stable/tutorials/networking/websocket.html).
Static hosting cannot relay players; a free server option is
[Cloudflare Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/)
(100,000 requests a day on the free plan; enough for our use is UNVERIFIED).

## What would change my mind

- The experiment below stays under 30 fps after one round of fixes, **and** the same
  scene in native Godot is clearly faster on that phone. Then B.
- All friends are on Android (or PC) and happy to install a file. Then B gets much stronger.
- You prefer B's look in side-by-side screenshots on the phone.

## Smallest experiment (one day or less)

Publish one link: a 200 m street built from our existing tiles, one drivable Rapier
car, and walking. On screen: fps, slowest frames, triangles, draw calls. Buttons:
shadows on/off, resolution scale, WebGL/WebGPU. You play 5 minutes on your phone
(long enough for it to heat up) on mobile data.

**Pass:** 30 fps or more at the end of the 5 minutes, first load under 10 s, driving
feels acceptable, and you accept the look beside a real photo. If it fails, spend
one more day on the same street in Godot as an APK (Android only).

**Ask first:** which phone is it, and which phones do your friends have?

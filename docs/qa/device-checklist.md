# Device checklist (things a script cannot check)

Do these by hand after a change to controls, UI or rendering. Use the live site or `npm run build && npx vite preview`
(open `/GrandEvenYehuda/`). Add `?debug` to see fps, draw calls and tiles. Tick, note the device and date.

## Real phone (Android Chrome and iPhone Safari)
- [ ] Opens, start menu shows, Play enables, no blank screen. Note fps with `?debug` (target 30 fps).
- [ ] Touch layout, English: stick appears where the left thumb touches, Jump and Zoom buttons bottom-right, mini-map top-left, menu button top-right. Nothing overlaps.
- [ ] Touch layout, Hebrew (RTL): everything is mirrored (buttons bottom-left, mini-map top-right). Text is not mirrored backwards.
- [ ] Rotate the phone portrait to landscape and back: layout follows, nothing cut off by the notch or the home bar.
- [ ] Drag-look, run, jump, Z camera button work with two fingers at once (move + look).
- [ ] Pinch zoom: pinching on the page must not zoom the whole page; check whether pinch should zoom the map or camera.
- [ ] Tap the mini-map: big map opens; drag pans; Close works; the game continues afterwards.
- [ ] Menu button: pause, settings (language, graphics), credits; OpenStreetMap credit visible in game and on the big map.
- [ ] Fullscreen request on first Play does not break the layout; Back gesture does not leave the page unexpectedly.
- [ ] Walk to the edge of the play area (west side near x -600): note whether you can walk out (until the edge wall exists).

## Desktop browsers (cursor and pointer lock)
- [ ] Chrome: Play locks the mouse. Press M: cursor appears and the map can be clicked/dragged. Press M again or Close: cursor disappears again and mouse-look works without clicking the canvas. (Headless Chromium re-locked fine; a real browser may need one click.)
- [ ] Esc while playing: pause menu; Esc again resumes.
- [ ] Firefox: same as Chrome, plus WebGL works, fps ok, Hebrew text and RTL menu correct.
- [ ] Safari (Mac): same; check pointer lock, fonts, shadows, no WebGL errors.

## Gamepad (real controller)
- [ ] Controller is detected on first button press (help bar changes to gamepad text).
- [ ] Menu navigation with stick/D-pad, A to accept, B/Start to go back or resume.
- [ ] Walk with the left stick (slow push walks slower), look with the right stick, run, jump, camera zoom.
- [ ] Map button opens and closes the big map.
- [ ] Unplug during play: no crash; keyboard works again.

## Visual (eyes only)
- [ ] Hebrew street names and shop signs are readable and not mirrored.
- [ ] No flicker or holes in the ground when crossing tile borders.
- [ ] New play-area edge and the 200 m ring (no buildings, roads and nature only) look sensible, with no sudden cliff or floating objects.

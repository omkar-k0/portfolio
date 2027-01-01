// Words, controls and the hand: runs the dark opening and the scene on the server-rendered page.
// data-shot, data-frozen and data-time on the root say what is on screen; styles and browser tests read them.
import { createRenderer, type Renderer, type Shot } from './renderer';
import { Scene } from './sequence';
import { plate } from './objects/plate';

const OBJECT = plate;
const INKS = { ground: '#eab01f', shadow: '#17110b', paper: '#fff3d6' };
// Seconds the torch has to rest on the object, and the light stays on, before the cuts start.
const REST = 0.28;
const FOUND_HOLD = 0.35;
// The pointer counts as moving for this long after it last moved; a press turns into a hold after HOLD_AFTER.
const MOVING_MS = 420;
const HOLD_AFTER_MS = 160;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const ease = (t: number) => 1 - (1 - t) ** 3;

export function mount(root: HTMLElement) {
  const $ = <T extends HTMLElement = HTMLElement>(q: string) => root.querySelector<T>(q)!;
  const sheet = $('.sheet');
  const stage = $('.stage');
  const canvas = $<HTMLCanvasElement>('canvas');
  const cap = $('.cap');
  const opening = $('.opening');
  const poster = $('.poster');
  const title = poster.querySelector<HTMLElement>('h1')!;
  const facts: string[] = JSON.parse(poster.dataset.facts!);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Without WebGL the same words and buttons work on flat ground.
  let renderer: Renderer | null = createRenderer(canvas);
  let view: 'dark' | 'scene' = 'dark';
  let scene = new Scene(OBJECT.stop);
  /** True from the moment the scene is asked for until its shader can draw the first cut. */
  let waiting = false;
  let dirty = true;
  let keyboard = false;
  // The canvas is opaque, so it stays out of sight until it can draw and the ground shows.
  canvas.hidden = true;
  const pointer = { x: 0.5, y: 0.5, sx: 0.5, sy: 0.5, used: false, moved: -Infinity, holding: false };
  const hunt = { rest: 0, lit: 0, hold: 0, found: false };
  const spot: [number, number] = [0, 0];

  const show = (shot: string) => {
    root.dataset.shot = shot;
    dirty = true;
  };

  const say = (i: number) => {
    cap.textContent = facts[i];
    cap.dataset.b = String(i);
    // Restart the punch-in animation.
    cap.style.animation = 'none';
    cap.getBoundingClientRect();
    cap.style.animation = '';
  };

  const move = (frames: Keyframe[], duration: number, easing: string) => {
    if (!reduced) stage.animate(frames, { duration, easing });
  };
  const whip = () => move(
    [{ transform: 'translateX(44%) skewX(-16deg) scale(1.3)' }, { transform: 'none' }],
    210, 'cubic-bezier(.1,.8,.2,1)',
  );

  // A long word does not wrap, so the name shrinks until its slab holds all of it.
  // Compared at its min-content width, since text that spills into the slab's padding does not widen scrollWidth.
  const fitTitle = () => {
    title.style.fontSize = '';
    title.style.width = 'min-content';
    title.style.maxWidth = 'none';
    let size = parseFloat(getComputedStyle(title).fontSize);
    while (title.offsetWidth > poster.clientWidth && size > 32) title.style.fontSize = `${(size -= 2)}px`;
    title.style.width = title.style.maxWidth = '';
  };

  const freeze = () => {
    waiting = false;
    scene.skip();
    cap.textContent = '';
    root.dataset.frozen = 'true';
    opening.hidden = true;
    poster.hidden = false;
    show('poster');
    fitTitle();
    // The name may be measured before its typeface has arrived.
    void document.fonts.ready.then(fitTitle);
    move([{ transform: 'scale(1.06) rotate(.7deg)' }, { transform: 'none' }], 190, 'cubic-bezier(.2,1.4,.4,1)');
    $('.sr').textContent = [...poster.querySelectorAll('h1, .line, .sub')].map((e) => e.textContent).join(' ');
    if (keyboard) title.focus({ preventScroll: true });
  };

  const open = () => {
    if (view === 'scene') return;
    view = 'scene';
    scene = new Scene(OBJECT.stop);
    if (!renderer) return freeze();
    waiting = true;
  };

  const drawDark = (r: Renderer) => {
    const [angle, height, distance, focal] = OBJECT.wide;
    r.draw(OBJECT, {
      time: OBJECT.stop - 0.75,
      camera: [angle + 0.1, height, distance, focal],
      zoom: 0.82,
      offset: spot,
      torch: { darkness: 1 - hunt.lit, at: [pointer.sx * 2 - 1, 1 - pointer.sy * 2] },
      inks: INKS,
    });
    root.dataset.time = (OBJECT.stop - 0.75).toFixed(3);
  };

  const drawScene = (r: Renderer) => {
    const width = sheet.clientWidth;
    const height = sheet.clientHeight;
    const offset: [number, number] = [(width / height) * 0.42, height < 520 ? 0.05 : 0.04];
    let camera: Shot = OBJECT.wide;
    let zoom = 0.95;
    let off: [number, number] = [0, 0];
    if (scene.shot < 2) {
      // Each close cut drifts a little, the two in opposite directions.
      const [angle, h, distance, focal] = OBJECT.close[scene.shot];
      const u = scene.progress;
      const way = scene.shot ? 1 : -1;
      camera = [angle + way * 0.1 * u, h, distance * (1 - 0.07 * u), focal];
    } else {
      const [angle, h, distance, focal] = OBJECT.wide;
      camera = [angle + (pointer.sx - 0.5) * 0.9 * scene.run, h + (0.5 - pointer.sy) * 0.9 * scene.run, distance, focal];
      // The third cut pulls back onto the poster's framing.
      const push = scene.shot === 2 ? 1 + 0.22 * (1 - ease(scene.progress)) : 1;
      zoom = clamp((width / height) * 0.53, 0.5, 0.9) * push;
      off = offset;
    }
    r.draw(OBJECT, { time: scene.time, camera, zoom, offset: off, freeze: scene.freeze, inks: INKS });
    root.dataset.time = scene.time.toFixed(3);
  };

  const tickDark = (r: Renderer, dt: number, now: number) => {
    const speed = Math.min(1, dt * 16);
    if (!pointer.used) {
      // Until a hand takes over, the torch wanders so the visitor sees what it does.
      const w = now / 1000;
      pointer.x = 0.5 + 0.34 * Math.sin(w * 0.62);
      pointer.y = 0.42 + 0.16 * Math.sin(w * 0.97);
    }
    pointer.sx += (pointer.x - pointer.sx) * speed;
    pointer.sy += (pointer.y - pointer.sy) * speed;
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const half = Math.min(width, height) / 2;
    const near = Math.hypot(
      pointer.sx * width - (width / 2 + spot[0] * half),
      pointer.sy * height - (height / 2 - spot[1] * half),
    ) < Math.min(width, height) * 0.24;
    if (hunt.found) {
      hunt.lit = Math.min(1, hunt.lit + dt * 2.6);
      if (hunt.lit >= 1 && (hunt.hold += dt) >= FOUND_HOLD) open();
    } else if (pointer.used && near) {
      hunt.rest += dt;
      if (hunt.rest > REST) {
        hunt.found = true;
        cap.textContent = 'Found it.';
        cap.dataset.b = '0';
        show('found');
      }
    } else {
      hunt.rest = 0;
    }
    drawDark(r);
  };

  const tickScene = (r: Renderer, dt: number, now: number) => {
    const speed = Math.min(1, dt * 7);
    pointer.sx += (pointer.x - pointer.sx) * speed;
    pointer.sy += (pointer.y - pointer.sy) * speed;
    if (waiting) {
      waiting = false;
      say(0);
      show('cut1');
      whip();
    } else if (scene.cutting) {
      if (scene.cut(dt)) {
        if (!scene.cutting) freeze();
        else {
          say(scene.shot);
          show(`cut${scene.shot + 1}`);
          if (scene.shot === 2) whip();
        }
      }
    } else {
      const moving = now - pointer.moved < MOVING_MS;
      if (scene.poster(dt, { moving, holding: pointer.holding })) dirty = true;
      root.dataset.frozen = String(scene.freeze > 0.5);
      if (!dirty) return;
      dirty = false;
    }
    drawScene(r);
  };

  let last = performance.now();
  const loop = (now: number) => {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (!renderer) return;
    const state = renderer.prepare(OBJECT);
    if (state === 'failed') {
      renderer = null;
      if (view === 'scene') freeze();
      return;
    }
    if (state === 'compiling') return;
    canvas.hidden = false;
    if (view === 'dark') tickDark(renderer, dt, now);
    else tickScene(renderer, dt, now);
  };

  const place = (e: PointerEvent) => {
    const box = stage.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    const y = (e.clientY - box.top) / box.height;
    if (Math.hypot(x - pointer.x, y - pointer.y) > 0.002) pointer.moved = performance.now();
    pointer.x = x;
    pointer.y = y;
    if (view === 'dark' && !pointer.used) {
      pointer.sx = x;
      pointer.sy = y;
    }
    pointer.used = true;
  };

  let press: ReturnType<typeof setTimeout>;
  stage.addEventListener('pointermove', place);
  stage.addEventListener('pointerdown', (e) => {
    keyboard = false;
    if (view === 'scene' && (waiting || scene.cutting)) return freeze();
    stage.setPointerCapture(e.pointerId);
    place(e);
    if (view === 'scene') press = setTimeout(() => (pointer.holding = true), HOLD_AFTER_MS);
  });
  for (const type of ['pointerup', 'pointercancel'] as const) {
    stage.addEventListener(type, (e) => {
      clearTimeout(press);
      if (pointer.holding) pointer.moved = performance.now() - 300;
      pointer.holding = false;
      // A lifted finger takes the torch with it.
      if (e.pointerType === 'touch' && view === 'dark') pointer.used = false;
    });
  }

  $('#light').addEventListener('click', (e) => {
    // A click made by the keyboard has no click count.
    keyboard = e.detail === 0;
    open();
  });

  addEventListener('keydown', (e) => {
    keyboard = true;
    if (view !== 'scene' || !(waiting || scene.cutting) || e.repeat || e.key === 'Shift') return;
    freeze();
    if (e.key !== 'Tab') e.preventDefault();
  });

  addEventListener('resize', () => {
    dirty = true;
    if (!poster.hidden) fitTitle();
  });

  // The object hides somewhere in the right half, clear of the words.
  const r = Math.random();
  spot[0] = (sheet.clientWidth / sheet.clientHeight) * (0.28 + 0.3 * r);
  spot[1] = 0.02 + 0.16 * ((r * 7) % 1);
  show('dark');
  requestAnimationFrame(loop);
}

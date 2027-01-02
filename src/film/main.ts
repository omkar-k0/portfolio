// Words, controls and the hand: runs the dark opening, the scenes, the line-up and the ending on the server-rendered page.
// data-shot, data-frozen, data-time and data-object on the root say what is on screen; styles and browser tests read them.
import { createRenderer, type Renderer, type SceneObject, type Shot } from './renderer';
import { Scene } from './sequence';
import { OBJECTS } from './objects';
import { showLineup, type PanelScene } from './lineup';
import { forgetProgress, loadProgress, saveProgress, storageReadable } from './progress';
import { showReel } from './ending';
import { createSound } from './sound';
import { INKS } from './inks';

// Seconds the torch has to rest on the object, and the light stays on, before the cuts start.
const REST = 0.28;
const FOUND_HOLD = 0.35;
// The pointer counts as moving for this long after it last moved; a press turns into a hold after HOLD_AFTER.
const MOVING_MS = 420;
const HOLD_AFTER_MS = 160;
// The line-up stays at least this long before a pick cuts away, so the screen changes at most twice a second.
const LINEUP_MS = 500;
const TAKE_MS = 300;
// The picture changes at most twice in any second. The rest is three frames of margin: a change is seen at the
// next paint, which comes sooner after some changes than others.
const CALM_MS = 1050;
// Objects are warmed one at a time, and only once the hand has rested this long.
const WARM_REST_MS = 900;
const WARM_GAP_MS = 60;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const ease = (t: number) => 1 - (1 - t) ** 3;

export function mount(root: HTMLElement, scenes: PanelScene[]) {
  const $ = <T extends HTMLElement = HTMLElement>(q: string) => root.querySelector<T>(q)!;
  const sheet = $('.sheet');
  const stage = $('.stage');
  const canvas = $<HTMLCanvasElement>('canvas');
  const cap = $('.cap');
  const opening = $('.opening');
  const poster = $('.poster');
  const title = poster.querySelector<HTMLElement>('h1')!;
  const study = poster.querySelector<HTMLAnchorElement>('a')!;
  const hub = $('.hub');
  const panels = $('.panels');
  const fly = $('.fly');
  const tally = $('.tally');
  const finale = $('.finale');
  const reel = $('.reel');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sound = createSound(root, $<HTMLButtonElement>('#sound'), (words) => ($('.sr').textContent = words));

  const objectOf = (i: number): SceneObject | undefined => OBJECTS.get(scenes[i].object ?? '');
  // The opening hides the first project's object.
  const hidden = objectOf(0)!;

  // Without WebGL the same words and buttons work on flat ground.
  const renderer: Renderer | null = createRenderer(canvas);
  let view: 'dark' | 'scene' | 'lineup' | 'end' = 'dark';
  let scene = new Scene(hidden.stop);
  /** The project on screen, by its place in the line-up. */
  let current = 0;
  const saved = loadProgress();
  /** Projects opened in this tab, by their place in the line-up. */
  const seen = new Set<number>();
  for (const slug of saved?.opened ?? []) {
    const index = scenes.findIndex((s) => s.slug === slug);
    if (index >= 0) seen.add(index);
  }
  /** When the visit began, by the wall clock so that it survives a Case study; 0 until the first move. */
  let started = saved?.started ?? 0;
  /** True from the moment the scene is asked for until its shader can draw the first cut. */
  let waiting = false;
  /** The first cut waits for this, so the line-up is not gone the moment it arrived. */
  let notBefore = 0;
  let lineupAt = 0;
  let stirred = 0;
  let warmedAt = 0;
  // The opening compiles the first object itself; a visitor who comes back skips the opening.
  const unwarmed = scenes.flatMap((_, i) => objectOf(i) ?? []).slice(seen.size ? 0 : 1);
  let dirty = true;
  let keyboard = false;
  // The canvas is opaque, so it stays out of sight until it can draw and the ground shows.
  canvas.hidden = true;
  const pointer = { x: 0.5, y: 0.5, sx: 0.5, sy: 0.5, used: false, moved: -Infinity, holding: false };
  const hunt = { rest: 0, lit: 0, hold: 0, found: false };
  const spot: [number, number] = [0, 0];

  /** When the last two changes of the whole picture happened, the older first. */
  let changed = [{ at: -Infinity }, { at: -Infinity }];
  const noteChange = () => {
    const change = { at: performance.now() };
    changed = [changed[1], change];
    // It counts from the frame that shows it: sizing a poster's name can hold that frame back.
    requestAnimationFrame(() => (change.at = performance.now()));
  };
  /** A change asked for too soon is waiting its turn; the picture holds still until then. */
  let held = 0;
  const whenCalm = (change: () => void) => {
    if (held) return;
    const wait = changed[0].at + CALM_MS - performance.now();
    if (wait <= 0) return change();
    held = window.setTimeout(() => {
      held = 0;
      change();
    }, wait);
  };

  const show = (shot: string) => {
    // The dark opening is the first picture, not a change of one.
    if (shot !== 'dark') noteChange();
    root.dataset.shot = shot;
    dirty = true;
  };

  const say = (i: number) => {
    cap.textContent = scenes[current].facts[i];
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
    // The approved posters give a name two lines, or three when it is long, and leave room for the words under it.
    // The factors are that many lines of slab, in font sizes.
    const slab = title.textContent!.length > 24 ? 3.3 : 2.3;
    while ((title.offsetHeight > size * slab + 12 || poster.offsetHeight > sheet.clientHeight * 0.8) && size > 32) {
      title.style.fontSize = `${(size -= 2)}px`;
    }
  };

  /** Takes away the line-up and the panel that grew over it. */
  const land = () => {
    fly.hidden = true;
    fly.getAnimations().forEach((a) => a.cancel());
    delete root.dataset.taking;
    panels.hidden = true;
    hub.hidden = true;
  };

  /** The picked panel grows over the whole screen, which covers the wait for its shader. */
  const take = (panel: HTMLElement) => {
    const still = scenes[current].still;
    if (!still) return;
    const all = sheet.getBoundingClientRect();
    const from = panel.getBoundingClientRect();
    fly.style.backgroundImage = `url("${still.lit}")`;
    fly.hidden = false;
    root.dataset.taking = 'true';
    if (reduced) return;
    fly.animate(
      [
        { clipPath: `inset(${from.top - all.top}px ${all.right - from.right}px ${all.bottom - from.bottom}px ${from.left - all.left}px)` },
        { clipPath: 'inset(0px)' },
      ],
      { duration: TAKE_MS, easing: 'cubic-bezier(.7,0,.15,1)', fill: 'both' },
    );
  };

  const count = () => {
    tally.hidden = false;
    tally.querySelector('.count')!.textContent = `${seen.size} of ${scenes.length} opened`;
    tally.querySelectorAll('i').forEach((tick, i) => tick.classList.toggle('on', i < seen.size));
  };

  let fetched = false;
  /** The line-up's pictures, asked for while the first poster is read, so its panels are not empty when it opens. */
  const fetchStills = () => {
    if (fetched) return;
    fetched = true;
    for (const { still } of scenes) if (still) new Image().src = still.lit;
  };

  const freeze = () => {
    fetchStills();
    // The line-up shows this one once it is opened.
    const { still } = scenes[current];
    if (still) new Image().src = still.poster;
    waiting = false;
    scene.skip();
    land();
    cap.textContent = '';
    root.dataset.frozen = 'true';
    opening.hidden = true;
    poster.hidden = false;
    show('poster');
    sound.click();
    fitTitle();
    // The name may be measured before its typeface has arrived.
    void document.fonts.ready.then(fitTitle);
    move([{ transform: 'scale(1.06) rotate(.7deg)' }, { transform: 'none' }], 190, 'cubic-bezier(.2,1.4,.4,1)');
    $('.sr').textContent = [...poster.querySelectorAll('h1, .line, .sub')].map((e) => e.textContent).join(' ');
    if (keyboard) title.focus({ preventScroll: true });
  };

  const write = (selector: string, text = '') => {
    const element = poster.querySelector<HTMLElement>(selector)!;
    element.textContent = text;
    element.hidden = !text;
  };

  /** Runs a project's scene; `panel` is the line-up panel it was picked from. */
  const open = (index: number, panel?: HTMLElement) => {
    if (view === 'scene') return;
    view = 'scene';
    current = index;
    seen.add(index);
    started ||= Date.now();
    saveProgress({ opened: [...seen].map((i) => scenes[i].slug), started });
    const { name, headline, story, source, href, tone } = scenes[index];
    const object = objectOf(index);
    scene = new Scene(object?.stop ?? 0);
    root.dataset.tone = tone;
    title.textContent = name;
    write('.line', headline);
    write('.sub', story);
    write('.src', story && source ? `Source: ${source}` : '');
    study.href = href;
    // After the last project, the way on is the ending rather than the line-up.
    $('#back').hidden = seen.size === scenes.length;
    $('#finish').hidden = seen.size < scenes.length;
    count();
    notBefore = 0;
    if (panel) {
      // The canvas still holds the last object until this one is drawn.
      canvas.hidden = true;
      notBefore = lineupAt + LINEUP_MS;
    }
    if (!renderer || !object) return whenCalm(freeze);
    waiting = true;
    if (panel) take(panel);
  };

  // The panels fill what the words under them leave.
  const fitPanels = () => (panels.style.height = `${$('.pan').offsetTop}px`);

  const lineup = () => {
    view = 'lineup';
    lineupAt = performance.now();
    const left = scenes.length - seen.size;
    showLineup(panels, scenes, seen);
    panels.hidden = false;
    poster.hidden = true;
    hub.hidden = false;
    hub.querySelector('h1')!.textContent = left === 1 ? 'One left.' : left ? 'The line-up.' : `All ${scenes.length}. Nobody talked.`;
    hub.querySelector('.sub')!.textContent =
      left === scenes.length - 1 ? `One down, ${left} to go. Pick the next one.`
      : left > 1 ? `${left} to go. Pick the next one.`
      : left ? 'You know what to do.'
      : 'Pick one to see it again.';
    $('#pick').hidden = !left;
    $('#more').hidden = !!left;
    count();
    root.dataset.frozen = 'false';
    delete root.dataset.object;
    show('lineup');
    fitPanels();
    $('.sr').textContent = [...hub.querySelectorAll('h1, .sub')].map((e) => e.textContent).join(' ');
    if (keyboard) (panels.querySelector<HTMLElement>('button:not(.seen)') ?? panels.querySelector('button'))!.focus({ preventScroll: true });
  };

  // The red field leaves room for two lanes of posters above the words.
  const fitReel = () => reel.style.setProperty('--lane', `${Math.max(70, ($('.pan').offsetTop + 48) / 2 - 8)}px`);

  const ending = () => {
    view = 'end';
    const seconds = Math.round((Date.now() - started) / 1000);
    finale.querySelector('.stay')!.textContent = seconds < 100 ? `${seconds} seconds` : `${Math.round(seconds / 60)} minutes`;
    panels.hidden = true;
    hub.hidden = true;
    poster.hidden = true;
    canvas.hidden = true;
    finale.hidden = false;
    reel.hidden = false;
    showReel(reel, scenes);
    root.dataset.frozen = 'false';
    delete root.dataset.object;
    show('end');
    sound.chord();
    fitReel();
    $('.sr').textContent = [...finale.querySelectorAll('h1, .line, .sub')].map((e) => e.textContent).join(' ');
    if (keyboard) finale.querySelector('h1')!.focus({ preventScroll: true });
  };

  const drawDark = (r: Renderer) => {
    const [angle, height, distance, focal] = hidden.wide;
    r.draw(hidden, {
      time: hidden.stop - 0.75,
      camera: [angle + 0.1, height, distance, focal],
      zoom: 0.82,
      offset: spot,
      torch: { darkness: 1 - hunt.lit, at: [pointer.sx * 2 - 1, 1 - pointer.sy * 2] },
      inks: INKS[scenes[0].tone],
    });
    root.dataset.object = hidden.id;
    root.dataset.time = (hidden.stop - 0.75).toFixed(3);
  };

  const drawScene = (r: Renderer, object: SceneObject) => {
    const width = sheet.clientWidth;
    const height = sheet.clientHeight;
    const offset: [number, number] = [(width / height) * 0.42, height < 520 ? 0.05 : 0.04];
    let camera: Shot = object.wide;
    let zoom = 0.95;
    let off: [number, number] = [0, 0];
    if (scene.shot < 2) {
      // Each close cut drifts a little, the two in opposite directions.
      const [angle, h, distance, focal] = object.close[scene.shot];
      const u = scene.progress;
      const way = scene.shot ? 1 : -1;
      camera = [angle + way * 0.1 * u, h, distance * (1 - 0.07 * u), focal];
    } else {
      const [angle, h, distance, focal] = object.wide;
      camera = [angle + (pointer.sx - 0.5) * 0.9 * scene.run, h + (0.5 - pointer.sy) * 0.9 * scene.run, distance, focal];
      // The third cut pulls back onto the poster's framing.
      const push = scene.shot === 2 ? 1 + 0.22 * (1 - ease(scene.progress)) : 1;
      zoom = clamp((width / height) * 0.53, 0.5, 0.9) * push;
      off = offset;
    }
    r.draw(object, { time: scene.time, camera, zoom, offset: off, freeze: scene.freeze, inks: INKS[scenes[current].tone] });
    root.dataset.object = object.id;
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
      if (hunt.lit >= 1 && (hunt.hold += dt) >= FOUND_HOLD) open(0);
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

  const tickScene = (r: Renderer, object: SceneObject, dt: number, now: number) => {
    const speed = Math.min(1, dt * 7);
    pointer.sx += (pointer.x - pointer.sx) * speed;
    pointer.sy += (pointer.y - pointer.sy) * speed;
    if (waiting) {
      // The later of two: the line-up's own stay, and calm after the change before the line-up.
      if (now < Math.max(notBefore, changed[0].at + CALM_MS)) return;
      waiting = false;
      land();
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
      const frozen = String(scene.freeze > 0.5);
      if (frozen !== root.dataset.frozen) {
        noteChange();
        root.dataset.frozen = frozen;
        if (frozen === 'true') sound.click();
      }
      if (!dirty) return;
      dirty = false;
    }
    drawScene(r, object);
  };

  const warmNext = (r: Renderer, now: number) => {
    const resting = view === 'lineup' || (view === 'scene' && !waiting && !scene.cutting && scene.freeze === 1);
    if (!resting || now - stirred < WARM_REST_MS || now - warmedAt < WARM_GAP_MS) return;
    warmedAt = now;
    if (unwarmed.length && r.warm(unwarmed[0])) unwarmed.shift();
  };

  let last = performance.now();
  const loop = (now: number) => {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (!renderer) return;
    warmNext(renderer, now);
    if (view === 'lineup' || view === 'end' || held) return;
    const object = view === 'dark' ? hidden : objectOf(current);
    if (!object) return;
    const state = renderer.prepare(object);
    if (state === 'failed') {
      // The words and buttons still work on the flat ground.
      canvas.hidden = true;
      if (view === 'scene' && (waiting || scene.cutting)) whenCalm(freeze);
      return;
    }
    if (state === 'compiling') return;
    if (view === 'dark') tickDark(renderer, dt, now);
    else tickScene(renderer, object, dt, now);
    // Unhidden only once it holds this object, so not while a picked panel is still covering the wait.
    if (!(view === 'scene' && waiting)) canvas.hidden = false;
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
    started ||= Date.now();
  };

  let press: ReturnType<typeof setTimeout>;
  stage.addEventListener('pointermove', place);
  stage.addEventListener('pointerdown', (e) => {
    keyboard = false;
    if (view === 'scene' && (waiting || scene.cutting)) return whenCalm(freeze);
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

  // A click made by the keyboard has no click count.
  const onPress = (element: HTMLElement, run: (e: MouseEvent) => void) =>
    element.addEventListener('click', (e) => {
      keyboard = e.detail === 0;
      run(e);
    });
  onPress($('#light'), () => open(0));
  onPress($('#back'), () => whenCalm(lineup));
  // The ending's links join the page only now.
  const toEnding = () => whenCalm(() => {
    const ways = $<HTMLTemplateElement>('.finale template').content.cloneNode(true) as DocumentFragment;
    onPress(ways.querySelector<HTMLElement>('#again')!, () => {
      forgetProgress();
      location.reload();
    });
    finale.append(ways);
    ending();
  });
  onPress($('#finish'), toEnding);
  onPress($('#more'), toEnding);
  onPress($('#pick'), () => {
    const index = scenes.findIndex((_, i) => !seen.has(i));
    open(index, panels.querySelector<HTMLElement>(`[data-index="${index}"]`)!);
  });
  onPress(panels, (e) => {
    const panel = (e.target as Element).closest('button');
    if (panel) open(Number(panel.dataset.index), panel);
  });

  // A panel under the pointer or the focus starts compiling its object before it is picked.
  for (const type of ['pointerover', 'focusin'] as const) {
    panels.addEventListener(type, (e) => {
      const panel = (e.target as Element).closest('button');
      const object = panel && objectOf(Number(panel.dataset.index));
      if (object) renderer?.prepare(object);
    });
  }
  for (const type of ['pointermove', 'pointerdown', 'keydown'] as const) {
    root.addEventListener(type, () => (stirred = performance.now()), { passive: true });
  }

  addEventListener('keydown', (e) => {
    keyboard = true;
    if (view !== 'scene' || !(waiting || scene.cutting) || e.repeat || e.key === 'Shift') return;
    whenCalm(freeze);
    if (e.key !== 'Tab') e.preventDefault();
  });

  addEventListener('resize', () => {
    dirty = true;
    if (!poster.hidden) fitTitle();
    if (view === 'lineup') fitPanels();
    if (view === 'end') fitReel();
  });

  // A page the browser kept whole holds the progress of when it was left, and its next save would overwrite what
  // was saved since; loading it anew reads that. With storage blocked only the page itself remembers.
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    if (storageReadable()) return location.reload();
    if (view !== 'scene') return;
    land();
    cap.textContent = '';
    lineup();
  });

  // The object hides somewhere in the right half, clear of the words.
  const r = Math.random();
  spot[0] = (sheet.clientWidth / sheet.clientHeight) * (0.28 + 0.3 * r);
  spot[1] = 0.02 + 0.16 * ((r * 7) % 1);
  if (seen.size) {
    opening.hidden = true;
    lineup();
    // The words under the panels change height when their typeface arrives.
    void document.fonts.ready.then(() => view === 'lineup' && fitPanels());
  } else {
    show('dark');
  }
  requestAnimationFrame(loop);
}

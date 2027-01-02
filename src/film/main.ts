// Words, controls and the hand: runs the dark opening, the scenes, the line-up and the ending on the server-rendered page.
// data-shot, data-frozen, data-time and data-object on the root say what is on screen; styles and browser tests read them.
// data-pictures says the device gets finished pictures: it has no WebGL 2, or it is too slow for it.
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
// Narrower than this, width to height, is an upright phone: the object on top, the words below (film.css).
const UPRIGHT = 0.86;
// Resolution steps of the moving picture. A device averaging over SLOW_MS between drawn frames takes the next step
// down; one still over TOO_SLOW_MS at the last step gets the pictures.
const SCALES = [1, 0.8, 0.64, 0.52];
const SLOW_MS = 24;
const TOO_SLOW_MS = 40;
// A visitor left waiting this long for a first picture gets the finished one.
const COMPILE_LIMIT_MS = 10_000;
// A finger that travels this far is dragging, not holding.
const HOLD_SLOP_PX = 8;
// An arrow key moves the torch or the hand this far, as a share of the screen.
const STEP = 0.04;
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const ease = (t: number) => 1 - (1 - t) ** 3;

export function mount(root: HTMLElement, scenes: PanelScene[]) {
  const $ = <T extends HTMLElement = HTMLElement>(q: string) => root.querySelector<T>(q)!;
  const sheet = $('.sheet');
  const stage = $('.stage');
  const canvas = $<HTMLCanvasElement>('canvas');
  const picture = $<HTMLImageElement>('.picture');
  const pan = $('.pan');
  const upright = () => sheet.clientWidth / sheet.clientHeight < UPRIGHT;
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

  // Null once the device gets pictures.
  let renderer: Renderer | null = createRenderer(canvas);
  /** The step in SCALES, and the running average of the time between drawn frames. */
  let step = 0;
  let average = 16;
  let averaged = 0;
  /** True when the last frame drew the film, so the time until this one says how fast the device is. */
  let drew = false;
  /** Since when the visitor has waited for a picture that is still compiling; 0 while not waiting. */
  let compiling = 0;
  /** Where the words begin on an upright phone's poster, known before it shows so the third cut can aim there. */
  let wordsAt = 0;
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
    if (!renderer) paint();
  };

  /** The finished picture that stands where the canvas would draw. */
  const paint = () => {
    // A scene still cutting keeps what is on screen until its poster's turn.
    if (view === 'scene' && (waiting || scene.cutting)) return;
    canvas.hidden = true;
    const still = view === 'dark' ? scenes[0].still?.lit : view === 'scene' ? scenes[current].still?.poster : undefined;
    picture.hidden = !still;
    if (still) picture.src = still;
    // On an upright phone the picture fills what is above the words, which differ in height.
    sheet.style.setProperty('--words', `${pan.offsetTop}px`);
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
    // An upright phone keeps the top of the screen for the object.
    // On a phone on its side the tilted name needs headroom too.
    const room = sheet.clientHeight * (upright() ? 0.62 : sheet.clientHeight < 520 ? 0.74 : 0.8);
    while ((title.offsetHeight > size * slab + 12 || poster.offsetHeight > room) && size > 32) {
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
    const fit = () => {
      fitTitle();
      wordsAt = pan.offsetTop;
      dirty = true;
      if (!renderer) paint();
    };
    fit();
    // The name may be measured before its typeface has arrived.
    void document.fonts.ready.then(() => view === 'scene' && fit());
    move([{ transform: 'scale(1.06) rotate(.7deg)' }, { transform: 'none' }], 190, 'cubic-bezier(.2,1.4,.4,1)');
    announce(poster, tally.querySelector('.count')!);
    if (keyboard) title.focus({ preventScroll: true });
  };

  /** Reads out the headings and lines of what is on screen, and the count where given. */
  const announce = (words: HTMLElement, count?: Element) => {
    const parts = [...words.querySelectorAll('h1, .line, .sub'), ...(count ? [count] : [])];
    $('.sr').textContent = parts.map((e) => e.textContent).join(' ');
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
    // The words' height, measured now with them laid out and never painted, is where the third cut aims.
    const before = [opening.hidden, hub.hidden, poster.hidden];
    opening.hidden = hub.hidden = true;
    poster.hidden = false;
    fitTitle();
    wordsAt = sheet.clientHeight - pan.offsetHeight;
    [opening.hidden, hub.hidden, poster.hidden] = before;
    compiling = 0;
    notBefore = 0;
    if (panel) {
      // The canvas still holds the last object until this one is drawn.
      canvas.hidden = true;
      notBefore = lineupAt + LINEUP_MS;
    }
    // With less motion there are no cuts: the still poster comes straight away.
    if (!renderer || !object || reduced) return whenCalm(freeze);
    waiting = true;
    if (panel) take(panel);
  };

  // The panels fill what the words under them leave.
  const fitPanels = () => (panels.style.height = `${pan.offsetTop}px`);
  /** Whether the line-up on screen was built for an upright phone. */
  let builtUpright = false;
  const buildLineup = () => showLineup(panels, scenes, seen, (builtUpright = upright()));

  const focusPanel = () =>
    (panels.querySelector<HTMLElement>('button:not(.seen)') ?? panels.querySelector('button'))!.focus({ preventScroll: true });

  const lineup = () => {
    view = 'lineup';
    // Coming back from the ending takes its contact links out of the page again.
    finale.hidden = true;
    reel.hidden = true;
    finale.querySelector(':scope > .acts')?.remove();
    lineupAt = performance.now();
    const left = scenes.length - seen.size;
    buildLineup();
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
    announce(hub, tally.querySelector('.count')!);
    if (keyboard) focusPanel();
  };

  // The red field leaves room for two lanes of posters above the words.
  const fitReel = () => {
    // A short screen shows one lane; which screens is the styles' rule.
    const lanes = [...reel.children].filter((lane) => getComputedStyle(lane).display !== 'none').length;
    reel.style.setProperty('--lane', `${Math.max(70, (pan.offsetTop + 48) / lanes - 8)}px`);
  };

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
    announce(finale);
    if (keyboard) finale.querySelector('h1')!.focus({ preventScroll: true });
  };

  /** How far an upright phone raises the object to clear words that begin at `top`, in half screen widths. */
  const raise = (top: number) => (sheet.clientHeight - top) / sheet.clientWidth;

  /** Two random numbers in one, for where on the table the object hides. */
  const chance = Math.random();
  /** An upright phone hides it above the words; a wide screen in the right half, clear of them. */
  const hideObject = () => {
    const other = (chance * 7) % 1;
    const narrow = upright();
    spot[0] = narrow ? (chance - 0.5) * 0.7 : (sheet.clientWidth / sheet.clientHeight) * (0.28 + 0.3 * chance);
    spot[1] = narrow ? raise(pan.offsetTop) - 0.05 + 0.2 * other : 0.02 + 0.16 * other;
  };

  const drawDark = (r: Renderer) => {
    const [angle, height, distance, focal] = hidden.wide;
    // A hidden canvas has no size to draw at.
    canvas.hidden = false;
    r.draw(hidden, {
      time: hidden.stop - 0.75,
      camera: [angle + 0.1, height, distance, focal],
      zoom: 0.82,
      offset: spot,
      torch: { darkness: 1 - hunt.lit, at: [pointer.sx * 2 - 1, 1 - pointer.sy * 2] },
      scale: SCALES[step],
      inks: INKS[scenes[0].tone],
    });
    root.dataset.object = hidden.id;
    root.dataset.time = (hidden.stop - 0.75).toFixed(3);
  };

  const drawScene = (r: Renderer, object: SceneObject) => {
    // Shown before it is measured: a hidden canvas has no size, and a still poster is drawn only once.
    canvas.hidden = false;
    const width = sheet.clientWidth;
    const height = sheet.clientHeight;
    const narrow = upright();
    const offset: [number, number] = narrow ? [0, raise(wordsAt)] : [(width / height) * 0.42, height < 520 ? 0.05 : 0.04];
    let camera: Shot = object.wide;
    let zoom = narrow ? 0.62 : 0.95;
    let off: [number, number] = [0, narrow ? 0.15 : 0];
    let clip = 1;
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
      zoom = push * (narrow ? clamp((wordsAt / width) * 0.92, 0.45, 0.95) : clamp((width / height) * 0.53, 0.5, 0.9));
      off = offset;
      // Nothing shows under the words' own ground.
      if (narrow && scene.shot === 3) clip = Math.min(1, (wordsAt + 4) / height);
    }
    canvas.hidden = false;
    r.draw(object, { time: scene.time, camera, zoom, offset: off, clip, scale: SCALES[step], freeze: scene.freeze, inks: INKS[scenes[current].tone] });
    root.dataset.object = object.id;
    root.dataset.time = scene.time.toFixed(3);
  };

  const tickDark = (r: Renderer, dt: number, now: number) => {
    const speed = Math.min(1, dt * 16);
    if (!pointer.used) {
      // Until a hand takes over, the torch wanders so the visitor sees what it does.
      const w = now / 1000;
      pointer.x = 0.5 + 0.34 * Math.sin(w * 0.62);
      pointer.y = (upright() ? 0.3 : 0.42) + 0.16 * Math.sin(w * 0.97);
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
        $('.sr').textContent = cap.textContent;
        show('found');
      }
    } else {
      hunt.rest = 0;
    }
    drew = true;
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
      // With less motion the poster stays still under a moving hand.
      const moving = !reduced && now - pointer.moved < MOVING_MS;
      if (scene.poster(dt, { moving, holding: !reduced && pointer.holding })) dirty = true;
      const frozen = String(scene.freeze > 0.5);
      if (frozen !== root.dataset.frozen) {
        noteChange();
        root.dataset.frozen = frozen;
        if (frozen === 'true') sound.click();
      }
      if (!dirty) return;
      dirty = false;
    }
    drew = true;
    drawScene(r, object);
  };

  /** Swaps to the pictures when the picture may next change, from whatever the film was doing. */
  const toPictures = () => {
    if (!renderer) return;
    renderer = null;
    root.dataset.pictures = 'true';
    delete root.dataset.object;
    // Nothing would draw the found object's light coming up, so its project opens now.
    if (view === 'dark' && hunt.found) return open(0);
    whenCalm(() => {
      if (view === 'scene') {
        if (waiting || scene.cutting) return freeze();
        scene.skip();
        root.dataset.frozen = 'true';
      }
      if (view === 'dark' || view === 'scene') noteChange();
      paint();
    });
  };

  /** Takes the time since a drawn frame, and lowers the quality on a device that cannot keep up. */
  const keepPace = (ms: number) => {
    // The first frames carry one-off work, and one long stall says little about the rest.
    if (++averaged < 12) return;
    average += (Math.min(ms, 100) - average) * 0.08;
    if (step < SCALES.length - 1) {
      if (average <= SLOW_MS) return;
      step += 1;
      average = 16;
      averaged = 0;
      dirty = true;
    } else if (average > TOO_SLOW_MS) {
      toPictures();
    }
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
    const ms = now - last;
    const dt = Math.min(0.05, Math.max(0, ms / 1000));
    last = now;
    // A gap of a second is a tab that was away.
    if (drew && ms < 1000 && renderer) keepPace(ms);
    drew = false;
    if (!renderer) return;
    warmNext(renderer, now);
    if (view === 'lineup' || view === 'end' || held) return;
    const object = view === 'dark' ? hidden : objectOf(current);
    if (!object) return;
    const state = renderer.prepare(object);
    if (state === 'failed') return toPictures();
    if (state === 'compiling') {
      compiling = view === 'dark' || waiting || canvas.hidden ? compiling || now : 0;
      if (compiling && now - compiling > COMPILE_LIMIT_MS) toPictures();
      return;
    }
    compiling = 0;
    if (view === 'dark') tickDark(renderer, dt, now);
    else tickScene(renderer, object, dt, now);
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
  /** Where a finger that is down last settled; null for a mouse, which runs the film without being pressed. */
  let finger: { x: number; y: number } | null = null;
  const armHold = () => {
    clearTimeout(press);
    press = setTimeout(() => (pointer.holding = true), HOLD_AFTER_MS);
  };
  stage.addEventListener('pointermove', (e) => {
    place(e);
    // Dragging runs the film; only a finger that rests rewinds it.
    if (!finger || Math.hypot(e.clientX - finger.x, e.clientY - finger.y) < HOLD_SLOP_PX) return;
    finger = { x: e.clientX, y: e.clientY };
    pointer.holding = false;
    if (view === 'scene') armHold();
  });
  // A long press is the film's rewind, not the browser's menu.
  stage.addEventListener('contextmenu', (e) => e.preventDefault());
  stage.addEventListener('pointerdown', (e) => {
    keyboard = false;
    if (view === 'scene' && (waiting || scene.cutting)) return whenCalm(freeze);
    // A picture has no torch to hunt with, so a press on the dark turns the light on.
    if (!renderer) return view === 'dark' ? open(0) : undefined;
    stage.setPointerCapture(e.pointerId);
    place(e);
    finger = e.pointerType === 'mouse' ? null : { x: e.clientX, y: e.clientY };
    if (view === 'scene') armHold();
  });
  for (const type of ['pointerup', 'pointercancel'] as const) {
    stage.addEventListener(type, (e) => {
      clearTimeout(press);
      release();
      finger = null;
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

  /** An arrow key does what the pointer does: moves the torch, or the hand that runs the film. */
  const nudge = ([x, y]: [number, number]) => {
    // The wandering torch is taken over where it is.
    if (view === 'dark' && !pointer.used) [pointer.x, pointer.y] = [pointer.sx, pointer.sy];
    pointer.x = clamp(pointer.x + x * STEP, 0, 1);
    pointer.y = clamp(pointer.y + y * STEP, 0, 1);
    pointer.moved = performance.now();
    pointer.used = true;
    started ||= Date.now();
  };
  /** Moves the focus to the panel beside, above or below. */
  const walk = ([x, y]: [number, number]) => {
    const all = [...panels.querySelectorAll('button')];
    const here = document.activeElement as HTMLButtonElement;
    const at = all.indexOf(here);
    if (at < 0) return focusPanel();
    let next: Element | undefined = all[at + x];
    if (y) {
      const row = here.parentElement!;
      const other = y > 0 ? row.nextElementSibling : row.previousElementSibling;
      // A shorter row ends where its last panel is.
      next = other?.children[Math.min([...row.children].indexOf(here), other.children.length - 1)];
    }
    (next as HTMLButtonElement | undefined)?.focus({ preventScroll: true });
  };
  const release = () => {
    if (pointer.holding) pointer.moved = performance.now() - 300;
    pointer.holding = false;
  };

  addEventListener('keydown', (e) => {
    keyboard = true;
    if (view === 'scene' && (waiting || scene.cutting)) {
      if (e.repeat || e.key === 'Shift') return;
      // An arrow still moving the torch as the cuts start is not a wish to skip them.
      if (ARROWS[e.key]) {
        if (!e.altKey && !e.ctrlKey && !e.metaKey) e.preventDefault();
        return;
      }
      whenCalm(freeze);
      if (e.key !== 'Tab') e.preventDefault();
      return;
    }
    // Leaves the browser's own shortcuts alone, such as Alt and an arrow for back.
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key === 'Escape') {
      if (!e.repeat && (view === 'scene' || view === 'end')) whenCalm(lineup);
      return;
    }
    const way = ARROWS[e.key];
    if (!way) return;
    e.preventDefault();
    if (view === 'lineup') walk(way);
    else if (view !== 'end') {
      nudge(way);
      // On a poster the left arrow, held, rewinds as a press does.
      if (view === 'scene' && e.key === 'ArrowLeft') pointer.holding = true;
    }
  });
  addEventListener('keyup', (e) => {
    if (e.key === 'ArrowLeft') release();
  });
  // A key let go in another window sends no keyup.
  addEventListener('blur', release);

  addEventListener('resize', () => {
    dirty = true;
    if (!poster.hidden) {
      fitTitle();
      wordsAt = pan.offsetTop;
    }
    if (view === 'lineup') {
      // A phone turned on its side stands its line-up anew.
      if (builtUpright !== upright()) buildLineup();
      fitPanels();
    }
    if (view === 'end') fitReel();
    if (view === 'dark') hideObject();
    if (!renderer) paint();
  });
  canvas.addEventListener('webglcontextlost', toPictures);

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

  if (!renderer) root.dataset.pictures = 'true';
  hideObject();
  if (seen.size) {
    opening.hidden = true;
    lineup();
    // The words under the panels change height when their typeface arrives.
    void document.fonts.ready.then(() => view === 'lineup' && fitPanels());
  } else if (reduced) {
    // No torch hunt either: the visit starts on the first still poster.
    open(0);
  } else {
    show('dark');
    // The words' height settles when their typeface arrives, and the hiding place goes by it.
    void document.fonts.ready.then(() => {
      if (view !== 'dark') return;
      hideObject();
      if (!renderer) paint();
    });
  }
  requestAnimationFrame(loop);
}

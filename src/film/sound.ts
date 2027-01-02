// The film's sound, made in the browser with no sound files: a swung bass and drum loop, a click at each freeze and
// a chord at the ending. Off until the button is pressed, and nothing about it is remembered.

// Sixteen steps to the bar: the bass walks in A minor, as MIDI notes, 0 for a rest.
const BASS = [45, 0, 0, 48, 0, 0, 50, 51, 52, 0, 0, 50, 0, 48, 43, 0, 45, 0, 0, 48, 0, 0, 50, 0, 55, 0, 54, 52, 0, 50, 48, 43];
const STEP_SECONDS = 60 / 104 / 4;
const CHORD = [110, 138.6, 164.8, 207.7];
const LEVEL = 0.8;
const FADE_IN = 0.3;
// Seconds of fade for a press, a hidden tab or a link to another page.
const FADE_OUT = 0.2;

interface Rig {
  ctx: AudioContext;
  out: GainNode;
  /** The loop goes through this, which opens while the film runs and closes on a poster and in the dark. */
  band: BiquadFilterNode;
  noise: AudioBuffer;
}

function build(): Rig {
  const ctx = new AudioContext();
  const out = ctx.createGain();
  const limiter = ctx.createDynamicsCompressor();
  const band = ctx.createBiquadFilter();
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  limiter.threshold.value = -16;
  limiter.ratio.value = 10;
  band.type = 'lowpass';
  out.gain.value = 0;
  band.connect(out);
  out.connect(limiter).connect(ctx.destination);
  return { ctx, out, band, noise };
}

/** One note that strikes and dies away; `to` bends its pitch on the way. */
function tone({ ctx }: Rig, into: AudioNode, at: number, hz: number, gain: number, seconds: number, type: OscillatorType, to?: number) {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(hz, at);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, at + seconds * 0.7);
  env.gain.setValueAtTime(0, at);
  env.gain.linearRampToValueAtTime(gain, at + 0.006);
  env.gain.exponentialRampToValueAtTime(0.0007, at + seconds);
  osc.connect(env).connect(into);
  osc.start(at);
  osc.stop(at + seconds + 0.05);
}

/** A short burst of filtered noise: the drums' skins and the click's blades. */
function hiss({ ctx, noise }: Rig, into: AudioNode, at: number, hz: number, q: number, gain: number, seconds: number) {
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const env = ctx.createGain();
  source.buffer = noise;
  filter.type = 'bandpass';
  filter.frequency.value = hz;
  filter.Q.value = q;
  env.gain.setValueAtTime(0, at);
  env.gain.linearRampToValueAtTime(gain, at + 0.003);
  env.gain.exponentialRampToValueAtTime(0.0007, at + seconds);
  source.connect(filter).connect(env).connect(into);
  source.start(at, Math.random() * 0.5, seconds + 0.05);
}

/** One step of the loop, at time `t`. */
function play(rig: Rig, step: number, t: number) {
  const { band } = rig;
  const s = step % 16;
  const note = BASS[step % BASS.length];
  if (note) tone(rig, band, t, 440 * 2 ** ((note - 69) / 12), 0.34, 0.26, 'triangle');
  if (s % 2 === 0 || s === 15) hiss(rig, band, t, 7200, 0.8, s % 4 === 2 ? 0.14 : 0.07, 0.05);
  if (s === 4 || s === 12) hiss(rig, band, t, 1800, 1.1, 0.26, 0.11);
  if (s === 0 || s === 10) tone(rig, band, t, 105, 0.5, 0.2, 'sine', 44);
}

/** Runs the sound button, and the fades for a hidden tab and for leaving the page. */
export function createSound(root: HTMLElement, button: HTMLButtonElement, announce: (words: string) => void) {
  let rig: Rig | null = null;
  let on = false;
  let loop = 0;
  let rest = 0;
  let step = 0;
  let next = 0;

  const fade = ({ ctx, out }: Rig, to: number, seconds: number) => {
    const now = ctx.currentTime;
    out.gain.cancelScheduledValues(now);
    out.gain.setValueAtTime(out.gain.value, now);
    out.gain.linearRampToValueAtTime(to, now + seconds);
  };

  // Notes are booked a little ahead, so a busy frame does not make the beat stumble.
  const book = () => {
    while (next < rig!.ctx.currentTime + 0.25) {
      // Every second step comes late: the swing.
      play(rig!, step, next + (step % 2 ? STEP_SECONDS * 0.28 : 0));
      step += 1;
      next += STEP_SECONDS;
    }
  };

  const playing = () => on && !document.hidden;

  /** Sets the loop's filter by what is on screen, as the root says it. */
  const tune = () => {
    if (!rig) return;
    const { shot = '', frozen } = root.dataset;
    const running = shot.startsWith('cut') || shot === 'end' || (shot === 'poster' && frozen === 'false');
    const hz = running ? 9000 : shot === 'dark' || shot === 'found' ? 420 : 900;
    rig.band.frequency.setTargetAtTime(hz, rig.ctx.currentTime, 0.08);
  };
  new MutationObserver(tune).observe(root, { attributeFilter: ['data-shot', 'data-frozen'] });

  /** Starts or stops the audio to match the button and the tab. */
  const apply = () => {
    clearInterval(loop);
    clearTimeout(rest);
    if (!rig) return;
    const { ctx } = rig;
    if (playing()) {
      void ctx.resume();
      fade(rig, LEVEL, FADE_IN);
      next = ctx.currentTime + 0.08;
      book();
      loop = window.setInterval(book, 90);
    } else {
      fade(rig, 0, FADE_OUT);
      // A little after the fade, so it is not cut short.
      rest = window.setTimeout(() => void ctx.suspend(), FADE_OUT * 1000 + 100);
    }
  };

  const set = (value: boolean) => {
    if (value === on) return;
    on = value;
    button.textContent = on ? 'Sound is on' : 'Sound is off';
    // The first press makes the audio: a browser allows none before one, and the film makes none.
    if (on) rig ??= build();
    tune();
    apply();
  };

  button.hidden = !('AudioContext' in window);
  button.addEventListener('click', () => {
    set(!on);
    announce(button.textContent!);
  });
  document.addEventListener('visibilitychange', apply);
  // A page the browser keeps whole comes back as a new visit, with the sound off.
  addEventListener('pagehide', () => set(false));
  // A link to another page waits for the fade, which the next page would otherwise cut off.
  root.addEventListener('click', (e) => {
    const link = (e.target as Element).closest('a');
    if (!on || !link || !link.protocol.startsWith('http') || link.target === '_blank') return;
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    set(false);
    setTimeout(() => location.assign(link.href), FADE_OUT * 1000);
  });

  return {
    /** The click of a freeze: two shutter blades and a low knock. */
    click() {
      if (!playing()) return;
      const t = rig!.ctx.currentTime;
      hiss(rig!, rig!.out, t, 3800, 1.2, 0.5, 0.05);
      hiss(rig!, rig!.out, t + 0.055, 2200, 1.4, 0.45, 0.07);
      tone(rig!, rig!.out, t, 110, 0.3, 0.22, 'sine', 50);
    },
    /** The ending's chord. */
    chord() {
      if (!playing()) return;
      for (const hz of CHORD) tone(rig!, rig!.out, rig!.ctx.currentTime, hz * 2, 0.11, 1.1, 'sawtooth');
    },
  };
}

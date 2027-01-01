// The timing of one scene: three cuts, then a poster whose film runs while a hand moves or holds.
// No page or canvas here.

/** Seconds per cut. Any two together last over a second, so the picture changes at most twice a second. */
export const CUT_SECONDS = [0.56, 0.56, 0.72] as const;

const FILM_BEFORE_FREEZE = 1.35;
// Seconds the poster or its running film stays before they may trade places, so the screen changes at most twice a second.
const STATE_SECONDS = 0.5;

export interface Hand { moving: boolean; holding: boolean }

export class Scene {
  /** 0 to 2 during the cuts, 3 on the poster. */
  shot = 0;
  /** Seconds into the current cut. */
  at = 0;
  /** The object's own clock. */
  time: number;
  /** 1 is the frozen poster, 0 the running film. */
  freeze = 0;
  /** Eases from 0 to 1 while the film runs, so the camera starts to follow the hand gently. */
  run = 0;
  private live = false;
  /** Seconds until the poster and the film may trade places. */
  private held = 0;

  constructor(private readonly stop: number) {
    this.time = Math.max(0.02, stop - FILM_BEFORE_FREEZE);
  }

  get cutting() { return this.shot < 3; }

  /** How far into the current cut, 0 to 1. */
  get progress() { return this.cutting ? Math.min(1, this.at / CUT_SECONDS[this.shot]) : 1; }

  /** Advances the cuts; true when a new shot (or the poster) begins. */
  cut(dt: number): boolean {
    this.at += dt;
    const length = CUT_SECONDS[this.shot];
    const u = this.at / length;
    if (u >= 1) {
      this.at = 0;
      this.shot += 1;
      if (!this.cutting) this.skip();
      // This frame already draws the new shot.
      else if (this.shot === 2) this.ramp();
      return true;
    }
    // The film speed changes inside every cut: fast then slow, and the last one ramps into the freeze.
    if (this.shot === 2) {
      this.ramp();
    } else {
      this.time += dt * (u < 0.35 ? 2.4 : 0.35);
    }
    return false;
  }

  /** The third cut's clock, set by how much of the cut is left so that it ends on the stop. */
  private ramp() {
    const left = CUT_SECONDS[2] - this.at;
    this.time = this.stop - left * (0.5 + left * 1.1);
  }

  skip() {
    this.shot = 3;
    this.freeze = 1;
    this.run = 0;
    this.time = this.stop;
    this.live = false;
    // A skipped cut may have only just appeared, so the poster arrives for two turns.
    this.held = 2 * STATE_SECONDS;
  }

  /** Advances the poster; true when the picture changed. */
  poster(dt: number, { moving, holding }: Hand): boolean {
    this.held -= dt;
    if ((holding || moving) !== this.live && this.held <= 0) {
      this.live = !this.live;
      this.held = STATE_SECONDS;
    }
    const { live } = this;
    const before = this.freeze;
    this.freeze = live ? Math.max(0, this.freeze - dt * 9) : Math.min(1, this.freeze + dt * 9);
    if (live) {
      this.run += (1 - this.run) * Math.min(1, dt * 6);
      this.time = Math.max(0.02, this.time + dt * (holding ? -1.5 : 1));
    }
    return live || before !== this.freeze;
  }
}

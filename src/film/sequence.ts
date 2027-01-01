// The timing of one scene: three cuts, then a poster whose film runs only while a hand moves.
// No page or canvas here.

/** Seconds per cut. Their sum of any two stays near a second, so the picture changes at most twice a second. */
export const CUT_SECONDS = [0.56, 0.56, 0.72] as const;

const FILM_BEFORE_FREEZE = 1.35;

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
      return true;
    }
    // The film speed changes inside every cut: fast then slow, and the last one ramps into the freeze.
    if (this.shot === 2) {
      const left = length - this.at;
      this.time = this.stop - left * (0.5 + left * 1.1);
    } else {
      this.time += dt * (u < 0.35 ? 2.4 : 0.35);
    }
    return false;
  }

  skip() {
    this.shot = 3;
    this.freeze = 1;
    this.run = 0;
    this.time = this.stop;
  }

  /** Advances the poster; true when the picture changed. */
  poster(dt: number, { moving, holding }: Hand): boolean {
    const live = holding || moving;
    const before = this.freeze;
    this.freeze = live ? Math.max(0, this.freeze - dt * 9) : Math.min(1, this.freeze + dt * 9);
    if (live) {
      this.run += (1 - this.run) * Math.min(1, dt * 6);
      this.time = Math.max(0.02, this.time + dt * (holding ? -1.5 : 1));
    }
    return live || before !== this.freeze;
  }
}

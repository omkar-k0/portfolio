// The ending's rolling posters: every project's picture, in two lanes.
import type { PanelScene } from './lineup';

export function showReel(reel: HTMLElement, scenes: PanelScene[]) {
  if (reel.hasChildNodes()) return;
  const half = Math.ceil(scenes.length / 2);
  reel.append(...[scenes.slice(0, half), scenes.slice(half)].map((row) => {
    const lane = document.createElement('div');
    lane.className = 'lane';
    // Four copies: the lane rolls by half its length, and the other half still has to cover a wide screen.
    lane.append(...[0, 1, 2, 3].flatMap(() => row.map((scene) => {
      const frame = document.createElement('i');
      frame.dataset.tone = scene.tone;
      if (scene.still) frame.style.backgroundImage = `url("${scene.still.poster}")`;
      return frame;
    })));
    return lane;
  }));
}

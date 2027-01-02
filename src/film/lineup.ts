// The line-up: one slanted panel per project, in two rows, or four on an upright phone. Panels show the stills that
// scripts/film-stills.mjs drew, so showing them needs no shader.
import type { FilmScene } from '../data/film';

export interface Still { lit: string; poster: string }

export type PanelScene = FilmScene & { still?: Still };

const STAGGER_MS = 38;

const halves = (n: number) => [Math.ceil(n / 2), Math.floor(n / 2)];

export function showLineup(panels: HTMLElement, scenes: PanelScene[], seen: ReadonlySet<number>, upright: boolean) {
  // 14 panels stand in rows of 7 and 7, or of 4, 3, 4 and 3 on an upright phone.
  const sizes = upright ? halves(scenes.length).flatMap(halves) : halves(scenes.length);
  let next = 0;
  panels.replaceChildren(...sizes.map((size, row) => {
    const line = document.createElement('div');
    line.className = 'row';
    const first = next;
    next += size;
    line.append(...scenes.slice(first, next).map((scene, column) => {
      const index = first + column;
      const opened = seen.has(index);
      const panel = document.createElement('button');
      panel.type = 'button';
      panel.dataset.index = String(index);
      panel.dataset.slug = scene.slug;
      panel.dataset.tone = scene.tone;
      panel.classList.toggle('seen', opened);
      panel.setAttribute('aria-label', opened ? `${scene.name}, opened` : `Project ${index + 1} of ${scenes.length}, not opened yet`);
      // Rows come in from opposite sides, each panel a beat after its neighbour.
      panel.style.setProperty('--delay', `${(row * 2 + column) * STAGGER_MS}ms`);
      panel.style.setProperty('--from', row % 2 ? '105%' : '-105%');
      if (scene.still) {
        const picture = document.createElement('img');
        picture.alt = '';
        picture.decoding = 'async';
        picture.src = opened ? scene.still.poster : scene.still.lit;
        picture.dataset.object = scene.object;
        panel.append(picture);
      }
      if (opened) panel.append(Object.assign(document.createElement('span'), { textContent: scene.name }));
      return panel;
    }));
    return line;
  }));
}

// The three inks each tone prints a poster in. The page's own colours for the same tones are in film.css.
import type { Tone } from '../data/film';
import type { Inks } from './renderer';

export const INKS: Record<Tone, Inks> = {
  mustard: { ground: '#eab01f', shadow: '#17110b', paper: '#fff3d6' },
  red: { ground: '#c23320', shadow: '#17110b', paper: '#fff3d6' },
  cream: { ground: '#f0dfba', shadow: '#17110b', paper: '#fffaf0' },
  green: { ground: '#1d5441', shadow: '#0d1511', paper: '#fff3d6' },
};

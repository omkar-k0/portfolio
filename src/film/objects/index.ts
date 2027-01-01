// Every drawn object, by the id a film entry names (src/data/film.ts).
import type { SceneObject } from '../renderer';
import { plate } from './plate';
import { gears } from './gears';
import { lieDetector } from './lie-detector';
import { fuelCan } from './fuel-can';
import { phone } from './phone';
import { metalHall } from './metal-hall';
import { dominoes } from './dominoes';
import { plant } from './plant';
import { coins } from './coins';
import { scale } from './scale';
import { judgeHammer } from './hammer';
import { magnifier } from './magnifier';
import { trophy } from './trophy';
import { clapperboard } from './clapperboard';

export const OBJECTS: ReadonlyMap<string, SceneObject> = new Map(
  [plate, gears, lieDetector, fuelCan, phone, metalHall, dominoes, plant, coins, scale, judgeHammer, magnifier, trophy, clapperboard].map((o) => [o.id, o]),
);

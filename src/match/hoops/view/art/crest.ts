// A badge wears the permanent club colours, even when the visitors change strip.
import { hexToInt, PixelBuffer } from '../../../../art/pixel';
import { MOTIFS } from './crestMotifs';
import { CHALK, INK, ramp } from './look';

export interface Crest {
  motif: string;
  name: string;
  jersey: number;
  trim: number;
}

export interface CourtIdentity {
  home: Crest;
  away: Crest;
  /** A neutral court has two competitors but no host or honours. */
  neutral?: true;
  titles: readonly { season: number; name: string }[];
}

const knownMotif = (id: string | undefined): string =>
  id && Object.prototype.hasOwnProperty.call(MOTIFS, id) ? id : 'plain';

export function clubCrest(motif: string | undefined, name: string, colors?: readonly [string, string]): Crest {
  if (colors?.length !== 2 || !colors.every(c => /^#(?:[a-f0-9]{3}){1,2}$/i.test(c))) return { motif: 'plain', name, jersey: 0x334564, trim: CHALK };
  return { motif: knownMotif(motif), name, jersey: hexToInt(colors[0]), trim: hexToInt(colors[1]) };
}

export const CREST_PX = 18;

/** One master for the board, the newspaper, the hardwood and the wall.
 * White outside dark stays visible against pale and dark shirts alike. */
export function paintCrest({ motif, jersey, trim }: Crest): PixelBuffer {
  const stamp = MOTIFS[knownMotif(motif)]!;
  const buf = new PixelBuffer(CREST_PX, CREST_PX);
  for (const radius of [2, 1]) {
    stamp.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) if (row[x] !== '.') {
        for (let dy = -radius; dy <= radius; dy++) {
          const w = radius - Math.abs(dy);
          buf.fillRect(x + 2 - w, y + 2 + dy, 2 * w + 1, 1, radius === 1 ? INK : CHALK);
        }
      }
    });
  }
  const tones = ramp(jersey);
  buf.sprite(stamp, { p: jersey, t: trim, w: CHALK, k: INK, d: tones[1], l: tones[3] }, 2, 2);
  return buf;
}

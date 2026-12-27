// The same cardboard signs turn up again after a camera cut. A supporter
// must really be sitting there. The koala works the aisle, never a seat.
import { CAST } from '../../../../art/match/crowd';
import { FANS } from '../../../../art/match/fans';
import { drawText, textWidth } from '../../../../art/match/font';
import { luminance } from '../../../../art/match/kit';
import { PixelBuffer, shade } from '../../../../art/pixel';
import type { Side } from '../../court';
import { settled, standBeat } from '../atmosphere';
import { courtToWorld } from '../layout';
import { FAR_SIGNS } from './arena';
import type { Courtside, Fan } from './crowd';
import { paintShadow } from './floorMarks';
import type { Venue } from './hall';
import { CHALK, INK, KIT_BASE } from './look';

function sign(side: Side, v: Venue, fan: Fan): Courtside {
  const { jersey, trim } = KIT_BASE[side];
  const sitter = FANS[CAST[fan.member]!.who]!;
  const skin = sitter.look.skin;
  const drop = sitter.kid ? 9 : 6;
  const ink = luminance(jersey) < 150 ? CHALK : INK;
  const poses = [0, 1, 2, 3].map(up => {
    const b = new PixelBuffer(28, 42 + drop);
    const down = up === 3;
    const y = down ? 35 + drop : up ? 4 - up : 28 + drop;
    // The reverse of the cardboard when the other side takes the lead.
    if (down) {
      b.fillRect(2, y, 24, 6, 0xc59562);
      b.fillRect(10, y, 4, 6, 0xdfb37b);
      b.line(2, y + 4, 25, y + 4, 0x916443);
    } else {
      b.fillRect(1, y, 26, 13, CHALK);
      b.fillRect(2, y + 1, 24, 11, jersey);
      b.fillRect(1, y, 6, 2, trim);
      b.fillRect(21, y + 11, 6, 2, trim);
      b.line(24, y, 26, y + 2, 0xc59c64);
      if (v.rivalry) {
        const copy = side === 'home' ? 'OURS!' : 'NOPE!';
        const dx = Math.floor((b.w - textWidth(copy)) / 2);
        drawText(copy, (x, dy) => b.fillRect(x + dx, y + 2 + Math.round(dy * 1.7), 1, 2, ink));
      } else if (v.neutral || side === 'home') {
        b.sprite([
          '.####...####..###',
          '##..##.##..##.###',
          '##.....##..##.###',
          '##.###.##..##..#.',
          '##..##.##..##....',
          '##..##.##..##.###',
          '.####...####..###',
        ], { '#': ink }, 6, y + 3);
      } else {
        // A travelling supporter has drawn the team bus on theirs.
        b.sprite([
          '..#############.....',
          '.##############..###',
          '.#..#..#..#..##.....',
          '##..#..#..#..##.###.',
          '###############.....',
          'ttttttttttttttt..###',
          '##kkk#####kkk##.....',
          '..kwk.....kwk.......',
          '..kkk.....kkk.......',
        ], { '#': ink, k: INK, w: CHALK, t: trim }, 4, y + 2);
      }
    }
    for (const x of [6, 20]) {
      if (up && !down) b.fillRect(x, y + 13, 2, 8 - up, shade(skin, 0.76));
      b.fillRect(x - 1, down ? y - 1 : y + 11, 3, 2, skin);
    }
    b.outline(INK);
    return b;
  });
  return {
    name: 'sign-' + side, stand: true, poses, buf: poses[0]!,
    x: fan.x - poses[0]!.w / 2, y: fan.y - poses[0]!.h + drop,
    pose: (r, reduced) => {
      if (!r || r.kind === 'basket' || r.kind === 'block' || !standBeat(r, reduced)) return 0;
      if (r.side !== side) return r.kind === 'lead' || r.kind === 'win' ? 3 : 0;
      return settled(r, reduced) ? 1 : 1 + Math.floor(r.age * 4) % 2;
    },
  };
}

function koala(v: Venue): Courtside {
  const { jersey, trim } = KIT_BASE.home;
  const fur = { w: 0xfff9df, h: 0xd1d3da, f: 0x98a3bc, s: 0x65718a, p: 0xf49d84, k: INK,
    j: jersey, t: trim, d: shade(jersey, 0.65), n: 0x474456 };
  const shadow = paintShadow(24, 7);
  const poses = ['watch', 'cheer', 'lift', 'groan'].map(action => {
    const b = new PixelBuffer(36, 34);
    const sad = action === 'groan';
    const up = action === 'lift';
    const high = action === 'cheer' || up;
    const y = sad ? 8 : up ? 2 : 4;
    // Fur tufts, ear lining and a club sweatband.
    b.sprite([
      '.........hh..hh.hh.........',
      '..hhhh..hhhffhhffhh..hhhh..',
      '.hffffhhfffffffffffhhffffh.',
      'hhfwwfhfjtttttttttjfhfwwfhh',
      'hfwpwwjjjjjjjjjjjjjjjwwpwfh',
      'ffwppwjjjtttttttttjjjwppwff',
      'sfwpphfffffffffffffffhppwfs',
      'sfwpwhfffhhfffffhhfffhwpwfs',
      '.sfwhhfffffffffffffffhhwfs.',
      '..sssffffffhwwwhffffffsss..',
      '.....ffffhwwwwwwwhffff.....',
      '.....ffhhwwwwwwwwwhhff.....',
      '.....sfhwwwwwwwwwwwhfs.....',
      '......shwwwwwwwwwwwhs......',
      '.......sshhwwwwwhhss.......',
      '.........sssssssss.........',
    ], fur, 5, y);
    for (const x of [13, 22]) {
      if (sad) b.fillRect(x, y + 9, 3, 1, INK);
      else if (high) {
        b.fillRect(x, y + 8, 3, 1, INK);
        b.set(x - 1, y + 9, INK);
        b.set(x + 3, y + 9, INK);
      } else {
        b.fillRect(x, y + 8, 2, 3, INK);
        b.set(x, y + 8, CHALK);
      }
    }
    b.sprite(['.nnk.', 'knkkk', 'kkkkk', '.kkk.'], fur, 16, y + 8);
    b.sprite(high ? ['kkkkk', '.kpp.', '..p..'] : sad ? ['.kkk.', 'k...k'] : ['k.k.k', '.k.k.'], fur, 16, y + 12);
    // A round singlet over short legs, laces and splayed trainers.
    b.fillRect(12, y + 16, 13, 27 - (y + 16), jersey);
    b.sprite([
      'sfjjtttttttjjfs',
      'sfjjjjjjjjjjjfs',
      'sdjwwwjwwwjjjds',
      '.djwjwjwjwjjjd.',
      '.djwwwjwwwjjjd.',
      '.dtttttttttttd.',
    ], fur, 11, y + 16);
    b.fillRect(12, 26, 13, 2, fur.d);
    for (const x of [10, 19]) {
      b.sprite(['..sfffs.', '..sfffs.', '.jttjjd.', 'jjjjjjdd', 'wwwwwwwd'], fur, x, 28, x > 10);
    }
    for (const dir of [-1, 1]) {
      const x = 18 + dir * (high ? 14 : sad ? 5 : 9);
      const py = high ? (up ? 9 : 17) : sad ? 18 : 24;
      for (let i = -2; i <= 2; i++) b.line(18 + dir * 7, y + 18 + i, x, py + i, fur.s);
      b.sprite(['.hhh.', 'hffhf', 'hffff', 'sfffs', '.ttt.'], fur, x - 2, py - 3);
    }
    b.outline(INK);
    const floor = new PixelBuffer(36, 37);
    floor.blit(shadow, 6, 30);
    floor.blit(b);
    return floor;
  });
  // Beside the hoop on a bare floor, between boards in a stand, or
  // round to the corner if sponsors have bought the baseline as well.
  const along = (v.signs?.length ?? 0) > FAR_SIGNS ? 0.4 : v.level > 1 ? 13.5 : 10.6;
  const p = courtToWorld(-1.35, along);
  return {
    name: 'mascot', stand: true, poses, buf: poses[0]!,
    x: Math.round(p.x) - poses[0]!.w / 2, y: Math.round(p.y) - poses[0]!.h,
    pose: (r, reduced) => {
      if (!r || !standBeat(r, reduced) || r.kind === 'block' || r.kind === 'basket') return 0;
      if (r.side === 'away') return r.kind === 'lead' || r.kind === 'win' ? 3 : 0;
      return settled(r, reduced) ? 1 : 1 + Math.floor(r.age * 5) % 2;
    },
  };
}

export function standArt(venue: Venue, fans: readonly Fan[]): Courtside[] {
  const extras: Courtside[] = [];
  for (const side of ['home', 'away'] as const) {
    // Front row at each end, close to where the live camera sees the rail.
    const target = side === 'away' ? 328 : venue.level < 2 ? 238 : -130;
    const fan = fans.filter(f => f.view === 'front' && f.row === 0 && f.side === side)
      .sort((a, b) => Math.abs(a.x - target) - Math.abs(b.x - target))[0];
    if (fan) extras.push(sign(side, venue, fan));
  }
  if (!venue.neutral && fans.length) extras.push(koala(venue));
  return extras;
}

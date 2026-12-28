// No new match actions. These seven drawings live in the off-court art chunk.
import { ORIGIN_X, ORIGIN_Y, paintHooper, stripFor, type Hooper } from '../match/hoops/view/art/hooper/body';
import { clubLook } from '../match/hoops/view/art/hooper/cast';
import type { HooperPicture } from '../match/hoops/view/art/hooper/picture';
import { solve } from '../match/hoops/view/art/hooper/poses';
import type { FinalKit, FinalPhoto, FinalPlayer } from '../systems/finalPhoto';
import { drawHonour } from './honours';
import { PixelBuffer } from './pixel';
import { playerFigure } from './playerFigure';

export const FINAL_FRAME = 6;
const still = (anim: HooperPicture['anim'], frame = 0, left = false): HooperPicture =>
  ({ anim, frame, view: 'front', left, moving: false, ball: false });

function dressed(p: FinalPlayer, kit: FinalKit): Hooper {
  return { look: clubLook(playerFigure(p.appearanceKey ?? p.id, p.heightCm), p.shirt),
    number: p.shirt, strip: stripFor('home', kit) };
}

function stand(b: PixelBuffer, figure: PixelBuffer, x: number, floor: number): void {
  b.fillRect(x - 22, floor - 2, 44, 3, 0x100e22, .7);
  b.blit(figure, x - ORIGIN_X, floor - ORIGIN_Y);
}

function lift(b: PixelBuffer, photo: FinalPhoto, frame: number): void {
  const x = b.w / 2, floor = b.h - 9;
  let base = floor - 18;
  if (photo.captainId) {
    const captain = dressed(photo.players[0]!, photo.kit);
    // Dip, drive from the legs, punch both arms up, settle the weight.
    // Each hand stays on an end of the plinth all the way through.
    const pose = solve(captain.look, 'front', {
      square: true, lean: 0, mouth: 'smile', dip: [4, 12, 6, 0, -3, 1, 0][frame]!,
      ball: [0, [40, 42, 15, -32, -65, -58, -60][frame]!],
      nearArm: { to: 'ball', grip: [-25, 0], bend: [-1, 0], hand: 'fist', aim: -90, layer: 'top' },
      farArm: { to: 'ball', grip: [25, 0], bend: [1, 0], hand: 'fist', aim: -90, layer: 'top' },
    });
    stand(b, paintHooper(captain, still('idle'), { pose }), x, floor);
    base = floor - ORIGIN_Y + Math.round(pose.ball[1] / 2);
  }
  const trophy = drawHonour(photo.award!);
  const scale = photo.captainId ? 1.5 : 2.5;
  for (let i = 0; i < trophy.w * scale; i++) for (let j = 0; j < trophy.h * scale; j++) {
    const p = trophy.get(i / scale, j / scale);
    if (p.alpha) b.set(x - trophy.w * scale / 2 + i, base - 30 * scale + j, p.color, p.alpha / 255);
  }
}

function podium(photo: FinalPhoto, frame: number): PixelBuffer {
  const b = new PixelBuffer(324, 148);
  const team = photo.players.slice(photo.captainId ? 1 : 0);
  // Two ranks close in. The outer pair react a beat after the inner pair.
  for (let i = team.length - 1; i >= 0; i--) {
    const outer = i >= 2, right = i % 2 === 1;
    const t = Math.max(0, frame - (outer ? 1 : 0));
    const x = b.w / 2 + (right ? 1 : -1) * ((outer ? 111 : 56) + Math.max(0, 12 - t * 3));
    const picture = t < 2 ? still('idle', i % 3, right)
      : still('celebrate', t === 2 ? 6 : t === 3 ? 0 : t === 4 ? 2 : outer ? 4 : 0, right);
    stand(b, paintHooper(dressed(team[i]!, photo.kit), picture), x, b.h - (outer ? 15 : 6) - (t === 4 ? 6 : 0));
  }
  lift(b, photo, frame);
  return b;
}

function regroup(photo: FinalPhoto, frame: number): PixelBuffer {
  const b = new PixelBuffer(276, 116);
  const floor = b.h - 8;
  const centre = photo.opponent ? 101 : b.w / 2;
  // A court-side bench. The cushion is 33 drawing pixels above the soles.
  for (const x of [centre - 31, centre + 27]) b.fillRect(x, floor - 16, 4, 16, 0x101727);
  b.fillRect(centre - 40, floor - 17, 80, 6, 0x101727);
  b.fillRect(centre - 39, floor - 18, 78, 4, 0x576881);
  b.fillRect(centre - 38, floor - 18, 76, 1, 0xacc4ca);
  if (photo.opponent) {
    const { player, kit } = photo.opponent;
    const nod = still('nod', frame < 3 ? 0 : frame < 5 ? 1 : 2, true);
    stand(b, paintHooper(dressed(player, kit), nod), b.w - 38, floor - 6);
  }
  photo.players.slice(1).forEach((player, i) => {
    const t = Math.max(0, frame - i);
    const x = centre + (i ? 1 : -1) * (52 + Math.max(0, 13 - t * 3));
    const step = t < 3 ? still('trudge', t, !!i) : still('spent', t % 2, !!i);
    stand(b, paintHooper(dressed(player, photo.kit), step), x, floor - 6);
  });
  const sit = still('seat', frame < 5 ? 2 : 0);
  if (frame < 3) sit.grip = { from: 'idle', frame: 1, step: frame * 2 };
  if (frame === 5) sit.grip = { from: 'seat', frame: 2, step: 3 };
  stand(b, paintHooper(dressed(photo.players[0]!, photo.kit), sit), centre, floor);
  return b;
}

export function drawFinalFrame(photo: FinalPhoto, frame: number): PixelBuffer {
  return photo.award ? podium(photo, frame) : regroup(photo, frame);
}

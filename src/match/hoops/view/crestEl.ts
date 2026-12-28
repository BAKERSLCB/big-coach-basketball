// A fixed-size pixel stamp. Made on entry to a match or article, never by sync().
import { el } from '../../../ui/dom';
import type { Side } from '../court';
import { paintCrest, type CourtIdentity } from './art/crest';

export function crestEl(identity: CourtIdentity, side: Side): HTMLCanvasElement {
  const crest = identity[side];
  const role = identity.neutral ? '' : side === 'home' ? 'Home court · ' : 'Visitors · ';
  const label = `${role}${crest.name} crest`;
  const badge = el('canvas', { class: 'hoops-crest', attrs: { role: 'img', 'aria-label': label, title: label, 'data-crest': crest.motif } });
  const mark = paintCrest(crest);
  badge.width = mark.w;
  badge.height = mark.h;
  const ctx = badge.getContext('2d');
  if (ctx) {
    const pixels = ctx.createImageData(mark.w, mark.h);
    pixels.data.set(mark.data);
    ctx.putImageData(pixels, 0, 0);
  }
  return badge;
}

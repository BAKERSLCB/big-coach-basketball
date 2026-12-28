import { drawHonour, drawHonoursCaptain, drawHonoursStage, type HonourArt } from '../art/honours';
import { kitFromColors, kitFromDesign, type Kit } from '../art/match/kit';
import { encodeCanvas } from '../art/portrait';
import { playerFigure } from '../art/playerFigure';
import { DEFAULT_PLAYER_COLORS } from '../config';
import type { GameState, Player } from '../core/state';
import type { RosterEntry } from '../sim/events';
import type { FinalPhoto } from '../systems/finalPhoto';
import { sideRoles } from './screens/player';
import { el } from './dom';

export { premiershipArtwork } from '../systems/finalPhoto';

export interface HonourCaptain {
  player: Pick<Player, 'position' | 'name'> & Pick<RosterEntry, 'appearanceKey' | 'id' | 'heightCm' | 'shirt'>;
  kit: Kit;
}

export function clubHonourCaptain(state: GameState): HonourCaptain | undefined {
  const { captain } = sideRoles(state);
  const player = state.squad.find(candidate => candidate.id === captain);
  if (!player) return undefined;
  const colors = state.league.clubs.find(club => club.id === state.clubId)?.colors ?? DEFAULT_PLAYER_COLORS;
  const kit = state.kit ? kitFromDesign(colors[0], state.kit) : kitFromColors(colors, state.clubId);
  return { player, kit };
}

const honourImages = new Map<HonourArt, string>();
let stageImage: string | undefined;
let renderCaptain = drawHonoursCaptain;

/** The match renderer installs its matching painter at boot. */
export function setHonoursCaptainRenderer(draw: typeof drawHonoursCaptain): void {
  renderCaptain = draw;
}

export function honourIcon(kind: HonourArt): HTMLImageElement {
  let src = honourImages.get(kind);
  if (!src) {
    src = encodeCanvas(drawHonour(kind));
    if (src) honourImages.set(kind, src);
  }
  return el('img', { class: 'nrl-honour-icon', attrs: {
    width: '32', height: '34', src, alt: '', draggable: 'false', 'data-honour-art': kind,
  } });
}

// Mirrored pieces flare out from either side of the podium, clear of the text and faces.
const confetti = [
  { x: 34, y: 63, dx: -86, dy: -49, turn: -235, tone: 0 },
  { x: 39, y: 51, dx: -54, dy: -55, turn: -130, tone: 1 },
  { x: 40, y: 72, dx: -88, dy: -26, turn: -290, tone: 2 },
  { x: 31, y: 72, dx: -94, dy: -12, turn: -175, tone: 3 },
  { x: 41, y: 47, dx: -33, dy: -57, turn: -250, tone: 0 },
  { x: 33, y: 57, dx: -75, dy: -39, turn: -150, tone: 2 },
  { x: 36, y: 61, dx: -103, dy: -60, turn: -170, tone: 1 },
] as const;

export function honourStage(kind: HonourArt, captain?: HonourCaptain): HTMLElement {
  stageImage ||= encodeCanvas(drawHonoursStage());
  const figures: HTMLElement[] = [];
  if (captain) {
    const { player, kit } = captain;
    const figure = playerFigure(player.appearanceKey ?? player.id ?? player.name, player.heightCm);
    const look = player.shirt === undefined ? figure : { ...figure, number: player.shirt };
    const image = (up: boolean) => {
      const pixels = renderCaptain(look, kit, up);
      return el('img', { attrs: {
        src: encodeCanvas(pixels), width: String(pixels.w), height: String(pixels.h), alt: '', draggable: 'false',
        'data-honour-pose': up ? 'up' : 'down',
      } });
    };
    figures.push(el('div', { class: 'nrl-honour-captain', attrs: {
      'data-honour-captain': player.id ?? player.name,
      ...(player.shirt === undefined ? {} : { 'data-honour-shirt': String(player.shirt) }),
    } }, image(false), image(true)));
  }
  const stage = el('div', {
    class: captain ? 'nrl-honour-stage nrl-honour-stage-captain' : 'nrl-honour-stage',
    attrs: { 'data-honour-stage': kind, 'aria-hidden': 'true' },
  },
    el('img', { class: 'nrl-honour-backdrop', attrs: { src: stageImage, width: '128', height: '52', alt: '', draggable: 'false' } }),
    el('div', { class: 'nrl-honour-objects' },
      ...figures, el('div', { class: 'nrl-honour-display' }, honourIcon(kind)),
      el('div', { class: 'nrl-honour-glint' })));
  return addConfetti(stage);
}

function addConfetti(stage: HTMLElement): HTMLElement {
  for (const mirror of [false, true]) {
    for (const [index, { x, y, dx, dy, turn, tone }] of confetti.entries()) {
      stage.append(el('i', { class: 'nrl-honour-confetti', attrs: {
        'data-honour-confetti': '', 'data-tone': String(tone),
        style: `left:${mirror ? 100 - x : x}%;top:${y}%;--x:${mirror ? -dx : dx}px;--y:${dy}px;--turn:${mirror ? -turn : turn}deg;--delay:${index * 23 + (mirror ? 38 : 0)}ms`,
      } }));
    }
  }
  return stage;
}

type FinalRenderer = typeof import('../art/finalPhoto').drawFinalFrame;
let renderer: { draw: FinalRenderer; last: number } | undefined;
export function setFinalRenderer(draw: FinalRenderer, last: number): void {
  renderer = { draw, last };
}

/** Paint once for History and the report. On a live card, spread the poses
 * over the reveal. Closing it or going to the report ends the flourish. */
function paintFinal(canvas: HTMLCanvasElement, photo: FinalPhoto, live: boolean): void {
  const ctx = canvas.getContext('2d');
  if (!ctx || !renderer) return;
  const { draw, last } = renderer;
  const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const moving = live && !reduced() && typeof requestAnimationFrame === 'function';
  let frame = moving ? 0 : last;
  const first = draw(photo, frame);
  canvas.width = first.w;
  canvas.height = first.h;
  const image = ctx.createImageData(first.w, first.h);
  const show = (pixels: typeof first) => {
    image.data.set(pixels.data);
    ctx.putImageData(image, 0, 0);
  };
  show(first);
  if (!moving) return;
  const start = performance.now();
  const tick = (now: number) => {
    if (!canvas.isConnected) return;
    const next = !canvas.closest('.nrl-season-reveal') || reduced() ? last
      : Math.min(last, Math.max(0, Math.floor((now - start) / 140)));
    if (next !== frame) show(draw(photo, frame = next));
    if (frame < last) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

export function finalStage(photo: FinalPhoto, live = false): HTMLElement {
  if (!renderer && photo.award) return honourStage(photo.award);
  stageImage ||= encodeCanvas(drawHonoursStage());
  const canvas = el('canvas', { class: 'nrl-final-team', attrs: {
    ...(photo.award ? { 'data-honour-art': photo.award } : {}),
    ...(photo.captainId ? { 'data-honour-captain': photo.captainId, 'data-honour-shirt': String(photo.players[0]!.shirt) } : {}),
  } });
  const stage = el('div', { class: 'nrl-honour-stage', attrs: {
    'data-final-scene': photo.award ? 'lift' : 'regroup', 'data-honour-stage': photo.award ?? 'bench',
    'data-final-team': JSON.stringify(photo.players.map(p => p.id)), 'aria-hidden': 'true',
    ...(photo.opponent ? { 'data-final-opponent': photo.opponent.player.id } : {}),
  } },
    el('img', { class: 'nrl-honour-backdrop', attrs: { src: stageImage, width: '128', height: '52', alt: '', draggable: 'false' } }),
    canvas);
  paintFinal(canvas, photo, live);
  return photo.award && live ? addConfetti(stage) : stage;
}

export function finalCaption(photo: FinalPhoto): HTMLElement[] {
  if (photo.award && !photo.captainId) return [];
  const player = photo.players[0]!;
  return [el('p', { class: 'nrl-season-honour-caption' },
    el('span', {}, photo.captainId ? 'Captain ' : '', '#' + player.shirt + ' ', el('bdi', { text: player.name }),
      photo.captainId ? '' : ' takes a seat.'))];
}

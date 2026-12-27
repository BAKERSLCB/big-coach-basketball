// Red v Blue in the lab, projected into the same court window as the scene (#216).
import { describe, expect, it } from 'vitest';
import { HoopLabController, parseHoopLabHash } from '../../../src/match/hoops/lab/controller';
import { HOOPS } from '../../../src/match/hoops/knobs';
import { hoopAt } from '../../../src/match/hoops/court';
import { readMoments } from '../../../src/match/hoops/view/anim';
import { cameraTarget, courtToWorld, FIGURE_ART_PX, guardBall, hoopsLayout, panCamera, snapPx, TICKER_H, toScreen, type HoopsLayout, type Point } from '../../../src/match/hoops/view/layout';
import { Stage } from '../../../src/match/hoops/view/stage';
import { REEL, reelItems } from '../../../src/match/hoops/view/show/reel';

const phones = [
  hoopsLayout({ w: 667, h: 375 }, undefined, 2),
  hoopsLayout({ w: 844, h: 390 }, undefined, 1.5),
  hoopsLayout({ w: 844, h: 390 }, { top: 0, right: 47, bottom: 21, left: 47 }, 1.5),
];

function clearance(l: HoopsLayout, cam: Point, p: Point): number {
  const { x, y } = toScreen(l, cam, p);
  const r = l.court;
  return Math.min(x - r.x, r.x + r.w - x, y - r.y, r.y + r.h - TICKER_H - y);
}

describe('the court between score, controls and commentary', () => {
  for (const speed of [1, 4] as const) {
    it(`keeps the pack and the drawn ball clear on both breaks at ×${speed}`, () => {
      for (const [start, end, dir] of [[475, 564, -1], [2107, 2186, 1]] as const) {
        const r = new HoopLabController(parseHoopLabHash(`#hooplab?seed=7&tick=${start - 25}`)).runner;
        const stage = new Stage(r.cur);
        const cams = phones.map(l => cameraTarget(l, r.cur));
        let feet = Infinity, ball = Infinity, head = Infinity, breaks = 0;
        r.setSpeed(speed);
        r.play();
        while (r.tick < end && !r.finished) {
          r.update(1000 / 60);
          const { prev, cur, alpha } = r;
          readMoments(r.history, cur.tick, stage.moments, cur.men);
          stage.update(prev, cur, alpha, speed / 60, false, r.history);
          if (cur.phase === 'fast-break' && cur.dir === dir) breaks++;
          phones.forEach((l, i) => {
            const cam = panCamera(cams[i]!, cameraTarget(l, cur), speed / 60);
            if (cur.tick < start) return;
            // Test the pan alone through the break. Once in the air the
            // missed dunk in 7/552 is now a real high grip. As in the scene,
            // reserve room for both the ball and the player underneath it.
            const b = stage.ball;
            const view = { ...cam };
            if (stage.show) {
              const man = stage.bodies[stage.show.who]!;
              const w = { x: cam.x - l.view.w / 2, y: cam.y - l.view.h / 2, ...l.view };
              guardBall(l, w, b, man);
              view.x = snapPx(l, w.x) + w.w / 2;
              view.y = snapPx(l, w.y) + w.h / 2;
              head = Math.min(head, clearance(l, view, { x: man.x, y: man.ground - man.up - FIGURE_ART_PX }));
            }
            ball = Math.min(ball, clearance(l, view, { x: b.x, y: b.ground - b.height }));
            for (const p of stage.bodies) feet = Math.min(feet, clearance(l, cam, { x: p.x, y: p.ground }));
          });
        }
        expect(breaks).toBeGreaterThan(20);
        expect(feet).toBeGreaterThan(10);
        expect(ball).toBeGreaterThan(20);
        if (dir === -1) {
          expect(head).toBeGreaterThan(7);
          expect(Number.isFinite(head)).toBe(true);
        }
      }
    });
  }

  it('settles on the ten players and the rim when the break is over', () => {
    const r = new HoopLabController(parseHoopLabHash('#hooplab?seed=7&tick=664')).runner;
    expect(r.cur.phase).toBe('half-court');
    const at = hoopAt(r.cur.dir);
    for (const l of phones) {
      const cam = cameraTarget(l, r.cur);
      expect(clearance(l, cam, courtToWorld(at.x, at.y, HOOPS.court.rimHeight))).toBeGreaterThan(0);
      for (const p of r.cur.players) {
        const foot = courtToWorld(p.at.x, p.at.y);
        expect(clearance(l, cam, foot)).toBeGreaterThan(0);
        expect(clearance(l, cam, { x: foot.x, y: foot.y - FIGURE_ART_PX })).toBeGreaterThan(0);
      }
      expect(panCamera({ ...cam }, cameraTarget(l, r.cur), 1)).toEqual(cam);
    }
  });

  it('protects the hand or flight at the edges even under a zoom, after a cut or rotation', () => {
    for (const l of [...phones, hoopsLayout({ w: 390, h: 844 }, undefined, 1.5)]) {
      for (const scale of [1, 1.5]) {
        const w = l.view.w / scale, h = l.view.h / scale;
        for (const x of [-100, w + 100]) for (const ground of [0, h + 120]) {
          const win = { x: 0, y: 0, w, h };
          guardBall(l, win, { x, ground, height: 60 });
          const left = (x - snapPx(l, win.x)) * l.artPx * scale;
          const top = (ground - 60 - snapPx(l, win.y)) * l.artPx * scale;
          expect(Math.min(left, l.court.w - left, top, l.court.h - TICKER_H - top)).toBeGreaterThan(8);
        }
      }
    }
  });

  it('keeps both hands in the court above the ticker through a close contest', () => {
    for (const l of phones) {
      const w = { x: 98, y: 90, w: 180, h: 135 };
      const shooter = { x: 122, ground: 156, up: 45 };
      const blocker = { x: 88, ground: 151, up: 52 };
      guardBall(l, w, { x: 110, ground: 156, height: 74 }, shooter, blocker);
      expect(w.x).toBeLessThanOrEqual(88 - 13);
      expect(w.y).toBeLessThan(151 - 52 - FIGURE_ART_PX);
      expect(w.y + w.h * (1 - TICKER_H / l.court.h)).toBeGreaterThan(shooter.ground);
    }
  });

  it('frames every dunk and lob at both ends of the reel', () => {
    const r = new HoopLabController(parseHoopLabHash('#hooplab?seed=7&reel=all')).runner;
    const stage = new Stage(r.cur);
    const count = reelItems('all')!.length * 2;
    let makes = 0, room = Infinity, shown = 0;
    for (let i = 0; i < count * REEL.every; i++) {
      r.step();
      const { cur } = r;
      readMoments(r.history, cur.tick, stage.moments, cur.men);
      stage.update(r.prev, cur, 1, 0.05, false, r.history);
      if (cur.events.some(e => e.kind === 'make')) makes++;
      if (!stage.show) continue;
      shown++;
      const at = hoopAt(cur.dir);
      const rim = courtToWorld(at.x, at.y, HOOPS.court.rimHeight);
      const b = stage.ball;
      for (const l of phones) {
        const cam = cameraTarget(l, cur);
        const win = { x: cam.x - l.view.w / 2, y: cam.y - l.view.h / 2, ...l.view };
        const dunker = stage.bodies[stage.show.who]!;
        guardBall(l, win, b, dunker);
        const centre = { x: win.x + win.w / 2, y: win.y + win.h / 2 };
        room = Math.min(room, clearance(l, centre, rim), clearance(l, centre, { x: b.x, y: b.ground - b.height }),
          clearance(l, centre, { x: dunker.x, y: dunker.ground - dunker.up - FIGURE_ART_PX }));
      }
    }
    expect(makes).toBe(count);
    expect(shown).toBeGreaterThan(count * REEL.flight);
    expect(room).toBeGreaterThan(7);
  });
});

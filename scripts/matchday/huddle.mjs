// Use a checkout with Playwright installed. Supply BEFORE and AFTER as paths to the two built dist directories.
// node .../paired.mjs writes matching mobile frames, inputs, frame timings and outcome checks.
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const load = rel => import(pathToFileURL(path.resolve(rel)));
const { chromium, webkit } = await load('node_modules/playwright-core/index.mjs');
const { startPreview } = await load('scripts/lib/previewServer.mjs');
const out = path.resolve(process.env.PROOF_OUT ?? '../huddle-proof/results');
await fs.mkdir(out, { recursive: true });
const builds = { before: process.env.BEFORE ?? '../numbers/dist', after: process.env.AFTER ?? 'dist' };
const port = Number(process.env.PROOF_PORT ?? 52842);
const urls = {}, servers = [], reports = [];
const slot = 'hoops-sim-save-slot-1';
const digest = v => createHash('sha256').update(JSON.stringify(v)).digest('hex');
const show = async p => p.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))));
const tap = (p,s) => p.locator(s).first().tap();
const made = p => p.evaluate(() => ({tick:r.tick, calls:scene.calls, remaining:r.cur.calls[scene.match.live.planSide].timeouts, clock:r.cur.clock, score:r.cur.score, phase:r.cur.phase}));
const shown = p => p.locator('[data-timeout-huddle]').isVisible();
const snaps = (p, file) => async name => {await show(p); await p.screenshot({path:file+'-'+name+'.png'})};
const options = (width,height,reduced) => ({ viewport:{width,height}, isMobile:true, hasTouch:true, deviceScaleFactor:1, reducedMotion:reduced?'reduce':'no-preference', serviceWorkers:'block' });
async function seedClub(browser) {
  if (process.env.CLUB_FILE) return JSON.parse(await fs.readFile(process.env.CLUB_FILE));
  const p = await browser.newPage(options(844,390,false));
  try {
    await p.clock.setFixedTime(new Date(1798433775000));
    await p.goto(urls.before+'?e2e');
    await tap(p,'[data-nrl-next]');
    await tap(p,'[data-nrl-start]');
    await p.locator('[data-expansion-work]').waitFor();
    return await p.evaluate(() => window.__nrlState());
  } finally { await p.close(); }
}
async function frameCost(p) {
  return p.evaluate(async () => {
    // Start just before the real timeout, including the first paint. Let Phaser render each frame
    // at 1x. Do not measure the cost of screenshots, seeking or re-creating the match.
    r.seek(window.start - 1);
    r.setSpeed(1);
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    if (document.querySelector('[data-timeout-huddle]')?.getAttribute('aria-label')) throw Error('Timeout already drawn before first-frame probe');
    let firstPanelMs;
    const frames = [], cpu = [], shown = [], early = [];
    const panel = scene.panel, sync = panel.sync.bind(panel);
    panel.sync = function(...args) {
      const at=performance.now();
      sync(...args);
      const elapsed=performance.now()-at;
      cpu.push(elapsed);
      if(firstPanelMs===undefined && scene.stage.ctx.snap.phase==='timeout') firstPanelMs=elapsed;
    };
    await new Promise(resolve => {
      function sample(time) {
        frames.push(time);
        if (document.querySelector('[data-timeout-huddle]:not([hidden])')) {
          shown.push(r.tick);
          if (scene.stage.ctx.snap.phase !== 'timeout') early.push([r.tick,scene.stage.ctx.snap.tick,scene.stage.ctx.snap.phase]);
        }
        if (r.tick >= window.start+77) {
          r.pause();
          resolve();
        } else requestAnimationFrame(sample);
      }
      requestAnimationFrame(t => { r.play(); sample(t); });
    });
    panel.sync = sync;
    const stats = d => {
      d.sort((a,b)=>a-b);
      const pct = v => +d[Math.floor((d.length-1)*v)].toFixed(2);
      return {samples:d.length, p50:pct(.5), p95:pct(.95), p99:pct(.99), max:pct(1)};
    };
    return { intervalMs:stats(frames.slice(1).map((v,i)=>v-frames[i])), panelMs:stats(cpu), firstPanelMs, first:shown.at(0), last:shown.at(-1), frames:shown.length, early };
  });
}
async function club(browser, state, config, url, file, after) {
  const p=await browser.newPage(config), errors=[];
  const shot=snaps(p,file);
  p.setDefaultTimeout(25000);
  p.on('pageerror',err=>errors.push(err.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  try {
    await p.addInitScript(([slot,s]) => {if(!localStorage.getItem(slot)) localStorage.setItem(slot,JSON.stringify(s))},[slot,state]);
    await p.goto(url+'?e2e');
    await tap(p,'[data-nrl-continue-1]');
    // Wait for the actual Play Week hit target after the layout settles.
    const point = await (await p.waitForFunction(() => {
      const rect = document.querySelector('.nrl-tutorial:not([hidden]) .nrl-tutorial-cutout')?.getBoundingClientRect();
      if (!rect?.width || !rect.height) return;
      const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
      if (document.elementFromPoint(x, y)?.closest('[data-hud="advance"]')) return { x, y };
    })).jsonValue();
    await p.touchscreen.tap(point.x,point.y);
    await tap(p,'[data-tip-off]');
    const seed=await p.evaluate(() => {
      window.scene=window.__nrlGame.scene.getScene('Match');window.r=scene.runner;
      r.seek(500);return scene.match.live.seed;
    });
    await show(p);
    const prior=await made(p);
    assert.equal(prior.tick,500);
    const open=async () => {await tap(p,'[data-calls]');await tap(p,'[data-call=timeout]')};
    await open();
    await shot('draft'); assert.equal(await shown(p),false);
    await p.getByRole('button',{name:'Up High'}).tap();
    await p.locator('.cs-man select').nth(1).selectOption({index:6});
    await tap(p,'[data-guards-open]');
    await p.locator('[data-guards=PG]').selectOption('1');
    await p.locator('[data-two-on]').selectOption('2');
    await shot('guards'); assert.equal(await shown(p),false);
    await tap(p,'.cs-go');
    await p.getByRole('button',{name:'Back',exact:true}).tap();
    await p.getByRole('button',{name:'Back to the match'}).tap();
    assert.deepEqual(await made(p),prior);
    await open();
    assert.equal(await p.locator('.cs-man select').nth(1).inputValue(),'1');
    await p.getByRole('button',{name:'Up High'}).tap();
    await p.locator('.cs-man select').nth(1).selectOption({index:6});
    await tap(p,'[data-guards-open]');
    await p.locator('[data-guards=PG]').selectOption('1');
    await p.locator('[data-two-on]').selectOption('2');
    await tap(p,'.cs-go');
    await shot('choice');
    const go = p.locator('[data-timeout-go]');
    assert.ok(await go.evaluate(el=>{const r=el.getBoundingClientRect();return r.width>=44&&r.height>=44&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}));
    // Hold the runner after the ordinary confirm handler until we can measure its first frame.
    await go.evaluate(b=>b.addEventListener('click',()=>r.pause(),{once:true}));
    await go.tap();
    const start=await p.evaluate(()=>{
      r.seek(500);
      r.skipUntil(s=>s.phase==='timeout'&&s.events.some(e=>e.kind==='timeout'&&e.side===scene.match.live.planSide));
      window.start=r.tick;
      r.seek(500);
      return window.start;
    });
    const cost=process.env.FAST?null:await frameCost(p);
    if(cost){assert.equal(cost.frames>0,after);assert.deepEqual(cost.early,[])}
    await p.evaluate(()=>r.seek(window.start));
    const accepted=await made(p);
    assert.equal(accepted.phase,'timeout');
    assert.equal(accepted.calls.length,1);
    assert.equal(accepted.calls[0].plan.matchUps.double,2);
    assert.equal(accepted.calls[0].play,'highscreen');
    assert.equal(accepted.remaining,prior.remaining-1);
    if(process.env.COST_ONLY)return {seed,start,prior,accepted,cost,lab:{}};
    const frames=[];
    for(const dt of [0,7,15,30,48,74,145]) {
      await p.evaluate(dt=>r.seek(window.start+dt),dt);
      await shot('t'+dt);
      const info=await p.evaluate(()=>{
        const h=document.querySelector('[data-timeout-huddle]:not([hidden])');
        const rect=h?.getBoundingClientRect(), tick=document.querySelector('.ht-strip')?.getBoundingClientRect();
        const panel=document.querySelector('[data-match-panel]').getBoundingClientRect();
        const cells=['.nrl-mp-play','[data-calls]','[data-watch=result]'].map(sel=>{
          const e=document.querySelector(sel),r=e.getBoundingClientRect();
          return [sel,r.width,r.height,e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))];
        });
        return {tick:r.tick,phase:r.cur.phase,visible:!!h,label:h?.getAttribute('aria-label'),cells,
          clear:!h||(rect.left>=0&&rect.top>=34&&rect.right<=panel.left+0.5&&rect.bottom<=(tick?.top??innerHeight-30)+0.5&&getComputedStyle(h).pointerEvents==='none'),
          image:h?.querySelector('canvas').toDataURL(),who:r.cur.players.filter(p=>p.side===scene.match.live.planSide).map(p=>{
            const id=r.cur.changes.find(c=>c.player===p.id)?.on??p.man;
            const m=r.cur.men[id],art=scene.stage.men[id];
            return {id,shirt:m.num,actual:art.number,name:m.name,eligible:!m.out&&!m.hurt};
          })};
      });
      if(info.image)info.image=digest(info.image);
      assert.equal(info.visible,after&&dt<72);
      assert.ok(info.clear);
      assert.ok(info.cells.every(c=>c[1]>=44&&c[2]>=44&&c[3]),JSON.stringify(info.cells));
      if(info.visible) {
        assert.ok(info.label.includes('Up High'));
        assert.ok(info.who.every(m=>m.eligible&&m.shirt===m.actual&&info.label.includes('#'+m.shirt+' '+m.name)));
        assert.equal(info.who[1].id,6);
        assert.ok(info.label.includes('#'+info.who[1].shirt+' on'));
      }
      frames.push(info);
    }
    if (after) {
      const count=new Set(frames.filter(f=>f.visible).map(f=>f.image)).size;
      if(config.reducedMotion==='reduce')assert.equal(count,1);
      else assert.ok(count>=4);
    }
    assert.deepEqual(frames[0].who,frames.at(-1).who);
    await p.evaluate(()=>r.seek(window.start+30)); await show(p);
    await tap(p,'[data-calls]');
    assert.ok(await p.locator('[data-call=timeout]').isDisabled());
    await shot('spent');await p.getByRole('button',{name:'Back to the match'}).tap();
    assert.equal((await made(p)).tick,start+30);
    const checkReload=config.viewport.width===667 && config.reducedMotion==='no-preference';
    let reload=null, settlement=null;
    if(checkReload) {
      await tap(p,'[data-match-exit]');
      await p.locator('[data-match-panel]').waitFor({state:'detached'});
      assert.equal(await shown(p),false);
      await p.reload();
      await tap(p,'[data-nrl-continue-1]');
      await p.locator('[data-match-panel]').waitFor();
      reload=await p.evaluate(()=>{
        window.scene=window.__nrlGame.scene.getScene('Match'); window.r=scene.runner;
        r.pause();
        const {resumeAt,calls}=scene.match.live;
        window.start=resumeAt-30;
        r.seek(resumeAt);
        return {tick:r.tick,resumeAt,calls,phase:r.cur.phase,remaining:r.cur.calls[scene.match.live.planSide].timeouts};
      });
      assert.deepEqual(reload,{tick:start+30,resumeAt:start+30,calls:accepted.calls,phase:'timeout',remaining:accepted.remaining});
      await shot('reload');
      assert.equal(await shown(p),after);
      if(after)assert.equal(digest(await p.locator('.cs-huddle canvas').evaluate(e=>e.toDataURL())),frames.find(f=>f.tick===start+30).image);
    }
    const outcome=await p.evaluate(()=>{
      const from=r.tick;
      r.skipUntil(s=>s.finished);
      const out=structuredClone({history:r.history,score:r.cur.score,clock:r.cur.clock,men:r.cur.men,periods:r.cur.periods,calls:scene.calls});
      r.seek(from);
      return out;
    });
    const hash=digest(outcome);
    if(checkReload) {
      await tap(p,'[data-watch=result]'); await tap(p,'[data-watch=result]');
      await p.locator('[data-back-to-club]').waitFor();
      assert.equal(await shown(p),false);
      await shot('result');
      const career=await p.evaluate(()=>{
        const {season,week,money,matchIncome,competitionRewards,reputation,squad,league,competitions,clubLoop,history,miniMissions,rngSeed}=window.__nrlState();
        const players=squad.map(m=>[m.id,m.xp,m.level,m.unspentPoints,m.career]);
        return {season,week,money,matchIncome,competitionRewards,reputation,players,league,competitions,clubLoop,history,miniMissions,rngSeed};
      });
      const skipped=await p.evaluate(()=>({history:r.history,score:r.cur.score,clock:r.cur.clock,men:r.cur.men,periods:r.cur.periods,calls:scene.calls}));
      assert.equal(digest(skipped),hash);
      settlement={money:career.money,reputation:career.reputation,xp:career.players.map(a=>a[1]),season:career.season,week:career.week,hash:digest(career)};
      console.log('reload',JSON.stringify(reload),'settled',JSON.stringify(settlement));
    }
    assert.deepEqual(errors,[]);
    return {seed,start,prior,accepted,frames,cost,reload,settlement,hash,finalScore:outcome.score};
  }catch(error){await p.screenshot({path:file+'-error.png'});throw error}
  finally{await p.close()}
}
async function lab(browser,config,url,file,after){
  const p=await browser.newPage(config),errors=[];
  const shot=snaps(p,file);
  p.on('pageerror',err=>errors.push(err.message));
  p.setDefaultTimeout(20000);
  try {
    const hash='#hooplab?seed=7&home=red.legs51&away=blue.coach.plays&tick=1&calls=0h.timeout.f0-6-2-3-4.rfeed,400a.timeout.rbackdoor';
    await p.goto(url+hash);
    await p.waitForFunction(()=>window.__hooplab?.ctrl?.runner?.tick===1&&document.querySelector('.ht-strip'));
    await p.evaluate(()=>{window.ctrl=window.__hooplab.ctrl;window.r=ctrl.runner});
    await shot('request');
    assert.equal(await shown(p),false);
    const whistle=await p.evaluate(()=>{r.skipUntil(s=>s.phase==='timeout');return r.tick});
    assert.ok(whistle<400);
    const log={hash, whistle};
    for(const [n,name] of [[0,'rise'],[12,'gather'],[29,'tired'],[40,'breath'],[145,'restart']]) {
      await p.evaluate(t=>r.seek(t),whistle+n);
      await shot(name);
      assert.equal(await shown(p),after&&n<72);
      if(name==='tired') {
        const a=await p.evaluate(()=>{const h=document.querySelector('.cs-huddle');return {legs:r.cur.men[0].legs,shirt:r.cur.men[6].num,side:r.cur.teams.home,label:h?.getAttribute('aria-label'),image:h?.querySelector('canvas').toDataURL()}});
        assert.ok(a.legs<60);
        if(after){assert.ok(a.label.includes('Feed the Big Fella'));assert.ok(a.label.includes('#'+a.shirt+' on'));a.image=digest(a.image);}
        log.tired=a;
      }
    }
    await p.evaluate(()=>r.seek(410));
    const rival=await p.evaluate(()=>{
      if(r.cur.phase!=='timeout')r.skipUntil(s=>s.phase==='timeout');
      const e=[...r.history].reverse().find(e=>e.kind==='timeout');
      if(e)r.seek(e.tick+29);
      return {start:e?.tick,side:e?.side,play:r.current.state.asked.away};
    });
    log.rival=rival;
    await shot('rival');
    assert.equal(rival.side,'away');
    assert.equal(rival.play,'backdoor');
    assert.equal(await shown(p),after);
    if(after){
      const ours=await p.locator('.cs-huddle').getAttribute('aria-label');
      assert.ok(ours.startsWith('Their timeout')&&!ours.includes('Special Delivery')&&!ours.includes('Feed the Big Fella'));
    }
    const hold=await p.evaluate(()=>{
      r.skipUntil(s=>s.clock.running&&s.clock.game>1&&s.clock.game<8&&s.offence==='home'&&!s.calls.home.active);
      ctrl.make({ call:'hold' });r.step();
      return {tick:r.tick,call:r.cur.calls.home?.active?.call};
    });
    log.hold=hold;
    await shot('hold');
    assert.equal(hold.call,'hold');
    assert.equal(await shown(p),false);
    const at=await p.evaluate(()=>{r.skipUntil(s=>s.phase==='interval');return {tick:r.tick,phase:r.cur.phase}});
    log.break=at;
    await shot('interval');
    assert.equal(at.phase,'interval');
    assert.equal(await shown(p),false);
    await p.evaluate(t=>r.seek(t),whistle+29);
    await shot('restore');
    assert.equal(await shown(p),after);
    if(after)assert.equal(digest(await p.locator('.cs-huddle canvas').evaluate(e=>e.toDataURL())),log.tired.image);
    log.outcome=digest(await p.evaluate(()=>{r.skipUntil(s=>s.finished);return {history:r.history,score:r.cur.score,clock:r.cur.clock,men:r.cur.men,periods:r.cur.periods}}));
    assert.deepEqual(errors,[]);
    return log;
  }catch(e){await p.screenshot({path:file+'-lab-error.png'});throw e}
  finally{await p.close()}
}

let state;
try {
  for(const [i,[label,dist]] of Object.entries(builds).entries()){
    const preview=startPreview({dist:path.resolve(dist),port:port+i}); servers.push(preview.server);
    await preview.ready; urls[label]='http://127.0.0.1:'+(port+i)+'/';
  }
  for(const engine of (process.env.BROWSERS||'chromium,webkit').split(',')) {
    const browser=await ({chromium,webkit})[engine].launch(engine==='chromium'?{args:['--use-gl=swiftshader']}:{});
    try {
      state??=await seedClub(browser);
      state.settings={...state.settings,watch:'full',muted:true};
      for(const [width,height] of process.env.SINGLE?[[667,375]]:[[667,375],[844,390]])for(const reduced of process.env.SINGLE?[false]:[false,true]) {
        const key=[engine,width,reduced?'reduced':'normal'].join('-');
        const config=options(width,height,reduced), pair={key};
        for(const label of Object.keys(builds)){
          const record=process.env.LAB_ONLY?{}:await club(browser,state,config,urls[label],path.join(out,key+'-'+label),label==='after');
          if(!process.env.COST_ONLY)record.lab=await lab(browser,config,urls[label],path.join(out,key+'-'+label),label==='after');
          console.log(key, label, 'lab', JSON.stringify(record.lab));
          pair[label]=record;
          console.log(key,label,record.seed,record.start,JSON.stringify(record.cost),record.hash);
        }
        for(const field of ['seed','start','accepted','prior','reload','settlement','hash']) assert.deepEqual(pair.before[field],pair.after[field]);
        assert.equal(pair.before.lab.outcome,pair.after.lab.outcome);
        reports.push(pair);
        await fs.writeFile(path.join(out,'paired.json'),JSON.stringify(reports,null,2));
      }
    } finally {await browser.close()}
  }
} finally{for(const s of servers)try{process.kill(-s.pid,'SIGTERM')}catch{}}

/* 雾港夜铺 —— 游戏主逻辑（原生 Canvas + DOM，无依赖） */
'use strict';
(function () {
  const W = 320, H = 200, SC = 3;
  const $ = s => document.querySelector(s);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const ri = (a, b) => Math.floor(rnd(a, b + 1));
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const cv = $('#cv'), ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  // ---------- 图标 ----------
  const ICON = {}, ICONCV = {};
  for (const id in ICON_ART) {
    const c = document.createElement('canvas'); c.width = c.height = 8;
    const x = c.getContext('2d');
    ICON_ART[id].forEach((row, j) => { for (let i = 0; i < 8; i++) { const ch = row[i]; if (PAL[ch]) { x.fillStyle = PAL[ch]; x.fillRect(i, j, 1, 1); } } });
    ICONCV[id] = c; ICON[id] = c.toDataURL();
  }
  const ic = id => `<img class="ic" src="${ICON[id]}" alt="">`;
  const PROD_SHELF = {};
  for (const s in SHELVES) for (const p of SHELVES[s].products) PROD_SHELF[p] = s;

  // ---------- 存档 ----------
  const SAVE_KEY = 'wugang-yepu-save-v1';
  function defSave() { return { night: 1, money: 0, up: {}, hire: { stock: false, cook: false }, best: {}, totalRevenue: 0, bestRevenue: 0, totalServed: 0, visits: {}, sound: false }; }
  function loadSave() {
    try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && s.night) return Object.assign(defSave(), s); } catch (e) { /* 无存档 */ }
    return defSave();
  }
  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* 隐私模式等 */ } }
  let S = loadSave();
  const lv = id => S.up[id] || 0;
  const totalStars = () => Object.values(S.best).reduce((a, b) => a + b, 0);

  // ---------- 音效（WebAudio 生成，默认静音）----------
  let AC = null, rainGain = null;
  function audioInit() {
    if (!AC) {
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      AC = new A();
      const len = AC.sampleRate * 2, buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = AC.createBufferSource(); src.buffer = buf; src.loop = true;
      const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 0.4;
      rainGain = AC.createGain(); rainGain.gain.value = 0;
      src.connect(f); f.connect(rainGain); rainGain.connect(AC.destination); src.start();
    }
    if (AC.state === 'suspended') AC.resume();
  }
  function applySound() {
    $('#btnSound').textContent = S.sound ? '🔊' : '🔇';
    if (S.sound) audioInit();
    if (rainGain) rainGain.gain.value = S.sound ? ({ heavy: 0.07, storm: 0.1, fog: 0.02 }[G && G.cfg.mod.weather] || 0.045) : 0;
  }
  function tone(f, dur, type, vol, delay, f2) {
    const t = AC.currentTime + (delay || 0), o = AC.createOscillator(), g = AC.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(vol || 0.05, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  function sfx(n) {
    if (!S.sound || !AC) return;
    if (n === 'scan') tone(1250, 0.07, 'square', 0.04);
    else if (n === 'coin') tone(1500, 0.09, 'triangle', 0.07, 0, 2100);
    else if (n === 'ok') { tone(660, 0.1, 'triangle', 0.07); tone(880, 0.1, 'triangle', 0.07, 0.09); tone(1320, 0.18, 'triangle', 0.07, 0.18); }
    else if (n === 'err') tone(170, 0.22, 'sawtooth', 0.06, 0, 110);
    else if (n === 'door') { tone(990, 0.16, 'sine', 0.05); tone(740, 0.25, 'sine', 0.05, 0.15); }
    else if (n === 'ding') tone(1760, 0.5, 'sine', 0.08);
    else if (n === 'blip') tone(520, 0.06, 'square', 0.035);
    else if (n === 'work') tone(300, 0.08, 'triangle', 0.05, 0, 420);
    else if (n === 'star') { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.07, i * 0.12)); }
  }

  // ---------- 每晚配置 ----------
  function nightCfg(n) {
    const mk = n <= 10 ? FIXED_MODS[n] : CYCLE_MODS[(n - 11) % CYCLE_MODS.length];
    const mod = MODS[mk];
    const hot = {}; for (const h in HOTS) hot[h] = n >= HOTS[h].night;
    return {
      n, mod, len: Math.min(250, 204 + n * 4),
      customers: Math.round(Math.min(36, 12 + 1.9 * (n - 1)) * (mod.custMul || 1)),
      hot, puddle: n >= 2, expiry: n >= 4 ? (n >= 8 ? 2 : 1) : 0,
      rushRate: n >= 5 ? Math.min(0.35, 0.12 + 0.02 * (n - 5)) + (mod.rushAdd || 0) : 0,
      maxGoods: Math.min(5, 2 + Math.floor(n / 3)), maxHot: n < 3 ? 1 : n < 7 ? 2 : 3,
      hotP: Math.min(0.6, 0.34 + 0.03 * n),
      patience: Math.max(27, 41 - n * 0.8) * (1 + 0.05 * lv('decor')),
      cashRate: mod.cashOnly ? 1 : 0.55, messP: Math.min(0.3, 0.14 + 0.012 * n)
    };
  }
  // 客流曲线：横轴 = 22:00 之后的小时数。开头冷清，午夜与清晨各有一个高峰
  const CURVE = [[0, 0.35], [1, 0.5], [2, 1.2], [2.8, 1.6], [3.6, 0.9], [4.6, 0.55], [5.6, 1.2], [6.6, 1.8], [7.4, 1.2], [8, 0.6]];
  function curve(h, mod) {
    let v = 0.5;
    for (let i = 1; i < CURVE.length; i++) if (h <= CURVE[i][0]) { const a = CURVE[i - 1], b = CURVE[i]; v = a[1] + (b[1] - a[1]) * (h - a[0]) / (b[0] - a[0]); break; }
    if (mod.peakMul && h > 1.6 && h < 3.4) v *= mod.peakMul;
    if (mod.clump) v *= Math.sin(h * Math.PI * 2.2) > 0.2 ? 1.9 : 0.3;
    return v;
  }
  function genArrivals(cfg) {
    const K = 160, cdf = [0];
    for (let i = 0; i < K; i++) cdf.push(cdf[i] + curve((i + 0.5) / K * 8, cfg.mod));
    const out = [], N = cfg.customers;
    for (let i = 0; i < N; i++) {
      const u = (i + Math.random()) / N * cdf[K];
      let j = 0; while (j < K - 1 && cdf[j + 1] < u) j++;
      out.push({ t: (j + (u - cdf[j]) / (cdf[j + 1] - cdf[j])) / K * cfg.len * 0.95 });
    }
    for (const id in REGULARS) if (REGULARS[id].when(cfg.n)) {
      const t = (REGULARS[id].at + rnd(-0.03, 0.03)) * cfg.len;
      let bi = 0; out.forEach((a, i) => { if (!a.reg && Math.abs(a.t - t) < Math.abs(out[bi].t - t)) bi = i; });
      out[bi] = { t, reg: id };
    }
    return out.sort((a, b) => a.t - b.t);
  }
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function pickQuests(cfg) {
    const n = cfg.n, r = rng(n * 7919 + 13);
    const target = Math.round(cfg.customers * (12 + Math.min(n, 12)) * 0.75 / 10) * 10;
    const walks = s => s.walk.patience + s.walk.stockout;
    const pool = [
      { id: 'rev', text: `营业额达到 ¥${target}`, check: s => s.revenue >= target, reward: 30 + 6 * n },
      { id: 'zero', text: '零走单：不让任何客人空手离开', check: s => walks(s) === 0, fail: s => walks(s) > 0, reward: 40 + 8 * n },
      { id: 'tidy', text: '货架不乱：凌乱时间累计不超过 25 秒', check: s => s.messTime <= 25, fail: s => s.messTime > 25, reward: 30 + 5 * n },
      { id: 'sat', text: '平均满意度达到 75%', check: s => s.served > 0 && s.satSum / s.served >= 0.75, reward: 35 + 6 * n },
      { id: 'stock', text: '不断货：没有客人因为缺货买不到', check: s => s.stockouts === 0, fail: s => s.stockouts > 0, reward: 30 + 5 * n }
    ];
    if (n >= 2) pool.push({ id: 'dry', text: '地面干爽：没有客人踩到积水', check: s => s.puddleSteps === 0, fail: s => s.puddleSteps > 0, reward: 30 + 5 * n });
    if (n >= 4) pool.push({ id: 'fresh', text: '不卖出过期便当', check: s => s.soldExpired === 0, fail: s => s.soldExpired > 0, reward: 30 + 5 * n });
    if (lv('changer') < 1) pool.push({ id: 'change', text: '找零零失误', check: s => s.mistakes === 0, fail: s => s.mistakes > 0, reward: 30 + 5 * n });
    if (n === 1) return [pool[0]];
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    return pool.slice(0, n < 3 ? 1 : 2);
  }

  // ---------- 一晚的状态 ----------
  let G = null, mode = 'title', uid = 0, gt = 0;
  const REG_STAND = { x: 262, y: 106 }, STORE_STAND = { x: 28, y: 140 }, DOOR = { x: 36, y: 54 };
  const shelfStand = sh => ({ x: SHELVES[sh].x + 22, y: SHELVES[sh].y + 34 });
  const hotStand = id => ({ x: 282, y: HOTS[id].y + 16 });
  const PLAYER_LOOK = { skin: '#f2d2b0', hair: '#3b2a26', shirt: '#f4f1e8', pants: '#2c2f3d', apron: '#2f8f6b', hat: '#2f8f6b' };
  const STOCK_LOOK = { skin: '#e6c09a', hair: '#2e2a33', shirt: '#f4f1e8', pants: '#3b3550', apron: '#4a78b9', hat: '#4a78b9' };
  const COOK_LOOK = { skin: '#f0cfae', hair: '#8a5a3c', shirt: '#f4f1e8', pants: '#3b3550', apron: '#d9834f', hat: '#f4f1e8' };

  function newNight(n) {
    const cfg = nightCfg(n);
    const cap = [8, 10, 12, 15][lv('shelf')];
    const shelves = {};
    for (const id in SHELVES) if ((SHELVES[id].need || 0) <= lv('goods')) shelves[id] = { id, stock: cap, cap, messy: false, expired: 0, seed: ri(0, 999) };
    const st = {};
    for (const id in HOTS) if (cfg.hot[id]) st[id] = { busy: false, t: 0, ready: 0, auto: false, dur: id === 'coffee' ? [5, 3.5, 2.4][lv('coffee')] : HOTS[id].dur * [1, 0.75, 0.55][lv('kitchen')] };
    const hired = { stock: n >= STAFF.stock.night && S.hire.stock, cook: n >= STAFF.cook.night && S.hire.cook };
    G = {
      cfg, t: 0, custs: [], queue: [], shelves, st, staging: [], trayCap: 4 + 2 * lv('tray'), puddle: 0,
      arrivals: genArrivals(cfg), co: null, paused: false, closing: false, hired,
      P: { x: REG_STAND.x, y: REG_STAND.y, steps: [], step: null, path: [], carry: false, look: PLAYER_LOOK, dir: -1 },
      stocker: hired.stock ? { x: 40, y: 184, steps: [], step: null, path: [], carry: false, look: STOCK_LOOK, cd: 2 } : null,
      cook: hired.cook ? { x: 282, y: 190, tx: 282, ty: 190, look: COOK_LOOK, cd: 2 } : null,
      expTimes: cfg.expiry === 2 ? [cfg.len * 0.3, cfg.len * 0.66] : cfg.expiry === 1 ? [cfg.len * rnd(0.35, 0.5)] : [],
      quests: pickQuests(cfg), flash: 0, seen: {},
      stats: { revenue: 0, tips: 0, costGoods: 0, costHot: 0, costWaste: 0, served: 0, satSum: 0, walk: { patience: 0, stockout: 0 }, mistakes: 0, messTime: 0, puddleSteps: 0, soldExpired: 0, stockouts: 0, wasted: 0, made: 0, visited: [] }
    };
    buildLabels(); panelSig = '';
    applySound();
  }

  // ---------- 寻路（沿过道走，避免穿货架）----------
  const AISLES = [56, 121, 190];
  function route(a, b) {
    if (Math.abs(a.y - b.y) < 2) return [b];
    let best = 190;
    if (a.x <= 200 && b.x <= 200) {
      let bd = 1e9;
      for (const ax of AISLES) { const d = Math.abs(a.x - ax) + Math.abs(b.x - ax) * 1.01; if (d < bd) { bd = d; best = ax; } }
    }
    return [{ x: best, y: a.y }, { x: best, y: b.y }, b];
  }
  function playerRoute(a, b) {
    const ak = a.x > 250, bk = b.x > 250, gate = { x: 240, y: 54 };
    if (ak && bk) return [b];
    if (ak) return [{ x: a.x, y: 54 }, gate].concat(route(gate, b));
    if (bk) return route(a, gate).concat([{ x: b.x, y: 54 }, b]);
    return route(a, b);
  }
  function agentUpdate(a, dt, speed, router) {
    if (!a.step) {
      if (!a.steps.length) { a.walking = false; return; }
      const s = a.step = a.steps.shift();
      a.path = s.to ? (s.direct ? [s.to] : router(a, s.to)) : [];
      a.wt = s.wait || 0; a.wt0 = a.wt;
    }
    if (a.path.length) {
      const p = a.path[0], dx = p.x - a.x, dy = p.y - a.y, d = Math.hypot(dx, dy), m = speed * dt;
      if (d <= m) { a.x = p.x; a.y = p.y; a.path.shift(); }
      else { a.x += dx / d * m; a.y += dy / d * m; if (Math.abs(dx) > 0.5) a.dir = dx > 0 ? 1 : -1; }
      a.walking = true; return;
    }
    a.walking = false;
    if (a.wt > 0) { a.wt -= dt; if (a.wt > 0) return; }
    const s = a.step; a.step = null;
    if (s.fn) s.fn();
  }

  // ---------- 客人 ----------
  function mkLook() { return { skin: pick(LOOKS.skin), hair: pick(LOOKS.hair), shirt: pick(LOOKS.shirt), pants: pick(LOOKS.pants), hat: Math.random() < 0.15 ? pick(LOOKS.shirt) : null }; }
  function avatar(look) { const c = document.createElement('canvas'); c.width = 10; c.height = 12; drawPerson(c.getContext('2d'), 5, 15, look, false, true); return c.toDataURL(); }
  const prodOK = p => PROD_SHELF[p] in G.shelves && (PRODUCTS[p].need || 0) <= lv('goods');

  function spawn(a) {
    const cfg = G.cfg, reg = a.reg ? REGULARS[a.reg] : null;
    const c = { id: ++uid, x: 36, y: 38, look: reg ? reg.look : mkLook(), steps: [], step: null, path: [], lines: [], state: 'shop', reg: a.reg || null, name: reg ? reg.name : '客人', pen: 0, bubble: null, p: 1, maxP: 1, dir: 1 };
    c.av = avatar(c.look);
    let goods = [], hots = [];
    const hotIds = Object.keys(G.st);
    if (reg) {
      goods = reg.goods.filter(prodOK); hots = reg.hots.filter(h => cfg.hot[h]);
      if (!hots.length) hots = ['coffee'];
    } else {
      let nh = 0;
      for (let i = 0; i < cfg.maxHot; i++) if (Math.random() < cfg.hotP / (i + 1)) nh++;
      let ng = ri(1, cfg.maxGoods);
      if (nh > 0 && Math.random() < 0.15) ng = 0;
      const sids = Object.keys(G.shelves);
      for (let i = 0; i < ng; i++) goods.push(pick(SHELVES[pick(sids)].products.filter(prodOK)));
      for (let i = 0; i < nh; i++) hots.push(pick(hotIds));
    }
    const order = Object.keys(SHELVES);
    goods.sort((x, y) => order.indexOf(PROD_SHELF[x]) - order.indexOf(PROD_SHELF[y]));
    c.rush = !reg && Math.random() < cfg.rushRate;
    c.maxP = cfg.patience * (c.rush ? 0.55 : 1) * rnd(0.9, 1.1);
    c.p = c.maxP;
    c.pay = Math.random() < cfg.cashRate ? 'cash' : 'card';
    hots.forEach(h => c.lines.push({ kind: 'hot', id: h, name: HOTS[h].name, price: HOTS[h].price, scanned: false }));
    c.nGoods = goods.length;
    c.steps.push({ to: { x: 36, y: 54 }, direct: true, fn: () => enterStore(c) });
    for (const p of goods) {
      const sid = PROD_SHELF[p], sp = shelfStand(sid);
      c.steps.push({ to: { x: sp.x + ri(-9, 9), y: sp.y }, wait: rnd(0.9, 1.5), fn: () => takeItem(c, p, sid) });
    }
    c.steps.push({ fn: () => joinQueue(c) });
    G.custs.push(c);
  }
  function enterStore(c) {
    sfx('door');
    if (!G.cfg.puddle) return;
    if (G.puddle >= 0.5) {
      c.pen += 0.1; G.stats.puddleSteps++; c.bubble = { k: 'wet', t: 1.6 };
      once('wet', '有客人踩到门口的积水了，快去拖一下！', 'bad');
    }
    G.puddle = Math.min(1, G.puddle + 0.13 * (G.cfg.mod.puddleMul || 1) * (lv('awning') ? 0.5 : 1));
  }
  function takeItem(c, p, sid) {
    const sh = G.shelves[sid];
    if (sh.stock <= 0) {
      c.pen += 0.15; G.stats.stockouts++; c.bubble = { k: 'sad', t: 1.6 }; c.nGoods--;
      once('stockout', SHELVES[sid].name + '空了，客人没买到东西。', 'bad');
      return;
    }
    sh.stock--;
    if (sh.messy) c.pen += 0.08;
    if (sid === 'bento' && sh.expired > 0 && p === 'bento') c.gotExpired = true;
    c.lines.push({ kind: 'good', id: p, name: PRODUCTS[p].name, price: PRODUCTS[p].price, scanned: false });
    if (!sh.messy && Math.random() < G.cfg.messP) sh.messy = true;
  }
  const qSpot = i => i < 6 ? { x: 212, y: 102 + i * 16 } : { x: 212 - (i - 5) * 14, y: 186 };
  function joinQueue(c) {
    if (!c.lines.length) { walkout(c, 'stockout'); return; }
    c.lines.sort((a, b) => (a.kind === 'hot') - (b.kind === 'hot'));
    G.queue.push(c); c.state = 'toQueue';
    c.p = c.maxP * (1 - Math.min(0.6, c.pen));
    c.steps.push({ to: qSpot(G.queue.length - 1), fn: () => { c.state = 'queue'; } });
    panelSig = '';
  }
  function leave(c) {
    const i = G.queue.indexOf(c); if (i >= 0) G.queue.splice(i, 1);
    if (G.co && G.co.cust === c) G.co = null;
    c.state = 'leave'; c.step = null; c.path = [];
    c.steps = [{ to: DOOR }, { to: { x: 36, y: 34 }, direct: true, fn: () => { G.custs.splice(G.custs.indexOf(c), 1); } }];
    panelSig = '';
  }
  function walkout(c, why) {
    G.stats.walk[why]++;
    c.bubble = { k: 'angry', t: 2.5 };
    toast(why === 'patience' ? `${c.name}等不及，走了（走单）` : `${c.name}什么都没买到，走了（走单）`, 'bad');
    sfx('err'); leave(c);
  }

  // ---------- 热食 ----------
  function hotShort() {
    const need = {};
    for (const c of G.custs) if (c.state !== 'leave') for (const l of c.lines) if (l.kind === 'hot') need[l.id] = (need[l.id] || 0) + 1;
    for (const id of G.staging) if (need[id]) need[id]--;
    for (const id in G.st) { const s = G.st[id]; if ((s.busy || s.ready) && need[id]) need[id]--; }
    return need;
  }
  function hotMissing(c) {
    const have = G.staging.slice(), miss = [];
    for (const l of c.lines) if (l.kind === 'hot') { const i = have.indexOf(l.id); if (i >= 0) have.splice(i, 1); else miss.push(l.id); }
    return miss;
  }
  function startStation(id, auto) {
    const s = G.st[id]; if (!s || s.busy || s.ready) return false;
    if (id === 'hotbento') {
      const f = G.shelves.bento;
      if (f.stock <= 0) { if (!auto) toast('便当柜空了，先去补货', 'bad'); return false; }
      f.stock--;
    }
    G.stats.costHot += HOTS[id].cost; G.stats.made++;
    s.busy = true; s.t = 0; s.auto = !!auto; sfx('work');
    return true;
  }
  function collect(id, quiet) {
    const s = G.st[id]; if (!s.ready) return false;
    if (G.staging.length >= G.trayCap) { if (!quiet) toast('暂放区满了（点暂放区里的东西可以丢掉）', 'bad'); return false; }
    G.staging.push(id); s.ready = 0; s.auto = false; sfx('blip'); return true;
  }
  const near = (a, b) => Math.abs(a.x - b.x) < 3 && Math.abs(a.y - b.y) < 3;

  // ---------- 玩家指令 ----------
  function cmd(steps) { const P = G.P; P.steps = steps; P.step = null; P.path = []; if (G.co) { G.co = null; } panelSig = ''; }
  function serve(c) {
    if (!c) c = G.queue.find(q => q.state === 'queue');
    if (!c) { toast('还没有客人排到收银台'); return; }
    if (c.state !== 'queue') { toast('这位客人还没走到队伍里'); return; }
    if (G.co && G.co.cust === c) return;
    const i = G.queue.indexOf(c); if (i > 0) { G.queue.splice(i, 1); G.queue.unshift(c); }
    cmd([{ to: REG_STAND, fn: () => { if (G.queue.includes(c)) { G.co = { cust: c, tray: [], shake: false }; sfx('blip'); panelSig = ''; } } }]);
  }
  function tapShelf(id) {
    const sh = G.shelves[id]; if (!sh) return;
    const sp = shelfStand(id), P = G.P;
    if (sh.expired) cmd([{ to: sp, wait: 1, fn: () => { const n = Math.min(sh.stock, sh.expired); sh.stock -= n; sh.expired = 0; G.stats.costWaste += n * PRODUCTS.bento.cost; G.stats.wasted += n; sfx('work'); toast(`撤下了 ${n} 份过期便当`, 'good'); } }]);
    else if (sh.messy) cmd([{ to: sp, wait: 1, fn: () => { sh.messy = false; sfx('work'); } }]);
    else if (sh.stock < sh.cap) {
      const fill = { to: sp, wait: 0.8, fn: () => { sh.stock = sh.cap; P.carry = false; sfx('work'); } };
      cmd(P.carry ? [fill] : [{ to: STORE_STAND, wait: 0.7, fn: () => { P.carry = true; } }, fill]);
    } else toast(SHELVES[id].name + '是满的、也很整齐');
  }
  function tapHot(id) {
    const s = G.st[id]; if (!s) { toast('这台设备第 ' + HOTS[id].night + ' 晚才启用'); return; }
    if (s.ready) cmd([{ to: hotStand(id), wait: 0.2, fn: () => collect(id) }]);
    else if (!s.busy) cmd([{ to: hotStand(id), wait: 0.35, fn: () => startStation(id) }]);
    else if (!near(G.P, hotStand(id))) cmd([{ to: hotStand(id) }]);
  }
  function mop() {
    if (G.puddle < 0.5) { toast('门口是干的'); return; }
    cmd([{ to: { x: 44, y: 54 }, wait: 1.4, fn: () => { G.puddle = 0; sfx('work'); } }]);
  }
  function goStore() { if (G.P.carry) { toast('手里已经有一箱货了，去点要补的货架'); return; } cmd([{ to: STORE_STAND, wait: 0.7, fn: () => { G.P.carry = true; } }]); }
  const inR = (x, y, rx, ry, rw, rh) => x >= rx && x < rx + rw && y >= ry && y < ry + rh;
  function tapStage(x, y) {
    if (mode !== 'play' || G.paused) return;
    for (const id in G.shelves) { const s = SHELVES[id]; if (inR(x, y, s.x - 3, s.y - 4, 50, 44)) return tapShelf(id); }
    if (inR(x, y, 216, 86, 50, 34)) return serve();
    if (inR(x, y, 222, 120, 34, 50)) return toast('暂放区：做好的热食放这里，结账时客人一次拿走');
    for (const id in HOTS) if (inR(x, y, 280, HOTS[id].y - 4, 40, 36)) return tapHot(id);
    if (inR(x, y, 0, 106, 34, 46)) return goStore();
    if (inR(x, y, 12, 30, 52, 40)) return mop();
  }

  // ---------- 收银 ----------
  const coTotal = c => c.lines.reduce((s, l) => s + (l.scanned ? l.price : 0), 0);
  const allScanned = c => c.lines.every(l => l.scanned);
  function genTender(total) {
    if (Math.random() < 0.12) return total;
    const opts = [];
    const c10 = Math.ceil(total / 10) * 10; if (c10 > total) opts.push(c10, c10);
    for (const d of [20, 50, 100]) if (d > total) opts.push(d);
    return opts.length ? pick(opts.slice(0, 4)) : total;
  }
  function scan(i) {
    const c = G.co && G.co.cust; if (!c) return;
    const l = c.lines[i]; if (!l || l.scanned) return;
    l.scanned = true; sfx('scan');
    if (allScanned(c) && c.pay === 'cash' && c.tender == null) c.tender = genTender(coTotal(c));
    panelSig = '';
  }
  function tryPay(kind) {
    const co = G.co; if (!co) return; const c = co.cust;
    if (!allScanned(c)) return;
    if (hotMissing(c).length) { toast('热食还没做好放到暂放区', 'bad'); sfx('err'); return; }
    if (c.pay === 'cash' && kind !== 'auto') {
      const due = c.tender - coTotal(c), got = co.tray.reduce((a, b) => a + b, 0);
      if (got !== due) {
        G.stats.mistakes++; c.p -= c.maxP * 0.12; co.tray = []; co.shake = true; sfx('err');
        toast(got > due ? '找多了！重新来' : '找少了！重新来', 'bad'); panelSig = ''; return;
      }
    }
    complete(c);
  }
  function complete(c) {
    const st = G.stats, total = coTotal(c);
    for (const l of c.lines) {
      if (l.kind === 'hot') G.staging.splice(G.staging.indexOf(l.id), 1);
      else st.costGoods += PRODUCTS[l.id].cost;
    }
    let sat = clamp(c.p / c.maxP, 0, 1);
    if (c.gotExpired) { sat = Math.max(0, sat - 0.25); st.soldExpired++; toast('糟糕，卖出了一份过期便当……', 'bad'); }
    let tip = sat >= 0.8 ? Math.max(1, Math.round(total * 0.1)) * (G.cfg.mod.tipMul || 1) : 0;
    if (c.reg) {
      const R = REGULARS[c.reg], v = (S.visits[c.reg] || 0);
      if (!st.visited.includes(c.reg)) st.visited.push(c.reg);
      if (v >= 2) tip += 3;
      toast(`${R.name}：「${R.lines[v] || R.idle}」`, 'talk', 6500);
    }
    st.revenue += total; st.tips += tip; st.served++; st.satSum += sat;
    c.bubble = { k: sat >= 0.5 ? 'happy' : 'sad', t: 2 };
    if (tip) toast(`+¥${total}　小费 +¥${tip}`, 'good'); else toast(`+¥${total}`, 'good');
    sfx('ok'); leave(c);
  }

  // ---------- 每帧更新 ----------
  function update(dt) {
    const cfg = G.cfg, st = G.stats;
    G.t += dt;
    if (G.t >= cfg.len) G.closing = true;
    while (G.arrivals.length && G.arrivals[0].t <= G.t) spawn(G.arrivals.shift());
    while (G.expTimes.length && G.expTimes[0] <= G.t) {
      G.expTimes.shift();
      const f = G.shelves.bento;
      if (f.stock > 0) { f.expired = Math.min(f.stock, ri(2, 3)); toast('便当柜里有便当过期了，快撤下来！', 'bad'); sfx('err'); }
    }
    // 玩家
    const P = G.P;
    agentUpdate(P, dt, [92, 112, 132][lv('shoes')], playerRoute);
    // 客人
    for (const c of G.custs.slice()) {
      if (c.bubble && (c.bubble.t -= dt) <= 0) c.bubble = null;
      if (c.state === 'queue') {
        const sp = qSpot(G.queue.indexOf(c)), dx = sp.x - c.x, dy = sp.y - c.y, d = Math.hypot(dx, dy);
        if (d > 0.5) { const m = Math.min(d, 46 * dt); c.x += dx / d * m; c.y += dy / d * m; c.walking = true; } else c.walking = false;
        c.p -= dt * (G.co && G.co.cust === c ? 0.4 : 1);
        if (c.p <= 0) walkout(c, 'patience');
      } else agentUpdate(c, dt, c.state === 'leave' ? 60 : 46, route);
    }
    // 设备
    for (const id in G.st) {
      const s = G.st[id];
      if (s.busy) {
        s.t += dt;
        if (s.t >= s.dur) { s.busy = false; s.ready = 1; s.t = 0; sfx(id === 'hotbento' ? 'ding' : 'blip'); if (s.auto || (near(P, hotStand(id)) && !P.walking)) collect(id, true); }
      } else if (s.ready && s.auto) collect(id, true);
    }
    // 店员：热食
    if (G.cook) {
      const k = G.cook; k.cd -= dt;
      if (k.cd <= 0) {
        k.cd = 2;
        const short = hotShort();
        let pending = 0; for (const id in G.st) if (G.st[id].busy || G.st[id].ready) pending++;
        for (const id in G.st) if (short[id] > 0 && G.staging.length + pending < G.trayCap && startStation(id, true)) { const hs = hotStand(id); k.tx = hs.x + 4; k.ty = hs.y + 2; break; }
      }
      const dx = k.tx - k.x, dy = k.ty - k.y, d = Math.hypot(dx, dy);
      if (d > 1) { const m = Math.min(d, 70 * dt); k.x += dx / d * m; k.y += dy / d * m; k.walking = true; } else k.walking = false;
    }
    // 店员：补货
    if (G.stocker) {
      const a = G.stocker;
      if (!a.step && !a.steps.length && (a.cd -= dt) <= 0) {
        a.cd = 1;
        let best = null, br = 0.46;
        for (const id in G.shelves) { const sh = G.shelves[id], r = sh.stock / sh.cap; if (r < br) { br = r; best = sh; } }
        if (best) a.steps = [{ to: STORE_STAND, wait: 1, fn: () => { a.carry = true; } }, { to: shelfStand(best.id), wait: 1, fn: () => { best.stock = best.cap; a.carry = false; } }];
      }
      agentUpdate(a, dt, 70, route);
    }
    for (const id in G.shelves) if (G.shelves[id].messy) st.messTime += dt;
    if (cfg.puddle) G.puddle = Math.min(1, G.puddle + dt * 0.004 * (cfg.mod.puddleMul || 1));
    if (G.closing && !G.custs.length && !G.arrivals.length) settle();
    else if (G.t > cfg.len + 90) { for (const c of G.custs.slice()) if (c.state !== 'leave') walkout(c, 'patience'); }
  }

  // ---------- 结算 ----------
  function settle() {
    const st = G.stats, n = G.cfg.n;
    const walk = st.walk.patience + st.walk.stockout;
    const sat = st.served ? st.satSum / st.served : 0;
    const wages = (G.hired.stock ? STAFF.stock.wage : 0) + (G.hired.cook ? STAFF.cook.wage : 0);
    const cost = st.costGoods + st.costHot + st.costWaste;
    const profit = st.revenue + st.tips - cost - wages;
    const qres = G.quests.map(q => ({ text: q.text, reward: q.reward, ok: !!q.check(st) }));
    const done = qres.filter(q => q.ok).length, reward = qres.reduce((s, q) => s + (q.ok ? q.reward : 0), 0);
    const score = Math.round(sat * 100) - 8 * walk + 5 * done;
    const stars = score >= 80 ? 3 : score >= 55 ? 2 : 1;
    S.money += profit + reward;
    S.totalRevenue += st.revenue; S.totalServed += st.served;
    S.bestRevenue = Math.max(S.bestRevenue, st.revenue);
    S.best[n] = Math.max(S.best[n] || 0, stars);
    for (const r of st.visited) S.visits[r] = (S.visits[r] || 0) + 1;
    if (n >= S.night) S.night = n + 1;
    save();
    mode = 'settle'; G.result = { walk, sat, wages, cost, profit, qres, done, reward, score, stars };
    sfx('star'); showSettle();
  }

  // ---------- UI：提示 ----------
  function toast(msg, cls, ms) {
    const box = $('#toasts'); while (box.children.length > 1) box.firstChild.remove();
    const d = document.createElement('div'); d.className = 'toast ' + (cls || ''); d.textContent = msg;
    box.appendChild(d); setTimeout(() => d.remove(), ms || 2600);
  }
  function once(key, msg, cls) { if (G.seen[key]) return; G.seen[key] = 1; toast(msg, cls, 3500); }
  function buildLabels() {
    const L = [];
    const add = (x, y, t, cls) => L.push(`<span class="${cls || ''}" style="left:${x / W * 100}%;top:${y / H * 100}%">${t}</span>`);
    for (const id in G.shelves) add(SHELVES[id].x + 22, SHELVES[id].y - 8, SHELVES[id].short);
    for (const id in HOTS) add(306, HOTS[id].y - 7, HOTS[id].short, G.st[id] ? '' : 'off');
    add(237, 84, '收银台'); add(237, 170, '暂放区'); add(1, 100, '库存间', 'l'); add(36, 1, '门口');
    $('#labels').innerHTML = L.join('');
  }

  // ---------- UI：右侧/下方面板 ----------
  let panelSig = '', panelT = 0;
  function renderPanel() {
    if (mode !== 'play') { $('#queueBar').innerHTML = '<span class="empty">还没开门。</span>'; $('#panelBody').innerHTML = ''; panelSig = ''; return; }
    const co = G.co, shopping = G.custs.filter(c => c.state === 'shop').length;
    let q = G.queue.map(c => {
      const hots = c.lines.filter(l => l.kind === 'hot').map(l => `<img src="${ICON[l.id]}">`).join('');
      const ng = c.lines.filter(l => l.kind === 'good').length;
      const hurry = c.state === 'queue' && (c.rush || c.p / c.maxP < 0.35);
      return `<div class="qc${co && co.cust === c ? ' cur' : ''}${hurry ? ' hurry' : ''}${c.state !== 'queue' ? ' walk' : ''}" data-act="serve:${c.id}"><img class="av" src="${c.av}">${c.rush ? '<span class="tag">急</span>' : ''}<span class="pay">${c.pay === 'cash' ? '现' : '卡'}</span><div class="ord">${hots}${ng ? `<b>${hots ? '+' : ''}${ng}件</b>` : ''}</div><div class="pbar"><i data-p="${c.id}"></i></div></div>`;
    }).join('');
    if (!q) q = `<span class="empty">${G.closing ? '打烊了，等店里的客人走完。' : '没人排队。' + (shopping ? '' : '趁闲整理货架、备点热食吧。')}</span>`;
    if (shopping) q += `<span class="empty">店里还有 ${shopping} 位在逛…</span>`;
    let b = '';
    if (co) b = checkoutHTML(co);
    else {
      let slots = '';
      for (let i = 0; i < G.trayCap; i++) slots += i < G.staging.length ? `<button class="slot full" data-act="discard:${i}">${ic(G.staging[i])}</button>` : '<span class="slot"></span>';
      b += `<div class="sec"><h4>暂放区（点一下可丢掉）</h4><div class="row">${slots}</div></div>`;
      const short = hotShort(); let need = '';
      for (const id in G.st) {
        const s = G.st[id], n = short[id] || 0;
        const state = s.ready ? '好了·取' : s.busy ? '制作中' : '做一份';
        need += `<button class="chip${s.ready ? ' ok' : n > 0 ? ' warn' : ''}" data-act="hot:${id}">${ic(id)}${state}${n > 0 ? ` <b>还差${n}</b>` : ''}</button>`;
      }
      b += `<div class="sec"><h4>现做热食</h4><div class="row">${need}</div></div>`;
      let al = '';
      for (const id in G.shelves) {
        const sh = G.shelves[id], nm = SHELVES[id].short;
        if (sh.expired) al += `<button class="chip bad" data-act="shelf:${id}">⚠ ${nm}有过期·撤下</button>`;
        else if (sh.messy) al += `<button class="chip warn" data-act="shelf:${id}">${nm}乱了·整理</button>`;
        else if (sh.stock <= sh.cap * 0.3) al += `<button class="chip warn" data-act="shelf:${id}">${nm}${sh.stock ? '快空了' : '空了'}·补货</button>`;
      }
      if (G.puddle >= 0.5) al += '<button class="chip wet" data-act="mop">门口积水·拖地</button>';
      if (G.P.carry) al += '<span class="chip dim">手里抱着一箱货</span>';
      if (G.queue.some(c => c.state === 'queue')) al = '<button class="chip ok" data-act="serve:0">去收银</button>' + al;
      b += `<div class="sec"><h4>要做的事</h4><div class="row">${al || '<span class="hint">暂时没事，喘口气。</span>'}</div></div>`;
      b += '<div class="sec"><h4>今晚委托</h4>' + G.quests.map(qq => {
        const f = qq.fail && qq.fail(G.stats), ok = !qq.fail && qq.check(G.stats);
        return `<div class="quest${f ? ' fail' : ok ? ' done' : ''}">· ${qq.text}（+¥${qq.reward}）</div>`;
      }).join('') + '</div>';
    }
    const sig = q + '§' + b;
    if (sig !== panelSig) { panelSig = sig; $('#queueBar').innerHTML = q; $('#panelBody').innerHTML = b; if (co) co.shake = false; }
  }
  function checkoutHTML(co) {
    const c = co.cust, total = coTotal(c), done = allScanned(c), n = c.lines.filter(l => l.scanned).length;
    let h = `<div class="co${co.shake ? ' shake' : ''}"><div class="coHead"><img class="av" src="${c.av}"><div class="who"><b>${c.name}</b>　${c.pay === 'cash' ? '付现金' : '刷卡'}${c.rush ? '　<span style="color:#ff8b80">着急</span>' : ''}<div class="pbar"><i data-p="${c.id}"></i></div></div><button class="btn alt sm" data-act="coClose">稍后</button></div>`;
    h += '<div class="coItems">' + c.lines.map((l, i) => `<button class="item${l.scanned ? ' done' : ''}${l.kind === 'hot' ? ' hot' : ''}" data-act="scan:${i}">${ic(l.id)}<span>${l.name}</span><small>${l.scanned ? '✓' : '¥' + l.price}</small></button>`).join('') + '</div>';
    h += `<div class="coTotal"><span>已扫 ${n}/${c.lines.length}　合计</span><b>¥${total}</b></div><div class="coPay">`;
    if (!done) h += '<div class="hint">逐个点上面的商品扫码。</div>';
    else {
      const miss = hotMissing(c);
      if (miss.length) h += `<div class="miss">暂放区还差：${miss.map(ic).join('')}　先点「稍后」去做好再回来。</div>`;
      if (c.pay === 'card') h += `<button class="btn go" data-act="pay"${miss.length ? ' disabled' : ''}>刷卡收款 ¥${total}</button>`;
      else if (lv('changer') >= 2) h += `<div>收到 <b>¥${c.tender}</b>，找零机自动找 ¥${c.tender - total}</div><button class="btn go" data-act="payAuto"${miss.length ? ' disabled' : ''}>收款完成</button>`;
      else {
        const due = c.tender - total, got = co.tray.reduce((a, b) => a + b, 0);
        h += `<div>收到 <b>¥${c.tender}</b>　应找 <b style="color:#ffd98a">¥${due}</b>　已放 <b style="color:${got === due ? '#9be28f' : got > due ? '#ff8b80' : '#efe9dc'}">¥${got}</b></div>`;
        h += '<div class="cash"><button class="bill" data-act="give:50">¥50</button><button class="bill b20" data-act="give:20">¥20</button><button class="bill b10" data-act="give:10">¥10</button><button class="coin" data-act="give:5">5</button><button class="coin c1" data-act="give:1">1</button></div>';
        h += `<div class="row"><button class="btn alt" data-act="clear">清空</button><button class="btn go" data-act="pay"${miss.length ? ' disabled' : ''}>确认找零</button>${lv('changer') >= 1 ? `<button class="btn" data-act="payAuto"${miss.length ? ' disabled' : ''}>一键找零</button>` : ''}</div>`;
      }
    }
    return h + '</div></div>';
  }
  function updateBars() {
    document.querySelectorAll('[data-p]').forEach(el => {
      const c = G.queue.find(x => x.id == el.dataset.p); if (!c) return;
      const r = clamp(c.p / c.maxP, 0, 1);
      el.style.width = (r * 100).toFixed(0) + '%'; el.style.background = r > 0.5 ? '#6abf69' : r > 0.25 ? '#f2c94c' : '#e2574c';
    });
  }
  function panelAct(act) {
    if (mode !== 'play' || G.paused) return;
    const [a, v] = act.split(':');
    if (a === 'serve') serve(v === '0' ? null : G.queue.find(c => c.id == v));
    else if (a === 'hot') tapHot(v);
    else if (a === 'shelf') tapShelf(v);
    else if (a === 'mop') mop();
    else if (a === 'discard') { G.staging.splice(+v, 1); toast('丢掉了一份热食'); }
    else if (a === 'scan') scan(+v);
    else if (a === 'give') { if (G.co) { G.co.tray.push(+v); sfx('coin'); } }
    else if (a === 'clear') { if (G.co) G.co.tray = []; }
    else if (a === 'pay') tryPay();
    else if (a === 'payAuto') tryPay('auto');
    else if (a === 'coClose') G.co = null;
    renderPanel();
  }

  // ---------- UI：全屏面板 ----------
  function sheet(html) { $('#sheet').innerHTML = html; $('#overlay').classList.remove('hidden'); $('#sheet').scrollTop = 0; }
  function hideSheet() { $('#overlay').classList.add('hidden'); }
  const starStr = n => '★'.repeat(n) + '<i>' + '★'.repeat(3 - n) + '</i>';
  function showTitle() {
    mode = 'title';
    const has = S.night > 1 || S.money > 0;
    sheet(`<h1>雾港夜铺</h1><div class="sub">码头边一间通宵小店 · 原创像素夜班经营小游戏</div>
      <div class="box"><b>怎么玩</b><ul>
      <li>每晚 22:00 开门，次日 6:00 打烊。开头清闲，午夜和清晨各有一波高峰。</li>
      <li><b>收银</b>：点收银台（或排队头像）→ 逐个点商品扫码 → 刷卡直接收款；现金要点纸币/硬币凑出<b>正好的找零</b>。</li>
      <li><b>现做</b>：点咖啡机 / 关东煮 / 炸锅 / 微波炉制作，做好再点一下取到「暂放区」，结账时客人一次拿走。</li>
      <li><b>杂务</b>：点货架整理或补货（自动先去库存间搬货）；点门口拖积水；撤下过期便当。</li>
      <li><b>耐心</b>：排队越久耐心越少，耗尽就走单。着急的客人可以点头像让他先结。</li>
      <li>鼠标点击或手指触摸都行，横屏竖屏都能玩。进度自动存档。</li></ul></div>
      ${has ? `<div class="box">进度：第 <b>${S.night}</b> 晚　存款 <b>¥${S.money}</b>　累计 <b>${totalStars()}</b> 星<br>累计营业额 ¥${S.totalRevenue}　单晚最高 ¥${S.bestRevenue}</div>` : ''}
      <div class="btns"><button class="btn go" data-act="prep">${has ? '继续：第 ' + S.night + ' 晚' : '开始第 1 晚'}</button>
      <button class="btn alt" data-act="sound">声音：${S.sound ? '开' : '关'}</button>
      ${has ? '<button class="btn alt" data-act="book">翻开手账</button><button class="btn red" data-act="reset">清除存档</button>' : ''}</div>`);
  }
  function showPrep() {
    mode = 'prep';
    const n = S.night, cfg = nightCfg(n), quests = pickQuests(cfg);
    const tips = NIGHT_TIPS[n];
    let staff = '';
    for (const id in STAFF) {
      const s = STAFF[id]; if (n < s.night) continue;
      staff += `<div class="up"><div class="info"><b>${s.name}</b>（${s.role}）　工钱 ¥${s.wage}/晚<small>${s.desc}</small></div><button class="btn sm ${S.hire[id] ? 'go' : 'alt'}" data-act="hire:${id}">${S.hire[id] ? '今晚上班 ✓' : '今晚不雇'}</button></div>`;
    }
    sheet(`<h2>第 ${n} 晚 · ${cfg.mod.name}</h2><div>${cfg.mod.desc}　预计客人约 <b>${cfg.customers}</b> 位。${S.best[n] ? '　本晚最佳 ' + '★'.repeat(S.best[n]) : ''}</div>
      ${tips ? '<h3>今晚新内容</h3><ul>' + tips.map(t => `<li>${t}</li>`).join('') + '</ul>' : ''}
      <h3>今晚委托</h3><ul>${quests.map(q => `<li>${q.text}　<b>+¥${q.reward}</b></li>`).join('')}</ul>
      ${staff ? '<h3>店员排班</h3>' + staff : ''}
      <div class="wallet">存款 ¥${S.money}</div>
      <div class="btns"><button class="btn alt" data-act="book">翻开手账（升级）</button><button class="btn go" data-act="start">开门营业</button><button class="btn alt sm" data-act="title">回标题</button></div>`);
  }
  let bookBack = 'prep';
  function showBook() {
    let ups = '';
    for (const u of UPGRADES) {
      const l = lv(u.id), max = l >= u.costs.length, cost = u.costs[l];
      ups += `<div class="up"><div class="info"><b>${u.name}</b> <span class="lv">Lv.${l}/${u.costs.length}</span><small>${max ? '已升满' : '下一级：' + u.desc[l]}</small></div>${max ? '<span class="ok">✓</span>' : `<button class="btn sm" data-act="buy:${u.id}"${S.money < cost ? ' disabled' : ''}>¥${cost}</button>`}</div>`;
    }
    let regs = '';
    for (const id in REGULARS) {
      const R = REGULARS[id], v = S.visits[id] || 0;
      regs += `<div class="up"><div class="info"><b>${v ? R.name : '？？？'}</b>${v ? '　' + R.job : ''}<small>${v ? '来过 ' + v + ' 次。' + R.lines.slice(0, v).map(t => '「' + t + '」').join(' ') : '还没遇到这位熟客。'}</small></div></div>`;
    }
    const nights = Object.keys(S.best).map(Number).sort((a, b) => a - b);
    sheet(`<h2>夜铺手账</h2><div class="wallet">存款 ¥${S.money}</div>
      <h3>升级</h3>${ups}
      <h3>店员</h3>${Object.values(STAFF).map(s => `<div class="up"><div class="info"><b>${s.name}</b>（${s.role}）<small>${S.night >= s.night ? s.desc + ' 每晚开门前在排班里决定雇不雇，工钱 ¥' + s.wage + '/晚。' : '第 ' + s.night + ' 晚之后可以雇。'}</small></div></div>`).join('')}
      <h3>熟客</h3>${regs}
      <h3>记录</h3><div>累计 ${totalStars()} 星　累计营业额 ¥${S.totalRevenue}　单晚最高 ¥${S.bestRevenue}　接待 ${S.totalServed} 位</div>
      <div>${nights.map(n => `第${n}晚 ${'★'.repeat(S.best[n])}`).join('　') || '还没有营业记录。'}</div>
      <div class="btns"><button class="btn go" data-act="${bookBack}">合上手账</button></div>`);
  }
  function showSettle() {
    const st = G.stats, r = G.result, n = G.cfg.n;
    sheet(`<h2>第 ${n} 晚 · 结算单</h2><div class="stars">${starStr(r.stars)}</div>
      <table>
      <tr><td>营业额</td><td>¥${st.revenue}</td></tr>
      <tr><td>小费</td><td>¥${st.tips}</td></tr>
      <tr><td>进货成本</td><td>−¥${r.cost}</td></tr>
      <tr><td class="subrow">卖出的货架商品</td><td>¥${st.costGoods}</td></tr>
      <tr><td class="subrow">热食原料（做了 ${st.made} 份）</td><td>¥${st.costHot}</td></tr>
      <tr><td class="subrow">过期报废（${st.wasted} 份）</td><td>¥${st.costWaste}</td></tr>
      <tr><td>店员工钱</td><td>−¥${r.wages}</td></tr>
      <tr><td><b>利润</b></td><td><b>¥${r.profit}</b></td></tr>
      <tr><td>接待客人</td><td>${st.served} 位</td></tr>
      <tr><td>走单</td><td>${r.walk} 位</td></tr>
      <tr><td class="subrow">等太久、耐心耗尽</td><td>${st.walk.patience}</td></tr>
      <tr><td class="subrow">货架缺货、空手离开</td><td>${st.walk.stockout}</td></tr>
      <tr><td>平均满意度</td><td>${Math.round(r.sat * 100)}%</td></tr>
      <tr><td>找零失误 / 踩到积水 / 卖出过期</td><td>${st.mistakes} / ${st.puddleSteps} / ${st.soldExpired}</td></tr>
      </table>
      <h3>委托</h3>${r.qres.map(q => `<div class="${q.ok ? 'ok' : 'no'}">${q.ok ? '✓' : '✗'} ${q.text}　${q.ok ? '+¥' + q.reward : '未完成'}</div>`).join('')}
      <div class="box formula">评分 = 满意度 ${Math.round(r.sat * 100)} − 8 × 走单 ${r.walk} + 5 × 完成委托 ${r.done} = <b>${r.score}</b> 分<br>≥80 分 ★★★　≥55 分 ★★　其余 ★<br>满意度 = 每位结账客人离开时剩余耐心比例的平均值（踩水、缺货、货架乱、找错钱、过期便当都会扣）。</div>
      <div class="wallet">本晚入账 ¥${r.profit + r.reward}（利润 ${r.profit} + 委托 ${r.reward}）　存款 ¥${S.money}</div>
      <div class="btns"><button class="btn go" data-act="next">准备第 ${n + 1} 晚</button><button class="btn alt" data-act="book">翻开手账</button><button class="btn alt" data-act="retry:${n}">重玩这一晚</button></div>`);
  }
  function showPause() {
    G.paused = true;
    sheet(`<h2>暂停</h2><div>第 ${G.cfg.n} 晚 · ${G.cfg.mod.name}。雨还在下。</div><div class="btns"><button class="btn go" data-act="resume">继续营业</button><button class="btn alt" data-act="sound">声音：${S.sound ? '开' : '关'}</button><button class="btn red" data-act="quit">放弃今晚，回标题</button></div>`);
  }
  function sheetAct(act) {
    const [a, v] = act.split(':');
    if (a === 'prep' || a === 'next') { bookBack = 'prep'; showPrep(); }
    else if (a === 'title' || a === 'quit') showTitle();
    else if (a === 'retry') { S.night = +v; save(); showPrep(); }
    else if (a === 'settle') showSettle();
    else if (a === 'book') { bookBack = mode === 'settle' ? 'settle' : mode === 'title' ? 'title' : 'prep'; showBook(); }
    else if (a === 'buy') {
      const u = UPGRADES.find(x => x.id === v), cost = u.costs[lv(v)];
      if (cost != null && S.money >= cost) { S.money -= cost; S.up[v] = lv(v) + 1; save(); sfx('ok'); }
      showBook();
    }
    else if (a === 'hire') { S.hire[v] = !S.hire[v]; save(); showPrep(); }
    else if (a === 'start') { newNight(S.night); mode = 'play'; hideSheet(); renderPanel(); toast(`第 ${S.night} 晚 · 22:00 开门`, 'good'); }
    else if (a === 'resume') { G.paused = false; hideSheet(); }
    else if (a === 'sound') { S.sound = !S.sound; save(); applySound(); sfx('ok'); if (mode === 'play') showPause(); else showTitle(); }
    else if (a === 'reset') { if (confirm('确定清除全部存档吗？')) { try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* 忽略 */ } S = defSave(); newNight(1); applySound(); showTitle(); } }
  }

  // ---------- 画面 ----------
  function fr(color, x, y, w, h) { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); }
  function drawPerson(c, x, y, L, walking, noShadow, carry) {
    const X = Math.round(x) - 4, Y = Math.round(y) - 15, f = walking ? Math.floor(gt * 8) % 2 : 0;
    const r = (col, a, b, w, h) => { c.fillStyle = col; c.fillRect(X + a, Y + b, w, h); };
    if (!noShadow) r('rgba(0,0,0,.28)', 0, 14, 8, 2);
    r(L.pants, 1, 11, 2, f ? 3 : 4); r(L.pants, 5, 11, 2, walking && !f ? 3 : 4);
    r(L.shirt, 0, 6, 8, 6);
    if (L.apron) { r(L.apron, 1, 7, 6, 5); }
    r(L.skin, -1, 7, 1, 3); r(L.skin, 8, 7, 1, 3);
    r(L.skin, 1, 1, 6, 5);
    r(L.hair, 1, 0, 6, 2); r(L.hair, 1, 1, 1, 2); r(L.hair, 6, 1, 1, 2);
    if (L.hat) { r(L.hat, 0, 0, 8, 1); r(L.hat, 1, -1, 6, 1); }
    r('#1b1b2a', 2, 3, 1, 1); r('#1b1b2a', 5, 3, 1, 1);
    if (carry) { r('#8a5a3c', 0, 6, 8, 5); r('#e9c9a0', 1, 7, 6, 3); r('#8a5a3c', 3, 7, 2, 3); }
  }
  const rain = [];
  for (let i = 0; i < 160; i++) rain.push({ x: Math.random() * 340, y: Math.random() * 46, s: rnd(110, 170), l: rnd(3, 6) });

  function drawOutside() {
    const wth = G.cfg.mod.weather;
    const g = ctx.createLinearGradient(0, 0, 0, 44); g.addColorStop(0, '#0a0f24'); g.addColorStop(1, '#1b2748');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, 46);
    // 海与远处的灯
    fr('#0c1630', 0, 27, W, 19);
    for (let i = 0; i < 14; i++) { const x = (i * 53 + 17) % W; fr(i % 3 ? '#3d5a8a' : '#ffd98a', x, 25 + (i % 2), 1, 1); if (i % 3 === 0) fr('rgba(255,217,138,.25)', x, 28, 1, 3 + Math.round(Math.sin(gt * 2 + i))); }
    for (let i = 0; i < 9; i++) fr('rgba(120,150,210,.18)', (i * 41 + Math.floor(gt * 6)) % W, 30 + (i * 5) % 12, 6, 1);
    // 灯塔
    fr('#e9e4d8', 268, 10, 5, 17); fr('#c9584f', 268, 14, 5, 3); fr('#c9584f', 268, 21, 5, 3); fr('#2c2f3d', 267, 7, 7, 3); fr('#ffe9a8', 269, 8, 3, 2);
    const ang = Math.sin(gt * 0.6) * 1.2;
    ctx.save(); ctx.globalAlpha = 0.13 + 0.05 * Math.cos(gt * 0.6); ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.moveTo(270, 9);
    ctx.lineTo(270 - Math.cos(ang - 0.12) * 260, 9 + Math.sin(ang - 0.12) * 60 + 8); ctx.lineTo(270 - Math.cos(ang + 0.12) * 260, 9 + Math.sin(ang + 0.12) * 60 + 30); ctx.fill(); ctx.restore();
    // 码头路灯
    for (const lx of [96, 172]) {
      fr('#2a3050', lx, 14, 1, 26); fr('#2a3050', lx - 2, 14, 5, 1); fr('#ffe9a8', lx - 2, 15, 2, 1);
      const rg = ctx.createRadialGradient(lx - 1, 17, 0, lx - 1, 17, 18); rg.addColorStop(0, 'rgba(255,225,150,.35)'); rg.addColorStop(1, 'rgba(255,225,150,0)');
      ctx.fillStyle = rg; ctx.fillRect(lx - 20, 0, 40, 40);
    }
    fr('#141a33', 0, 38, W, 8);
    // 雨
    const n = { rain: 60, heavy: 110, storm: 160, fog: 30 }[wth] || 60, slant = wth === 'storm' ? -0.7 : wth === 'heavy' ? -0.3 : -0.15;
    ctx.fillStyle = 'rgba(170,200,255,.55)';
    for (let i = 0; i < n; i++) {
      const d = rain[i];
      for (let k = 0; k < d.l; k++) ctx.fillRect(Math.round(d.x + k * slant), Math.round(d.y + k), 1, 1);
    }
    ctx.fillStyle = 'rgba(170,200,255,.5)';
    for (let i = 0; i < 10; i++) { const x = (i * 37 + Math.floor(gt * 9) * 13) % W; ctx.fillRect(x, 40 + (i % 3), 2, 1); }
    if (wth === 'fog') { for (let i = 0; i < 5; i++) fr('rgba(200,210,230,.13)', ((i * 90 + gt * (6 + i)) % 420) - 100, 6 + i * 7, 120, 9); fr('rgba(200,210,230,.12)', 0, 0, W, 46); }
    if (G.flash > 0) fr(`rgba(230,240,255,${G.flash * 0.6})`, 0, 0, W, 46);
    // 窗框、墙
    fr('#2a2438', 0, 0, W, 3);
    for (const x of [0, 62, 126, 190, 254, 317]) fr('#2a2438', x, 0, 3, 44);
    fr('#3a3147', 0, 42, W, 5); fr('#4b4060', 0, 42, W, 1);
    // 门
    fr('#3a3147', 22, 0, 2, 46); fr('#3a3147', 50, 0, 2, 46); fr('rgba(150,190,230,.12)', 24, 3, 26, 43); fr('#c9b27a', 46, 26, 2, 5);
    fr('#6b3a2e', 24, 46, 26, 3);
    // 装饰
    const dl = lv('decor');
    if (dl >= 2) { // 霓虹招牌：一条鱼
      const on = Math.floor(gt * 2) % 7 !== 0, col = on ? '#ff7ac8' : '#7a3a62';
      ctx.fillStyle = on ? 'rgba(255,122,200,.18)' : 'rgba(0,0,0,0)'; ctx.fillRect(200, 6, 44, 20);
      fr(col, 208, 14, 16, 1); fr(col, 210, 12, 12, 1); fr(col, 210, 16, 12, 1); fr(col, 213, 10, 6, 1); fr(col, 213, 18, 6, 1); fr(col, 224, 13, 2, 3); fr(col, 226, 11, 2, 2); fr(col, 226, 16, 2, 2); fr(col, 228, 10, 1, 8);
      fr(on ? '#7af0ff' : '#2f5a66', 232, 12, 8, 1); fr(on ? '#7af0ff' : '#2f5a66', 232, 16, 8, 1);
    }
    if (dl >= 1) { const cols = ['#ffd98a', '#ff9a7a', '#9be28f', '#8fdcdc']; for (let i = 0; i < 31; i++) { const x = 6 + i * 10, y = 4 + Math.round(Math.sin(i * 0.9) * 1.5 + 1.5); fr('#1b1b2a', x, 3, 1, y - 3); fr((Math.floor(gt * 2) + i) % 5 ? cols[i % 4] : '#6b5a3a', x - 1, y, 2, 2); } }
  }
  function drawShelf(id) {
    const d = SHELVES[id], sh = G.shelves[id], x = d.x, y = d.y;
    fr('rgba(0,0,0,.25)', x + 1, y + 26, 44, 4);
    if (d.fridge) { fr('#b9d3dc', x, y, 44, 28); fr('#22384a', x + 2, y + 3, 40, 22); fr('rgba(160,230,255,.12)', x + 2, y + 3, 40, 22); fr('#e9f4f7', x, y, 44, 2); }
    else { fr('#6b4a36', x, y, 44, 28); fr('#33261f', x + 2, y + 3, 40, 22); fr('#8a6447', x, y, 44, 2); }
    fr(d.fridge ? '#7fa3b0' : '#8a6447', x + 2, y + 13, 40, 1); fr(d.fridge ? '#7fa3b0' : '#8a6447', x + 2, y + 24, 40, 1);
    const n = Math.ceil(sh.stock / sh.cap * 14);
    for (let i = 0; i < n; i++) {
      const row = i % 2, col = Math.floor(i / 2), h = 5 + ((i * 7 + sh.seed) % 3);
      let ix = x + 3 + col * 5.6, iy = y + (row ? 24 : 13) - h;
      if (sh.messy) { ix += ((i * 13 + sh.seed) % 5) - 2; iy += (i * 5 + sh.seed) % 3; }
      fr(d.colors[(i + sh.seed) % d.colors.length], Math.round(ix), iy, 4, sh.messy && i % 3 === 0 ? 3 : h);
    }
    if (sh.messy) { fr(d.colors[0], x + 6, y + 30, 4, 2); fr(d.colors[1], x + 22, y + 31, 3, 3); fr(d.colors[2], x + 33, y + 29, 4, 2); }
  }
  function alertMark(x, y, col) {
    const b = Math.round(Math.sin(gt * 6) * 1.5);
    fr('#1b1b2a', x - 4, y - 10 + b, 9, 10); fr('#f4f1e8', x - 3, y - 9 + b, 7, 8); fr(col, x, y - 8 + b, 1, 4); fr(col, x, y - 3 + b, 1, 1); fr('#1b1b2a', x - 1, y + b, 3, 1);
  }
  function bar(x, y, w, r, col) { fr('#1b1b2a', x - 1, y - 1, w + 2, 4); fr('#3b3550', x, y, w, 2); fr(col, x, y, Math.round(w * clamp(r, 0, 1)), 2); }
  function drawScene() {
    ctx.setTransform(SC, 0, 0, SC, 0, 0);
    drawOutside();
    // 地板
    for (let y = 47; y < H; y += 16) for (let x = 0; x < W; x += 16) fr(((x + y - 47) / 16) % 2 ? '#b5a48f' : '#ad9b86', x, y, 16, 16);
    fr('#3a3147', 0, 47, 5, H); fr('#4b4060', 4, 47, 1, H);
    // 门垫 & 积水
    fr('#7a4a3a', 26, 49, 22, 6); fr('#8f5a48', 27, 50, 20, 4);
    if (G.puddle > 0.15) {
      const s = G.puddle, w = Math.round(10 + s * 22), a = G.puddle >= 0.5 ? 0.75 : 0.35;
      ctx.fillStyle = `rgba(90,150,220,${a})`; ctx.fillRect(38 - w / 2, 57, w, 5); ctx.fillRect(40 - w / 2 + 3, 55, w - 6, 9);
      ctx.fillStyle = `rgba(220,240,255,${a})`; ctx.fillRect(36 - w / 4, 58, 3, 1);
    }
    // 库存间
    fr('#2a2233', 5, 110, 18, 38); fr('#1b1622', 5, 112, 15, 34); fr('#8a5a3c', 7, 132, 9, 9); fr('#e9c9a0', 8, 133, 7, 3); fr('#8a5a3c', 9, 122, 9, 9); fr('#e9c9a0', 10, 123, 7, 3); fr('#4b4060', 5, 108, 20, 2);
    if (lv('decor') >= 3) for (const [px, py] of [[10, 62], [204, 56]]) { fr('#8a5a3c', px, py + 6, 6, 5); fr('#3f8f4f', px - 1, py, 8, 6); fr('#57b368', px + 1, py - 2, 4, 3); fr('#57b368', px - 2, py + 2, 2, 2); fr('#57b368', px + 6, py + 1, 2, 2); }
    for (const id in G.shelves) drawShelf(id);
    // 柜台
    fr('rgba(0,0,0,.25)', 224, 66, 3, 134);
    fr('#5a4868', 226, 64, 24, 136); fr('#d7c7b5', 227, 64, 22, 132); fr('#efe2d0', 227, 64, 22, 1);
    fr('#2c2f3d', 229, 96, 18, 15); fr('#3f445c', 230, 97, 16, 6); fr('#7be08a', 231, 98, 9, 4); fr('#c9584f', 242, 98, 3, 2); fr('#aab2c0', 230, 105, 16, 5);
    for (let i = 0; i < 4; i++) fr('#5b6170', 231 + i * 4, 106, 3, 1), fr('#5b6170', 231 + i * 4, 108, 3, 1);
    fr('#8a6447', 228, 122, 20, 46); fr('#f1e6cf', 229, 123, 18, 44);
    G.staging.forEach((id, i) => ctx.drawImage(ICONCV[id], 230 + (i % 2) * 9, 125 + Math.floor(i / 2) * 10));
    // 厨房
    fr('#5a4868', 290, 47, 30, 153); fr('#cdbcaa', 291, 47, 29, 150);
    for (const id in HOTS) {
      const h = HOTS[id], s = G.st[id], x = HOT_X, y = h.y;
      fr('rgba(0,0,0,.2)', x, y + 24, 24, 3);
      if (id === 'coffee') { fr('#8c3b3b', x, y, 24, 24); fr('#6e2c2c', x, y, 24, 5); fr('#2c2f3d', x + 3, y + 8, 18, 12); fr('#f4f1e8', x + 9, y + 13, 6, 6); fr('#8a5a3c', x + 10, y + 14, 4, 2); fr('#aab2c0', x + 11, y + 8, 2, 4); fr('#ffd98a', x + 18, y + 2, 2, 2); }
      else if (id === 'oden') { fr('#7d8696', x, y + 2, 24, 22); fr('#aab2c0', x, y + 2, 24, 3); fr('#c98b3a', x + 2, y + 6, 20, 15); fr('#5a4868', x + 11, y + 6, 1, 15); fr('#f4f1e8', x + 4, y + 9, 4, 4); fr('#8a5a3c', x + 5, y + 15, 3, 4); fr('#e9c9a0', x + 14, y + 8, 5, 3); fr('#d9534f', x + 15, y + 14, 4, 4); if (s) { const k = Math.floor(gt * 3) % 3; fr('rgba(255,255,255,.4)', x + 6 + k * 5, y - 2 - k, 2, 3); } }
      else if (id === 'fried') { fr('#7d8696', x, y, 24, 24); fr('#aab2c0', x, y, 24, 3); fr('#d9a53a', x + 3, y + 5, 18, 14); fr('#f2c94c', x + 4, y + 6, 16, 2); fr('#2c2f3d', x + 9, y + 20, 6, 3); if (s && s.busy) { fr('#e8913a', x + 7, y + 9, 9, 6); fr('#fff3c0', x + 5 + Math.floor(gt * 10) % 12, y + 8 + Math.floor(gt * 7) % 8, 1, 1); } }
      else { fr('#dfe3ea', x, y + 2, 24, 20); fr('#aab2c0', x, y + 20, 24, 2); fr(s && s.busy ? '#e8913a' : '#22283a', x + 2, y + 5, 14, 13); if (s && s.busy) fr('#ffd98a', x + 5, y + 9, 8, 5); fr('#5b6170', x + 18, y + 5, 4, 3); fr('#6abf69', x + 18, y + 10, 2, 2); fr('#5b6170', x + 18, y + 14, 4, 4); }
      if (!s) { ctx.fillStyle = 'rgba(40,36,56,.72)'; ctx.fillRect(x - 1, y - 1, 26, 27); fr('#8a8296', x + 8, y + 11, 8, 7); fr('#8a8296', x + 10, y + 7, 4, 4); fr('#3a3147', x + 11, y + 8, 2, 3); }
      else if (s.busy) bar(x + 2, y - 5, 20, s.t / s.dur, '#ffd98a');
      else if (s.ready) { const b = Math.round(Math.sin(gt * 6) * 1.5); fr('#1b1b2a', x + 6, y - 12 + b, 12, 12); fr('#f4f1e8', x + 7, y - 11 + b, 10, 10); ctx.drawImage(ICONCV[id], x + 8, y - 10 + b); }
    }
    // 人物（按 y 排序）
    const ents = G.custs.map(c => ({ e: c, y: c.y }));
    ents.push({ e: G.P, y: G.P.y, pl: 1 });
    if (G.stocker) ents.push({ e: G.stocker, y: G.stocker.y });
    if (G.cook) ents.push({ e: G.cook, y: G.cook.y });
    ents.sort((a, b) => a.y - b.y);
    for (const o of ents) {
      const e = o.e;
      drawPerson(ctx, e.x, e.y, e.look, e.walking, false, e.carry);
      if (o.pl && e.step && !e.path.length && e.wt0 > 0.3) bar(Math.round(e.x) - 6, Math.round(e.y) - 21, 12, 1 - e.wt / e.wt0, '#9be28f');
      if (e.maxP && (e.state === 'queue' || e.state === 'toQueue')) {
        const r = e.p / e.maxP; bar(Math.round(e.x) - 5, Math.round(e.y) - 20, 10, r, r > 0.5 ? '#6abf69' : r > 0.25 ? '#f2c94c' : '#e2574c');
        if (e.rush) { fr('#e2574c', Math.round(e.x) + 7, Math.round(e.y) - 22, 2, 4); fr('#e2574c', Math.round(e.x) + 7, Math.round(e.y) - 17, 2, 1); }
      }
      if (e.bubble) {
        const bx = Math.round(e.x) - 4, by = Math.round(e.y) - 27, k = e.bubble.k;
        fr('#1b1b2a', bx - 1, by - 1, 10, 9); fr('#f4f1e8', bx, by, 8, 7);
        if (k === 'happy') { fr('#e0a021', bx + 4, by + 1, 1, 4); fr('#e0a021', bx + 5, by + 1, 2, 1); fr('#e0a021', bx + 2, by + 4, 3, 2); }
        else if (k === 'angry') { fr('#d9534f', bx + 1, by + 1, 2, 1); fr('#d9534f', bx + 5, by + 1, 2, 1); fr('#d9534f', bx + 3, by + 2, 2, 2); fr('#d9534f', bx + 1, by + 4, 2, 2); fr('#d9534f', bx + 5, by + 4, 2, 2); }
        else if (k === 'wet') { fr('#4a90d9', bx + 3, by + 1, 2, 2); fr('#4a90d9', bx + 2, by + 3, 4, 3); }
        else { fr('#5b6170', bx + 1, by + 3, 1, 1); fr('#5b6170', bx + 3, by + 3, 1, 1); fr('#5b6170', bx + 5, by + 3, 1, 1); }
      }
    }
    // 提醒标记
    if (mode === 'play') {
      for (const id in G.shelves) { const sh = G.shelves[id], d = SHELVES[id]; if (sh.expired) alertMark(d.x + 38, d.y + 4, '#9a4fd0'); else if (sh.messy) alertMark(d.x + 38, d.y + 4, '#e8913a'); else if (sh.stock <= sh.cap * 0.3) alertMark(d.x + 38, d.y + 4, '#d9534f'); }
      if (G.puddle >= 0.5) alertMark(54, 62, '#4a90d9');
      if (!G.co && G.queue.some(c => c.state === 'queue')) alertMark(238, 96, '#2d9a4a');
    }
    // 夜色与暖光
    ctx.fillStyle = 'rgba(24,28,72,.20)'; ctx.fillRect(0, 47, W, H - 47);
    ctx.globalCompositeOperation = 'lighter';
    for (const [lx, ly, r] of [[90, 110, 90], [200, 100, 80], [280, 120, 80]]) {
      const rg = ctx.createRadialGradient(lx, ly, 4, lx, ly, r); rg.addColorStop(0, 'rgba(255,200,120,.16)'); rg.addColorStop(1, 'rgba(255,200,120,0)');
      ctx.fillStyle = rg; ctx.fillRect(lx - r, Math.max(47, ly - r), r * 2, r * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
    if (G.flash > 0) fr(`rgba(230,240,255,${G.flash * 0.15})`, 0, 47, W, H);
  }

  // ---------- 主循环 ----------
  let last = 0, hudSig = '';
  function hud() {
    const m = 22 * 60 + Math.min(1, G.t / G.cfg.len) * 480, mm = Math.floor(m / 10) * 10;
    const clock = mode === 'play' || mode === 'settle' ? (G.closing ? '06:00 打烊' : String(Math.floor(mm / 60) % 24).padStart(2, '0') + ':' + String(mm % 60).padStart(2, '0')) : '22:00';
    const sig = clock + '|' + G.stats.revenue + '|' + G.cfg.n;
    if (sig !== hudSig) { hudSig = sig; $('#hudClock').textContent = clock; $('#hudMoney').textContent = '今晚 ¥' + G.stats.revenue; $('#hudNight').textContent = '第 ' + G.cfg.n + ' 晚'; }
    $('#hudBar').firstElementChild.style.width = (Math.min(1, G.t / G.cfg.len) * 100).toFixed(1) + '%';
  }
  function frame(ts) {
    const dt = Math.min(0.05, (ts - last) / 1000 || 0); last = ts; gt += dt;
    const w = G.cfg.mod.weather, sl = w === 'storm' ? -0.7 : w === 'heavy' ? -0.3 : -0.15;
    for (const d of rain) { d.y += d.s * dt * (w === 'fog' ? 0.6 : 1); d.x += d.s * dt * sl; if (d.y > 44) { d.y = -6; d.x = Math.random() * 380; } }
    if (G.flash > 0) G.flash -= dt * 2.5; else if ((w === 'storm' || w === 'heavy') && Math.random() < dt * (w === 'storm' ? 0.12 : 0.03)) G.flash = 1;
    if (mode === 'play' && !G.paused) {
      update(dt);
      if ((panelT -= dt) <= 0 || !panelSig) { panelT = 0.2; if (mode === 'play') renderPanel(); }
      if (mode === 'play') updateBars();
    }
    drawScene(); hud();
    requestAnimationFrame(frame);
  }

  // ---------- 事件 ----------
  cv.addEventListener('pointerdown', e => { const r = cv.getBoundingClientRect(); tapStage((e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H); e.preventDefault(); });
  $('#panel').addEventListener('pointerdown', e => { const t = e.target.closest('[data-act]'); if (t && !t.disabled) { panelAct(t.dataset.act); e.preventDefault(); } });
  $('#sheet').addEventListener('click', e => { const t = e.target.closest('[data-act]'); if (t && !t.disabled) sheetAct(t.dataset.act); });
  $('#btnSound').addEventListener('click', () => { S.sound = !S.sound; save(); applySound(); sfx('ok'); });
  $('#btnPause').addEventListener('click', () => { if (mode === 'play' && !G.paused) showPause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play' && !G.paused) showPause(); });
  window.addEventListener('keydown', e => { if (e.key === 'Escape' || e.key === 'p') { if (mode === 'play') { if (G.paused) { G.paused = false; hideSheet(); } else showPause(); } } });

  S.sound = false; // 每次打开默认静音，需要手动开
  newNight(S.night); mode = 'title';
  applySound(); renderPanel(); showTitle();
  requestAnimationFrame(frame);

  // 调试/自动化测试用
  window.__game = { get G() { return G; }, get S() { return S; }, get mode() { return mode; }, update, serve, tapHot, tapShelf, mop, scan, tryPay, hotMissing, hotShort, sheetAct, panelAct, renderPanel, coTotal };
})();

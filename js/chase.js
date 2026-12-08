/* The Great Cheese Chase — a 2D pursuit interlude.
   You steer Tom. Jerry is played by a small steering-behaviour brain:
   predictive fleeing, wall/furniture avoidance, feints, cheese runs and
   mouse-hole escapes. Canvas 2D, original vector art, no external assets. */

const ROUND_TIME = 60;
const BEST_KEY = "tomChaseBest";

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;
const hyp = (x, y) => Math.hypot(x, y) || 0.0001;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

function angleLerp(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function formatScore(n) {
  return String(Math.max(0, Math.round(n))).padStart(6, "0");
}

export function initTomChase(sound, { onFinish, onCatch } = {}) {
  const canvas = document.getElementById("tomChase");
  const stage = document.getElementById("chaseStage");
  const cover = document.getElementById("chaseCover");
  const result = document.getElementById("chaseResult");
  const pauseOverlay = document.getElementById("chasePauseOverlay");
  const startBtn = document.getElementById("startChase");
  const againBtn = document.getElementById("playAgainChase");
  const closeBtn = document.getElementById("closeChase");
  const resumeBtn = document.getElementById("resumeChase");
  const pauseBtn = document.getElementById("chasePause");
  const pounceBtn = document.getElementById("chasePounce");
  const scoreEl = document.getElementById("chaseScore");
  const caughtEl = document.getElementById("chaseCaught");
  const timeEl = document.getElementById("chaseTime");
  const bestEl = document.getElementById("chaseBest");
  const rankEl = document.getElementById("chaseRank");
  const titleEl = document.getElementById("chaseTitle");
  const statsEl = document.getElementById("chaseStats");
  const hintEl = document.getElementById("chaseHint");
  if (!canvas || !stage || !scoreEl) return null;

  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const speed = () => clamp(Math.min(state.width / 1150, state.height / 680), 0.52, 1.12);
  const unit = () => clamp(Math.min(state.width / 980, state.height / 600), 0.52, 1.08);

  const state = {
    mode: "idle", // idle | countdown | playing | caught | paused | finished
    modeBeforePause: "playing",
    modeT: 0,
    time: 0,
    last: 0,
    raf: 0,
    inView: true,
    width: 0,
    height: 0,
    dpr: 1,
    shake: 0,
    elapsed: 0,
    roundTime: ROUND_TIME,
    score: 0,
    catches: 0,
    escapes: 0,
    nearMisses: 0,
    cheeseDenied: 0,
    chain: 0,
    chainT: 0,
    lastCatchAt: -20,
    best: Number(localStorage.getItem(BEST_KEY) || 0),
    particles: [],
    popups: [],
    keys: new Set(),
    pointer: { active: false, down: false, x: 0, y: 0, touch: false, lastTap: 0 },
    cheese: { active: false, x: 0, y: 0, t: 0, nextIn: 6 },
    attractTarget: { x: 0, y: 0 },
    attractT: 0,
    dustT: 0
  };

  const tom = {
    x: 200, y: 340, vx: 0, vy: 0, face: 0, faceSign: 1,
    phase: 0, blink: rand(1.5, 4), blinkT: 0,
    stamina: 1, staminaDelay: 0, pounceT: 0, pounceCd: 0, swipeT: 0,
    pounceDir: 0, nearAwarded: true, crouch: 0
  };

  const jerry = {
    x: 800, y: 300, vx: 0, vy: 0, face: Math.PI, faceSign: -1,
    phase: 0, state: "wander", stateT: 0, seed: rand(0, 100),
    orbitDir: 1, feintCd: 2, feintPending: 0, crouchT: 0,
    boostT: 0, invulnT: 0, holeCd: 0, hidden: false, holeRef: null,
    wanderA: rand(0, Math.PI * 2), tauntT: 0
  };

  /* ---------------- stage furniture / holes ---------------- */
  function wallH() { return clamp(state.height * 0.095, 34, 76); }
  function bounds(r) {
    return {
      x0: r + 10 * unit(), x1: state.width - r - 10 * unit(),
      y0: wallH() + r + 4 * unit(), y1: state.height - r - 8 * unit()
    };
  }

  function holes() {
    const w = state.width, h = state.height, top = wallH();
    return [
      { id: 0, x: w * 0.055, y: top + (h - top) * 0.20, r: 30 },
      { id: 1, x: w * 0.945, y: top + (h - top) * 0.34, r: 30 },
      { id: 2, x: w * 0.52, y: h * 0.925, r: 30 }
    ];
  }

  function furniture() {
    const w = state.width, h = state.height, top = wallH(), u = unit();
    const fy = (f) => top + (h - top) * f;
    return [
      { type: "table", x: w * 0.30, y: fy(0.38), rx: w * 0.165, ry: h * 0.125, baseY: fy(0.38) + h * 0.125 },
      { type: "fridge", x: w * 0.855, y: top + 6 * u, w: w * 0.125, h: h * 0.34, baseY: top + 6 * u + h * 0.34 },
      { type: "plant", x: w * 0.105, y: h * 0.82, r: 46 * u + 14, baseY: h * 0.82 + 40 * u },
      { type: "crates", x: w * 0.70, y: h * 0.74, w: w * 0.17, h: h * 0.16, baseY: h * 0.74 + h * 0.16 },
      { type: "stool", x: w * 0.575, y: fy(0.30), r: 27 * u + 8, baseY: fy(0.30) + 26 * u }
    ];
  }

  function colliders() {
    const list = [];
    for (const o of furniture()) {
      if (o.type === "table") {
        for (let i = -1; i <= 1; i++) {
          list.push({ kind: "circle", x: o.x + i * o.rx * 0.52, y: o.y, r: Math.min(o.rx * 0.52, o.ry * 1.05) });
        }
      } else if (o.type === "fridge" || o.type === "crates") {
        list.push({ kind: "rect", x: o.x, y: o.y, w: o.w, h: o.h });
      } else {
        list.push({ kind: "circle", x: o.x, y: o.y, r: o.r });
      }
    }
    return list;
  }

  function collide(e, r) {
    const b = bounds(r);
    e.x = clamp(e.x, b.x0, b.x1);
    e.y = clamp(e.y, b.y0, b.y1);
    for (const c of colliders()) {
      if (c.kind === "circle") {
        const dx = e.x - c.x, dy = e.y - c.y;
        const d = hyp(dx, dy), min = c.r + r * 0.72;
        if (d < min && d > 0.001) {
          e.x = c.x + (dx / d) * min;
          e.y = c.y + (dy / d) * min;
        }
      } else {
        const nx = clamp(e.x, c.x, c.x + c.w);
        const ny = clamp(e.y, c.y, c.y + c.h);
        const dx = e.x - nx, dy = e.y - ny;
        const d = hyp(dx, dy), min = r * 0.72;
        if (d < min) {
          if (d > 0.001) {
            e.x = nx + (dx / d) * min;
            e.y = ny + (dy / d) * min;
          } else {
            e.y = c.y + c.h + min;
          }
        }
      }
    }
    e.x = clamp(e.x, b.x0, b.x1);
    e.y = clamp(e.y, b.y0, b.y1);
  }

  function pointBlocked(x, y, pad) {
    for (const c of colliders()) {
      if (c.kind === "circle") {
        if (hyp(x - c.x, y - c.y) < c.r + pad) return true;
      } else if (x > c.x - pad && x < c.x + c.w + pad && y > c.y - pad && y < c.y + c.h + pad) {
        return true;
      }
    }
    return false;
  }

  /* ---------------- HUD / flow ---------------- */
  function updateHUD() {
    scoreEl.textContent = formatScore(state.score);
    if (caughtEl) caughtEl.textContent = String(state.catches).padStart(2, "0");
    if (timeEl) {
      const t = Math.max(0, Math.ceil(state.roundTime));
      timeEl.textContent = String(t).padStart(2, "0");
      timeEl.classList.toggle("is-low", state.roundTime <= 10 && state.mode === "playing");
    }
    if (bestEl) bestEl.textContent = formatScore(Math.max(state.best, state.score));
  }

  function setControlsVisible(on) {
    pauseBtn?.classList.toggle("is-visible", on);
    pounceBtn?.classList.toggle("is-visible", on);
  }

  function resetActors() {
    const w = state.width, h = state.height, top = wallH();
    tom.x = w * 0.20; tom.y = top + (h - top) * 0.62;
    tom.vx = tom.vy = 0; tom.face = 0; tom.faceSign = 1;
    tom.stamina = 1; tom.pounceT = 0; tom.pounceCd = 0; tom.swipeT = 0; tom.crouch = 0;
    jerry.x = w * 0.80; jerry.y = top + (h - top) * 0.42;
    jerry.vx = jerry.vy = 0; jerry.state = "wander"; jerry.stateT = 0;
    jerry.hidden = false; jerry.invulnT = 0; jerry.holeCd = 0; jerry.boostT = 0; jerry.feintCd = 2.5;
    state.particles.length = 0;
    state.popups.length = 0;
    state.cheese.active = false;
    state.cheese.nextIn = rand(5, 8);
    state.pointer.active = false;
    state.keys.clear();
  }

  function resetRound() {
    state.score = 0; state.catches = 0; state.escapes = 0;
    state.nearMisses = 0; state.cheeseDenied = 0;
    state.chain = 0; state.chainT = 0; state.lastCatchAt = -20;
    state.elapsed = 0; state.roundTime = ROUND_TIME;
    resetActors();
    updateHUD();
  }

  function start() {
    if (!state.width) resize();
    resetRound();
    state.mode = "countdown";
    state.modeT = reducedMotion ? 0.9 : 1.8;
    cover.classList.add("is-hidden");
    pauseOverlay?.classList.add("is-hidden");
    result.classList.remove("is-visible");
    result.hidden = true;
    setControlsVisible(true);
    if (hintEl) hintEl.textContent = "Steer Tom. Corner Jerry. End the cheese economy.";
    sound?.tick?.(660, 0.05, 0.05);
    state.last = performance.now();
    ensureLoop();
  }

  function finish() {
    state.mode = "finished";
    setControlsVisible(false);
    cancelAnimationFrame(state.raf);
    state.raf = 0;

    let rank = "D", title = "Jerry sends a postcard.";
    if (state.catches >= 3 || state.score >= 3600) { rank = "S"; title = "A flawless ambush."; }
    else if (state.catches >= 2 || state.score >= 2400) { rank = "A"; title = "The kitchen holds its breath."; }
    else if (state.catches >= 1 || state.score >= 1200) { rank = "B"; title = "Dinner delayed, not denied."; }
    else if (state.score >= 500) { rank = "C"; title = "Exhausting. Almost."; }

    if (state.score > state.best) {
      state.best = Math.round(state.score);
      try { localStorage.setItem(BEST_KEY, String(state.best)); } catch {}
    }
    updateHUD();
    if (rankEl) rankEl.textContent = rank;
    if (titleEl) titleEl.textContent = title;
    if (statsEl) {
      statsEl.textContent =
        `${state.catches} catch${state.catches === 1 ? "" : "es"} · ${state.nearMisses} near miss${state.nearMisses === 1 ? "" : "es"} · ` +
        `${state.escapes} hole escape${state.escapes === 1 ? "" : "s"} · ${formatScore(state.score)} pts`;
    }
    if (hintEl) hintEl.textContent = "Encore available. Jerry has changed the locks twice.";
    result.hidden = false;
    requestAnimationFrame(() => result.classList.add("is-visible"));
    if (rank === "S" || rank === "A") sound?.win?.(); else sound?.lose?.();
    onFinish?.({ rank, score: state.score, catches: state.catches });
    draw();
  }

  function pauseGame() {
    if (!["playing", "countdown", "caught"].includes(state.mode)) return;
    state.modeBeforePause = state.mode;
    state.mode = "paused";
    cancelAnimationFrame(state.raf);
    state.raf = 0;
    pauseOverlay?.classList.remove("is-hidden");
    setControlsVisible(false);
  }

  function resumeGame() {
    if (state.mode !== "paused") return;
    state.mode = state.modeBeforePause || "playing";
    pauseOverlay?.classList.add("is-hidden");
    setControlsVisible(true);
    state.last = performance.now();
    ensureLoop();
  }

  function ensureLoop() {
    if (state.raf || !state.inView || state.mode === "finished" || state.mode === "paused") return;
    state.last = performance.now();
    state.raf = requestAnimationFrame(frame);
  }

  /* ---------------- particles & popups ---------------- */
  function burst(x, y, opt = {}) {
    const count = reducedMotion ? Math.ceil((opt.count || 10) / 3) : (opt.count || 10);
    for (let i = 0; i < count; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(20, opt.speed || 160) * speed();
      state.particles.push({
        x, y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (opt.lift || 30) * speed(),
        age: 0, life: rand(0.35, opt.life || 0.8),
        size: rand(1.5, opt.size || 4) * unit(),
        color: opt.color || "#f2e8d7",
        gravity: opt.gravity ?? 220,
        ring: !!opt.ring
      });
    }
    if (state.particles.length > 240) state.particles.splice(0, state.particles.length - 240);
  }

  function popup(x, y, text, color = "#e4573d", sub = "") {
    state.popups.push({ x, y, text, sub, color, age: 0, life: sub ? 1.7 : 1.25 });
    if (state.popups.length > 6) state.popups.shift();
  }

  function updateParticles(dt) {
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.age += dt;
      p.vy += p.gravity * dt * speed();
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.12, dt);
      if (p.age >= p.life) state.particles.splice(i, 1);
    }
    for (let i = state.popups.length - 1; i >= 0; i--) {
      const p = state.popups[i];
      p.age += dt;
      p.y -= 34 * dt * unit();
      if (p.age >= p.life) state.popups.splice(i, 1);
    }
    state.shake = Math.max(0, state.shake - dt * 1.6);
  }

  /* ---------------- Tom ---------------- */
  function tryPounce() {
    if (state.mode !== "playing" || tom.pounceCd > 0 || tom.stamina < 0.22) return;
    const u = unit(), s = speed();
    const px = jerry.x + jerry.vx * 0.16, py = jerry.y + jerry.vy * 0.16;
    const d = hyp(px - tom.x, py - tom.y);
    const ang = d < 560 * u ? Math.atan2(py - tom.y, px - tom.x) : tom.face;
    tom.pounceDir = ang;
    tom.face = ang;
    tom.vx = Math.cos(ang) * 940 * s;
    tom.vy = Math.sin(ang) * 940 * s;
    tom.pounceT = 0.30;
    tom.swipeT = 0.36;
    tom.pounceCd = 1.05;
    tom.nearAwarded = false;
    tom.stamina = Math.max(0, tom.stamina - 0.38);
    tom.staminaDelay = 0.5;
    if (!reducedMotion) state.shake = Math.max(state.shake, 0.16);
    burst(tom.x, tom.y + 24 * u, { count: 9, color: "#d8cbb5", size: 3.4, speed: 120, gravity: 60 });
    sound?.whoosh?.() || sound?.tick?.(300, 0.08, 0.03);
    // Jerry gets a fair, readable reaction beat before his feint fires.
    if (jerry.feintCd <= 0 && !jerry.hidden && hyp(jerry.x - tom.x, jerry.y - tom.y) < 300 * u) {
      jerry.feintPending = 0.10;
      jerry.crouchT = 0.16;
    }
  }

  function updateTom(dt) {
    const u = unit(), s = speed();
    const baseSpeed = 360 * s * (0.84 + 0.20 * tom.stamina);

    let dx = 0, dy = 0;
    const kv = { x: 0, y: 0 };
    if (state.keys.has("a") || state.keys.has("arrowleft")) kv.x -= 1;
    if (state.keys.has("d") || state.keys.has("arrowright")) kv.x += 1;
    if (state.keys.has("w") || state.keys.has("arrowup")) kv.y -= 1;
    if (state.keys.has("s") || state.keys.has("arrowdown")) kv.y += 1;
    const kLen = Math.hypot(kv.x, kv.y);

    let desiredX = 0, desiredY = 0;
    if (kLen > 0) {
      desiredX = (kv.x / kLen) * baseSpeed;
      desiredY = (kv.y / kLen) * baseSpeed;
    } else if (state.pointer.active) {
      dx = state.pointer.x - tom.x;
      dy = state.pointer.y - tom.y;
      const d = hyp(dx, dy);
      const arrive = clamp(d / (170 * u), 0, 1);
      desiredX = (dx / d) * baseSpeed * arrive;
      desiredY = (dy / d) * baseSpeed * arrive;
      if (d < 6 * u) { desiredX = 0; desiredY = 0; }
    }

    const pouncing = tom.pounceT > 0;
    if (pouncing) {
      tom.pounceT -= dt;
      const drag = Math.pow(0.06, dt);
      tom.vx *= drag; tom.vy *= drag;
      tom.vx += desiredX * 0.10 * dt * 4;
      tom.vy += desiredY * 0.10 * dt * 4;
    } else {
      const accel = 2500 * s;
      tom.vx += clamp(desiredX - tom.vx, -accel * dt, accel * dt);
      tom.vy += clamp(desiredY - tom.vy, -accel * dt, accel * dt);
    }

    tom.x += tom.vx * dt;
    tom.y += tom.vy * dt;
    collide(tom, 34 * u);

    const spd = hyp(tom.vx, tom.vy);
    tom.phase += spd * dt * 0.052;
    if (spd > 24) {
      const target = Math.atan2(tom.vy, tom.vx);
      tom.face = angleLerp(tom.face, target, 1 - Math.pow(0.0001, dt));
      if (Math.abs(tom.vx) > 12) tom.faceSign = tom.vx >= 0 ? 1 : -1;
    }

    tom.pounceCd = Math.max(0, tom.pounceCd - dt);
    tom.swipeT = Math.max(0, tom.swipeT - dt);
    tom.staminaDelay = Math.max(0, tom.staminaDelay - dt);
    if (tom.staminaDelay === 0) tom.stamina = Math.min(1, tom.stamina + dt * 0.34);

    tom.blink -= dt;
    if (tom.blink <= 0) { tom.blinkT = 0.12; tom.blink = rand(2.2, 5); }
    tom.blinkT = Math.max(0, tom.blinkT - dt);
    tom.crouch = lerp(tom.crouch, state.mode === "countdown" ? 1 : 0, 1 - Math.pow(0.001, dt));

    // Near-miss credit when a pounce whiffs close — rewards commitment, not luck.
    if (pouncing && !tom.nearAwarded && state.mode === "playing" && !jerry.hidden) {
      const pawX = tom.x + Math.cos(tom.face) * 56 * u;
      const pawY = tom.y + Math.sin(tom.face) * 40 * u;
      const pd = hyp(jerry.x - pawX, jerry.y - pawY);
      if (pd < 104 * u) {
        tom.nearAwarded = true;
        state.nearMisses++;
        const pts = 40 + state.chain * 10;
        state.score += pts;
        popup(jerry.x, jerry.y - 46 * u, "Close!", "#a15c48", `+${pts}`);
        sound?.tick?.(880, 0.05, 0.04);
        updateHUD();
      }
    }

    // foot dust
    state.dustT -= dt;
    if (spd > 200 * s && state.dustT <= 0) {
      state.dustT = reducedMotion ? 0.22 : 0.09;
      burst(tom.x - tom.vx * 0.06, tom.y + 26 * u, { count: 2, color: "#cbbfa8", size: 2.6, speed: 40, gravity: 30, lift: 6, life: 0.45 });
    }
  }

  /* ---------------- Jerry brain ---------------- */
  function steerJerry(dt, targetX, targetY, speedMul, urgency = 1) {
    const s = speed();
    let dx = targetX - jerry.x, dy = targetY - jerry.y;
    const d = hyp(dx, dy);
    dx /= d; dy /= d;
    const base = (296 + Math.min(54, state.catches * 8 + state.elapsed * 0.10)) * s * speedMul;
    const dvx = dx * base, dvy = dy * base;
    const accel = 2100 * s * urgency;
    jerry.vx += clamp(dvx - jerry.vx, -accel * dt, accel * dt);
    jerry.vy += clamp(dvy - jerry.vy, -accel * dt, accel * dt);
  }

  function nearestHole(fromX, fromY) {
    let best = null, bd = Infinity;
    for (const hld of holes()) {
      const d = hyp(hld.x - fromX, hld.y - fromY);
      if (d < bd) { bd = d; best = hld; }
    }
    return { hole: best, dist: bd };
  }

  function farthestHole(fromX, fromY, avoidId = -1) {
    let best = null, bd = -1;
    for (const hld of holes()) {
      if (hld.id === avoidId) continue;
      const d = hyp(hld.x - fromX, hld.y - fromY);
      if (d > bd) { bd = d; best = hld; }
    }
    return best || holes()[0];
  }

  function escapeIntoHole(hld) {
    jerry.hidden = true;
    jerry.state = "hidden";
    jerry.stateT = 1.15;
    jerry.holeRef = hld.id;
    jerry.x = hld.x; jerry.y = hld.y;
    jerry.vx = jerry.vy = 0;
    jerry.holeCd = 3.2;
    state.escapes++;
    state.chain = 0;
    state.chainT = 0;
    popup(hld.x, hld.y - 44 * unit(), "Slipped away!", "#e4573d");
    burst(hld.x, hld.y, { count: 10, color: "#b9a888", size: 3, speed: 90, gravity: 120 });
    sound?.squeak?.() || sound?.tick?.(1200, 0.07, 0.05);
    if (hintEl && state.mode === "playing") hintEl.textContent = "Jerry used a hole. Cut off the other exits next time.";
  }

  function emergeFromHole(hld) {
    jerry.hidden = false;
    jerry.state = "emerging";
    jerry.stateT = 0.55;
    jerry.invulnT = 0.55;
    jerry.x = hld.x + rand(-8, 8) * unit();
    jerry.y = hld.y;
    jerry.vx = 0; jerry.vy = 0;
    burst(hld.x, hld.y, { count: 7, color: "#d8cbb5", size: 2.6, speed: 70, gravity: 80 });
  }

  function updateJerry(dt) {
    const u = unit(), s = speed();
    jerry.feintCd = Math.max(0, jerry.feintCd - dt);
    jerry.holeCd = Math.max(0, jerry.holeCd - dt);
    jerry.boostT = Math.max(0, jerry.boostT - dt);
    jerry.invulnT = Math.max(0, jerry.invulnT - dt);
    jerry.crouchT = Math.max(0, jerry.crouchT - dt);
    jerry.tauntT = Math.max(0, jerry.tauntT - dt);
    jerry.stateT = Math.max(0, jerry.stateT - dt);

    if (jerry.state === "hidden") {
      if (jerry.stateT <= 0) {
        const exit = farthestHole(tom.x, tom.y, jerry.holeRef);
        emergeFromHole(exit);
      }
      return;
    }

    // Delayed sidestep feint — telegraphed by the crouch, never a teleport.
    if (jerry.feintPending > 0) {
      jerry.feintPending -= dt;
      if (jerry.feintPending <= 0 && !jerry.hidden) {
        const a = Math.atan2(jerry.y - tom.y, jerry.x - tom.x);
        const side = jerry.orbitDir * (Math.PI / 2);
        const dir = a + side + rand(-0.25, 0.25);
        jerry.vx += Math.cos(dir) * 620 * s;
        jerry.vy += Math.sin(dir) * 620 * s;
        jerry.feintCd = rand(2.4, 3.4);
        jerry.orbitDir *= -1;
        burst(jerry.x, jerry.y + 14 * u, { count: 6, color: "#e8d9b8", size: 2.8, speed: 110, gravity: 40 });
      }
    }

    if (jerry.state === "emerging") {
      jerry.vx *= Math.pow(0.02, dt);
      jerry.vy *= Math.pow(0.02, dt);
      if (jerry.stateT <= 0) jerry.state = "flee";
    } else {
      const predX = tom.x + tom.vx * 0.32;
      const predY = tom.y + tom.vy * 0.32;
      const threat = hyp(jerry.x - predX, jerry.y - predY);
      const b = bounds(20 * u);
      const nearHole = nearestHole(jerry.x, jerry.y);
      const tomFarFromCheese = !state.cheese.active || hyp(state.cheese.x - tom.x, state.cheese.y - tom.y) > 250 * u;
      const tomTired = tom.stamina < 0.4 || tom.pounceCd > 0.15;

      let tx, ty, mul = 1, mode = "flee";

      if (threat < 205 * u && jerry.holeCd <= 0 && nearHole.dist < threat * 1.25 + 60 * u) {
        tx = nearHole.hole.x; ty = nearHole.hole.y;
        mul = 1.12; mode = "hole";
      } else if (state.cheese.active && (tomFarFromCheese || tomTired) && threat > 150 * u) {
        tx = state.cheese.x; ty = state.cheese.y;
        mul = 0.96; mode = "cheese";
      } else {
        // Flee the predicted intercept, biased along the wall so Jerry runs the room.
        let fx = jerry.x - predX, fy = jerry.y - predY;
        const fl = hyp(fx, fy);
        fx /= fl; fy /= fl;
        const tangent = { x: -fy * jerry.orbitDir, y: fx * jerry.orbitDir };
        const toCenterX = (state.width * 0.5 - jerry.x) / state.width;
        const toCenterY = (state.height * 0.55 - jerry.y) / state.height;
        let wx = fx * 1.35 + tangent.x * 0.55 + toCenterX * 0.45;
        let wy = fy * 1.35 + tangent.y * 0.55 + toCenterY * 0.45;

        // Wall urgency
        const margin = 130 * u;
        if (jerry.x < b.x0 + margin) wx += (1 - (jerry.x - b.x0) / margin) * 1.5;
        if (jerry.x > b.x1 - margin) wx -= (1 - (b.x1 - jerry.x) / margin) * 1.5;
        if (jerry.y < b.y0 + margin) wy += (1 - (jerry.y - b.y0) / margin) * 1.5;
        if (jerry.y > b.y1 - margin) wy -= (1 - (b.y1 - jerry.y) / margin) * 1.5;

        // Furniture avoidance
        for (const c of colliders()) {
          const cx = c.kind === "circle" ? c.x : c.x + c.w / 2;
          const cy = c.kind === "circle" ? c.y : c.y + c.h / 2;
          const cr = c.kind === "circle" ? c.r : Math.max(c.w, c.h) * 0.55;
          const ddx = jerry.x - cx, ddy = jerry.y - cy;
          const dd = hyp(ddx, ddy);
          const zone = cr + 95 * u;
          if (dd < zone && dd > 0.01) {
            const wgt = (1 - dd / zone) * 1.6;
            wx += (ddx / dd) * wgt + (-ddy / dd) * jerry.orbitDir * wgt * 0.7;
            wy += (ddy / dd) * wgt + (ddx / dd) * jerry.orbitDir * wgt * 0.7;
          }
        }

        // Idle wander so Jerry feels alive when Tom backs off.
        jerry.wanderA += dt * (0.7 + Math.sin(state.time * 0.9 + jerry.seed) * 0.5);
        const wanderW = threat > 420 * u ? 0.85 : 0.25;
        wx += Math.cos(jerry.wanderA) * wanderW;
        wy += Math.sin(jerry.wanderA) * wanderW;

        const wl = hyp(wx, wy);
        tx = jerry.x + (wx / wl) * 240 * u;
        ty = jerry.y + (wy / wl) * 240 * u;
        mul = jerry.boostT > 0 ? 1.32 : (tomTired ? 1.08 : 1.0);
        mode = "flee";
      }

      jerry.state = mode;
      steerJerry(dt, tx, ty, mul, mode === "hole" ? 1.35 : 1.05);

      // Occasionally flip orbit direction so Jerry stops being predictable.
      if (Math.random() < dt * 0.08) jerry.orbitDir *= -1;

      // Dive into the hole on arrival while threatened.
      if (mode === "hole" && nearHole.dist < 34 * u && threat < 230 * u && jerry.holeCd <= 0) {
        escapeIntoHole(nearHole.hole);
        return;
      }
    }

    jerry.x += jerry.vx * dt;
    jerry.y += jerry.vy * dt;
    collide(jerry, 20 * u);

    const spd = hyp(jerry.vx, jerry.vy);
    jerry.phase += spd * dt * 0.09;
    if (spd > 18) {
      const target = Math.atan2(jerry.vy, jerry.vx);
      jerry.face = angleLerp(jerry.face, target, 1 - Math.pow(0.0005, dt));
      if (Math.abs(jerry.vx) > 8) jerry.faceSign = jerry.vx >= 0 ? 1 : -1;
    }
  }

  /* ---------------- cheese ---------------- */
  function spawnCheese() {
    const u = unit();
    for (let tries = 0; tries < 24; tries++) {
      const x = rand(state.width * 0.16, state.width * 0.84);
      const y = rand(wallH() + 90 * u, state.height * 0.86);
      if (pointBlocked(x, y, 60 * u)) continue;
      if (hyp(x - tom.x, y - tom.y) < 230 * u) continue;
      state.cheese.x = x;
      state.cheese.y = y;
      state.cheese.active = true;
      state.cheese.t = 9;
      burst(x, y, { count: 8, color: "#e4573d", size: 2.6, speed: 60, gravity: 10, life: 0.6 });
      return;
    }
  }

  function updateCheese(dt) {
    const c = state.cheese;
    if (!c.active) {
      c.nextIn -= dt;
      if (c.nextIn <= 0 && state.mode === "playing") spawnCheese();
      return;
    }
    c.t -= dt;
    if (c.t <= 0) {
      c.active = false;
      c.nextIn = rand(6, 10);
      return;
    }
    const u = unit();
    if (state.mode !== "playing" || jerry.hidden) return;

    const dTom = hyp(c.x - tom.x, c.y - tom.y);
    const dJer = hyp(c.x - jerry.x, c.y - jerry.y);

    if (dTom < 54 * u) {
      c.active = false;
      c.nextIn = rand(7, 11);
      state.cheeseDenied++;
      state.score += 150;
      popup(c.x, c.y - 40 * u, "Bait denied!", "#e4573d", "+150");
      burst(c.x, c.y, { count: 14, color: "#e4573d", size: 3.2, speed: 150, gravity: 200 });
      sound?.pop?.() || sound?.tick?.(990, 0.06, 0.06);
      if (hintEl) hintEl.textContent = "Cheese intercepted. Jerry is furious and slower for a second.";
      updateHUD();
    } else if (dJer < 38 * u && jerry.invulnT <= 0) {
      c.active = false;
      c.nextIn = rand(8, 12);
      jerry.boostT = 2.3;
      jerry.tauntT = 1.1;
      popup(c.x, c.y - 40 * u, "Jerry got the cheese!", "#e4573d", "He is faster");
      burst(c.x, c.y, { count: 12, color: "#e4573d", size: 3, speed: 140, gravity: 200 });
      sound?.squeak?.() || sound?.tick?.(1320, 0.07, 0.06);
      updateHUD();
    }
  }

  /* ---------------- catch ---------------- */
  function catchJerry() {
    const u = unit();
    state.mode = "caught";
    state.modeT = 1.15;
    state.catches++;
    state.chain = state.chainT > 0 ? state.chain + 1 : 1;
    state.chainT = 10;
    const since = state.elapsed - state.lastCatchAt;
    const speedBonus = clamp(500 - Math.max(0, since) * 30, 0, 500);
    const points = 650 + Math.round(speedBonus) + (state.chain - 1) * 125;
    state.score += points;
    state.lastCatchAt = state.elapsed;

    jerry.state = "caught";
    jerry.hidden = false;
    jerry.x = tom.x + Math.cos(tom.face) * 62 * u;
    jerry.y = tom.y + Math.sin(tom.face) * 34 * u + 10 * u;
    jerry.vx = jerry.vy = 0;
    collide(jerry, 20 * u);

    popup(jerry.x, jerry.y - 54 * u, "Got him!", "#e4573d", `+${points}${state.chain > 1 ? ` · chain ×${state.chain}` : ""}`);
    burst(jerry.x, jerry.y, { count: reducedMotion ? 6 : 22, color: "#e4573d", size: 3.6, speed: 210, gravity: 260, life: 0.9 });
    burst(jerry.x, jerry.y, { count: 8, color: "#a15c48", size: 3, speed: 140, gravity: 120, life: 0.8 });
    if (!reducedMotion) state.shake = Math.max(state.shake, 0.22);
    sound?.thud?.() || sound?.tick?.(180, 0.1, 0.08);
    sound?.meow?.();
    sound?.squeak?.();
    onCatch?.({ catches: state.catches, score: state.score });
    updateHUD();
  }

  function checkCatch() {
    if (state.mode !== "playing" || jerry.hidden || jerry.invulnT > 0 || jerry.state === "emerging") return;
    const u = unit();
    const bodyD = hyp(jerry.x - tom.x, jerry.y - tom.y);
    const pawX = tom.x + Math.cos(tom.face) * 58 * u;
    const pawY = tom.y + Math.sin(tom.face) * 42 * u;
    const pawD = hyp(jerry.x - pawX, jerry.y - pawY);
    if (bodyD < 50 * u || (tom.swipeT > 0 && pawD < 50 * u)) catchJerry();
  }

  function respawnAfterCatch() {
    state.mode = "playing";
    const exit = farthestHole(tom.x, tom.y);
    emergeFromHole(exit);
    if (hintEl) hintEl.textContent = "Jerry is back — and ruder than before. Watch the holes.";
  }

  /* ---------------- main update ---------------- */
  function update(dt) {
    const u = unit();
    updateParticles(dt);

    if (state.mode === "idle") {
      // Attract mode behind the cover: Tom stalks, Jerry refuses to cooperate.
      state.attractT -= dt;
      if (state.attractT <= 0) {
        state.attractT = rand(2.2, 4.2);
        const top = wallH();
        state.attractTarget.x = rand(state.width * 0.45, state.width * 0.85);
        state.attractTarget.y = rand(top + 70, state.height * 0.85);
      }
      // Jerry wanders his corner
      const u = unit();
      const wx = state.attractTarget.x + Math.cos(state.time * 0.7) * 40 * u;
      const wy = state.attractTarget.y + Math.sin(state.time * 0.9) * 30 * u;
      // simple seek using Jerry steering with a low speed (reuse via direct velocity)
      const dx = wx - jerry.x, dy = wy - jerry.y, d = hyp(dx, dy);
      const want = clamp(d * 2.2, 0, 150 * speed());
      jerry.vx += clamp((dx / d) * want - jerry.vx, -500 * dt, 500 * dt);
      jerry.vy += clamp((dy / d) * want - jerry.vy, -500 * dt, 500 * dt);
      jerry.x += jerry.vx * dt; jerry.y += jerry.vy * dt;
      collide(jerry, 20 * u);
      jerry.phase += hyp(jerry.vx, jerry.vy) * dt * 0.09;
      if (Math.abs(jerry.vx) > 8) jerry.faceSign = jerry.vx >= 0 ? 1 : -1;

      // Tom creeps to a respectful stalk distance
      const tdx = jerry.x - tom.x, tdy = jerry.y - tom.y;
      const td = hyp(tdx, tdy);
      const stalkDist = 230 * u;
      let txv = 0, tyv = 0;
      if (td > stalkDist) {
        txv = (tdx / td) * 120 * speed();
        tyv = (tdy / td) * 120 * speed();
      }
      tom.vx += clamp(txv - tom.vx, -400 * dt, 400 * dt);
      tom.vy += clamp(tyv - tom.vy, -400 * dt, 400 * dt);
      tom.x += tom.vx * dt; tom.y += tom.vy * dt;
      collide(tom, 34 * u);
      tom.phase += hyp(tom.vx, tom.vy) * dt * 0.052;
      if (hyp(tom.vx, tom.vy) > 14) {
        tom.face = angleLerp(tom.face, Math.atan2(tom.vy, tom.vx), 1 - Math.pow(0.001, dt));
        if (Math.abs(tom.vx) > 10) tom.faceSign = tom.vx >= 0 ? 1 : -1;
      } else {
        tom.face = angleLerp(tom.face, Math.atan2(tdy, tdx), 1 - Math.pow(0.01, dt));
      }
      tom.blink -= dt;
      if (tom.blink <= 0) { tom.blinkT = 0.12; tom.blink = rand(2.2, 5); }
      tom.blinkT = Math.max(0, tom.blinkT - dt);
      return;
    }

    if (state.mode === "countdown") {
      updateTomPressure(dt, true);
      state.modeT -= dt;
      if (state.modeT <= 0) {
        state.mode = "playing";
        popup(state.width / 2, state.height * 0.42, "Go!", "#e4573d");
        sound?.tick?.(880, 0.08, 0.07);
        if (hintEl) hintEl.textContent = "Drag, move the mouse, or use WASD. Space to pounce.";
      }
      return;
    }

    if (state.mode === "caught") {
      state.modeT -= dt;
      tom.vx *= Math.pow(0.001, dt);
      tom.vy *= Math.pow(0.001, dt);
      tom.x += tom.vx * dt; tom.y += tom.vy * dt;
      collide(tom, 34 * u);
      tom.swipeT = Math.max(0, tom.swipeT - dt);
      tom.phase += dt * 2;
      if (Math.random() < dt * 14 && !reducedMotion) {
        const a = rand(0, Math.PI * 2);
        burst(jerry.x + Math.cos(a) * 26 * unit(), jerry.y - 26 * unit() + Math.sin(a) * 10 * unit(),
          { count: 1, color: "#f6e2b4", size: 2.8, speed: 24, gravity: -30, life: 0.5 });
      }
      if (state.modeT <= 0) respawnAfterCatch();
      return;
    }

    if (state.mode !== "playing") return;

    state.elapsed += dt;
    state.roundTime -= dt;
    if (state.chainT > 0) {
      state.chainT -= dt;
      if (state.chainT <= 0) state.chain = 0;
    }
    updateTom(dt);
    updateJerry(dt);
    updateCheese(dt);
    checkCatch();
    updateHUD();
    if (state.roundTime <= 0 && state.mode === "playing") finish();
  }

  function updateTomPressure(dt, crouchOnly) {
    // During the countdown Tom only breathes and blinks; no movement input yet.
    tom.crouch = lerp(tom.crouch, crouchOnly ? 1 : 0, 1 - Math.pow(0.0001, dt));
    tom.blink -= dt;
    if (tom.blink <= 0) { tom.blinkT = 0.12; tom.blink = rand(2.2, 5); }
    tom.blinkT = Math.max(0, tom.blinkT - dt);
    tom.face = angleLerp(tom.face, Math.atan2(jerry.y - tom.y, jerry.x - tom.x), 1 - Math.pow(0.005, dt));
    tom.faceSign = jerry.x >= tom.x ? 1 : -1;
  }

  /* ---------------- drawing ---------------- */
  function ellipse(x, y, rx, ry, rot = 0) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  }

  function drawRoom() {
    const w = state.width, h = state.height, u = unit(), top = wallH();
    // wall
    const wg = ctx.createLinearGradient(0, 0, 0, top);
    wg.addColorStop(0, "#e6d9be");
    wg.addColorStop(1, "#d9cba6");
    ctx.fillStyle = wg;
    ctx.fillRect(0, 0, w, top);
    ctx.fillStyle = "rgba(22,20,15,.06)";
    for (let x = w * 0.06; x < w; x += w * 0.11) ctx.fillRect(x, 0, 1, top - 10 * u);
    // picture frames with tiny original silhouettes
    for (const [fx, kind] of [[0.16, "fish"], [0.44, "mouse"]]) {
      const pw = 74 * u, ph = 46 * u, px = w * fx, py = top * 0.28;
      ctx.fillStyle = "#f7f1de";
      ctx.fillRect(px, py, pw, ph);
      ctx.strokeStyle = "rgba(214,60,38,.65)";
      ctx.lineWidth = 2 * u;
      ctx.strokeRect(px, py, pw, ph);
      ctx.save();
      ctx.translate(px + pw / 2, py + ph / 2);
      ctx.fillStyle = kind === "mouse" ? "#c98a4b" : "#a15c48";
      if (kind === "mouse") {
        ellipse(0, 2 * u, 16 * u, 10 * u); ctx.fill();
        ellipse(-6 * u, -8 * u, 7 * u, 7 * u); ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(-14 * u, 0); ctx.quadraticCurveTo(0, -10 * u, 14 * u, 0);
        ctx.quadraticCurveTo(0, 10 * u, -14 * u, 0); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-14 * u, 0); ctx.lineTo(-22 * u, -8 * u); ctx.lineTo(-22 * u, 8 * u); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
    // skirting
    ctx.fillStyle = "#b3a284";
    ctx.fillRect(0, top - 8 * u, w, 8 * u);
    ctx.fillStyle = "rgba(0,0,0,.35)";
    ctx.fillRect(0, top - 2 * u, w, 2 * u);

    // floor
    const fg = ctx.createLinearGradient(0, top, 0, h);
    fg.addColorStop(0, "#c7a06e");
    fg.addColorStop(0.4, "#bd9863");
    fg.addColorStop(1, "#b08a54");
    ctx.fillStyle = fg;
    ctx.fillRect(0, top, w, h - top);
    // planks
    ctx.strokeStyle = "rgba(60,40,20,.25)";
    ctx.lineWidth = Math.max(1, 1.4 * u);
    const rows = 7;
    for (let i = 1; i <= rows; i++) {
      const y = top + ((h - top) / rows) * i;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    ctx.strokeStyle = "rgba(255,248,230,.2)";
    for (let i = 0; i < 5; i++) {
      const y = top + ((h - top) / rows) * i + 3 * u;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    // rug
    ctx.save();
    ctx.translate(w * 0.5, top + (h - top) * 0.56);
    ctx.rotate(-0.02);
    const rw = w * 0.46, rh = (h - top) * 0.34;
    ctx.fillStyle = "rgba(160,60,44,.38)";
    roundRectPath(-rw / 2, -rh / 2, rw, rh, 26 * u); ctx.fill();
    ctx.strokeStyle = "rgba(246,239,224,.45)";
    ctx.lineWidth = 2.4 * u;
    roundRectPath(-rw / 2 + 12 * u, -rh / 2 + 12 * u, rw - 24 * u, rh - 24 * u, 18 * u); ctx.stroke();
    ctx.strokeStyle = "rgba(242,232,215,.14)";
    roundRectPath(-rw / 2 + 26 * u, -rh / 2 + 26 * u, rw - 52 * u, rh - 52 * u, 12 * u); ctx.stroke();
    ctx.restore();

    // window light from the top right
    const lg = ctx.createLinearGradient(w * 0.95, top, w * 0.45, h);
    lg.addColorStop(0, "rgba(255,250,238,.22)");
    lg.addColorStop(1, "rgba(233,213,160,0)");
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(w * 0.78, top);
    ctx.lineTo(w, top);
    ctx.lineTo(w * 0.62, h);
    ctx.lineTo(w * 0.38, h);
    ctx.closePath();
    ctx.fill();

    // dust motes
    if (!reducedMotion) {
      ctx.fillStyle = "rgba(22,20,15,.12)";
      for (let i = 0; i < 26; i++) {
        const mx = ((i * 137.5 + state.time * 6 * (1 + (i % 3))) % w);
        const my = top + ((i * 89.3 + Math.sin(state.time * 0.4 + i) * 14) % (h - top));
        ctx.beginPath();
        ctx.arc(mx, my, 1 + (i % 3) * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawHoles() {
    const u = unit();
    for (const hld of holes()) {
      const r = hld.r * u;
      ctx.fillStyle = "rgba(0,0,0,.35)";
      ellipse(hld.x, hld.y + 5 * u, r * 1.15, r * 0.42); ctx.fill();
      const g = ctx.createRadialGradient(hld.x, hld.y - r * 0.3, r * 0.1, hld.x, hld.y, r);
      g.addColorStop(0, "#05080a");
      g.addColorStop(0.75, "#17150f");
      g.addColorStop(1, "#2e2a24");
      ctx.fillStyle = g;
      ellipse(hld.x, hld.y, r, r * 0.62); ctx.fill();
      ctx.strokeStyle = "rgba(242,232,215,.16)";
      ctx.lineWidth = 2 * u;
      ctx.beginPath();
      ctx.ellipse(hld.x, hld.y, r, r * 0.62, 0, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
      // whiskers when Jerry is hidden in this hole
      if (jerry.hidden && jerry.holeRef === hld.id) {
        ctx.strokeStyle = "rgba(242,232,215,.65)";
        ctx.lineWidth = 1.4 * u;
        for (const sgn of [-1, 1]) {
          for (let i = 0; i < 3; i++) {
            ctx.beginPath();
            ctx.moveTo(hld.x + sgn * r * 0.5, hld.y - 4 * u + i * 3 * u);
            ctx.lineTo(hld.x + sgn * r * 1.25, hld.y - 10 * u + i * 6 * u);
            ctx.stroke();
          }
        }
      }
    }
  }

  function drawCheese() {
    const c = state.cheese;
    if (!c.active) return;
    const u = unit();
    const pulse = 1 + Math.sin(state.time * 5) * 0.06;
    const blink = c.t < 2 ? (Math.sin(state.time * 14) > 0 ? 1 : 0.35) : 1;
    ctx.save();
    ctx.globalAlpha = blink;
    ctx.translate(c.x, c.y);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = "rgba(0,0,0,.35)";
    ellipse(0, 13 * u, 26 * u, 7 * u); ctx.fill();
    const g = ctx.createLinearGradient(0, -18 * u, 0, 14 * u);
    g.addColorStop(0, "#f6d67c");
    g.addColorStop(1, "#dfa94d");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(26 * u, 10 * u);
    ctx.lineTo(-24 * u, 12 * u);
    ctx.lineTo(26 * u, -16 * u);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(120,80,20,.55)";
    ctx.lineWidth = 1.6 * u;
    ctx.stroke();
    ctx.fillStyle = "rgba(160,105,25,.5)";
    ellipse(8 * u, 2 * u, 5 * u, 4 * u); ctx.fill();
    ellipse(-8 * u, 7 * u, 4 * u, 3 * u); ctx.fill();
    ellipse(16 * u, -6 * u, 3.4 * u, 2.8 * u); ctx.fill();
    ctx.restore();
  }

  function drawTable(o) {
    const u = unit();
    ctx.fillStyle = "rgba(0,0,0,.4)";
    ellipse(o.x, o.y + o.ry * 0.62, o.rx * 1.02, o.ry * 0.5); ctx.fill();
    // legs peek below the top
    ctx.strokeStyle = "#4a3524";
    ctx.lineWidth = 7 * u;
    ctx.lineCap = "round";
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(o.x + sgn * o.rx * 0.55, o.y + o.ry * 0.4);
      ctx.lineTo(o.x + sgn * o.rx * 0.62, o.y + o.ry * 0.95);
      ctx.stroke();
    }
    const g = ctx.createRadialGradient(o.x - o.rx * 0.3, o.y - o.ry * 0.4, o.rx * 0.1, o.x, o.y, o.rx);
    g.addColorStop(0, "#b98a58");
    g.addColorStop(1, "#96703f");
    ctx.fillStyle = g;
    ellipse(o.x, o.y, o.rx, o.ry); ctx.fill();
    ctx.strokeStyle = "rgba(30,18,8,.6)";
    ctx.lineWidth = 2 * u;
    ellipse(o.x, o.y, o.rx, o.ry); ctx.stroke();
    ellipse(o.x, o.y, o.rx * 0.82, o.ry * 0.78); ctx.stroke();
    // plates & cup
    ctx.fillStyle = "#e8ddc8";
    ellipse(o.x - o.rx * 0.38, o.y - o.ry * 0.12, 17 * u, 10 * u); ctx.fill();
    ellipse(o.x + o.rx * 0.3, o.y + o.ry * 0.22, 15 * u, 9 * u); ctx.fill();
    ctx.fillStyle = "#a15c48";
    ellipse(o.x + o.rx * 0.42, o.y - o.ry * 0.3, 8 * u, 8 * u); ctx.fill();
    ctx.strokeStyle = "rgba(30,18,8,.4)";
    ctx.lineWidth = 1.4 * u;
    ellipse(o.x + o.rx * 0.42, o.y - o.ry * 0.3, 8 * u, 8 * u); ctx.stroke();
  }

  function drawFridge(o) {
    const u = unit();
    ctx.fillStyle = "rgba(0,0,0,.4)";
    roundRectPath(o.x + 8 * u, o.y + o.h * 0.92, o.w, 10 * u, 6 * u); ctx.fill();
    const g = ctx.createLinearGradient(o.x, o.y, o.x + o.w, o.y);
    g.addColorStop(0, "#d8d2c2");
    g.addColorStop(0.5, "#efe9d8");
    g.addColorStop(1, "#c9c2ae");
    ctx.fillStyle = g;
    roundRectPath(o.x, o.y, o.w, o.h, 12 * u); ctx.fill();
    ctx.strokeStyle = "rgba(10,16,20,.55)";
    ctx.lineWidth = 2 * u;
    roundRectPath(o.x, o.y, o.w, o.h, 12 * u); ctx.stroke();
    ctx.strokeStyle = "rgba(10,16,20,.35)";
    ctx.beginPath(); ctx.moveTo(o.x + 4 * u, o.y + o.h * 0.32); ctx.lineTo(o.x + o.w - 4 * u, o.y + o.h * 0.32); ctx.stroke();
    // handles
    ctx.strokeStyle = "#2c3a40";
    ctx.lineWidth = 4 * u;
    ctx.beginPath(); ctx.moveTo(o.x + o.w * 0.16, o.y + o.h * 0.36); ctx.lineTo(o.x + o.w * 0.16, o.y + o.h * 0.52); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(o.x + o.w * 0.16, o.y + o.h * 0.12); ctx.lineTo(o.x + o.w * 0.16, o.y + o.h * 0.26); ctx.stroke();
    // magnets
    const cols = ["#e4573d", "#e4573d", "#a15c48", "#f2e8d7"];
    cols.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(o.x + o.w * (0.45 + (i % 2) * 0.3), o.y + o.h * (0.12 + Math.floor(i / 2) * 0.16), 5 * u, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawPlant(o) {
    const u = unit();
    ctx.fillStyle = "rgba(0,0,0,.4)";
    ellipse(o.x, o.y + o.r * 0.75, o.r * 0.9, o.r * 0.32); ctx.fill();
    const sway = reducedMotion ? 0 : Math.sin(state.time * 1.3 + o.x) * 0.05;
    ctx.save();
    ctx.translate(o.x, o.y - o.r * 0.25);
    ctx.rotate(sway);
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i - 3) * 0.42;
      const len = o.r * (1.15 - Math.abs(i - 3) * 0.1);
      ctx.fillStyle = i % 2 ? "#66704c" : "#75805a";
      ctx.save();
      ctx.rotate(a + Math.PI / 2);
      ellipse(0, -len * 0.5, o.r * 0.16, len * 0.55);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    const g = ctx.createLinearGradient(o.x, o.y, o.x, o.y + o.r * 0.8);
    g.addColorStop(0, "#b0603c");
    g.addColorStop(1, "#7e3f24");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(o.x - o.r * 0.55, o.y);
    ctx.lineTo(o.x + o.r * 0.55, o.y);
    ctx.lineTo(o.x + o.r * 0.42, o.y + o.r * 0.8);
    ctx.lineTo(o.x - o.r * 0.42, o.y + o.r * 0.8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#8a4a2b";
    ctx.fillRect(o.x - o.r * 0.62, o.y - 6 * u, o.r * 1.24, 10 * u);
  }

  function drawCrates(o) {
    const u = unit();
    ctx.fillStyle = "rgba(0,0,0,.4)";
    ellipse(o.x + o.w / 2, o.y + o.h + 4 * u, o.w * 0.55, 12 * u); ctx.fill();
    const crate = (x, y, w, h, rot) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#bd8f56");
      g.addColorStop(1, "#9a7443");
      ctx.fillStyle = g;
      roundRectPath(-w / 2, -h / 2, w, h, 6 * u); ctx.fill();
      ctx.strokeStyle = "rgba(30,18,8,.6)";
      ctx.lineWidth = 2 * u;
      roundRectPath(-w / 2, -h / 2, w, h, 6 * u); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 4 * u, 0); ctx.lineTo(w / 2 - 4 * u, 0);
      ctx.moveTo(0, -h / 2 + 4 * u); ctx.lineTo(0, h / 2 - 4 * u);
      ctx.stroke();
      ctx.restore();
    };
    crate(o.x + o.w * 0.30, o.y + o.h * 0.62, o.w * 0.52, o.h * 0.62, 0.03);
    crate(o.x + o.w * 0.72, o.y + o.h * 0.40, o.w * 0.44, o.h * 0.5, -0.06);
    crate(o.x + o.w * 0.66, o.y + o.h * 0.14, o.w * 0.34, o.h * 0.34, 0.12);
  }

  function drawStool(o) {
    const u = unit();
    ctx.fillStyle = "rgba(0,0,0,.35)";
    ellipse(o.x, o.y + o.r * 0.7, o.r * 0.95, o.r * 0.3); ctx.fill();
    ctx.strokeStyle = "#4a3524";
    ctx.lineWidth = 4 * u;
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(o.x + sgn * o.r * 0.4, o.y + o.r * 0.3);
      ctx.lineTo(o.x + sgn * o.r * 0.62, o.y + o.r * 0.85);
      ctx.stroke();
    }
    const g = ctx.createRadialGradient(o.x - o.r * 0.3, o.y - o.r * 0.3, o.r * 0.2, o.x, o.y, o.r);
    g.addColorStop(0, "#c05a3a");
    g.addColorStop(1, "#8f3a24");
    ctx.fillStyle = g;
    ellipse(o.x, o.y, o.r, o.r * 0.72); ctx.fill();
    ctx.strokeStyle = "rgba(30,10,5,.5)";
    ctx.lineWidth = 2 * u;
    ellipse(o.x, o.y, o.r, o.r * 0.72); ctx.stroke();
  }

  function drawFurnitureItem(o) {
    if (o.type === "table") drawTable(o);
    else if (o.type === "fridge") drawFridge(o);
    else if (o.type === "plant") drawPlant(o);
    else if (o.type === "crates") drawCrates(o);
    else drawStool(o);
  }

  function drawTom() {
    const u = unit();
    const spd = hyp(tom.vx, tom.vy);
    const run = clamp(spd / (380 * speed()), 0, 1.4);
    const bob = Math.abs(Math.sin(tom.phase)) * 3.2 * u * run;
    const crouch = tom.crouch * 7 * u;
    const caught = state.mode === "caught";
    const bounce = caught ? Math.abs(Math.sin(state.time * 7)) * 5 * u : 0;

    // shadow
    ctx.fillStyle = "rgba(0,0,0,.38)";
    ellipse(tom.x, tom.y + 30 * u, 46 * u, 12 * u); ctx.fill();

    ctx.save();
    ctx.translate(tom.x, tom.y - bob - bounce + crouch * 0.5);
    ctx.scale(tom.faceSign, 1);
    ctx.rotate(clamp(tom.vy * 0.00016, -0.09, 0.09) * tom.faceSign - tom.crouch * 0.06);
    if (tom.crouch > 0.05) ctx.scale(1 + tom.crouch * 0.05, 1 - tom.crouch * 0.09);

    const fur = "#7d94a8", furDark = "#62778d", cream = "#f1e8d9";
    const wag = Math.sin(state.time * (3 + run * 6) + tom.phase * 0.5) * (8 + run * 7) * u;
    const lash = tom.pounceT > 0 ? 14 * u : 0;

    // tail
    ctx.strokeStyle = furDark;
    ctx.lineWidth = 13 * u; ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-40 * u, -4 * u);
    ctx.quadraticCurveTo(-74 * u, -12 * u + wag * 0.4, -88 * u, -26 * u + wag - lash * 0.3);
    ctx.stroke();
    ctx.strokeStyle = fur;
    ctx.lineWidth = 9 * u;
    ctx.beginPath();
    ctx.moveTo(-62 * u, -9 * u + wag * 0.25);
    ctx.quadraticCurveTo(-80 * u, -18 * u + wag * 0.7, -88 * u, -26 * u + wag - lash * 0.3);
    ctx.stroke();
    ctx.strokeStyle = cream;
    ctx.lineWidth = 8 * u;
    ctx.beginPath();
    ctx.moveTo(-82 * u, -22 * u + wag * 0.9);
    ctx.lineTo(-88 * u, -26 * u + wag - lash * 0.3);
    ctx.stroke();

    // far legs
    ctx.fillStyle = furDark;
    for (const [off, ph] of [[-16, 0], [16, Math.PI]]) {
      const swing = Math.sin(tom.phase + ph) * 20 * u * run - 6 * u;
      ctx.save();
      ctx.translate(off * u, 14 * u);
      ctx.rotate(clamp(swing / (46 * u), -0.7, 0.7));
      roundRectPath(-7 * u, -4 * u, 13 * u, 26 * u, 6 * u); ctx.fill();
      ctx.fillStyle = cream;
      ellipse(5 * u, 24 * u, 11 * u, 6 * u); ctx.fill();
      ctx.fillStyle = furDark;
      ctx.restore();
    }

    // body
    const bg2 = ctx.createLinearGradient(0, -34 * u, 0, 26 * u);
    bg2.addColorStop(0, "#93aabd");
    bg2.addColorStop(0.6, fur);
    bg2.addColorStop(1, furDark);
    ctx.fillStyle = bg2;
    ctx.beginPath();
    ctx.moveTo(-42 * u, -6 * u);
    ctx.bezierCurveTo(-44 * u, -30 * u, -22 * u, -40 * u, 4 * u, -38 * u);
    ctx.bezierCurveTo(30 * u, -36 * u, 44 * u, -22 * u, 42 * u, 2 * u);
    ctx.bezierCurveTo(40 * u, 24 * u, 18 * u, 32 * u, -4 * u, 31 * u);
    ctx.bezierCurveTo(-28 * u, 30 * u, -42 * u, 18 * u, -42 * u, -6 * u);
    ctx.closePath(); ctx.fill();
    // white chest / belly
    ctx.fillStyle = cream;
    ctx.beginPath();
    ctx.moveTo(14 * u, -30 * u);
    ctx.bezierCurveTo(34 * u, -26 * u, 43 * u, -12 * u, 41 * u, 6 * u);
    ctx.bezierCurveTo(38 * u, 24 * u, 24 * u, 31 * u, 10 * u, 29 * u);
    ctx.bezierCurveTo(20 * u, 14 * u, 20 * u, -12 * u, 14 * u, -30 * u);
    ctx.closePath(); ctx.fill();

    // far arm
    ctx.strokeStyle = furDark;
    ctx.lineWidth = 11 * u; ctx.lineCap = "round";
    const farSwing = Math.sin(tom.phase + Math.PI) * 16 * u * run;
    ctx.beginPath();
    ctx.moveTo(18 * u, -14 * u);
    ctx.quadraticCurveTo(24 * u + farSwing * 0.4, 8 * u, 16 * u + farSwing, 24 * u);
    ctx.stroke();

    // near arm — reaches during a swipe
    const swiping = tom.swipeT > 0;
    ctx.strokeStyle = fur;
    ctx.lineWidth = 12 * u;
    ctx.beginPath();
    ctx.moveTo(26 * u, -16 * u);
    if (swiping) {
      ctx.quadraticCurveTo(52 * u, -2 * u, 68 * u, 12 * u);
    } else {
      const s2 = Math.sin(tom.phase) * 16 * u * run;
      ctx.quadraticCurveTo(34 * u + s2 * 0.4, 8 * u, 28 * u + s2, 25 * u);
    }
    ctx.stroke();
    ctx.fillStyle = cream;
    if (swiping) {
      ellipse(70 * u, 13 * u, 11 * u, 8 * u); ctx.fill();
      ctx.strokeStyle = "rgba(40,36,32,.5)";
      ctx.lineWidth = 1.4 * u;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(74 * u, 9 * u + i * 4 * u);
        ctx.lineTo(81 * u, 12 * u + i * 4 * u);
        ctx.stroke();
      }
    } else {
      const s2 = Math.sin(tom.phase) * 16 * u * run;
      ellipse(28 * u + s2, 26 * u, 10 * u, 7 * u); ctx.fill();
    }

    // near legs (white socks + big feet)
    ctx.fillStyle = fur;
    for (const [off, ph] of [[-14, Math.PI], [18, 0]]) {
      const swing = Math.sin(tom.phase + ph) * 22 * u * run - 4 * u;
      ctx.save();
      ctx.translate(off * u, 16 * u);
      ctx.rotate(clamp(swing / (48 * u), -0.75, 0.75));
      roundRectPath(-7.5 * u, -4 * u, 14 * u, 26 * u, 6 * u); ctx.fill();
      ctx.fillStyle = cream;
      ellipse(6 * u, 24 * u, 13 * u, 7 * u); ctx.fill();
      ctx.fillStyle = fur;
      ctx.restore();
    }

    /* head */
    const hx = 44 * u, hy = -26 * u;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(-0.04 - tom.crouch * 0.08);
    // ears
    for (const [ex, ey, rot, col] of [[-20, -24, -0.25, furDark], [14, -27, 0.18, fur]]) {
      ctx.save();
      ctx.translate(ex * u, ey * u);
      ctx.rotate(rot);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(-11 * u, 10 * u);
      ctx.lineTo(0, -17 * u);
      ctx.lineTo(12 * u, 10 * u);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#d89a96";
      ctx.beginPath();
      ctx.moveTo(-6 * u, 7 * u);
      ctx.lineTo(0, -9 * u);
      ctx.lineTo(7 * u, 7 * u);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // skull
    const hg = ctx.createRadialGradient(-8 * u, -12 * u, 6 * u, 0, 0, 40 * u);
    hg.addColorStop(0, "#9db2c4");
    hg.addColorStop(1, fur);
    ctx.fillStyle = hg;
    ellipse(0, 0, 33 * u, 29 * u); ctx.fill();
    // cheek tufts
    ctx.fillStyle = fur;
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sgn * 28 * u, 8 * u);
      ctx.lineTo(sgn * 40 * u, 16 * u);
      ctx.lineTo(sgn * 26 * u, 20 * u);
      ctx.closePath(); ctx.fill();
    }
    // muzzle
    ctx.fillStyle = cream;
    ellipse(15 * u, 12 * u, 19 * u, 13 * u); ctx.fill();
    // nose + mouth
    ctx.fillStyle = "#3a2c2c";
    ctx.beginPath();
    ctx.moveTo(24 * u, 2 * u);
    ctx.lineTo(34 * u, 6 * u);
    ctx.lineTo(25 * u, 11 * u);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#2b2323";
    ctx.lineWidth = 1.8 * u;
    ctx.beginPath();
    if (caught) {
      ctx.arc(16 * u, 13 * u, 7 * u, 0.15 * Math.PI, 0.85 * Math.PI);
    } else if (tom.pounceT > 0) {
      ctx.moveTo(12 * u, 18 * u); ctx.lineTo(26 * u, 17 * u);
    } else {
      ctx.moveTo(14 * u, 16 * u);
      ctx.quadraticCurveTo(20 * u, 21 * u, 27 * u, 16 * u);
    }
    ctx.stroke();
    // whiskers
    ctx.strokeStyle = "rgba(43,35,35,.55)";
    ctx.lineWidth = 1.2 * u;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(28 * u, 10 * u + i * 3 * u);
      ctx.lineTo(50 * u, 4 * u + i * 6 * u);
      ctx.stroke();
    }
    // eyes — pupils track Jerry
    const lookA = Math.atan2(jerry.y - tom.y, jerry.x - tom.x);
    let la = Math.cos(lookA) * tom.faceSign;
    la = clamp(la, -1, 1);
    const lid = tom.blinkT > 0 ? 0.92 : (tom.pounceT > 0 ? 0.25 : 0.42);
    for (const [ex, ey, ew, eh] of [[10, -8, 11, 13], [-13, -10, 8, 10]]) {
      ctx.fillStyle = "#d7de4e";
      ellipse(ex * u, ey * u, ew * u, eh * u); ctx.fill();
      ctx.save();
      ellipse(ex * u, ey * u, ew * u, eh * u); ctx.clip();
      ctx.fillStyle = "rgba(116,137,160,.85)";
      ctx.fillRect(ex * u - ew * u, ey * u - eh * u, ew * 2 * u, eh * 2 * u * lid);
      ctx.fillStyle = "#14161a";
      ellipse(ex * u + la * 3.4 * u, ey * u + 2 * u, ew * 0.28 * u, eh * 0.52 * u); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = "rgba(35,37,40,.6)";
      ctx.lineWidth = 1.3 * u;
      ellipse(ex * u, ey * u, ew * u, eh * u); ctx.stroke();
    }
    // brows
    ctx.strokeStyle = "#232326";
    ctx.lineWidth = 3.4 * u; ctx.lineCap = "round";
    ctx.beginPath();
    if (tom.pounceT > 0) {
      ctx.moveTo(-3 * u, -24 * u); ctx.lineTo(20 * u, -19 * u);
    } else {
      ctx.moveTo(-22 * u, -23 * u);
      ctx.quadraticCurveTo(-13 * u, -27 * u, -4 * u, -24 * u);
      ctx.moveTo(2 * u, -24 * u);
      ctx.quadraticCurveTo(11 * u, -27 * u, 21 * u, -22 * u);
    }
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    // stamina pip when not full
    if (tom.stamina < 0.99 && state.mode === "playing") {
      const bw = 52 * u, bx = tom.x - bw / 2, by = tom.y - 62 * u;
      ctx.fillStyle = "rgba(5,8,10,.55)";
      roundRectPath(bx, by, bw, 6 * u, 3 * u); ctx.fill();
      ctx.fillStyle = tom.stamina > 0.25 ? "#a15c48" : "#e4573d";
      if (tom.stamina > 0.01) { roundRectPath(bx + 1.5 * u, by + 1.5 * u, (bw - 3 * u) * tom.stamina, 3 * u, 2 * u); ctx.fill(); }
    }
  }

  function drawJerry() {
    if (jerry.hidden) return;
    const u = unit();
    const emerge = jerry.state === "emerging" ? clamp(1 - jerry.stateT / 0.55, 0, 1) : 1;
    const spd = hyp(jerry.vx, jerry.vy);
    const run = clamp(spd / (300 * speed()), 0, 1.6);
    const bob = Math.abs(Math.sin(jerry.phase)) * 2.6 * u * run;
    const crouch = jerry.crouchT > 0 ? 1 : 0;
    const caught = jerry.state === "caught";
    const startled = caught || hyp(tom.x - jerry.x, tom.y - jerry.y) < 150 * u;

    const sc = (0.35 + 0.65 * emerge) * (caught ? 1 : 1 + crouch * 0.05);
    ctx.fillStyle = "rgba(0,0,0,.4)";
    ellipse(jerry.x, jerry.y + 20 * u, 26 * u * sc, 8 * u * sc); ctx.fill();

    ctx.save();
    ctx.translate(jerry.x, jerry.y - bob + (1 - emerge) * 10 * u + crouch * 2 * u);
    ctx.scale(jerry.faceSign * sc, sc * (crouch ? 0.88 : 1));
    ctx.rotate(clamp(jerry.vy * 0.0002, -0.12, 0.12) * jerry.faceSign);

    const fur = "#c98a4b", furDark = "#a96f36", cream = "#f0dfc2", pink = "#dda08e";
    const wag = Math.sin(state.time * 9 + jerry.phase) * 7 * u;

    // tail
    ctx.strokeStyle = furDark;
    ctx.lineWidth = 5 * u; ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-22 * u, 2 * u);
    ctx.quadraticCurveTo(-44 * u, -4 * u + wag * 0.4, -40 * u, -16 * u + wag);
    ctx.quadraticCurveTo(-36 * u, -26 * u + wag * 0.6, -26 * u, -18 * u + wag * 0.3);
    ctx.stroke();
    ctx.strokeStyle = pink;
    ctx.lineWidth = 2.6 * u;
    ctx.beginPath();
    ctx.moveTo(-30 * u, -10 * u + wag * 0.5);
    ctx.quadraticCurveTo(-36 * u, -26 * u + wag * 0.6, -26 * u, -18 * u + wag * 0.3);
    ctx.stroke();

    // legs
    ctx.fillStyle = furDark;
    for (const [off, ph] of [[-10, 0], [10, Math.PI]]) {
      const swing = Math.sin(jerry.phase + ph) * 13 * u * run;
      ctx.save();
      ctx.translate(off * u, 10 * u);
      ctx.rotate(clamp(swing / (26 * u), -0.8, 0.8));
      roundRectPath(-4 * u, -3 * u, 8 * u, 16 * u, 4 * u); ctx.fill();
      ctx.fillStyle = cream;
      ellipse(3 * u, 14 * u, 7 * u, 4 * u); ctx.fill();
      ctx.fillStyle = furDark;
      ctx.restore();
    }

    // body
    const bg3 = ctx.createLinearGradient(0, -20 * u, 0, 16 * u);
    bg3.addColorStop(0, "#dba05e");
    bg3.addColorStop(1, furDark);
    ctx.fillStyle = bg3;
    ellipse(-2 * u, 0, 25 * u, 17 * u); ctx.fill();
    ctx.fillStyle = cream;
    ellipse(6 * u, 6 * u, 15 * u, 10 * u); ctx.fill();

    // arm
    ctx.strokeStyle = fur;
    ctx.lineWidth = 6 * u; ctx.lineCap = "round";
    const armSwing = Math.sin(jerry.phase) * 9 * u * run;
    ctx.beginPath();
    ctx.moveTo(14 * u, -4 * u);
    ctx.quadraticCurveTo(20 * u + armSwing * 0.4, 6 * u, 16 * u + armSwing, 13 * u);
    ctx.stroke();
    if (jerry.tauntT > 0) {
      // cheeky wave while Tom is too far to matter
      ctx.beginPath();
      ctx.moveTo(14 * u, -4 * u);
      ctx.quadraticCurveTo(24 * u, -14 * u, 20 * u + Math.sin(state.time * 16) * 4 * u, -20 * u);
      ctx.stroke();
    }

    /* head */
    ctx.save();
    ctx.translate(24 * u, -13 * u);
    const flop = Math.sin(jerry.phase * 1.4) * 0.16 * run + (crouch ? 0.3 : 0);
    for (const [ex, ey, er] of [[-8, -14, 10], [10, -15, 11]]) {
      ctx.save();
      ctx.translate(ex * u, ey * u);
      ctx.rotate(flop * (ex < 0 ? -1 : 1));
      ctx.fillStyle = fur;
      ctx.beginPath(); ctx.arc(0, 0, er * u, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = pink;
      ctx.beginPath(); ctx.arc(0, 0, er * 0.55 * u, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    const hg2 = ctx.createRadialGradient(-4 * u, -8 * u, 4 * u, 0, 0, 26 * u);
    hg2.addColorStop(0, "#e0aa68");
    hg2.addColorStop(1, fur);
    ctx.fillStyle = hg2;
    ellipse(0, 0, 20 * u, 17 * u); ctx.fill();
    ctx.fillStyle = cream;
    ellipse(9 * u, 7 * u, 11 * u, 8 * u); ctx.fill();
    // nose
    ctx.fillStyle = "#8a4a3a";
    ctx.beginPath();
    ctx.moveTo(16 * u, 0);
    ctx.lineTo(21 * u, 3 * u);
    ctx.lineTo(16 * u, 7 * u);
    ctx.closePath(); ctx.fill();
    // mouth by mood
    ctx.strokeStyle = "#3a2418";
    ctx.lineWidth = 1.6 * u;
    ctx.beginPath();
    if (caught) {
      ctx.arc(8 * u, 8 * u, 4 * u, 0, Math.PI * 1.4);
    } else if (jerry.tauntT > 0) {
      ctx.moveTo(6 * u, 9 * u);
      ctx.quadraticCurveTo(12 * u, 13 * u, 18 * u, 8 * u);
    } else if (startled) {
      ctx.arc(10 * u, 9 * u, 3 * u, 0, Math.PI * 2);
    } else {
      ctx.moveTo(7 * u, 10 * u);
      ctx.quadraticCurveTo(12 * u, 12 * u, 17 * u, 10 * u);
    }
    ctx.stroke();
    // whiskers
    ctx.strokeStyle = "rgba(58,36,24,.55)";
    ctx.lineWidth = 1 * u;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(17 * u, 5 * u + i * 2.5 * u);
      ctx.lineTo(30 * u, 1 * u + i * 4 * u);
      ctx.stroke();
    }
    // eye (near), plus a hint of the far eye
    if (caught) {
      ctx.strokeStyle = "#2b1c10";
      ctx.lineWidth = 2 * u;
      for (const ex of [2, 13]) {
        ctx.beginPath();
        const cx = ex * u, cy = -3 * u, r = 3.4 * u;
        ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
        ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
        ctx.stroke();
      }
    } else {
      const lookX = clamp((tom.x - jerry.x) / (220 * u), -1, 1) * jerry.faceSign;
      ctx.fillStyle = "#f5eeda";
      ellipse(-3 * u, -8 * u, 4.5 * u, 6 * u); ctx.fill();
      ellipse(8 * u, -6 * u, 6.5 * u, 8 * u); ctx.fill();
      ctx.fillStyle = "#14161a";
      ellipse(-3 * u + lookX * 1.6 * u, -7 * u, 2 * u, 3.4 * u); ctx.fill();
      ellipse(8 * u + lookX * 2.2 * u, -5 * u, 2.8 * u, 4.6 * u); ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(9.4 * u + lookX * 2.2 * u, -8 * u, 1.1 * u, 0, Math.PI * 2); ctx.fill();
      // worried brow when Tom is close
      if (startled) {
        ctx.strokeStyle = "#3a2418";
        ctx.lineWidth = 1.8 * u;
        ctx.beginPath();
        ctx.moveTo(-1 * u, -16 * u); ctx.lineTo(4 * u, -14 * u);
        ctx.moveTo(13 * u, -15 * u); ctx.lineTo(8 * u, -13 * u);
        ctx.stroke();
      }
    }
    ctx.restore();
    ctx.restore();

    // cheese speed sparkle trail
    if (jerry.boostT > 0 && Math.random() < 0.5) {
      burst(jerry.x - jerry.vx * 0.05, jerry.y + 8 * u, { count: 1, color: "#e4573d", size: 2.4, speed: 30, gravity: 20, life: 0.4 });
    }
  }

  function drawParticles() {
    for (const p of state.particles) {
      const k = 1 - p.age / p.life;
      ctx.globalAlpha = clamp(k * 1.2, 0, 1) * 0.9;
      ctx.fillStyle = p.color;
      if (p.ring) {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.6 * unit();
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size + p.age * 60 * unit(), 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.5 + k * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawPopups() {
    const u = unit();
    ctx.textAlign = "center";
    for (const p of state.popups) {
      const t = p.age / p.life;
      const alpha = t < 0.12 ? t / 0.12 : (t > 0.7 ? (1 - t) / 0.3 : 1);
      const scaleIn = t < 0.16 ? 0.7 + (t / 0.16) * 0.3 : 1;
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.translate(p.x, p.y);
      ctx.scale(scaleIn, scaleIn);
      ctx.font = `600 ${Math.round(21 * u)}px Bricolage, system-ui, sans-serif`;
      ctx.lineWidth = 4 * u;
      ctx.strokeStyle = "rgba(247,241,222,.9)";
      ctx.strokeText(p.text, 0, 0);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, 0, 0);
      if (p.sub) {
        ctx.font = `500 ${Math.round(11 * u)}px 'SFMono-Regular','Roboto Mono',monospace`;
        ctx.lineWidth = 3 * u;
        ctx.strokeText(p.sub.toUpperCase(), 0, 18 * u);
        ctx.fillStyle = "#16140f";
        ctx.fillText(p.sub.toUpperCase(), 0, 18 * u);
      }
      ctx.restore();
    }
  }

  function draw() {
    if (!state.width) return;
    const w = state.width, h = state.height, u = unit();
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    if (state.shake > 0 && !reducedMotion) {
      const sh = state.shake * 7 * u;
      ctx.translate(rand(-sh, sh), rand(-sh, sh));
    }

    drawRoom();
    drawHoles();
    drawCheese();

    // Depth-sorted: furniture and actors by their base line.
    const items = [];
    for (const o of furniture()) items.push({ y: o.baseY, kind: "furniture", o });
    items.push({ y: tom.y + 32 * u, kind: "tom" });
    if (!jerry.hidden) items.push({ y: jerry.y + 22 * u, kind: "jerry" });
    items.sort((a, b) => a.y - b.y);
    for (const it of items) {
      if (it.kind === "furniture") drawFurnitureItem(it.o);
      else if (it.kind === "tom") drawTom();
      else drawJerry();
    }

    drawParticles();
    drawPopups();

    // timer bar
    if (state.mode === "playing" || state.mode === "caught" || state.mode === "countdown") {
      const frac = clamp(state.roundTime / ROUND_TIME, 0, 1);
      const bw = Math.min(w * 0.4, 280 * u);
      ctx.fillStyle = "rgba(22,20,15,.8)";
      roundRectPath(14 * u, 12 * u, bw, 6 * u, 3 * u); ctx.fill();
      ctx.fillStyle = state.roundTime <= 10 ? "#e4573d" : "#f2e8d7";
      if (frac > 0.01) { roundRectPath(14 * u, 12 * u, bw * frac, 6 * u, 3 * u); ctx.fill(); }
    }

    // tutorial hint, early in the round
    if (state.mode === "playing" && state.elapsed < 4.5) {
      ctx.globalAlpha = clamp(4.5 - state.elapsed, 0, 1) * 0.85;
      ctx.textAlign = "center";
      ctx.font = `500 ${Math.round(11 * u)}px 'SFMono-Regular','Roboto Mono',monospace`;
      ctx.fillStyle = "#16140f";
      ctx.fillText("DRAG / WASD TO STEER  ·  SPACE TO POUNCE", w / 2, h - 14 * u);
      ctx.globalAlpha = 1;
    }

    // countdown numerals
    if (state.mode === "countdown") {
      const n = Math.max(1, Math.ceil(state.modeT / 0.6));
      ctx.fillStyle = "rgba(247,241,222,.6)";
      ctx.fillRect(0, wallH(), w, h - wallH());
      ctx.textAlign = "center";
      ctx.fillStyle = "#e4573d";
      ctx.font = `400 ${Math.round(92 * u)}px 'Instrument Serif', Georgia, serif`;
      ctx.fillText(String(n), w / 2, h * 0.52);
      ctx.fillStyle = "rgba(22,20,15,.65)";
      ctx.font = `500 ${Math.round(10 * u)}px 'SFMono-Regular','Roboto Mono',monospace`;
      ctx.fillText("T O M   I S   R E A D Y", w / 2, h * 0.52 + 30 * u);
    }

    // vignette
    const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.78);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(40,30,18,.16)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);

    ctx.restore();
  }

  function roundRectPath(x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y, radius);
    ctx.arcTo(x, y + h, x, y + h, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  /* ---------------- loop ---------------- */
  function frame(now) {
    state.raf = 0;
    const dt = clamp((now - state.last) / 1000, 0, 0.033);
    state.last = now;
    state.time += dt;
    if (state.mode !== "paused") update(dt);
    draw();
    if (["idle", "countdown", "playing", "caught"].includes(state.mode)) ensureLoop();
  }

  /* ---------------- sizing ---------------- */
  function resize() {
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const first = !state.width;
    state.width = rect.width;
    state.height = rect.height;
    canvas.width = Math.round(rect.width * state.dpr);
    canvas.height = Math.round(rect.height * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    if (first) resetActors();
    else {
      const u = unit();
      collide(tom, 34 * u);
      collide(jerry, 20 * u);
    }
    draw();
  }

  if ("ResizeObserver" in window) {
    new ResizeObserver(resize).observe(stage);
  }
  window.addEventListener("orientationchange", () => setTimeout(resize, 160));

  /* ---------------- input ---------------- */
  function pointerPos(event) {
    const rect = canvas.getBoundingClientRect();
    let x = event.clientX - rect.left;
    let y = event.clientY - rect.top;
    if (event.pointerType === "touch" || event.pointerType === "pen") y -= 58 * unit();
    const b = bounds(0);
    return { x: clamp(x, b.x0 - 60, b.x1 + 60), y: clamp(y, b.y0 - 40, b.y1 + 60) };
  }

  canvas.addEventListener("pointerdown", (event) => {
    if (state.mode !== "playing") return;
    event.preventDefault();
    canvas.focus?.({ preventScroll: true });
    try { canvas.setPointerCapture(event.pointerId); } catch {}
    const p = pointerPos(event);
    state.pointer.x = p.x; state.pointer.y = p.y;
    state.pointer.active = true;
    state.pointer.down = true;
    state.pointer.touch = event.pointerType === "touch";
    const nowMs = performance.now();
    if (nowMs - state.pointer.lastTap < 330) tryPounce();
    state.pointer.lastTap = nowMs;
  });
  canvas.addEventListener("pointermove", (event) => {
    if (state.mode !== "playing") return;
    if (event.pointerType === "touch" && !state.pointer.down) return;
    const p = pointerPos(event);
    state.pointer.x = p.x; state.pointer.y = p.y;
    state.pointer.active = true;
  });
  const endPointer = (event) => {
    state.pointer.down = false;
    if (event.pointerType === "touch") state.pointer.active = false;
  };
  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);
  canvas.addEventListener("pointerleave", () => {
    if (state.pointer.touch || !state.pointer.down) state.pointer.active = false;
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (state.mode === "playing" && ["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
      event.preventDefault();
    }
    if (key === " ") {
      if (state.mode === "playing") tryPounce();
      else if (state.mode === "paused") resumeGame();
      return;
    }
    if (key === "p" || key === "escape") {
      if (state.mode === "playing" || state.mode === "countdown" || state.mode === "caught") pauseGame();
      else if (state.mode === "paused") resumeGame();
      return;
    }
    state.keys.add(key);
  });
  window.addEventListener("keyup", (event) => state.keys.delete(event.key.toLowerCase()));
  window.addEventListener("blur", () => {
    state.keys.clear();
    state.pointer.active = false;
    state.pointer.down = false;
  });

  startBtn?.addEventListener("click", start);
  againBtn?.addEventListener("click", start);
  resumeBtn?.addEventListener("click", resumeGame);
  pauseBtn?.addEventListener("click", (event) => {
    event.preventDefault();
    pauseGame();
  });
  pounceBtn?.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    event.stopPropagation();
    tryPounce();
  });
  closeBtn?.addEventListener("click", () => {
    result.classList.remove("is-visible");
    setTimeout(() => { result.hidden = true; }, 280);
    state.mode = "idle";
    cover.classList.remove("is-hidden");
    setControlsVisible(false);
    resetRound();
    state.mode = "idle";
    resetActors();
    draw();
    ensureLoop();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pauseGame();
    else if (state.mode === "paused" && state.modeBeforePause === "idle") resumeGame();
    else if (state.mode === "idle") ensureLoop();
  });

  if ("IntersectionObserver" in window) {
    new IntersectionObserver((entries) => {
      state.inView = entries.some((e) => e.isIntersecting);
      if (!state.inView) pauseGame();
      else if (state.mode === "idle") ensureLoop();
    }, { threshold: 0.15 }).observe(stage);
  }

  resize();
  updateHUD();
  ensureLoop();

  return {
    start,
    pause: pauseGame,
    resume: resumeGame,
    pounce: tryPounce,
    resize,
    step(seconds = 1 / 60) {
      const steps = Math.max(1, Math.round(seconds * 60));
      const dt = seconds / steps;
      for (let i = 0; i < steps; i++) {
        if (state.mode === "paused" || state.mode === "finished") break;
        state.time += dt;
        update(dt);
      }
      draw();
    },
    debug: { state, tom, jerry, cheese: state.cheese }
  };
}

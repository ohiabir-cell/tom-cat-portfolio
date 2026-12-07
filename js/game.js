/* The Cat Concerto — a four-lane rhythm interlude.
   Canvas 2D, synthesised piano, no external assets. */

const BEAT = 60 / 126;
const LEAD_IN = 2.6;
const APPROACH = 1.55;
const WINDOWS = { perfect: 0.075, good: 0.155 };
const LANE_KEYS = ["d", "f", "j", "k"];
const SCALE = [293.66, 311.13, 369.99, 392.0, 440.0, 466.16, 554.37, 587.33];

const BARS = [
  [0, 1, 2, 3],
  [0, 2, 1, 2],
  [3, 2, 1, 0],
  [0, 2, 3, 2],
  [1, 3, 2, 0],
  [0, 1, 3, 2],
  [3, 1, 0, 2],
  [0, 1, 2, 1, 2, 3, 2, 1],
  [2, 3, 1, 0],
  [1, 0, 2, 3],
  [0, 2, 3, 1],
  [3, 2, 0, 1],
  [1, 2, 3, 2],
  [0, 3, 1, 2],
  [2, 1, 3, 0],
  [0, 1, 2, 3, 2, 1, 0, 2]
];

const JUDGEMENTS = {
  perfect: { label: "Perfect", color: "#e9bd67" },
  good: { label: "Good", color: "#79b5ad" },
  miss: { label: "Miss", color: "#e3523f" }
};

export function initGame(sound, { onFinish } = {}) {
  const canvas = document.getElementById("rhythm");
  const stage = document.getElementById("gameStage");
  const cover = document.getElementById("gameCover");
  const result = document.getElementById("gameResult");
  const startBtn = document.getElementById("startGame");
  const againBtn = document.getElementById("playAgain");
  const closeBtn = document.getElementById("closeResult");
  const scoreEl = document.getElementById("gameScore");
  const comboEl = document.getElementById("gameCombo");
  const bestEl = document.getElementById("gameBest");
  const rankEl = document.getElementById("resultRank");
  const titleEl = document.getElementById("resultTitle");
  const statsEl = document.getElementById("resultStats");
  const hintEl = document.getElementById("gameHint");
  if (!canvas || !stage) return null;

  const ctx = canvas.getContext("2d");
  const state = {
    mode: "idle",
    notes: [],
    elapsed: 0,
    startAt: 0,
    score: 0,
    combo: 0,
    maxCombo: 0,
    perfect: 0,
    good: 0,
    misses: 0,
    lastTime: 0,
    particles: [],
    flashes: [0, 0, 0, 0],
    judgement: null,
    flashAt: 0,
    lanePress: [0, 0, 0, 0],
    best: Number(localStorage.getItem("tomConcertoBest") || 0),
    pausedAt: 0,
    raf: 0,
    lastFrame: 0,
    dpr: 1,
    width: 0,
    height: 0
  };

  bestEl.textContent = formatScore(state.best);

  function buildChart() {
    const notes = [];
    let id = 0;
    BARS.forEach((bar, barIndex) => {
      const beatOffset = barIndex * 4;
      bar.forEach((lane, i) => {
        const step = bar.length === 8 ? 0.5 : 1;
        const time = 1.0 + (beatOffset + i * step) * BEAT;
        const pitchIndex = (lane + Math.floor(barIndex / 2) + (i % 3)) % SCALE.length;
        notes.push({
          id: id++,
          lane,
          time,
          freq: SCALE[pitchIndex],
          hit: false,
          missed: false
        });
      });
    });
    return notes;
  }

  function reset() {
    state.notes = buildChart();
    state.score = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.perfect = 0;
    state.good = 0;
    state.misses = 0;
    state.particles = [];
    state.judgement = null;
    state.flashes = [0, 0, 0, 0];
    state.lanePress = [0, 0, 0, 0];
    state.lastTime = state.notes[state.notes.length - 1].time;
    scoreEl.textContent = "000000";
    comboEl.textContent = "×0";
    hintEl.textContent = "Follow the gold line. Keep the combo alive.";
  }

  function start() {
    reset();
    state.mode = "running";
    state.startAt = performance.now() + LEAD_IN * 1000;
    state.lastFrame = performance.now();
    cover.classList.add("is-hidden");
    result.classList.remove("is-visible");
    result.hidden = true;
    if (sound) sound.tick(740, 0.05, 0.05);
    cancelAnimationFrame(state.raf);
    state.raf = requestAnimationFrame(loop);
  }

  function finish() {
    state.mode = "finished";
    cancelAnimationFrame(state.raf);
    const total = state.notes.length;
    const weighted = total ? (state.perfect + state.good * 0.55) / total : 0;
    const accuracy = Math.round(weighted * 100);
    let rank = "C";
    let title = "The critics are divided.";
    if (accuracy >= 92) { rank = "S"; title = "A standing ovation."; }
    else if (accuracy >= 80) { rank = "A"; title = "The audience is on its feet."; }
    else if (accuracy >= 65) { rank = "B"; title = "A respectable matinee."; }
    else if (accuracy >= 42) { rank = "C"; title = "The piano survived. Mostly."; }
    else { rank = "D"; title = "The mouse sends his regards."; }

    if (state.score > state.best) {
      state.best = state.score;
      localStorage.setItem("tomConcertoBest", String(state.best));
      bestEl.textContent = formatScore(state.best);
    }

    rankEl.textContent = rank;
    titleEl.textContent = title;
    statsEl.textContent = `Accuracy ${accuracy}% · Best combo ${state.maxCombo} · Score ${formatScore(state.score)}`;
    result.hidden = false;
    requestAnimationFrame(() => result.classList.add("is-visible"));
    hintEl.textContent = "Encore available. Tom has nowhere else to be.";

    if (sound) {
      if (accuracy >= 65) sound.win(); else sound.lose();
    }
    if (onFinish) onFinish({ rank, accuracy, score: state.score, maxCombo: state.maxCombo });
  }

  function hitLane(lane) {
    if (state.mode !== "running") return;
    const elapsed = (performance.now() - state.startAt) / 1000;
    if (elapsed < -0.2) return;
    state.lanePress[lane] = 1;
    state.flashes[lane] = 0.22;

    let best = null;
    let bestDiff = Infinity;
    for (const note of state.notes) {
      if (note.hit || note.missed || note.lane !== lane) continue;
      const diff = Math.abs(note.time - elapsed);
      if (diff < bestDiff && diff <= WINDOWS.good) {
        best = note;
        bestDiff = diff;
      }
    }

    if (!best) {
      if (sound) sound.tick(240, 0.04, 0.018);
      return;
    }

    const perfect = bestDiff <= WINDOWS.perfect;
    best.hit = true;
    if (perfect) state.perfect++; else state.good++;
    state.combo++;
    state.maxCombo = Math.max(state.maxCombo, state.combo);
    const multiplier = 1 + Math.min(1, Math.floor(state.combo / 10) * 0.1);
    state.score += Math.round((perfect ? 1000 : 550) * multiplier);
    scoreEl.textContent = formatScore(state.score);
    comboEl.textContent = "×" + state.combo;
    state.judgement = {
      key: perfect ? "perfect" : "good",
      at: performance.now(),
      x: 0
    };
    burst(best.lane, perfect);
    if (sound) {
      sound.piano(best.freq, perfect ? 1 : 0.78);
      sound.hit(state.combo);
    }
  }

  function missNote(note) {
    note.missed = true;
    state.misses++;
    state.combo = 0;
    comboEl.textContent = "×0";
    state.judgement = { key: "miss", at: performance.now(), x: 0 };
    if (sound) sound.miss();
  }

  function burst(lane, perfect) {
    const count = perfect ? 12 : 7;
    for (let i = 0; i < count; i++) {
      state.particles.push({
        x: laneX(lane),
        y: state.height * 0.8,
        vx: (Math.random() - 0.5) * 200,
        vy: -Math.random() * 180 - 30,
        life: 0.4 + Math.random() * 0.4,
        age: 0,
        color: perfect ? "#e9bd67" : "#79b5ad",
        size: 1 + Math.random() * 2.5
      });
    }
  }

  function laneX(lane) {
    const field = fieldRect();
    const laneW = field.w / 4;
    return field.x + laneW * (lane + 0.5) - state.width / 2;
  }

  function fieldRect() {
    const w = Math.min(state.width * (state.width < 720 ? 0.98 : 0.64), 660);
    return { x: (state.width - w) / 2, w };
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = rect.width;
    state.height = rect.height;
    canvas.width = Math.round(rect.width * state.dpr);
    canvas.height = Math.round(rect.height * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    draw(performance.now());
  }

  new ResizeObserver(resize).observe(stage);
  window.addEventListener("orientationchange", () => setTimeout(resize, 160));

  function loop(now) {
    if (state.mode === "running") {
      state.elapsed = (now - state.startAt) / 1000;
      const dt = Math.min(0.05, (now - state.lastFrame) / 1000);
      state.lastFrame = now;

      for (const note of state.notes) {
        if (!note.hit && !note.missed && state.elapsed > note.time + WINDOWS.good) missNote(note);
      }

      for (let i = 0; i < 4; i++) {
        state.flashes[i] = Math.max(0, state.flashes[i] - dt);
        state.lanePress[i] = Math.max(0, state.lanePress[i] - dt * 3.2);
      }

      for (let i = state.particles.length - 1; i >= 0; i--) {
        const p = state.particles[i];
        p.age += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 260 * dt;
        if (p.age >= p.life) state.particles.splice(i, 1);
      }

      draw(now);

      if (state.elapsed > state.lastTime + 1.5) {
        finish();
        return;
      }
      state.raf = requestAnimationFrame(loop);
    }
  }

  function draw(now) {
    if (!state.width) return;
    const { width: w, height: h } = state;
    const field = fieldRect();
    const hitY = h * 0.815;
    const laneW = field.w / 4;

    ctx.clearRect(0, 0, w, h);

    // room
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#0b1217");
    bg.addColorStop(0.55, "#0e171d");
    bg.addColorStop(1, "#080d10");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // stage light
    const glow = ctx.createRadialGradient(field.x + field.w / 2, h * 0.25, 10, field.x + field.w / 2, h * 0.25, field.w * 0.8);
    glow.addColorStop(0, "rgba(233,189,103,.12)");
    glow.addColorStop(1, "rgba(233,189,103,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // side typography
    ctx.save();
    ctx.fillStyle = "rgba(242,232,215,.07)";
    ctx.font = "600 10px 'SFMono-Regular', 'Roboto Mono', monospace";
    ctx.letterSpacing = "3px";
    ctx.translate(24, h - 20);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText("TOM / LIVE AT THE MGM", 0, 0);
    ctx.restore();

    // lane bed
    ctx.fillStyle = "rgba(255,255,255,.018)";
    ctx.fillRect(field.x, 0, field.w, h);
    ctx.strokeStyle = "rgba(242,232,215,.11)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const x = Math.round(field.x + i * laneW) + 0.5;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }

    // lane flashes
    for (let i = 0; i < 4; i++) {
      const flash = state.flashes[i];
      const press = state.lanePress[i];
      if (flash > 0 || press > 0) {
        const g = ctx.createLinearGradient(0, h, 0, hitY - 100);
        g.addColorStop(0, `rgba(233,189,103,${0.10 + flash * 0.7})`);
        g.addColorStop(1, "rgba(233,189,103,0)");
        ctx.fillStyle = g;
        ctx.fillRect(field.x + i * laneW, hitY - 130, laneW, h - hitY + 130);
      }
    }

    // beat lines rising with the music
    if (state.mode === "running") {
      const beat = (state.elapsed / BEAT) % 1;
      ctx.strokeStyle = "rgba(242,232,215,.045)";
      for (let i = 0; i < 4; i++) {
        const y = hitY - ((i + 1 - beat) / 4) * hitY;
        ctx.beginPath(); ctx.moveTo(field.x, y); ctx.lineTo(field.x + field.w, y); ctx.stroke();
      }
    }

    // keys at the bottom
    ctx.font = "600 10px 'SFMono-Regular', 'Roboto Mono', monospace";
    ctx.textAlign = "center";
    for (let i = 0; i < 4; i++) {
      const x = field.x + laneW * (i + 0.5);
      ctx.fillStyle = state.lanePress[i] > 0 ? "#e9bd67" : "rgba(242,232,215,.28)";
      ctx.fillText(LANE_KEYS[i].toUpperCase(), x, h - 22);
      ctx.fillStyle = "rgba(242,232,215,.05)";
      ctx.fillRect(field.x + i * laneW + 2, h - 42, laneW - 4, 3);
      if (state.lanePress[i] > 0) {
        ctx.fillStyle = "rgba(233,189,103,.8)";
        ctx.fillRect(field.x + i * laneW + 2, h - 42, laneW - 4, 3);
      }
    }

    // hit line
    const lineGlow = ctx.createLinearGradient(field.x, 0, field.x + field.w, 0);
    lineGlow.addColorStop(0, "rgba(233,189,103,0)");
    lineGlow.addColorStop(0.2, "rgba(233,189,103,.9)");
    lineGlow.addColorStop(0.8, "rgba(233,189,103,.9)");
    lineGlow.addColorStop(1, "rgba(233,189,103,0)");
    ctx.strokeStyle = lineGlow;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(field.x, hitY); ctx.lineTo(field.x + field.w, hitY); ctx.stroke();
    ctx.strokeStyle = "rgba(233,189,103,.16)";
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(field.x, hitY); ctx.lineTo(field.x + field.w, hitY); ctx.stroke();

    // notes
    const noteH = w < 720 ? 15 : 17;
    for (const note of state.notes) {
      if (note.hit || note.missed) continue;
      if (state.mode !== "running") continue;
      const dt = note.time - state.elapsed;
      if (dt > APPROACH + 0.2 || dt < -0.2) continue;
      const x = field.x + laneW * (note.lane + 0.5);
      const y = hitY - (dt / APPROACH) * (hitY - 26);
      const alpha = Math.max(0, Math.min(1, (APPROACH - dt) * 3));
      const nw = laneW * 0.62;
      const nh = noteH;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.shadowColor = "rgba(233,189,103,.6)";
      ctx.shadowBlur = 16;
      const ng = ctx.createLinearGradient(0, y - nh / 2, 0, y + nh / 2);
      ng.addColorStop(0, "#f6e2b4");
      ng.addColorStop(1, "#dfa94d");
      ctx.fillStyle = ng;
      roundRect(ctx, x - nw / 2, y - nh / 2, nw, nh, 3);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(11,15,19,.22)";
      ctx.fillRect(x - nw / 2 + 4, y + nh / 2 - 3, nw - 8, 1);
      ctx.restore();
    }

    // particles
    for (const p of state.particles) {
      const k = 1 - p.age / p.life;
      ctx.globalAlpha = k * 0.9;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(field.x + field.w / 2 + p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // judgement
    if (state.judgement) {
      const age = (now - state.judgement.at) / 1000;
      if (age < 0.55) {
        const j = JUDGEMENTS[state.judgement.key];
        const alpha = Math.min(1, (0.55 - age) * 3);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = j.color;
        ctx.font = "500 12px 'SFMono-Regular', 'Roboto Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillText(j.label.toUpperCase(), field.x + field.w / 2, hitY - 56 - age * 22);
        ctx.globalAlpha = 1;
      }
    }

    // countdown
    if (state.mode === "running" && state.elapsed < 0) {
      const n = Math.ceil(-state.elapsed);
      ctx.fillStyle = "rgba(11,15,19,.45)";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#e9bd67";
      ctx.font = "400 84px 'Instrument Serif', Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillText(String(n), w / 2, h / 2 + 24);
      ctx.fillStyle = "rgba(242,232,215,.55)";
      ctx.font = "500 9px 'SFMono-Regular', 'Roboto Mono', monospace";
      ctx.fillText("READY", w / 2, h / 2 + 58);
    }

    // idle decoration
    if (state.mode === "idle") {
      ctx.fillStyle = "rgba(242,232,215,.05)";
      ctx.font = "400 100px 'Instrument Serif', Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillText("TOM", w / 2, h * 0.45);
      ctx.fillStyle = "rgba(233,189,103,.42)";
      ctx.font = "500 10px 'SFMono-Regular', 'Roboto Mono', monospace";
      ctx.fillText("THE CAT CONCERTO · 1947", w / 2, h * 0.53);
    }
  }

  canvas.addEventListener("pointerdown", (event) => {
    if (state.mode !== "running") return;
    event.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const field = fieldRect();
    const x = event.clientX - rect.left;
    const lane = Math.floor((x - field.x) / (field.w / 4));
    if (lane >= 0 && lane < 4) hitLane(lane);
  });

  window.addEventListener("keydown", (event) => {
    if (state.mode !== "running") return;
    const index = LANE_KEYS.indexOf(event.key.toLowerCase());
    if (index === -1) return;
    event.preventDefault();
    hitLane(index);
  });

  startBtn.addEventListener("click", start);
  againBtn.addEventListener("click", start);
  closeBtn.addEventListener("click", () => {
    result.classList.remove("is-visible");
    setTimeout(() => { result.hidden = true; }, 280);
    cover.classList.remove("is-hidden");
    state.mode = "idle";
    draw(performance.now());
  });

  document.addEventListener("visibilitychange", () => {
    if (state.mode !== "running") return;
    if (document.hidden) {
      state.pausedAt = performance.now();
    } else if (state.pausedAt) {
      state.startAt += performance.now() - state.pausedAt;
      state.pausedAt = 0;
      state.lastFrame = performance.now();
      cancelAnimationFrame(state.raf);
      state.raf = requestAnimationFrame(loop);
    }
  });

  resize();
  draw(performance.now());

  return {
    start,
    debug: state,
    stop() {
      cancelAnimationFrame(state.raf);
      state.mode = "idle";
    }
  };
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function formatScore(n) {
  return String(Math.max(0, Math.round(n))).padStart(6, "0");
}

/* =========================================================
   Tom Cat — Character Study No. 001
   UI orchestration, mood engine, and page boot.
   ========================================================= */

import { SoundEngine } from "./audio.js?v=paper2";

const MOODS = {
  smug: {
    index: "01 / 05",
    name: "Smug",
    desc: "Fresh from a plan that definitely worked. Ask him. He will explain.",
    mischief: 74,
    charm: 81,
    signature: "Tail: slow victory sweep. Eyes: half-closed, fully judgmental.",
    color: "#e9bd67"
  },
  scheming: {
    index: "02 / 05",
    name: "Scheming",
    desc: "Blueprints out. Measuring tape out. Something deeply unfair is about to happen to a mouse.",
    mischief: 96,
    charm: 63,
    signature: "Tail: precise metronome. Eyes: narrowed to a hypothesis.",
    color: "#79b5ad"
  },
  starving: {
    index: "03 / 05",
    name: "Starving",
    desc: "The fridge is in sight. Manners are not. This is the most honest Tom gets.",
    mischief: 88,
    charm: 42,
    signature: "Tail: rigid and radar-locked. Eyes: dinner-plate diameter.",
    color: "#e0a15b"
  },
  soft: {
    index: "04 / 05",
    name: "Soft",
    desc: "Off duty. No trap, no scheme. Just a cat and a patch of afternoon light.",
    mischief: 22,
    charm: 97,
    signature: "Tail: curled around his own feet. Eyes: warm, unguarded, briefly trustworthy.",
    color: "#e9a8b4"
  },
  feral: {
    index: "05 / 05",
    name: "Feral",
    desc: "Somewhere between genius and weather event. The plan is now mostly momentum.",
    mischief: 99,
    charm: 34,
    signature: "Tail: overloaded. Eyes: all pupil, no supervision.",
    color: "#e3523f"
  }
};

const QUOTES = [
  "Mrrp.",
  "I meant to miss.",
  "The mouse is a colleague.",
  "Nine lives. Eight failed plans.",
  "Do not touch the piano.",
  "I was not sleeping. I was plotting.",
  "This is all part of the plan.",
  "He started it. Probably.",
  "I allow him to win. It is a lifestyle."
];

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const sound = new SoundEngine();
let stage = null;
let game = null;
let tomChase = null;
let currentMood = "smug";
let quoteIndex = 0;
let voiceTimer = 0;
let copyTimer = 0;

/* ---------------------------------------------------------
   Boot
--------------------------------------------------------- */
document.body.classList.add("is-loading", "dock-pending");

async function boot() {
  setupLoader();
  setupHeader();
  setupReveal();
  setupNav();
  setupSound();
  setupSkills();
  setupReel();
  setupMoodPicker();
  setupStageHint();
  setupVoice();

  // Load the 3D scene defensively so one WebGL failure cannot strand the page.
  const stageCanvas = $("#stage");
  if (stageCanvas) {
    try {
      const module = await import("./scene.js?v=paper2");
      stage = module.createStage(stageCanvas, { onSpeak: speak });
      stage.setMood(currentMood);
      window.__tom = stage;
    } catch (error) {
      console.warn("3D stage unavailable:", error);
      document.querySelector(".hero")?.classList.add("no-webgl");
      mountHeroFallback();
    }
  }

  try {
    const module = await import("./game.js?v=paper2");
    game = module.initGame(sound, {
      onFinish: ({ rank }) => {
        if (rank === "S" || rank === "A") stage?.celebrate();
      }
    });
    window.__game = game;
  } catch (error) {
    console.warn("Game unavailable:", error);
    const start = $("#startGame");
    if (start) {
      start.disabled = true;
      start.textContent = "Stage unavailable";
    }
  }

  try {
    const chaseModule = await import("./chase.js?v=paper2");
    tomChase = chaseModule.initTomChase(sound, {
      onFinish: ({ rank }) => {
        if (rank === "S" || rank === "A") stage?.celebrate();
      },
      onCatch: () => {
        stage?.setMood?.("feral");
      }
    });
    window.__tomChase = tomChase;
  } catch (error) {
    console.warn("Chase game unavailable:", error);
    const start = $("#startChase");
    if (start) {
      start.disabled = true;
      start.textContent = "Kitchen unavailable";
    }
  }

  await finishLoading();
}

function setupLoader() {
  const bar = $("#loadBar");
  if (bar) bar.style.width = "18%";
  requestAnimationFrame(() => { if (bar) bar.style.width = "44%"; });
}

async function finishLoading() {
  const bar = $("#loadBar");
  const loader = $("#loader");

  const fonts = document.fonts && document.fonts.ready
    ? Promise.race([document.fonts.ready, sleep(1300)])
    : sleep(400);

  await fonts;
  if (bar) bar.style.width = "82%";
  await sleep(220);
  if (bar) bar.style.width = "100%";
  await sleep(380);

  document.body.classList.remove("is-loading");
  document.body.classList.add("is-ready");
  loader?.classList.add("is-done");
  window.setTimeout(() => loader?.remove(), 900);

  // Wait for the hero entrance, then gently invite interaction.
  window.setTimeout(() => {
    const hint = $("#stageHint");
    if (hint && !reducedMotion) hint.classList.add("is-alive");
  }, 1500);
}

function sleep(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/* ---------------------------------------------------------
   Header, reveal, nav
--------------------------------------------------------- */
function setupHeader() {
  const header = $("#siteHeader");
  if (!header) return;
  let ticking = false;
  const update = () => {
    header.classList.toggle("is-scrolled", window.scrollY > 24);
    document.body.classList.toggle("dock-pending", window.scrollY < 320);
    ticking = false;
  };
  window.addEventListener("scroll", () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  }, { passive: true });
  update();
}

function setupReveal() {
  const nodes = $$("[data-reveal]");
  if (!nodes.length) return;

  if (reducedMotion || !("IntersectionObserver" in window)) {
    nodes.forEach((node) => node.classList.add("is-visible"));
    return;
  }

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-visible");
      observer.unobserve(entry.target);
    });
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });

  nodes.forEach((node) => observer.observe(node));
}

function setupNav() {
  const links = $$('.site-nav a[href^="#"], .mobile-dock a[href^="#"]');
  const sections = $$("main section[id]");
  if (!links.length || !sections.length) return;

  const setActive = (id) => {
    links.forEach((link) => {
      link.classList.toggle("is-active", link.getAttribute("href") === `#${id}`);
    });
  };

  if ("IntersectionObserver" in window) {
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) setActive(entry.target.id);
      });
    }, { rootMargin: "-42% 0px -52% 0px", threshold: 0 });

    sections.forEach((section) => spy.observe(section));
  }
}

/* ---------------------------------------------------------
   Sound
--------------------------------------------------------- */
function setupSound() {
  const toggle = $("#soundToggle");
  const label = $("#soundLabel");
  if (!toggle) return;

  toggle.addEventListener("click", async () => {
    const on = await sound.toggle();
    toggle.setAttribute("aria-pressed", String(on));
    toggle.setAttribute("aria-label", on ? "Turn sound off" : "Turn sound on");
    if (label) label.textContent = on ? "Sound on" : "Sound off";
    if (on) sound.meow();
  });

  // Browsers block audio before a user gesture, so sound starts on the
  // first tap/click anywhere (the toggle handles its own clicks).
  const enableOnFirstGesture = async (event) => {
    if (event.target.closest?.("#soundToggle")) return;
    if (sound.enabled) return;
    await sound.enable();
    toggle.setAttribute("aria-pressed", "true");
    toggle.setAttribute("aria-label", "Turn sound off");
    if (label) label.textContent = "Sound on";
    window.removeEventListener("click", enableOnFirstGesture);
  };
  window.addEventListener("click", enableOnFirstGesture);
}

/* ---------------------------------------------------------
   Voice bubble
--------------------------------------------------------- */
function setupVoice() {
  // A quiet hello once the page has settled.
  window.setTimeout(() => {
    if (!reducedMotion) speak("Mrrp. You are early.");
  }, 5200);
}

function speak(line) {
  const bubble = $("#tomVoice");
  const text = $("#tomVoiceText");
  if (!bubble || !text) return;
  text.textContent = line || QUOTES[quoteIndex++ % QUOTES.length];
  bubble.classList.add("is-visible");
  if (sound.enabled) sound.meow();
  window.clearTimeout(voiceTimer);
  voiceTimer = window.setTimeout(() => bubble.classList.remove("is-visible"), 3400);
}

function setupStageHint() {
  const hint = $("#stageHint");
  const canvas = $("#stage");
  if (!hint || !canvas) return;
  const dismiss = () => {
    hint.style.transition = "opacity .5s ease";
    hint.style.opacity = "0";
  };
  canvas.addEventListener("pointerdown", dismiss, { once: true });
}

function mountHeroFallback() {
  const hero = $(".hero");
  const art = $(".portrait__art");
  if (!hero || !art) return;

  const wrap = document.createElement("div");
  wrap.className = "hero__fallback";
  wrap.setAttribute("aria-hidden", "true");
  const clone = art.cloneNode(true);
  clone.removeAttribute("role");
  clone.removeAttribute("aria-labelledby");
  clone.querySelectorAll("title, desc").forEach((node) => node.remove());
  const container = document.createElement("div");
  container.className = "portrait__frame";
  container.style.transform = "rotate(-2deg)";
  container.appendChild(clone);
  wrap.appendChild(container);
  hero.appendChild(wrap);
}

/* ---------------------------------------------------------
   Mood engine
--------------------------------------------------------- */
function setupMoodPicker() {
  const picker = $(".mood-picker");
  const buttons = $$(".mood");
  if (!picker || !buttons.length) return;

  const params = new URLSearchParams(window.location.search);
  const initial = params.get("vibe");
  if (initial && MOODS[initial]) currentMood = initial;
  applyMood(currentMood, false);
  setChecked(currentMood);

  buttons.forEach((button) => {
    button.addEventListener("click", () => selectMood(button.dataset.mood));
    button.addEventListener("keydown", (event) => {
      const keys = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"];
      if (!keys.includes(event.key)) return;
      event.preventDefault();
      const dir = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1;
      const i = buttons.indexOf(button);
      const next = buttons[(i + dir + buttons.length) % buttons.length];
      next.focus();
      selectMood(next.dataset.mood);
    });
  });

  $("#surpriseMood")?.addEventListener("click", () => {
    const options = Object.keys(MOODS).filter((key) => key !== currentMood);
    selectMood(options[Math.floor(Math.random() * options.length)]);
  });

  $("#copyVibe")?.addEventListener("click", copyVibe);
}

function setChecked(mood) {
  $$(".mood").forEach((button) => {
    button.setAttribute("aria-checked", String(button.dataset.mood === mood));
  });
}

function selectMood(mood) {
  if (!MOODS[mood] || mood === currentMood) {
    applyMood(mood, true);
    setChecked(mood);
    return;
  }
  currentMood = mood;
  setChecked(mood);
  applyMood(mood, true);
  stage?.setMood(mood);
  if (sound.enabled) sound.tick(mood === "feral" ? 320 : 640, 0.05, 0.035);
}

function applyMood(mood, animate) {
  const data = MOODS[mood];
  if (!data) return;

  document.documentElement.style.setProperty("--mood", data.color);

  const title = $("#vibeTitle");
  const desc = $("#vibeDesc");
  const index = $("#vibeIndex");
  const signature = $("#vibeSignature");
  const mischiefValue = $("#mischiefValue");
  const charmValue = $("#charmValue");
  const mischiefBar = $("#mischiefBar");
  const charmBar = $("#charmBar");
  const readout = $("#vibeReadout");

  if (index) index.textContent = data.index;
  if (title) title.textContent = data.name;
  if (desc) desc.textContent = data.desc;
  if (signature) signature.textContent = data.signature;
  if (mischiefValue) mischiefValue.textContent = `${data.mischief}%`;
  if (charmValue) charmValue.textContent = `${data.charm}%`;
  if (mischiefBar) mischiefBar.style.width = `${data.mischief}%`;
  if (charmBar) charmBar.style.width = `${data.charm}%`;

  if (animate && readout) {
    readout.classList.remove("is-flipping");
    void readout.offsetWidth;
    readout.classList.add("is-flipping");
    window.setTimeout(() => readout.classList.remove("is-flipping"), 520);
  }
}

async function copyVibe() {
  const data = MOODS[currentMood];
  const label = $("#copyVibeLabel");
  const status = $("#copyStatus");
  const url = new URL(window.location.href);
  url.search = `?vibe=${currentMood}`;
  url.hash = "vibe";

  const text = `Tom Cat's current vibe: ${data.name}. Mischief ${data.mischief}%, charm ${data.charm}%. "${data.desc}" ${url.toString()}`;

  let copied = false;
  try {
    await navigator.clipboard.writeText(text);
    copied = true;
  } catch (error) {
    copied = legacyCopy(text);
  }

  if (label) label.textContent = copied ? "Copied" : "Copy the vibe";
  if (status) status.textContent = copied
    ? "Vibe copied. Tom pretends not to care."
    : "Copy blocked by the browser. The vibe remains intact.";

  window.clearTimeout(copyTimer);
  copyTimer = window.setTimeout(() => {
    if (label) label.textContent = "Copy the vibe";
    if (status) status.textContent = "";
  }, 2600);
}

function legacyCopy(text) {
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch (error) {
    return false;
  }
}

/* ---------------------------------------------------------
   Skills accordion
--------------------------------------------------------- */
function setupSkills() {
  const skills = $$("[data-skill]");
  if (!skills.length) return;

  skills.forEach((skill) => {
    const row = $(".skill__row", skill);
    const panel = $(".skill__panel", skill);
    if (!row || !panel) return;

    row.addEventListener("click", () => {
      const open = row.getAttribute("aria-expanded") === "true";
      if (open) {
        row.setAttribute("aria-expanded", "false");
        panel.hidden = true;
        skill.classList.remove("is-open");
        return;
      }

      skills.forEach((other) => {
        const otherRow = $(".skill__row", other);
        const otherPanel = $(".skill__panel", other);
        if (!otherRow || !otherPanel) return;
        otherRow.setAttribute("aria-expanded", "false");
        otherPanel.hidden = true;
        other.classList.remove("is-open");
      });

      row.setAttribute("aria-expanded", "true");
      panel.hidden = false;
      skill.classList.add("is-open");
      if (sound.enabled) sound.tick(720, 0.035, 0.028);
    });
  });

  const first = skills.find((skill) => $(".skill__row", skill)?.getAttribute("aria-expanded") === "true");
  first?.classList.add("is-open");
}

/* ---------------------------------------------------------
   Legacy reel
--------------------------------------------------------- */
function setupReel() {
  const reel = $("#reel");
  const prev = $("#reelPrev");
  const next = $("#reelNext");
  if (!reel) return;

  const step = () => {
    const card = reel.querySelector(".film");
    return card ? card.getBoundingClientRect().width + 18 : 320;
  };

  prev?.addEventListener("click", () => reel.scrollBy({ left: -step(), behavior: reducedMotion ? "auto" : "smooth" }));
  next?.addEventListener("click", () => reel.scrollBy({ left: step(), behavior: reducedMotion ? "auto" : "smooth" }));

  const update = () => {
    if (prev) prev.disabled = reel.scrollLeft < 8;
    if (next) next.disabled = reel.scrollLeft + reel.clientWidth >= reel.scrollWidth - 8;
  };
  reel.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update);
  update();
}

/* ---------------------------------------------------------
   Go
--------------------------------------------------------- */
boot();

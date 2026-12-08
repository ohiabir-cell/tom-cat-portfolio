import * as THREE from "../vendor/three.module.min.js";
import { buildTom } from "./tom-model.js";
import { GLTFLoader } from "../vendor/loaders/GLTFLoader.js";

const GOLD = 0xd9af62;

const MOODS = {
  smug:     { eye: 0.74, pupil: 1.00, brow: 0.10, head: 0.030, tail: 0.9, light: 0xffc27a, mouth: "smile", intensity: 7 },
  scheming: { eye: 0.54, pupil: 0.78, brow: 0.20, head: -0.025, tail: 1.3, light: 0x7fd3c5, mouth: "smile", intensity: 8 },
  starving: { eye: 1.10, pupil: 1.14, brow: -0.18, head: 0.055, tail: 1.5, light: 0xffa95e, mouth: "open", intensity: 9 },
  soft:     { eye: 1.14, pupil: 1.24, brow: -0.04, head: 0.085, tail: 0.6, light: 0xf3a6b0, mouth: "smile", intensity: 5 },
  feral:    { eye: 1.18, pupil: 0.44, brow: 0.30, head: -0.055, tail: 2.4, light: 0xff6a59, mouth: "grit", intensity: 12 }
};

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function createStage(canvas, options = {}) {
  const onSpeak = options.onSpeak || (() => {});
  const isMobile = () => canvas.clientWidth < 760;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: !isMobile(),
      powerPreference: "high-performance"
    });
  } catch (error) {
    throw new Error("WebGL unavailable");
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = !isMobile();
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
  const clock = new THREE.Clock();

  const world = new THREE.Group();
  scene.add(world);

  /* ---------------- platform ---------------- */
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(7, 64),
    new THREE.MeshStandardMaterial({ color: 0x10161b, roughness: 0.94, metalness: 0.05 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.002;
  floor.receiveShadow = true;
  world.add(floor);

  const contact = makeContactShadow();
  contact.position.set(0, 0.006, 0);
  contact.rotation.x = -Math.PI / 2;
  world.add(contact);

  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(1.82, 2.02, 0.22, 72),
    new THREE.MeshPhysicalMaterial({ color: 0x1b242b, roughness: 0.56, metalness: 0.18, clearcoat: 0.25 })
  );
  plinth.position.y = 0.11;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  world.add(plinth);

  const plinthTop = new THREE.Mesh(
    new THREE.CylinderGeometry(1.78, 1.78, 0.025, 72),
    new THREE.MeshStandardMaterial({ color: 0x25323a, roughness: 0.8 })
  );
  plinthTop.position.y = 0.225;
  plinthTop.receiveShadow = true;
  world.add(plinthTop);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.9, 0.012, 8, 120),
    new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.5 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.235;
  world.add(ring);

  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(2.35, 0.008, 6, 120),
    new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.16 })
  );
  halo.position.set(0, 2.15, -1.65);
  world.add(halo);

  /* ---------------- lights ---------------- */
  const hemi = new THREE.HemisphereLight(0xffe5c2, 0x1a2730, 1.3);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xffd6a3, 3.1);
  key.position.set(5, 8, 5.5);
  key.castShadow = !isMobile();
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -5;
  key.shadow.camera.right = 5;
  key.shadow.camera.top = 7;
  key.shadow.camera.bottom = -1;
  key.shadow.bias = -0.0015;
  scene.add(key);

  const fill = new THREE.DirectionalLight(0x8fc6c4, 1.35);
  fill.position.set(-5, 3, 4);
  scene.add(fill);

  const rim = new THREE.PointLight(0x65c3b8, 17, 14, 2);
  rim.position.set(-3.2, 4.2, -3.4);
  scene.add(rim);

  const moodLight = new THREE.PointLight(0xffc27a, 7, 9, 2);
  moodLight.position.set(2.2, 2.8, 2.6);
  scene.add(moodLight);

  /* ---------------- Tom ---------------- */
  const built = buildTom();
  const tom = built.group;
  tom.position.set(0, 0.23, 0);
  world.add(tom);

  const rig = built.rig;
  const bodyRig = rig.body;
  const headRig = rig.head;
  const eyeGroups = rig.eyes;
  const brows = rig.brows;
  const smile = rig.smile;
  const openMouth = rig.openMouth;
  const grit = rig.grit;
  const armRigs = rig.arms;
  const tail = rig.tail;

  /* ---------------- CC0 low-poly cat (hero trial) ----------------
     A licensed public-domain rigged cat (Vuena sample, assets/cat.glb),
     recoloured at runtime to Tom's grey-blue/white markings. It mirrors
     the procedural Tom's transform; the procedural model stays as an
     automatic fallback if the file fails to load. */
  let catWrap = null;
  let catMixer = null;
  const catActions = {};
  let catClip = "";
  const CAT_CLIPS = {
    smug: "idle", scheming: "idle_alt", starving: "eat", soft: "idle_alt", feral: "attack"
  };

  function recolorCatTexture(material) {
    const img = material.map?.image;
    if (!img || !img.width) return;
    const cnv = document.createElement("canvas");
    cnv.width = img.width;
    cnv.height = img.height;
    const cctx = cnv.getContext("2d");
    cctx.drawImage(img, 0, 0);
    const data = cctx.getImageData(0, 0, cnv.width, cnv.height);
    const px = data.data;
    const furDark = [78, 103, 134];
    const furLight = [132, 162, 194];
    for (let i = 0; i < px.length; i += 4) {
      const r = px[i], g = px[i + 1], b = px[i + 2];
      const nearWhite = r > 222 && g > 212 && b > 196;
      if (nearWhite) continue;
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const isOrange = r > 125 && g > 60 && g < 220 && b < 180 && r > b + 22;
      const isEyeGreen = g > r + 18 && g > b + 8 && r < 150 && g > 90;
      if (isOrange) {
        const t = THREE.MathUtils.clamp((lum - 80) / 150, 0, 1);
        px[i] = THREE.MathUtils.lerp(furDark[0], furLight[0], t);
        px[i + 1] = THREE.MathUtils.lerp(furDark[1], furLight[1], t);
        px[i + 2] = THREE.MathUtils.lerp(furDark[2], furLight[2], t);
      } else if (isEyeGreen) {
        const t = THREE.MathUtils.clamp(lum / 200, 0, 1);
        px[i] = THREE.MathUtils.lerp(52, 204, t);
        px[i + 1] = THREE.MathUtils.lerp(84, 216, t);
        px[i + 2] = THREE.MathUtils.lerp(48, 84, t);
      }
    }
    cctx.putImageData(data, 0, 0);
    const tex = new THREE.CanvasTexture(cnv);
    if ("colorSpace" in tex) tex.colorSpace = THREE.SRGBColorSpace;
    material.map = tex;
    material.needsUpdate = true;
  }

  function playCatClip(name) {
    const action = catActions[name];
    if (!action || catClip === name) return;
    catClip = name;
    for (const key of Object.keys(catActions)) {
      const a = catActions[key];
      if (key === name) {
        a.reset().fadeIn(0.25).play();
      } else if (a.isRunning()) {
        a.fadeOut(0.25);
      }
    }
  }

  function loadCat() {
    const loader = new GLTFLoader();
    loader.load(
      "assets/cat.glb",
      (gltf) => {
        try {
          const model = gltf.scene;
          model.traverse((obj) => {
            if (obj.name && obj.name.includes("LOD1")) obj.visible = false;
            if (obj.isMesh) {
              obj.castShadow = true;
              obj.receiveShadow = false;
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              for (const m of mats) {
                recolorCatTexture(m);
                m.roughness = 0.82;
                m.metalness = 0;
              }
            }
          });

          const box = new THREE.Box3().setFromObject(model);
          const size = box.getSize(new THREE.Vector3());
          const scale = 3.6 / Math.max(size.y, 0.001);
          model.scale.setScalar(scale);
          model.rotation.y = Math.PI; // GLB faces away from our camera by default
          const box2 = new THREE.Box3().setFromObject(model);
          const center = box2.getCenter(new THREE.Vector3());
          model.position.set(-center.x, -box2.min.y, -center.z);

          catWrap = new THREE.Group();
          catWrap.add(model);
          catWrap.position.set(tom.position.x, 0.23, 0);
          catWrap.visible = false;
          world.add(catWrap);

          catMixer = new THREE.AnimationMixer(model);
          for (const clip of gltf.animations || []) {
            const action = catMixer.clipAction(clip);
            action.setLoop(THREE.LoopRepeat, Infinity);
            catActions[clip.name] = action;
          }
          playCatClip("idle");

          // Swap in only once everything is ready.
          tom.visible = false;
          catWrap.visible = true;
          window.__catLoaded = true;
        } catch (error) {
          console.warn("CC0 cat setup failed, keeping procedural Tom:", error);
        }
      },
      undefined,
      (error) => console.warn("CC0 cat unavailable, keeping procedural Tom:", error)
    );
  }
  loadCat();

  smile.visible = true;
  openMouth.visible = false;
  grit.visible = false;

  /* ---------------- props ---------------- */
  const blueprint = makeBlueprint();
  blueprint.position.set(-2.15, 2.55, -0.95);
  blueprint.rotation.set(0.02, 0.36, 0.06);
  blueprint.visible = window.innerWidth > 900;
  world.add(blueprint);

  const trap = makeMousetrap();
  trap.position.set(2.12, 0.24, -0.15);
  trap.rotation.y = -0.55;
  trap.visible = window.innerWidth > 640;
  world.add(trap);

  const cheese = makeCheese();
  cheese.position.set(2.5, 0.36, 0.42);
  cheese.rotation.set(0.1, 0.5, -0.1);
  cheese.visible = window.innerWidth > 640;
  world.add(cheese);

  // floating dust
  const dust = makeDust();
  world.add(dust);

  /* ---------------- interaction ---------------- */
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const pointerSmooth = new THREE.Vector2();
  let dragging = false;
  let lastX = 0;
  let targetYaw = 0;
  let currentYaw = 0;
  let moved = 0;
  let waveUntil = 0;
  let celebrateUntil = 0;
  let blinkAt = 2.5;
  let blinkStart = -1;
  let earTwitchAt = 6;
  let earTwitchStart = -1;
  let mood = "smug";
  let moodTarget = { ...MOODS.smug };
  let moodCurrent = { ...MOODS.smug, color: new THREE.Color(MOODS.smug.light) };
  let targetMoodLight = new THREE.Color(MOODS.smug.light);
  let time = 0;

  const quotes = [
    "Mrrp.",
    "I meant to miss.",
    "The mouse is a colleague.",
    "Nine lives. Eight failed plans.",
    "Do not touch the piano.",
    "I was not sleeping. I was plotting.",
    "This is all part of the plan.",
    "He started it. Probably."
  ];
  let quoteIndex = 0;

  function setPointerFromEvent(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  function onPointerDown(event) {
    if (event.button !== undefined && event.button !== 0) return;
    dragging = true;
    moved = 0;
    lastX = event.clientX;
    canvas.classList.add("is-grabbing");
    canvas.setPointerCapture?.(event.pointerId);
    setPointerFromEvent(event);
  }

  function onPointerMove(event) {
    setPointerFromEvent(event);
    if (!dragging) return;
    const dx = event.clientX - lastX;
    lastX = event.clientX;
    moved += Math.abs(dx);
    targetYaw = THREE.MathUtils.clamp(targetYaw + dx * 0.006, -0.62, 0.62);
  }

  function onPointerUp(event) {
    if (!dragging) return;
    dragging = false;
    canvas.classList.remove("is-grabbing");
    canvas.releasePointerCapture?.(event.pointerId);

    if (moved < 7) {
      setPointerFromEvent(event);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObject(tom, true);
      if (hits.length) {
        react();
      }
    }
  }

  function react() {
    waveUntil = time + 1.7;
    blinkStart = time;
    targetYaw = THREE.MathUtils.clamp(targetYaw + 0.055, -0.62, 0.62);
    const line = quotes[quoteIndex % quotes.length];
    quoteIndex++;
    onSpeak(line);
  }

  function celebrate() {
    celebrateUntil = time + 2.4;
    waveUntil = time + 1.9;
    blinkStart = time;
  }

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("pointerleave", () => {
    if (!dragging) {
      pointerSmooth.x *= 0.5;
      pointerSmooth.y *= 0.5;
    }
  });

  /* ---------------- layout ---------------- */
  function layout() {
    const width = canvas.clientWidth || canvas.parentElement.clientWidth;
    const height = canvas.clientHeight || canvas.parentElement.clientHeight;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, width < 760 ? 1.5 : 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;

    if (width > 900) {
      tom.position.x = 1.55;
      camera.position.set(0, 2.46, 7.85);
      camera.lookAt(0.78, 2.18, 0);
    } else {
      tom.position.x = 0;
      const aspect = width / height;
      const distance = aspect > 1.2 ? 8.05 : 7.75;
      camera.position.set(0, 2.42, distance);
      camera.lookAt(0, 2.2, 0);
    }
    if (catWrap) {
      catWrap.position.x = tom.position.x;
      catWrap.position.y = tom.position.y;
    }
    camera.updateProjectionMatrix();

    blueprint.visible = width > 980;
    trap.visible = width > 700;
    cheese.visible = width > 700;
    renderer.shadowMap.enabled = width > 760;
    key.castShadow = width > 760;
  }

  new ResizeObserver(layout).observe(canvas.parentElement || canvas);
  window.addEventListener("orientationchange", () => setTimeout(layout, 150));

  /* ---------------- mood ---------------- */
  function setMood(name) {
    if (!MOODS[name]) return;
    mood = name;
    moodTarget = { ...MOODS[name] };
    moodCurrent.mouth = MOODS[name].mouth;
    targetMoodLight = new THREE.Color(MOODS[name].light);
    blinkStart = time;
    if (mood !== "smug") targetYaw = THREE.MathUtils.clamp(targetYaw + 0.02, -0.62, 0.62);
  }

  /* ---------------- animation ---------------- */
  function updateTom(dt) {
    const speed = moodCurrent.tail;
    const blinkPhase = blinkStart >= 0 ? time - blinkStart : 10;
    const blinking = blinkPhase < 0.16 ? Math.sin((blinkPhase / 0.16) * Math.PI) : 0;
    const eyeOpen = moodCurrent.eye * (1 - blinking * 0.94);

    for (const eye of eyeGroups) {
      eye.scale.y = eyeOpen;
      const pupil = eye.userData.pupil;
      pupil.scale.set(
        moodCurrent.pupil,
        1 + (moodCurrent.pupil - 1) * 0.7,
        1
      );
      const look = 1 - Math.pow(0.006, dt);
      pupil.position.x = THREE.MathUtils.lerp(pupil.position.x, pointerSmooth.x * 0.020, look);
      pupil.position.y = THREE.MathUtils.lerp(pupil.position.y, 0.004 + pointerSmooth.y * 0.012, look);
    }

    for (const { pivot, side, base } of brows) {
      const target = base + side * moodCurrent.brow * 0.6;
      pivot.rotation.z = THREE.MathUtils.lerp(pivot.rotation.z, target, 1 - Math.pow(0.001, dt));
    }

    smile.visible = moodCurrent.mouth === "smile";
    openMouth.visible = moodCurrent.mouth === "open";
    grit.visible = moodCurrent.mouth === "grit";

    const breathe = reduced ? 0 : Math.sin(time * 1.55) * 0.008;
    headRig.position.y = rig.headBaseY + (reduced ? 0 : Math.sin(time * 1.55 + 0.4) * 0.012);
    headRig.rotation.z = THREE.MathUtils.lerp(headRig.rotation.z, moodCurrent.head, 1 - Math.pow(0.002, dt));
    headRig.rotation.x = THREE.MathUtils.lerp(headRig.rotation.x, -pointerSmooth.y * 0.055, 1 - Math.pow(0.002, dt));
    headRig.rotation.y = THREE.MathUtils.lerp(headRig.rotation.y, pointerSmooth.x * 0.10, 1 - Math.pow(0.002, dt));
    headRig.scale.y = 1 + breathe;

    bodyRig.scale.y = 1 + breathe * 0.5;
    bodyRig.position.y = -breathe * 0.8;

    // ears
    const twitchPhase = earTwitchStart >= 0 ? time - earTwitchStart : 10;
    const twitch = twitchPhase < 0.25 ? Math.sin((twitchPhase / 0.25) * Math.PI) : 0;
    const leftEar = rig.ears.left;
    const rightEar = rig.ears.right;
    if (leftEar) leftEar.rotation.z = leftEar.userData.baseZ + twitch * 0.16;
    if (rightEar) rightEar.rotation.z = rightEar.userData.baseZ - twitch * 0.1;

    // arms and wave
    const waving = time < waveUntil;
    const waveT = time * 14;
    const left = armRigs.left;
    const right = armRigs.right;

    if (left) {
      left.shoulder.rotation.z = THREE.MathUtils.lerp(left.shoulder.rotation.z, left.baseZ, 1 - Math.pow(0.03, dt));
      left.elbow.rotation.z = THREE.MathUtils.lerp(left.elbow.rotation.z, left.baseElbow, 1 - Math.pow(0.03, dt));
    }
    if (right) {
      const targetShoulder = waving ? 2.30 : right.baseZ;
      const targetElbow = waving ? 0.48 + Math.sin(waveT) * 0.26 : right.baseElbow;
      right.shoulder.rotation.z = THREE.MathUtils.lerp(right.shoulder.rotation.z, targetShoulder, 1 - Math.pow(0.004, dt));
      right.elbow.rotation.z = THREE.MathUtils.lerp(right.elbow.rotation.z, targetElbow, 1 - Math.pow(0.004, dt));
      right.shoulder.rotation.x = waving ? Math.sin(waveT * 0.5) * 0.18 : 0;
    }

    // tail
    const tailBoost = waving ? 1.8 : 1;
    tail.rotation.y = Math.sin(time * 0.9 * speed) * 0.22 * (reduced ? 0.4 : 1);
    tail.rotation.z = Math.sin(time * 0.6 * speed + 1.2) * 0.05;
    tail.rotation.x = Math.sin(time * 0.45 * speed * tailBoost) * 0.04;

    // yaw, lean, bounce
    currentYaw = THREE.MathUtils.lerp(currentYaw, targetYaw, 1 - Math.pow(0.004, dt));
    const idleYaw = reduced ? 0 : Math.sin(time * 0.33) * 0.018;
    tom.rotation.y = currentYaw + idleYaw;
    const celebrating = time < celebrateUntil;
    tom.position.y = 0.23 + (celebrating ? Math.abs(Math.sin((celebrateUntil - time) * 8)) * 0.075 : 0);
    tom.rotation.z = reduced ? 0 : Math.sin(time * 0.7) * 0.006;

    // mood values
    const k = 1 - Math.pow(0.002, dt);
    moodCurrent.eye = THREE.MathUtils.lerp(moodCurrent.eye, moodTarget.eye, k);
    moodCurrent.pupil = THREE.MathUtils.lerp(moodCurrent.pupil, moodTarget.pupil, k);
    moodCurrent.brow = THREE.MathUtils.lerp(moodCurrent.brow, moodTarget.brow, k);
    moodCurrent.head = THREE.MathUtils.lerp(moodCurrent.head, moodTarget.head, k);
    moodCurrent.tail = THREE.MathUtils.lerp(moodCurrent.tail, moodTarget.tail, k);
    moodCurrent.intensity = THREE.MathUtils.lerp(moodCurrent.intensity, moodTarget.intensity, k);
    moodLight.color.lerp(targetMoodLight, k);
    moodLight.intensity = moodCurrent.intensity;

    // CC0 cat mirrors the procedural transform and acts out the mood.
    if (catWrap && catMixer) {
      catWrap.position.set(tom.position.x, tom.position.y, tom.position.z);
      catWrap.rotation.copy(tom.rotation);
      if (time < celebrateUntil && catActions.jump) playCatClip("jump");
      else if (time < waveUntil && catActions.call) playCatClip("call");
      else playCatClip(CAT_CLIPS[mood] || "idle");
      catMixer.update(reduced ? dt * 0.35 : dt);
    }

    // props
    if (blueprint.visible) {
      blueprint.position.y = 2.55 + (reduced ? 0 : Math.sin(time * 0.8 + 1) * 0.035);
      blueprint.rotation.z = 0.06 + (reduced ? 0 : Math.sin(time * 0.6) * 0.012);
    }
    if (cheese.visible) {
      cheese.rotation.y = 0.5 + (reduced ? 0 : Math.sin(time * 0.55) * 0.08);
    }
    if (dust) {
      dust.rotation.y = time * 0.02;
      dust.position.y = Math.sin(time * 0.25) * 0.08;
    }

    // blink / twitch scheduling
    if (time > blinkAt && blinkPhase > 0.3) {
      blinkStart = time;
      blinkAt = time + 2.6 + Math.random() * 3.4;
    }
    if (time > earTwitchAt && twitchPhase > 0.4) {
      earTwitchStart = time;
      earTwitchAt = time + 5 + Math.random() * 7;
    }
  }

  function animate() {
    if (document.hidden) {
      clock.getDelta();
      requestAnimationFrame(animate);
      return;
    }
    const dt = Math.min(clock.getDelta(), 0.05);
    time += dt;
    pointerSmooth.lerp(pointer, 1 - Math.pow(0.002, dt));
    updateTom(dt);
    renderer.render(scene, camera);
    requestAnimationFrame(animate);
  }

  layout();
  setMood("smug");
  updateTom(0.016);
  renderer.render(scene, camera);
  requestAnimationFrame(animate);

  return {
    setMood,
    react,
    celebrate,
    resize: layout,
    debug: { scene, camera, renderer, tom, world, rig, getCat: () => catWrap },
    dispose() {
      renderer.dispose();
      window.removeEventListener("orientationchange", layout);
    }
  };
}

/* ---------------------------------------------------------
   Geometry / texture helpers
--------------------------------------------------------- */
function makeContactShadow() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
  g.addColorStop(0, "rgba(0,0,0,.62)");
  g.addColorStop(0.45, "rgba(0,0,0,.30)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 2.3),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  return mesh;
}

function makeBlueprint() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 368;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#e8dfcc";
  ctx.fillRect(0, 0, 512, 368);

  ctx.strokeStyle = "rgba(66, 106, 122, .22)";
  ctx.lineWidth = 1;
  for (let x = 24; x < 512; x += 24) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 368); ctx.stroke();
  }
  for (let y = 24; y < 368; y += 24) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
  }

  ctx.strokeStyle = "#334d59";
  ctx.lineWidth = 3;
  ctx.strokeRect(42, 74, 300, 190);
  ctx.beginPath();
  ctx.moveTo(42, 264); ctx.lineTo(342, 264);
  ctx.moveTo(70, 300); ctx.lineTo(330, 300);
  ctx.stroke();

  ctx.fillStyle = "#334d59";
  ctx.font = "700 15px monospace";
  ctx.fillText("TRAP No. 47", 42, 48);
  ctx.font = "11px monospace";
  ctx.fillText("PLAN / ELEVATION", 42, 64);
  ctx.fillText("SCALE 1:12", 368, 48);
  ctx.fillText("REV. C", 368, 64);

  ctx.strokeStyle = "#a74639";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(90, 240); ctx.lineTo(150, 160); ctx.lineTo(240, 160); ctx.lineTo(300, 230);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(195, 155, 36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(120, 220); ctx.lineTo(160, 190); ctx.lineTo(205, 210);
  ctx.stroke();

  ctx.strokeStyle = "rgba(51, 77, 89, .55)";
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(360, 120); ctx.lineTo(470, 120); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(360, 140); ctx.lineTo(440, 140); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(360, 160); ctx.lineTo(458, 160); ctx.stroke();

  ctx.fillStyle = "#a74639";
  ctx.beginPath(); ctx.arc(455, 282, 20, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#e8dfcc";
  ctx.font = "700 10px monospace";
  ctx.textAlign = "center";
  ctx.fillText("APPROVED", 455, 285);
  ctx.textAlign = "left";

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const group = new THREE.Group();
  const backing = new THREE.Mesh(
    new THREE.BoxGeometry(1.46, 1.08, 0.035),
    new THREE.MeshStandardMaterial({ color: 0x2a3035, roughness: 0.8 })
  );
  group.add(backing);
  const paper = new THREE.Mesh(
    new THREE.PlaneGeometry(1.38, 1.0),
    new THREE.MeshBasicMaterial({ map: tex })
  );
  paper.position.z = 0.021;
  group.add(paper);
  return group;
}

function makeMousetrap() {
  const group = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x8d5e3b, roughness: 0.82 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x9ba3a4, metalness: 0.8, roughness: 0.38 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.07, 0.56), wood);
  base.position.y = 0.035;
  base.castShadow = true;
  group.add(base);

  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.72, 8), metal);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 0.2, 0.12);
  bar.castShadow = true;
  group.add(bar);

  for (const side of [-1, 1]) {
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.1, 10), metal);
    hinge.rotation.z = Math.PI / 2;
    hinge.position.set(side * 0.33, 0.12, 0.11);
    group.add(hinge);
  }

  const spring = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.015, 6, 16), metal);
  spring.rotation.y = Math.PI / 2;
  spring.position.set(0, 0.12, 0.11);
  group.add(spring);

  return group;
}

function makeCheese() {
  const group = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0.52, 0);
  shape.lineTo(0.26, 0.34);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.28, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 });
  geo.center();
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xf1c453, roughness: 0.6, clearcoat: 0.25 });
  const cheese = new THREE.Mesh(geo, mat);
  cheese.castShadow = true;
  group.add(cheese);

  const holeMat = new THREE.MeshStandardMaterial({ color: 0x8c6a2a, roughness: 0.9 });
  for (const [x, y, z, s] of [[0.12, 0.08, 0.16, 0.045], [-0.06, -0.05, 0.16, 0.032], [0.13, -0.03, -0.16, 0.036]]) {
    const hole = new THREE.Mesh(new THREE.SphereGeometry(s, 10, 8), holeMat);
    hole.position.set(x, y, z);
    group.add(hole);
  }
  return group;
}

function makeDust() {
  const count = reduced ? 20 : 52;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const radius = 1.4 + Math.random() * 2.8;
    const angle = Math.random() * Math.PI * 2;
    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = 0.3 + Math.random() * 4.1;
    positions[i * 3 + 2] = Math.sin(angle) * radius * 0.6 - 0.4;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xf1d9a8,
    size: 0.024,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  return new THREE.Points(geo, mat);
}

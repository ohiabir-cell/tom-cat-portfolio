import * as THREE from "../vendor/three.module.min.js";

const FUR = 0x7489a0;
const FUR_DARK = 0x62778d;
const WHITE = 0xf1e8d9;
const INK = 0x232326;
const PINK = 0xd89a96;
const IRIS = 0xc7d653;
const RED = 0xc8493d;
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

  /* ---------------- materials ---------------- */
  const furMat = new THREE.MeshPhysicalMaterial({
    color: FUR, roughness: 0.62, clearcoat: 0.18, clearcoatRoughness: 0.5
  });
  const furDarkMat = new THREE.MeshPhysicalMaterial({
    color: FUR_DARK, roughness: 0.7, clearcoat: 0.12, clearcoatRoughness: 0.6
  });
  const whiteMat = new THREE.MeshPhysicalMaterial({
    color: WHITE, roughness: 0.78, clearcoat: 0.1, clearcoatRoughness: 0.7
  });
  const inkMat = new THREE.MeshStandardMaterial({ color: INK, roughness: 0.45 });
  const irisMat = new THREE.MeshPhysicalMaterial({ color: IRIS, roughness: 0.25, clearcoat: 1 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x0b0c0d, roughness: 0.3 });
  const pinkMat = new THREE.MeshStandardMaterial({ color: PINK, roughness: 0.8 });
  const redMat = new THREE.MeshPhysicalMaterial({ color: RED, roughness: 0.55, clearcoat: 0.4 });
  const goldMat = new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.35, metalness: 0.65 });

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
  const tom = new THREE.Group();
  tom.position.set(0, 0.23, 0);
  world.add(tom);

  const bodyRig = new THREE.Group();
  tom.add(bodyRig);

  const torso = new THREE.Mesh(makeBodyGeometry(), furMat);
  torso.position.y = 0.82;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyRig.add(torso);

  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 24), whiteMat);
  chest.position.set(0, 1.42, 0.35);
  chest.scale.set(0.92, 1.35, 0.62);
  chest.castShadow = true;
  bodyRig.add(chest);

  // legs
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.155, 0.38, 6, 12), furMat);
    leg.position.set(side * 0.29, 0.58, 0.02);
    leg.castShadow = true;
    bodyRig.add(leg);

    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 16), whiteMat);
    foot.position.set(side * 0.29, 0.17, 0.14);
    foot.scale.set(1.08, 0.58, 1.45);
    foot.castShadow = true;
    bodyRig.add(foot);
  }

  // tail
  const tail = new THREE.Group();
  tail.position.set(-0.3, 1.15, -0.45);
  bodyRig.add(tail);

  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.17, 0.3, 0.03),
    new THREE.Vector3(-0.36, 0.62, 0.06),
    new THREE.Vector3(-0.52, 0.95, 0.05),
    new THREE.Vector3(-0.5, 1.22, 0),
    new THREE.Vector3(-0.32, 1.4, -0.05)
  ]);
  const tailMesh = new THREE.Mesh(
    new THREE.TubeGeometry(tailCurve, 28, 0.075, 8, false),
    furMat
  );
  tailMesh.castShadow = true;
  tail.add(tailMesh);

  const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.088, 16, 12), whiteMat);
  tailTip.position.copy(tailCurve.getPoint(1));
  tailTip.castShadow = true;
  tail.add(tailTip);

  // arms
  const armRigs = {};
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.59, 2.24, 0.05);
    shoulder.rotation.z = side < 0 ? -0.12 : 0.12;
    bodyRig.add(shoulder);

    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.2, 5, 12), furMat);
    upper.position.y = -0.18;
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.37;
    elbow.rotation.z = side < 0 ? 0.16 : -0.16;
    shoulder.add(elbow);

    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.10, 0.2, 5, 12), furMat);
    fore.position.y = -0.17;
    fore.castShadow = true;
    elbow.add(fore);

    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.145, 20, 14), whiteMat);
    paw.position.y = -0.37;
    paw.scale.set(1, 1.08, 1.18);
    paw.castShadow = true;
    elbow.add(paw);

    armRigs[side < 0 ? "left" : "right"] = { shoulder, elbow, paw, baseZ: shoulder.rotation.z, baseElbow: elbow.rotation.z };
  }

  // head
  const headRig = new THREE.Group();
  headRig.position.set(0, 2.99, 0);
  bodyRig.add(headRig);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.68, 40, 30), furMat);
  head.scale.set(1.02, 0.96, 0.94);
  head.castShadow = true;
  head.receiveShadow = true;
  headRig.add(head);

  // cheeks and muzzle
  const muzzle = new THREE.Group();
  muzzle.position.set(0, -0.13, 0.47);
  headRig.add(muzzle);

  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.27, 28, 20), whiteMat);
    cheek.position.set(side * 0.15, -0.05, 0.13);
    cheek.scale.set(1.02, 0.86, 0.82);
    cheek.castShadow = true;
    muzzle.add(cheek);
  }
  const chin = new THREE.Mesh(new THREE.SphereGeometry(0.19, 24, 18), whiteMat);
  chin.position.set(0, -0.19, 0.12);
  chin.scale.set(1.12, 0.8, 0.8);
  muzzle.add(chin);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.072, 18, 14), inkMat);
  nose.position.set(0, 0.035, 0.31);
  nose.scale.set(1.25, 0.78, 0.75);
  muzzle.add(nose);

  // mouth shapes
  const smile = new THREE.Mesh(makeMouthGeometry(), inkMat);
  smile.position.set(0, -0.075, 0.305);
  muzzle.add(smile);

  const openMouth = new THREE.Mesh(new THREE.SphereGeometry(0.078, 18, 14), new THREE.MeshBasicMaterial({ color: 0x1a1416 }));
  openMouth.position.set(0, -0.09, 0.29);
  openMouth.scale.set(1.05, 0.8, 0.4);
  openMouth.visible = false;
  muzzle.add(openMouth);

  const grit = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.028, 0.018), whiteMat);
  grit.position.set(0, -0.085, 0.312);
  grit.visible = false;
  muzzle.add(grit);

  // eyes
  const eyeGroups = [];
  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(side * 0.255, 0.145, 0.49);
    headRig.add(eye);
    eyeGroups.push(eye);

    const white = new THREE.Mesh(new THREE.SphereGeometry(0.175, 28, 22), whiteMat);
    white.scale.set(1.12, 1.32, 0.54);
    white.castShadow = true;
    eye.add(white);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.082, 24, 18), irisMat);
    iris.position.z = 0.085;
    iris.scale.set(1, 1.18, 0.45);
    eye.add(iris);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.038, 18, 14), pupilMat);
    pupil.position.z = 0.108;
    pupil.scale.set(1, 1.45, 0.4);
    eye.add(pupil);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    glint.position.set(side * 0.014, 0.028, 0.122);
    eye.add(glint);

    eye.userData = { iris, pupil };
  }

  // white blaze between the eyes
  const blaze = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 16), whiteMat);
  blaze.position.set(0, 0.30, 0.52);
  blaze.scale.set(0.72, 1.5, 0.22);
  headRig.add(blaze);

  // brows
  const brows = [];
  for (const side of [-1, 1]) {
    const browPivot = new THREE.Group();
    browPivot.position.set(side * 0.255, 0.375, 0.59);
    headRig.add(browPivot);
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.2, 4, 10), inkMat);
    brow.rotation.z = Math.PI / 2;
    brow.scale.z = 0.7;
    browPivot.add(brow);
    brows.push({ pivot: browPivot, side });
  }

  // ears
  for (const side of [-1, 1]) {
    const earPivot = new THREE.Group();
    earPivot.position.set(side * 0.43, 0.51, -0.02);
    earPivot.rotation.z = side * -0.2;
    headRig.add(earPivot);

    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.33, 0.64, 24), furMat);
    ear.scale.z = 0.58;
    ear.position.y = 0.18;
    ear.castShadow = true;
    earPivot.add(ear);

    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.185, 0.38, 20), pinkMat);
    inner.scale.z = 0.3;
    inner.position.set(0, 0.16, 0.15);
    earPivot.add(inner);

    earPivot.userData = { baseZ: earPivot.rotation.z, side };
    headRig.userData[side < 0 ? "leftEar" : "rightEar"] = earPivot;
  }

  // whiskers
  const whiskerGroup = new THREE.Group();
  whiskerGroup.position.set(0, -0.13, 0.52);
  headRig.add(whiskerGroup);
  const whiskerPositions = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const y = 0.035 - i * 0.035;
      whiskerPositions.push(
        side * 0.17, y, 0.19,
        side * (0.72 + i * 0.035), y + (i - 1) * 0.085, 0.24
      );
    }
  }
  const whiskerGeo = new THREE.BufferGeometry();
  whiskerGeo.setAttribute("position", new THREE.Float32BufferAttribute(whiskerPositions, 3));
  const whiskers = new THREE.LineSegments(
    whiskerGeo,
    new THREE.LineBasicMaterial({ color: 0x34302c, transparent: true, opacity: 0.62 })
  );
  whiskerGroup.add(whiskers);

  // bow tie
  const bow = new THREE.Group();
  bow.position.set(0, 2.48, 0.45);
  bodyRig.add(bow);
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.27, 3), redMat);
    wing.rotation.z = side * Math.PI / 2;
    wing.position.x = side * 0.15;
    wing.scale.z = 0.55;
    wing.castShadow = true;
    bow.add(wing);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 12), redMat);
  knot.castShadow = true;
  bow.add(knot);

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
      camera.position.set(0, 2.38, 7.35);
      camera.lookAt(0.78, 2.05, 0);
    } else {
      tom.position.x = 0;
      const aspect = width / height;
      const distance = aspect > 1.2 ? 7.6 : 7.2;
      camera.position.set(0, 2.3, distance);
      camera.lookAt(0, 2.05, 0);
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
      pupil.scale.y = 1.45 * moodCurrent.pupil;
      pupil.scale.x = moodCurrent.pupil;
    }

    for (const { pivot, side } of brows) {
      const target = (side < 0 ? -1 : 1) * moodCurrent.brow;
      pivot.rotation.z = THREE.MathUtils.lerp(pivot.rotation.z, target, 1 - Math.pow(0.001, dt));
    }

    smile.visible = moodCurrent.mouth === "smile";
    openMouth.visible = moodCurrent.mouth === "open";
    grit.visible = moodCurrent.mouth === "grit";

    const breathe = reduced ? 0 : Math.sin(time * 1.55) * 0.008;
    headRig.position.y = 2.99 + (reduced ? 0 : Math.sin(time * 1.55 + 0.4) * 0.012);
    headRig.rotation.z = THREE.MathUtils.lerp(headRig.rotation.z, moodCurrent.head, 1 - Math.pow(0.002, dt));
    headRig.rotation.x = THREE.MathUtils.lerp(headRig.rotation.x, -pointerSmooth.y * 0.055, 1 - Math.pow(0.002, dt));
    headRig.rotation.y = THREE.MathUtils.lerp(headRig.rotation.y, pointerSmooth.x * 0.10, 1 - Math.pow(0.002, dt));
    headRig.scale.y = 1 + breathe;

    bodyRig.scale.y = 1 + breathe * 0.5;
    bodyRig.position.y = -breathe * 0.8;

    // ears
    const twitchPhase = earTwitchStart >= 0 ? time - earTwitchStart : 10;
    const twitch = twitchPhase < 0.25 ? Math.sin((twitchPhase / 0.25) * Math.PI) : 0;
    const leftEar = headRig.userData.leftEar;
    const rightEar = headRig.userData.rightEar;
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
      const targetShoulder = waving ? 2.18 : right.baseZ;
      const targetElbow = waving ? -0.45 + Math.sin(waveT) * 0.32 : right.baseElbow;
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
    debug: { scene, camera, renderer, tom, world },
    dispose() {
      renderer.dispose();
      window.removeEventListener("orientationchange", layout);
    }
  };
}

/* ---------------------------------------------------------
   Geometry / texture helpers
--------------------------------------------------------- */
function makeBodyGeometry() {
  const profile = [
    [0.02, 0.00], [0.26, 0.01], [0.43, 0.09], [0.54, 0.28],
    [0.58, 0.55], [0.56, 0.82], [0.50, 1.06], [0.44, 1.26],
    [0.35, 1.42], [0.24, 1.53], [0.12, 1.59], [0.015, 1.59]
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const geo = new THREE.LatheGeometry(profile, 48);
  geo.computeVertexNormals();
  return geo;
}

function makeMouthGeometry() {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.135, 0.005, 0.006),
    new THREE.Vector3(-0.07, -0.045, 0.02),
    new THREE.Vector3(0, -0.06, 0.026),
    new THREE.Vector3(0.07, -0.045, 0.02),
    new THREE.Vector3(0.135, 0.005, 0.006)
  ]);
  return new THREE.TubeGeometry(curve, 16, 0.0105, 5, false);
}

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

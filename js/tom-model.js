/* =========================================================
   Tom Cat — procedural maquette
   Original fan-made geometry. No external models or textures.
   ========================================================= */

import * as THREE from "../vendor/three.module.min.js";

const COLORS = {
  fur: 0x7c93a9,
  furDark: 0x687f95,
  white: 0xf5eee2,
  ink: 0x1d2126,
  pink: 0xd98f8c,
  eye: 0xd9d050,
  pupil: 0x101215,
  mouth: 0x3a1719,
  tongue: 0xc25a52,
  red: 0xbf463c
};

export function buildTom() {
  const furMat = new THREE.MeshPhysicalMaterial({
    color: COLORS.fur, roughness: 0.72, clearcoat: 0.08, clearcoatRoughness: 0.62
  });
  const whiteMat = new THREE.MeshPhysicalMaterial({
    color: COLORS.white, roughness: 0.82, clearcoat: 0.06, clearcoatRoughness: 0.7
  });
  const inkMat = new THREE.MeshStandardMaterial({ color: COLORS.ink, roughness: 0.48 });
  const eyeMat = new THREE.MeshPhysicalMaterial({
    color: COLORS.eye, roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.12
  });
  const pupilMat = new THREE.MeshStandardMaterial({ color: COLORS.pupil, roughness: 0.34 });
  const pinkMat = new THREE.MeshStandardMaterial({ color: COLORS.pink, roughness: 0.82 });
  const mouthMat = new THREE.MeshStandardMaterial({ color: COLORS.mouth, roughness: 0.55 });
  const tongueMat = new THREE.MeshPhysicalMaterial({ color: COLORS.tongue, roughness: 0.5, clearcoat: 0.3 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const whiskerMat = new THREE.MeshBasicMaterial({ color: 0x2e2a28 });

  const tom = new THREE.Group();
  const bodyRig = new THREE.Group();
  tom.add(bodyRig);

  /* ---------------- helpers ---------------- */
  const add = (parent, geo, mat, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const blob = (w, h, d, seg = 32) => {
    const g = new THREE.SphereGeometry(1, seg, Math.max(16, Math.round(seg * 0.7)));
    g.scale(w, h, d);
    g.computeVertexNormals();
    return g;
  };

  const capsule = (r, len, seg = 20) => new THREE.CapsuleGeometry(r, len, 8, seg);

  const rod = (parent, a, b, r, mat, seg = 8) => {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg, 1), mat);
    mesh.position.copy(a).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const tubeMesh = (points, r, mat, segments = 32, radial = 8) => {
    const curve = new THREE.CatmullRomCurve3(points);
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, segments, r, radial, false), mat);
    mesh.castShadow = true;
    return mesh;
  };

  const taperedLimb = (points, rStart, rEnd, mat, segments = 28, radial = 12) => {
    const curve = new THREE.CatmullRomCurve3(points);
    const geo = new THREE.TubeGeometry(curve, segments, 1, radial, false);
    const pos = geo.attributes.position;
    const rings = segments + 1;
    for (let i = 0; i < rings; i++) {
      const start = i * (radial + 1);
      let cx = 0, cy = 0, cz = 0;
      for (let j = 0; j <= radial; j++) {
        cx += pos.getX(start + j);
        cy += pos.getY(start + j);
        cz += pos.getZ(start + j);
      }
      cx /= radial + 1; cy /= radial + 1; cz /= radial + 1;
      const r = rStart + (rEnd - rStart) * (i / segments);
      for (let j = 0; j <= radial; j++) {
        const vi = start + j;
        pos.setXYZ(vi,
          cx + (pos.getX(vi) - cx) * r,
          cy + (pos.getY(vi) - cy) * r,
          cz + (pos.getZ(vi) - cz) * r
        );
      }
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  const taperedTube = (points, rStart, rEnd, baseColor, tipColor, segments = 72, radial = 12) => {
    const curve = new THREE.CatmullRomCurve3(points);
    const geo = new THREE.TubeGeometry(curve, segments, 1, radial, false);
    const pos = geo.attributes.position;
    const rings = segments + 1;
    const colors = new Float32Array(pos.count * 3);
    const cBase = new THREE.Color(baseColor);
    const cTip = new THREE.Color(tipColor);

    for (let i = 0; i < rings; i++) {
      const start = i * (radial + 1);
      let cx = 0, cy = 0, cz = 0;
      for (let j = 0; j <= radial; j++) {
        cx += pos.getX(start + j);
        cy += pos.getY(start + j);
        cz += pos.getZ(start + j);
      }
      cx /= radial + 1; cy /= radial + 1; cz /= radial + 1;

      const t = i / segments;
      const r = rStart + (rEnd - rStart) * Math.pow(t, 0.9);
      const tipMix = THREE.MathUtils.smoothstep(t, 0.80, 0.9);
      const col = cBase.clone().lerp(cTip, tipMix);

      for (let j = 0; j <= radial; j++) {
        const vi = start + j;
        pos.setXYZ(vi,
          cx + (pos.getX(vi) - cx) * r,
          cy + (pos.getY(vi) - cy) * r,
          cz + (pos.getZ(vi) - cz) * r
        );
        colors[vi * 3] = col.r;
        colors[vi * 3 + 1] = col.g;
        colors[vi * 3 + 2] = col.b;
      }
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshPhysicalMaterial({
      vertexColors: true, roughness: 0.72, clearcoat: 0.08, clearcoatRoughness: 0.62
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    return mesh;
  };

  const bellyPatch = (profile, yBase, yTop, zScale, off, rows = 64, cols = 24) => {
    const rAt = (y) => {
      for (let i = 0; i < profile.length - 1; i++) {
        const a = profile[i], b = profile[i + 1];
        if (y >= a.y && y <= b.y) {
          const t = (y - a.y) / Math.max(1e-6, b.y - a.y);
          return a.x + (b.x - a.x) * t;
        }
      }
      return profile[profile.length - 1].x;
    };
    const pos = [];
    const idx = [];
    for (let i = 0; i <= rows; i++) {
      const t = i / rows;
      const y = yBase + t * (yTop - yBase);
      const r = rAt(y - yBase);
      const half = 0.16 + 0.44 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.9)), 0.72);
      for (let j = 0; j <= cols; j++) {
        const a = -half + (2 * half) * (j / cols);
        pos.push(
          (r + off) * Math.sin(a),
          y,
          (r + off) * Math.cos(a) * zScale
        );
      }
    }
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        const a = i * (cols + 1) + j;
        const b = a + 1;
        const c = a + cols + 1;
        const d = c + 1;
        idx.push(a, b, c, c, b, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, whiteMat);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    return mesh;
  };

  /* ---------------- torso ---------------- */
  const torsoProfile = [
    [0.02, 0.00], [0.16, 0.02], [0.28, 0.10], [0.35, 0.22],
    [0.38, 0.38], [0.36, 0.55], [0.33, 0.72], [0.34, 0.90],
    [0.40, 1.08], [0.46, 1.24], [0.47, 1.38], [0.42, 1.52],
    [0.32, 1.63], [0.18, 1.70], [0.015, 1.72]
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const torso = add(bodyRig, new THREE.LatheGeometry(torsoProfile, 56), furMat, 0, 1.15, 0);
  torso.scale.z = 0.82;
  torso.name = "torso";

  // white tuxedo front: a curved panel that hugs the torso
  const belly = bellyPatch(torsoProfile, 0.07, 1.69, 0.82, 0.03, 72, 28);
  belly.position.y = 1.15;
  belly.name = "belly";
  bodyRig.add(belly);

  // shoulder caps
  for (const side of [-1, 1]) {
    add(bodyRig, blob(0.155, 0.145, 0.155, 24), furMat, side * 0.42, 2.61, 0.0);
  }

  /* ---------------- legs ---------------- */
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.205, 1.40, 0.0);
    leg.rotation.z = side * 0.015;
    bodyRig.add(leg);

    const limb = taperedLimb([
      new THREE.Vector3(0, 0.04, 0),
      new THREE.Vector3(0, -0.68, 0.02),
      new THREE.Vector3(0, -1.31, 0.045)
    ], 0.125, 0.082, furMat, 30, 14);
    leg.add(limb);

    // big white foot
    const foot = new THREE.Group();
    foot.position.set(0, -1.27, 0.055);
    foot.rotation.y = side * -0.08;
    leg.add(foot);
    add(foot, blob(0.20, 0.135, 0.385, 32), whiteMat, 0, 0, 0.11);
    for (let i = -1; i <= 1; i++) {
      add(foot, blob(0.066, 0.06, 0.115, 18), whiteMat, i * 0.072, 0.022, 0.455);
    }
  }

  /* ---------------- arms ---------------- */
  const armRigs = {};
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.46, 2.63, 0.01);
    bodyRig.add(shoulder);
    add(shoulder, blob(0.115, 0.115, 0.115, 18), furMat, 0, 0.01, 0);

    shoulder.add(taperedLimb([
      new THREE.Vector3(0, 0.07, 0),
      new THREE.Vector3(0, -0.44, 0)
    ], 0.118, 0.086, furMat, 20, 14));

    const elbow = new THREE.Group();
    elbow.position.y = -0.44;
    shoulder.add(elbow);

    elbow.add(taperedLimb([
      new THREE.Vector3(0, 0.03, 0),
      new THREE.Vector3(0, -0.40, 0.015)
    ], 0.093, 0.072, furMat, 20, 14));
    add(elbow, blob(0.085, 0.085, 0.085, 18), furMat, 0, 0, 0);

    // white hand with fingers
    const paw = new THREE.Group();
    paw.position.set(0, -0.40, 0.015);
    elbow.add(paw);

    add(paw, blob(0.115, 0.13, 0.10, 22), whiteMat, 0, -0.055, 0.0);
    for (let i = -1; i <= 1; i++) {
      const finger = add(paw, capsule(0.032, 0.075, 10), whiteMat, i * 0.052, -0.155, 0.025);
      finger.rotation.z = i * -0.10;
    }
    const thumb = add(paw, capsule(0.034, 0.06, 10), whiteMat, side * -0.10, -0.085, 0.06);
    thumb.rotation.z = side * 0.9;
    thumb.rotation.x = -0.4;

    // right arm is planted on the hip; left hangs easy
    const baseShoulder = side < 0 ? -0.14 : 0.42;
    const baseElbow = side < 0 ? 0.10 : -1.25;
    shoulder.rotation.z = baseShoulder;
    shoulder.rotation.x = side < 0 ? 0.04 : -0.10;
    elbow.rotation.z = baseElbow;

    armRigs[side < 0 ? "left" : "right"] = {
      shoulder, elbow, paw, baseZ: baseShoulder, baseElbow
    };
  }

  /* ---------------- tail ---------------- */
  const tail = new THREE.Group();
  tail.position.set(-0.25, 1.53, -0.31);
  bodyRig.add(tail);

  const tailMesh = taperedTube([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.18, 0.04, -0.06),
    new THREE.Vector3(-0.41, 0.19, -0.15),
    new THREE.Vector3(-0.60, 0.48, -0.18),
    new THREE.Vector3(-0.67, 0.83, -0.08),
    new THREE.Vector3(-0.58, 1.17, 0.08),
    new THREE.Vector3(-0.37, 1.42, 0.18),
    new THREE.Vector3(-0.11, 1.52, 0.23)
  ], 0.115, 0.032, COLORS.fur, COLORS.white, 80, 12);
  tail.add(tailMesh);

  /* ---------------- head ---------------- */
  const headRig = new THREE.Group();
  headRig.position.set(0, 3.35, 0);
  bodyRig.add(headRig);

  // skull
  add(headRig, blob(0.60, 0.53, 0.55, 56), furMat);

  // lower cheeks widen the face, blending into the skull
  for (const side of [-1, 1]) {
    add(headRig, blob(0.315, 0.29, 0.31, 36), furMat, side * 0.255, -0.13, 0.22);
  }

  // pointed cheek tufts
  for (const side of [-1, 1]) {
    const tufts = [
      [0.56, 0.01, 0.13, 0.92, 0.24],
      [0.58, -0.14, 0.17, 0.78, 0.27],
      [0.53, -0.29, 0.19, 0.62, 0.23]
    ];
    for (const [x, y, z, out, len] of tufts) {
      const cone = add(headRig, new THREE.ConeGeometry(0.075, len, 8), furMat, side * x, y, z);
      cone.rotation.z = -side * (Math.PI / 2 - out * 0.45);
      cone.scale.z = 0.62;
    }
  }

  // muzzle: wide white cheeks, bridge and chin
  add(headRig, blob(0.245, 0.145, 0.16, 32), whiteMat, 0, -0.085, 0.445);
  for (const side of [-1, 1]) {
    add(headRig, blob(0.29, 0.245, 0.205, 36), whiteMat, side * 0.18, -0.20, 0.445);
  }
  add(headRig, blob(0.20, 0.15, 0.16, 30), whiteMat, 0, -0.39, 0.455);

  // small black nose
  const noseShape = new THREE.Shape();
  noseShape.moveTo(-0.078, 0.030);
  noseShape.quadraticCurveTo(-0.086, -0.014, -0.040, -0.048);
  noseShape.quadraticCurveTo(0, -0.078, 0.040, -0.048);
  noseShape.quadraticCurveTo(0.086, -0.014, 0.078, 0.030);
  noseShape.quadraticCurveTo(0, 0.064, -0.078, 0.030);
  const noseGeo = new THREE.ExtrudeGeometry(noseShape, {
    depth: 0.055, bevelEnabled: true, bevelSegments: 3,
    bevelSize: 0.012, bevelThickness: 0.012, curveSegments: 12
  });
  const nose = add(headRig, noseGeo, inkMat, 0, -0.095, 0.625);
  nose.rotation.x = -0.03;

  // philtrum
  rod(headRig,
    new THREE.Vector3(0, -0.145, 0.686),
    new THREE.Vector3(0, -0.30, 0.645),
    0.011, inkMat, 6);

  // wide smile line, corners up
  const smile = tubeMesh([
    new THREE.Vector3(-0.325, 0.062, 0),
    new THREE.Vector3(-0.21, -0.002, 0.012),
    new THREE.Vector3(-0.08, -0.048, 0.018),
    new THREE.Vector3(0, -0.060, 0.020),
    new THREE.Vector3(0.08, -0.048, 0.018),
    new THREE.Vector3(0.21, -0.002, 0.012),
    new THREE.Vector3(0.325, 0.062, 0)
  ], 0.015, inkMat, 44, 6);
  smile.position.set(0, -0.30, 0.645);
  headRig.add(smile);

  // open grin
  const openMouth = new THREE.Group();
  openMouth.position.set(0, -0.305, 0.655);
  headRig.add(openMouth);
  add(openMouth, blob(0.245, 0.125, 0.055, 28), mouthMat, 0, -0.01, 0);
  add(openMouth, blob(0.15, 0.052, 0.045, 20), tongueMat, 0, -0.065, 0.048);
  const teeth = add(openMouth, new THREE.BoxGeometry(0.315, 0.058, 0.022), whiteMat, 0, 0.062, 0.048);
  teeth.rotation.z = 0.0;
  for (let i = -1; i <= 1; i++) {
    add(openMouth, new THREE.BoxGeometry(0.006, 0.05, 0.006), inkMat, i * 0.105, 0.062, 0.062);
  }
  openMouth.visible = false;

  // gritted teeth
  const grit = new THREE.Group();
  grit.position.set(0, -0.305, 0.66);
  headRig.add(grit);
  add(grit, blob(0.265, 0.10, 0.05, 28), mouthMat, 0, 0, 0);
  add(grit, new THREE.BoxGeometry(0.40, 0.075, 0.024), whiteMat, 0, 0.005, 0.042);
  for (let i = -1; i <= 1; i++) {
    add(grit, new THREE.BoxGeometry(0.007, 0.065, 0.01), inkMat, i * 0.10, 0.005, 0.058);
  }
  grit.visible = false;

  // eyes: yellow-green almonds with heavy upper lids
  const eyeGroups = [];
  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(side * 0.235, 0.115, 0.475);
    eye.rotation.z = side * 0.13;
    headRig.add(eye);
    eyeGroups.push(eye);

    add(eye, blob(0.172, 0.221, 0.058, 40), eyeMat, 0, 0, 0.012);
    const pupil = add(eye, blob(0.048, 0.142, 0.032, 24), pupilMat, 0, 0.004, 0.060);
    add(eye, new THREE.SphereGeometry(0.022, 14, 10), glintMat, -0.058, 0.09, 0.078);
    add(eye, new THREE.SphereGeometry(0.009, 10, 8), glintMat, 0.052, -0.072, 0.072);

    const lid = tubeMesh([
      new THREE.Vector3(-0.166, 0.012, 0.062),
      new THREE.Vector3(-0.105, 0.135, 0.070),
      new THREE.Vector3(0.012, 0.196, 0.068),
      new THREE.Vector3(0.128, 0.142, 0.062),
      new THREE.Vector3(0.175, 0.030, 0.055)
    ], 0.018, inkMat, 28, 6);
    eye.add(lid);

    eye.userData = { pupil };
  }

  // heavy brows
  const brows = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.255, 0.345, 0.525);
    headRig.add(pivot);

    const brow = tubeMesh([
      new THREE.Vector3(-0.155, -0.018, 0),
      new THREE.Vector3(-0.07, 0.030, 0.012),
      new THREE.Vector3(0.035, 0.034, 0.010),
      new THREE.Vector3(0.14, 0.002, 0.002)
    ], 0.036, inkMat, 24, 6);
    pivot.add(brow);

    const base = side * 0.13;
    pivot.rotation.z = base;
    brows.push({ pivot, side, base });
  }

  // ears: wide, rounded triangles with pink inner
  const earShape = new THREE.Shape();
  earShape.moveTo(-0.34, 0);
  earShape.bezierCurveTo(-0.315, 0.30, -0.195, 0.64, 0, 0.78);
  earShape.bezierCurveTo(0.195, 0.64, 0.315, 0.30, 0.34, 0);
  earShape.quadraticCurveTo(0, -0.105, -0.34, 0);
  const earGeo = new THREE.ExtrudeGeometry(earShape, {
    depth: 0.145, bevelEnabled: true, bevelSegments: 3,
    bevelSize: 0.03, bevelThickness: 0.03, curveSegments: 16
  });
  earGeo.center();
  const earInnerGeo = new THREE.ExtrudeGeometry(earShape, {
    depth: 0.03, bevelEnabled: true, bevelSegments: 2,
    bevelSize: 0.018, bevelThickness: 0.018, curveSegments: 14
  });
  earInnerGeo.scale(0.62, 0.62, 1);
  earInnerGeo.center();

  const ears = {};
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.35, 0.42, -0.01);
    pivot.rotation.z = side * -0.16;
    headRig.add(pivot);

    const ear = add(pivot, earGeo, furMat, 0, 0.07, 0);
    ear.scale.z = 1.15;

    const inner = add(pivot, earInnerGeo, pinkMat, 0, 0.045, 0.115);
    inner.scale.z = 0.4;

    pivot.userData = { baseZ: pivot.rotation.z, side };
    ears[side < 0 ? "left" : "right"] = pivot;
  }

  // whiskers: three per side, fanned from the muzzle
  const whiskerGroup = new THREE.Group();
  headRig.add(whiskerGroup);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const start = new THREE.Vector3(side * 0.20, -0.21 + i * 0.028, 0.60);
      const end = new THREE.Vector3(
        side * (0.72 + i * 0.035),
        -0.20 + (i - 1) * 0.085 + 0.035,
        0.48
      );
      rod(whiskerGroup, start, end, 0.0065, whiskerMat, 5);
    }
  }

  /* ---------------- semantic hooks ---------------- */
  return {
    group: tom,
    rig: {
      body: bodyRig,
      head: headRig,
      headBaseY: 3.35,
      ears,
      eyes: eyeGroups,
      brows,
      smile,
      openMouth,
      grit,
      arms: armRigs,
      tail
    },
    materials: { furMat, whiteMat, inkMat, eyeMat, pupilMat, pinkMat, mouthMat }
  };
}

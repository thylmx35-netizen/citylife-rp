import React, { useEffect, useRef } from 'react';
import { createCityLife } from './life.js';
import { attachCharacterModel, attachVehicleModel, updateCharacterModel, addCityAsset, loadCityManifest, disposeAssetTree } from './assets/modelLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import * as THREE from 'three';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function material(color, roughness = 0.78, metalness = 0.05, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

function createCityEnvironment() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const sky = ctx.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, '#6f8da9');
  sky.addColorStop(0.46, '#c3c8bf');
  sky.addColorStop(0.56, '#8c9a91');
  sky.addColorStop(1, '#202b30');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1024, 512);
  const sun = ctx.createRadialGradient(735, 178, 8, 735, 178, 150);
  sun.addColorStop(0, 'rgba(255,232,190,.9)');
  sun.addColorStop(0.18, 'rgba(255,220,174,.3)');
  sun.addColorStop(1, 'rgba(255,220,174,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(560, 0, 350, 360);
  const texture = new THREE.CanvasTexture(canvas);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function createAsphaltBump() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  let seed = 1931;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 4400; i++) {
    const v = Math.floor(92 + random() * 72);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    const size = random() > 0.96 ? 2 : 1;
    ctx.fillRect(random() * 256, random() * 256, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(8, 8);
  texture.anisotropy = 4;
  return texture;
}

function addBox(parent, x, y, z, width, height, depth, mat, cast = true, receive = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  parent.add(mesh);
  return mesh;
}

function makeCharacter(options = {}) {
  const root = new THREE.Group();
  const fallback = new THREE.Group();
  root.userData.fallback = fallback;
  root.add(fallback);
  const skinMat = material(options.skin || '#c88f6b', 0.86, 0.02);
  const hairMat = material(options.hair || '#292329', 0.92, 0.01);
  const shirtMat = material(options.outfit || '#315b87', 0.72, 0.03);
  const pantsMat = material(options.pants || '#242b37', 0.9, 0.01);
  const shoeMat = material('#151a22', 0.72, 0.08);
  const genderScale = options.gender === 'Kadın' ? 0.94 : 1;

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.34 * genderScale, 0.58, 7, 12), shirtMat);
  torso.position.y = 1.36;
  torso.castShadow = true;
  fallback.add(torso);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.12, 0.18, 16), skinMat);
  neck.position.y = 1.83;
  fallback.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.245, 28, 20), skinMat);
  head.scale.set(0.9, 1.13, 0.92);
  head.position.y = 2.08;
  head.castShadow = true;
  fallback.add(head);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.25, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.57), hairMat);
  hair.scale.set(0.95, 0.88, 0.98);
  hair.position.set(0, 2.16, -0.018);
  hair.castShadow = true;
  fallback.add(hair);

  const fringe = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.075, 0.09), hairMat);
  fringe.position.set(0, 2.15, -0.205);
  fallback.add(fringe);
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), skinMat);
    ear.scale.set(0.55, 1, 0.6);
    ear.position.set(side * 0.22, 2.05, 0);
    fallback.add(ear);
  }

  const armPivots = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.39, 1.65, 0);
    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.39, 5, 10), shirtMat);
    upperArm.position.y = -0.23;
    upperArm.castShadow = true;
    pivot.add(upperArm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), skinMat);
    hand.position.y = -0.51;
    pivot.add(hand);
    fallback.add(pivot);
    armPivots.push(pivot);
  }

  const legPivots = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.17, 0.91, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.49, 5, 10), pantsMat);
    leg.position.y = -0.28;
    leg.castShadow = true;
    pivot.add(leg);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.36), shoeMat);
    shoe.position.set(0, -0.61, -0.07);
    shoe.castShadow = true;
    pivot.add(shoe);
    fallback.add(pivot);
    legPivots.push(pivot);
  }

  root.userData.animation = { armPivots, legPivots, torso };
  root.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  // When a licensed local GLB is installed it replaces the procedural fallback.
  attachCharacterModel(root, options.gender, options).catch(() => {});
  return root;
}

function makeTree(parent, x, z, scale = 1, shared = {}) {
  const trunkMat = shared.trunk || material('#594333', 0.98);
  const leafMat = shared.leaf || material('#385b48', 0.95);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15 * scale, 0.2 * scale, 1.55 * scale, 7), trunkMat);
  trunk.position.set(x, 0.78 * scale, z);
  trunk.castShadow = true;
  parent.add(trunk);
  const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.88 * scale, 1), leafMat);
  crown.position.set(x, 1.95 * scale, z);
  crown.castShadow = true;
  parent.add(crown);
}

function makeStreetLight(parent, x, z, night, shared = {}) {
  const poleMat = shared.pole || material('#303944', 0.45, 0.68);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 5.2, 10), poleMat);
  pole.position.set(x, 2.6, z);
  pole.castShadow = true;
  parent.add(pole);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.075, 0.075), poleMat);
  arm.position.set(x + 0.37, 5.08, z);
  parent.add(arm);
  const bulbMat = new THREE.MeshStandardMaterial({ color: '#fff3d2', emissive: '#ffd18a', emissiveIntensity: night ? 3.2 : 0.08, roughness: 0.35 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), bulbMat);
  bulb.position.set(x + 0.76, 4.98, z);
  parent.add(bulb);
  if (shared.dynamicLights) {
    const light = new THREE.PointLight('#ffcf91', night ? 1.25 : 0, 18, 1.75);
    light.position.set(x + 0.72, 4.7, z);
    parent.add(light);
    (parent.userData.streetLightFixtures ||= []).push({ light, bulbMat });
  }
}

function makeCar(parent, x, z, color = '#263f56', rotation = 0, shared = {}) {
  const car = new THREE.Group();
  const fallback = new THREE.Group();
  car.userData.fallback = fallback;
  car.add(fallback);
  const bodyMat = material(color, 0.24, 0.68, { envMapIntensity: 1.05 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: '#263a4d', roughness: 0.12, metalness: 0.28, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 1.25 });
  const trimMat = material('#161c23', 0.42, 0.4);
  addBox(fallback, 0, 0.58, 0, 2.05, 0.55, 4.1, bodyMat);
  addBox(fallback, 0, 1.02, -0.28, 1.62, 0.72, 1.92, glassMat);
  addBox(fallback, 0, 0.89, 1.6, 1.82, 0.14, 0.72, bodyMat);
  addBox(fallback, 0, 0.89, -1.7, 1.88, 0.14, 0.7, bodyMat);
  addBox(fallback, 0, 0.34, 2.03, 1.9, 0.16, 0.12, trimMat, false, false);
  addBox(fallback, 0, 0.34, -2.03, 1.9, 0.16, 0.12, trimMat, false, false);
  for (const sx of [-1, 1]) {
    addBox(fallback, sx * 1.02, 0.83, -0.55, 0.08, 0.08, 0.3, trimMat, false, false);
    addBox(fallback, sx * 1.02, 0.83, 0.82, 0.08, 0.08, 0.3, trimMat, false, false);
  }
  const wheelMat = shared.wheel || material('#11151b', 0.88, 0.15);
  const wheels = [];
  for (const sx of [-0.91, 0.91]) {
    for (const sz of [-1.35, 1.35]) {
      const wheelGroup = new THREE.Group();
      wheelGroup.position.set(sx, 0.37, sz);
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.2, 20), wheelMat);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      wheelGroup.add(tire);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.207, 16), material('#89939b', 0.32, 0.82));
      rim.rotation.z = Math.PI / 2;
      wheelGroup.add(rim);
      fallback.add(wheelGroup);
      wheels.push(wheelGroup);
    }
  }
  const headMat = new THREE.MeshStandardMaterial({ color: '#fff4d8', emissive: '#ffdfaa', emissiveIntensity: 0.7, roughness: 0.22 });
  const tailMat = new THREE.MeshStandardMaterial({ color: '#8b1720', emissive: '#ff1727', emissiveIntensity: 0.45, roughness: 0.28 });
  addBox(fallback, -0.68, 0.61, -2.06, 0.38, 0.18, 0.05, headMat, false, false);
  addBox(fallback, 0.68, 0.61, -2.06, 0.38, 0.18, 0.05, headMat, false, false);
  addBox(fallback, -0.68, 0.61, 2.06, 0.38, 0.18, 0.05, tailMat, false, false);
  addBox(fallback, 0.68, 0.61, 2.06, 0.38, 0.18, 0.05, tailMat, false, false);
  car.userData.wheels = wheels;
  car.position.set(x, 0, z);
  car.rotation.y = rotation;
  parent.add(car);
  (parent.userData.cars ||= []).push(car);
  if (!shared.isTraffic) attachVehicleModel(car, shared.vehicleModel || 'sedan').catch(() => {});
}

function createCity(scene, night, graphics) {
  const colliders = [];
  const low = graphics === 'Low';
  const mid = graphics === 'Medium';
  const groundMat = material('#65736a', 1, 0);
  const asphaltMat = material('#252d36', 0.96, 0.04);
  const sidewalkMat = material('#8c9698', 0.9, 0.02);
  const lineMat = material('#d7c99b', 0.82, 0.02);
  const trunkMat = material('#594333', 0.98);
  const leafMat = material('#385b48', 0.95);
  const poleMat = material('#303944', 0.45, 0.68);
  const wheelMat = material('#11151b', 0.88, 0.15);
  const shared = { trunk: trunkMat, leaf: leafMat, pole: poleMat, wheel: wheelMat, dynamicLights: graphics !== 'Low' };
  const asphaltBump = createAsphaltBump();
  asphaltMat.bumpMap = asphaltBump;
  asphaltMat.bumpScale = 0.018;
  (scene.userData.ownedTextures ||= []).push(asphaltBump);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(520, 520), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.12;
  ground.receiveShadow = true;
  scene.add(ground);

  // Waterfront and a pale beach strip on the eastern edge of the playable district.
  const beach = new THREE.Mesh(new THREE.PlaneGeometry(74, 520), material('#b7a982', 0.96));
  beach.rotation.x = -Math.PI / 2;
  beach.position.set(193, -0.045, 0);
  scene.add(beach);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(260, 520), new THREE.MeshPhysicalMaterial({ color: '#316b82', roughness: 0.22, metalness: 0.18, clearcoat: 0.82, clearcoatRoughness: 0.16 }));
  water.rotation.x = -Math.PI / 2;
  water.position.set(360, -0.08, 0);
  water.receiveShadow = true;
  scene.add(water);

  const roadPositions = [-120, -60, 0, 60, 120];
  roadPositions.forEach((p) => {
    const vertical = new THREE.Mesh(new THREE.PlaneGeometry(12, 430), asphaltMat);
    vertical.rotation.x = -Math.PI / 2;
    vertical.position.set(p, -0.025, 0);
    vertical.receiveShadow = true;
    scene.add(vertical);
    const horizontal = new THREE.Mesh(new THREE.PlaneGeometry(430, 12), asphaltMat);
    horizontal.rotation.x = -Math.PI / 2;
    horizontal.position.set(0, -0.024, p);
    horizontal.receiveShadow = true;
    scene.add(horizontal);
    // Intermittent lane dashes, repeated procedurally along both axes.
    for (let t = -205; t <= 205; t += 17) {
      const dashV = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 5.2), lineMat);
      dashV.rotation.x = -Math.PI / 2;
      dashV.position.set(p, 0.004, t);
      scene.add(dashV);
      const dashH = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 0.16), lineMat);
      dashH.rotation.x = -Math.PI / 2;
      dashH.position.set(t, 0.004, p);
      scene.add(dashH);
    }
    // Sidewalk bands.
    for (const side of [-1, 1]) {
      const swV = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 430), sidewalkMat);
      swV.rotation.x = -Math.PI / 2;
      swV.position.set(p + side * 7.2, 0.012, 0);
      scene.add(swV);
      const swH = new THREE.Mesh(new THREE.PlaneGeometry(430, 2.2), sidewalkMat);
      swH.rotation.x = -Math.PI / 2;
      swH.position.set(0, 0.012, p + side * 7.2);
      scene.add(swH);
    }
  });

  // Buildings are composed from reusable PBR-style materials and procedural window grids.
  const facadeColors = ['#9aa1a3', '#b3a998', '#747f89', '#c1b8a7', '#697b84', '#aa9b8d', '#828c88'];
  const makeFacadeTexture = (baseColor, variant) => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 512, 512);
    // Repeated window bays are baked into a small procedural texture to keep draw calls low.
    const rows = 8;
    const cols = 6;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const x = 24 + col * 79;
        const y = 19 + row * 61;
        const lit = ((row * 13 + col * 7 + variant * 11) % 9) < (night ? 5 : 1);
        ctx.fillStyle = lit ? (night ? '#e6bd7e' : '#718795') : '#354755';
        ctx.fillRect(x, y, 42, 34);
        ctx.fillStyle = 'rgba(230,240,245,.23)';
        ctx.fillRect(x + 2, y + 2, 2, 30);
      }
    }
    ctx.fillStyle = 'rgba(255,255,255,.12)';
    for (let y = 0; y < 512; y += 62) ctx.fillRect(0, y, 512, 3);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  };
  const facadeTextures = facadeColors.map((color, index) => makeFacadeTexture(color, index));
  let seed = 1837;
  const rand = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

  const blocks = [-150, -90, -30, 30, 90, 150];
  blocks.forEach((bx, ix) => blocks.forEach((bz, iz) => {
    if (bx > 130 && iz % 2 === 0) return;
    const count = (ix + iz) % 3 === 0 ? 1 : 2;
    for (let i = 0; i < count; i++) {
      const x = bx + (i === 0 ? -12 : 12) + (rand() - 0.5) * 5;
      const z = bz + (rand() - 0.5) * 17;
      if (Math.abs(x) < 18 && Math.abs(z) < 18) continue; // Keep the main spawn plaza open.
      if (x > 150) continue;
      const width = 12 + rand() * 7;
      const depth = 12 + rand() * 7;
      const height = 11 + rand() * (ix < 3 ? 38 : 25);
      const floors = Math.max(2, Math.floor(height / 3.2));
      const facadeIndex = Math.floor(rand() * facadeColors.length);
      const baseMat = new THREE.MeshStandardMaterial({ map: facadeTextures[facadeIndex], roughness: 0.82, metalness: 0.12 });
      const body = addBox(scene, x, height / 2, z, width, height, depth, baseMat);
      body.receiveShadow = true;
      colliders.push({ minX: x - width / 2 - 0.5, maxX: x + width / 2 + 0.5, minZ: z - depth / 2 - 0.5, maxZ: z + depth / 2 + 0.5 });
      const roofMat = material('#3e4850', 0.68, 0.34);
      addBox(scene, x, height + 0.12, z, width + 0.25, 0.24, depth + 0.25, roofMat, true, true);
      // Window grids are baked into the procedural PBR facade texture for performance.
      // Some buildings receive a simple rooftop unit.
      if (rand() > 0.54) {
        addBox(scene, x + width * 0.18, height + 0.62, z, width * 0.3, 0.78, depth * 0.28, material('#60696e', 0.8, 0.24));
      }
    }
  }));

  // Small central plaza with paving, low planters and a fountain-like feature.
  const plaza = new THREE.Mesh(new THREE.PlaneGeometry(31, 31), material('#b2ada2', 0.91, 0.03));
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, 0.02, 0);
  scene.add(plaza);
  const fountainBase = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.8, 0.55, 24), material('#7f9297', 0.32, 0.48));
  fountainBase.position.set(0, 0.3, 0);
  fountainBase.castShadow = true;
  scene.add(fountainBase);
  const fountainWater = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 0.08, 24), new THREE.MeshPhysicalMaterial({ color: '#6ba4b2', roughness: 0.14, metalness: 0.22, clearcoat: 0.95 }));
  fountainWater.position.set(0, 0.62, 0);
  scene.add(fountainWater);
  for (const [x, z] of [[-12, -12], [12, -12], [-12, 12], [12, 12]]) {
    const planter = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.72, 4.2), material('#5b665e', 0.92));
    planter.position.set(x, 0.36, z);
    scene.add(planter);
    makeTree(scene, x, z, 0.9, shared);
  }

  // Street furniture, lighting and greenery.
  for (let p = -180; p <= 180; p += 30) {
    if (Math.abs(p) < 28) continue;
    makeStreetLight(scene, -9.2, p, night, shared);
    makeStreetLight(scene, 9.2, p + 12, night, shared);
    if (!mid && p % 60 === 0) {
      makeTree(scene, -10.7, p + 8, 0.9, shared);
      makeTree(scene, 10.8, p - 6, 0.88, shared);
    }
  }
  for (let p = -170; p <= 150; p += 42) {
    makeTree(scene, 164, p, 0.95, shared);
    if (!low) makeTree(scene, 177, p + 15, 0.8, shared);
  }

  // Distinctive static traffic dressing so streets do not feel empty.
  makeCar(scene, -22, -23, '#7d3338', Math.PI / 2, { ...shared, vehicleModel: 'coupe' });
  makeCar(scene, 28, 36, '#334f65', -Math.PI / 2, { ...shared, vehicleModel: 'suv' });
  makeCar(scene, -93, 12, '#b5a36f', 0, { ...shared, vehicleModel: 'sedan' });
  makeCar(scene, 105, -72, '#39483f', Math.PI, { ...shared, vehicleModel: 'sedan' });

  // A low skyline silhouette beyond the main district.
  for (let i = 0; i < 18; i++) {
    const h = 14 + (i % 5) * 4;
    const x = -190 + i * 21;
    const z = -218 - (i % 3) * 7;
    addBox(scene, x, h / 2, z, 15, h, 13, material('#58646b', 0.96, 0.02), false, true);
  }
  return colliders;
}

function createPreview(scene) {
  const floor = new THREE.Mesh(new THREE.CircleGeometry(4.5, 48), material('#1a2432', 0.5, 0.35));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.04;
  scene.add(floor);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.35, 0.025, 8, 80), new THREE.MeshStandardMaterial({ color: '#579fff', emissive: '#397dff', emissiveIntensity: 1.2, metalness: 0.4, roughness: 0.3 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.02;
  scene.add(ring);
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(18, 10), new THREE.MeshStandardMaterial({ color: '#182331', roughness: 1 }));
  backWall.position.set(0, 4, -5);
  scene.add(backWall);
  for (let i = -5; i <= 5; i++) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.018, 8, 0.018), new THREE.MeshBasicMaterial({ color: '#2d4153' }));
    line.position.set(i * 1.5, 4, -4.94);
    scene.add(line);
  }
}

export default function GameScene({ mode = 'game', character, night = false, graphics = 'High', onNotice, spawn = 'Merkez Meydanı', networkRef = null, paused = false, muted = true, worldSettings = null }) {
  const mountRef = useRef(null);
  const pausedRef = useRef(paused);
  const mutedRef = useRef(muted);
  const worldSettingsRef = useRef(worldSettings || { time: 'auto', weather: 'clear' });

  useEffect(() => {
    pausedRef.current = paused;
    if (paused && document.pointerLockElement) document.exitPointerLock?.();
  }, [paused]);
  useEffect(() => { mutedRef.current = muted; }, [muted]);
  useEffect(() => { worldSettingsRef.current = worldSettings || { time: 'auto', weather: 'clear' }; }, [worldSettings]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;

    const width = Math.max(1, mount.clientWidth);
    const height = Math.max(1, mount.clientHeight);
    const isPreview = mode === 'preview';
    const isBackdrop = mode === 'backdrop';
    const low = graphics === 'Low';
    const dpr = graphics === 'Ultra' ? 1.8 : graphics === 'High' ? 1.5 : graphics === 'Medium' ? 1.25 : 1;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isPreview ? '#111c2a' : night ? '#101a2d' : '#9db4c5');
    if (mode !== 'preview') scene.fog = new THREE.Fog(scene.background, night ? 100 : 135, 360);

    const camera = new THREE.PerspectiveCamera(isPreview ? 34 : 62, width / height, 0.1, 700);
    if (isPreview) camera.position.set(0, 2.55, 7.4);
    else camera.position.set(0, 5.2, 9.5);

    const renderer = new THREE.WebGLRenderer({ antialias: graphics !== 'Low', alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dpr));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = night ? 0.9 : 1.12;
    renderer.shadowMap.enabled = graphics !== 'Low';
    renderer.shadowMap.type = graphics === 'Ultra' ? THREE.VSMShadowMap : THREE.PCFSoftShadowMap;
    renderer.info.autoReset = true;
    mount.appendChild(renderer.domElement);

    const environmentMap = createCityEnvironment();
    scene.userData.ownedTextures = [environmentMap];
    scene.environment = environmentMap;
    scene.environmentIntensity = graphics === 'Ultra' ? 0.48 : graphics === 'High' ? 0.34 : 0.18;

    let composer = null;
    if (graphics === 'High' || graphics === 'Ultra') {
      try {
        composer = new EffectComposer(renderer);
        composer.addPass(new RenderPass(scene, camera));
        const bloom = new UnrealBloomPass(
          new THREE.Vector2(width, height),
          graphics === 'Ultra' ? 0.42 : 0.22,
          graphics === 'Ultra' ? 0.38 : 0.22,
          0.88,
        );
        composer.addPass(bloom);
        composer.addPass(new OutputPass());
      } catch (error) {
        console.warn('[CITYLIFE graphics] Post-processing unavailable; using direct renderer.', error);
        composer = null;
      }
    }

    const hemi = new THREE.HemisphereLight(night ? '#8a9fc2' : '#e2f0ff', night ? '#1a2130' : '#51584e', night ? 0.62 : 1.18);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(night ? '#a9c3ef' : '#fff0d3', night ? 0.72 : 2.25);
    sun.position.set(-90, 150, 70);
    sun.castShadow = graphics !== 'Low';
    sun.shadow.mapSize.set(graphics === 'Ultra' ? 2048 : 1024, graphics === 'Ultra' ? 2048 : 1024);
    sun.shadow.camera.left = -145;
    sun.shadow.camera.right = 145;
    sun.shadow.camera.top = 145;
    sun.shadow.camera.bottom = -145;
    sun.shadow.radius = graphics === 'Ultra' ? 3 : 2;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 430;
    sun.shadow.bias = -0.00018;
    sun.shadow.camera.updateProjectionMatrix();
    scene.add(sun);

    let colliders = [];
    let player = null;
    let sceneAlive = true;
    if (!isPreview) {
      colliders = createCity(scene, night, graphics);
      // Optional licensed GLB city models replace selected placeholder landmarks.
      // The procedural city remains as a safe fallback when no model pack is installed.
      // A local manifest can assemble a much larger city from modular GLB pack pieces.
      // If no manifest is present, retain a small set of optional landmark slots.
      loadCityManifest(scene, colliders, () => sceneAlive).then((loaded) => {
        if (loaded > 0 || !sceneAlive) return;
        const cityModelSlots = [
          { url: '/assets/city/downtown-building.glb', position: [-190, 0, -170], scale: 1.0, name: 'Downtown landmark' },
          { url: '/assets/city/residential-building.glb', position: [-190, 0, 150], scale: 1.0, name: 'Residential landmark' },
          { url: '/assets/city/city-landmark.glb', position: [154, 0, -170], scale: 1.0, name: 'City landmark' },
          { url: '/assets/city/street-props.glb', position: [154, 0, 154], scale: 1.0, name: 'Street props' },
          { url: '/assets/city/waterfront-building.glb', position: [166, 0, 75], scale: 1.0, name: 'Waterfront building' },
          { url: '/assets/city/park-props.glb', position: [-168, 0, -8], scale: 1.0, name: 'Park props' },
        ];
        cityModelSlots.forEach((slot) => {
          addCityAsset(scene, slot, () => sceneAlive).then((asset) => {
            if (!asset || !sceneAlive || !/building|landmark/i.test(slot.name)) return;
            const bounds = new THREE.Box3().setFromObject(asset);
            if (!bounds.isEmpty()) colliders.push({ minX: bounds.min.x - 0.6, maxX: bounds.max.x + 0.6, minZ: bounds.min.z - 0.6, maxZ: bounds.max.z + 0.6 });
          }).catch((error) => console.warn('[CITYLIFE city asset]', slot.name, error));
        });
      }).catch((error) => console.warn('[CITYLIFE city manifest]', error));
    } else createPreview(scene);

    player = makeCharacter(character || {});
    if (isBackdrop) {
      player.position.set(0, 0, 0);
      player.rotation.y = -0.4;
    } else if (isPreview) {
      player.position.set(0, 0, 0);
    } else {
      if (spawn === 'Marina Sahili') player.position.set(150, 0, 57);
      else if (spawn === 'Çınar Mahallesi') player.position.set(-120, 0, 0);
      else player.position.set(0, 0, 19);
    }
    scene.add(player);

    const life = mode === 'game' ? createCityLife({ scene, hemi, sun, night, graphics, makeCharacter, makeCar, getWorldSettings: () => worldSettingsRef.current }) : null;
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 30, 20, 1, true), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
    beacon.visible = false;
    scene.add(beacon);
    const keys = Object.create(null);
    let yaw = 0;
    let pitch = 0.16;
    let verticalVelocity = 0;
    let onGround = true;
    let elapsed = 0;
    let lastTime = performance.now();
    let animationId = 0;
    let lastNetworkSend = 0;
    const remoteAvatars = new Map();
    let pointerLocked = false;
    const clock = new THREE.Clock();

    const cars = scene.userData.cars || [];
    let car = null;
    let carSpeed = 0;
    let stride = 0;
    let zoom = 1;
    let lastLook = 0;
    const velocity = new THREE.Vector3();
    let audio = null;
    let engine = null;
    const beep = (freq, length, volume, type = 'triangle') => {
      if (!audio || mutedRef.current) return;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(volume, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + length);
      osc.connect(gain).connect(audio.destination);
      osc.start();
      osc.stop(audio.currentTime + length);
    };
    const toggleCar = () => {
      if (car) {
        if (Math.abs(carSpeed) > 3) return onNotice?.('İnmek için önce yavaşla.');
        const h = car.rotation.y;
        const side = [-1, 1].map((d) => [car.position.x + Math.cos(h) * 2 * d, car.position.z - Math.sin(h) * 2 * d]).find(([x, z]) => !blocked(x, z));
        if (!side) return onNotice?.('Kapının önü kapalı.');
        player.position.set(side[0], 0, side[1]);
        player.visible = true;
        car = null;
        carSpeed = 0;
        engine?.osc.stop();
        engine = null;
        return;
      }
      const near = cars.find((c) => c.position.distanceTo(player.position) < 4);
      if (!near) return onNotice?.('Yakında binilecek araç yok.');
      car = near;
      player.visible = false;
      yaw = car.rotation.y;
      velocity.set(0, 0, 0);
      if (audio) {
        engine = { osc: audio.createOscillator(), gain: audio.createGain() };
        engine.osc.type = 'sawtooth';
        engine.gain.gain.value = 0.025;
        engine.osc.connect(engine.gain).connect(audio.destination);
        engine.osc.start();
      }
    };
    const onKeyDown = (event) => {
      if (event.target.closest?.('input, textarea') || pausedRef.current) return;
      keys[event.code] = true;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
      if (mode !== 'game' || event.repeat) return;
      if (!audio && window.AudioContext) audio = new AudioContext();
      if (event.code === 'KeyF') toggleCar();
      if (event.code === 'KeyE') onNotice?.('Burada henüz etkileşim yok.');
    };
    const onBlur = () => Object.keys(keys).forEach((k) => { keys[k] = false; });
    const onWheel = (event) => { zoom = clamp(zoom + event.deltaY * 0.001, 0.6, 1.6); };
    const onKeyUp = (event) => { keys[event.code] = false; };
    const onMouseMove = (event) => {
      if (mode !== 'game') return;
      if (document.pointerLockElement === renderer.domElement) {
        yaw += event.movementX * 0.0022;
        lastLook = performance.now();
        pitch = clamp(pitch + event.movementY * 0.0017, -0.08, 0.58);
      }
    };
    const onPointerLockChange = () => { pointerLocked = document.pointerLockElement === renderer.domElement; };
    const onCanvasClick = () => {
      if (mode === 'game' && document.pointerLockElement !== renderer.domElement) {
        renderer.domElement.requestPointerLock?.();
      }
    };
    const onResize = () => {
      const w = Math.max(1, mount.clientWidth);
      const h = Math.max(1, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer?.setSize(w, h);
    };

    if (mode === 'game') {
      window.addEventListener('keydown', onKeyDown, { passive: false });
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', onBlur);
      renderer.domElement.addEventListener('wheel', onWheel, { passive: true });
      window.addEventListener('mousemove', onMouseMove);
      document.addEventListener('pointerlockchange', onPointerLockChange);
      renderer.domElement.addEventListener('click', onCanvasClick);
    }
    window.addEventListener('resize', onResize);

    const blocked = (x, z) => colliders.some((box) => x > box.minX - 0.55 && x < box.maxX + 0.55 && z > box.minZ - 0.55 && z < box.maxZ + 0.55);

    const makeNameTag = (label) => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 128;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'rgba(7, 15, 25, 0.78)';
      ctx.strokeStyle = 'rgba(135, 188, 255, 0.75)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(8, 8, 496, 112, 22);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f0f6ff';
      ctx.font = '700 42px Arial';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(label || 'Oyuncu').slice(0, 18), 256, 64);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
      sprite.scale.set(2.6, 0.65, 1);
      sprite.position.y = 2.95;
      sprite.userData.canvasTexture = texture;
      return sprite;
    };

    const updateRemotePlayers = (dt) => {
      if (!networkRef?.current) return;
      const players = networkRef.current.players || [];
      const activeIds = new Set();
      for (const remote of players) {
        if (!remote?.id || remote.id === networkRef.current.playerId) continue;
        activeIds.add(remote.id);
        let avatar = remoteAvatars.get(remote.id);
        const appearanceKey = JSON.stringify(remote.character || {});
        if (avatar && (avatar.userData.appearanceKey !== appearanceKey || avatar.userData.playerName !== remote.name)) {
          scene.remove(avatar);
          avatar.traverse((child) => { if (child.isSprite && child.userData.canvasTexture) child.userData.canvasTexture.dispose(); });
          disposeAssetTree(avatar);
          remoteAvatars.delete(remote.id);
          avatar = null;
        }
        if (!avatar) {
          avatar = makeCharacter(remote.character || {});
          avatar.add(makeNameTag(remote.name));
          avatar.userData.appearanceKey = appearanceKey;
          avatar.userData.playerName = remote.name;
          scene.add(avatar);
          remoteAvatars.set(remote.id, avatar);
        }
        const targetX = Number.isFinite(remote.x) ? remote.x : 0;
        const targetZ = Number.isFinite(remote.z) ? remote.z : 19;
        const target = new THREE.Vector3(targetX, 0, targetZ);
        const previous = avatar.userData.lastNetworkPosition;
        const nowMs = performance.now();
        if (!previous) {
          avatar.userData.lastNetworkPosition = target.clone();
          avatar.userData.lastNetworkAt = nowMs;
          avatar.userData.networkSpeed = 0;
        } else if (previous.distanceToSquared(target) > 0.0004) {
          const sampleSeconds = Math.max(0.05, (nowMs - (avatar.userData.lastNetworkAt || nowMs)) / 1000);
          avatar.userData.networkSpeed = previous.distanceTo(target) / sampleSeconds;
          avatar.userData.lastNetworkPosition = target.clone();
          avatar.userData.lastNetworkAt = nowMs;
        }
        avatar.position.lerp(target, 1 - Math.exp(-dt * 13));
        const remoteSpeed = nowMs - (avatar.userData.lastNetworkAt || nowMs) > 450 ? 0 : (avatar.userData.networkSpeed || 0);
        updateCharacterModel(avatar, dt, remoteSpeed > 7 ? 'run' : remoteSpeed > 0.35 ? 'walk' : 'idle');
        if (Number.isFinite(remote.rotation)) avatar.rotation.y = remote.rotation;
      }
      for (const [id, avatar] of remoteAvatars) {
        if (activeIds.has(id)) continue;
        scene.remove(avatar);
        avatar.traverse((child) => { if (child.isSprite && child.userData.canvasTexture) child.userData.canvasTexture.dispose(); });
        disposeAssetTree(avatar);
        remoteAvatars.delete(id);
      }
    };

    const animate = (now) => {
      animationId = requestAnimationFrame(animate);
      const dt = Math.min(0.035, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;
      if (pausedRef.current) {
        Object.keys(keys).forEach((key) => { keys[key] = false; });
        velocity.multiplyScalar(Math.exp(-dt * 14));
        if (engine) engine.gain.gain.setTargetAtTime(0, audio.currentTime, 0.04);
      } else if (engine) {
        engine.gain.gain.setTargetAtTime(mutedRef.current ? 0 : 0.025, audio.currentTime, 0.04);
      }

      if (isPreview || isBackdrop) {
        if (isPreview) player.rotation.y = Math.sin(elapsed * 0.32) * 0.24;
        else {
          player.rotation.y = -0.34 + Math.sin(elapsed * 0.15) * 0.025;
          camera.position.set(Math.sin(elapsed * 0.045) * 1.7, 5.4, 11.8 + Math.cos(elapsed * 0.045) * 0.9);
          camera.lookAt(0, 1.1, 0);
        }
      } else {
        const ahead = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
        const strafe = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
        const running = keys.ShiftLeft || keys.ShiftRight;
        let moving = false;
        if (car) {
          carSpeed += ahead * (ahead * carSpeed < 0 ? 28 : 12) * dt;
          carSpeed *= Math.exp(-dt * (keys.Space ? 3.5 : ahead ? 0.35 : 1.1));
          carSpeed = clamp(carSpeed, -8, 26);
          car.rotation.y -= strafe * clamp(carSpeed / 8, -1, 1) * (keys.Space ? 2.4 : 1.7) * dt;
          const nx = car.position.x - Math.sin(car.rotation.y) * carSpeed * dt;
          const nz = car.position.z - Math.cos(car.rotation.y) * carSpeed * dt;
          const hit = [1.8, -1.8].some((o) => blocked(nx - Math.sin(car.rotation.y) * o, nz - Math.cos(car.rotation.y) * o));
          if (hit || nx < -204 || nx > 168 || Math.abs(nz) > 204) {
            if (Math.abs(carSpeed) > 4) beep(70, 0.25, 0.2, 'square');
            carSpeed *= -0.25;
          } else car.position.set(nx, 0, nz);
          player.position.copy(car.position);
          player.rotation.y = car.rotation.y;
          if (engine) engine.osc.frequency.value = 55 + Math.abs(carSpeed) * 6;
          car.userData.wheels?.forEach((wheel) => { wheel.rotation.x += carSpeed * dt * 0.8; });
          car.userData.externalWheels?.forEach((wheel) => { wheel.rotation.x += carSpeed * dt * 0.8; });
          if (performance.now() - lastLook > 1200) yaw += Math.atan2(Math.sin(car.rotation.y - yaw), Math.cos(car.rotation.y - yaw)) * (1 - Math.exp(-dt * 3));
        } else {
          // Camera looks along (-sin yaw, -cos yaw), so movement uses the same basis.
          const wish = new THREE.Vector3(-Math.sin(yaw) * ahead + Math.cos(yaw) * strafe, 0, -Math.cos(yaw) * ahead - Math.sin(yaw) * strafe);
          if (wish.lengthSq()) wish.normalize().multiplyScalar(running ? 10.5 : 5.2);
          velocity.lerp(wish, 1 - Math.exp(-dt * 12));
          const nx = player.position.x + velocity.x * dt;
          const nz = player.position.z + velocity.z * dt;
          if (!blocked(nx, player.position.z)) player.position.x = nx;
          if (!blocked(player.position.x, nz)) player.position.z = nz;
          moving = velocity.length() > 0.4;
          if (wish.lengthSq()) {
            const turn = Math.atan2(-wish.x, -wish.z) - player.rotation.y;
            player.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 14));
          }
          if (keys.Space && onGround) {
            verticalVelocity = 7;
            onGround = false;
          }
          verticalVelocity -= 20 * dt;
          player.position.y += verticalVelocity * dt;
          if (player.position.y <= 0) {
            player.position.y = 0;
            verticalVelocity = 0;
            onGround = true;
          }
          player.position.x = clamp(player.position.x, -204, 168);
          player.position.z = clamp(player.position.z, -204, 204);
          if (moving && onGround) {
            const before = Math.floor(stride / Math.PI);
            stride += velocity.length() * dt * 1.5;
            if (Math.floor(stride / Math.PI) !== before) beep(running ? 95 : 80, 0.07, 0.07);
          }
        }
        const anim = player.userData.animation;
        const motionState = pausedRef.current || car ? 'idle' : !onGround ? 'jump' : moving ? (running ? 'run' : 'walk') : 'idle';
        updateCharacterModel(player, dt, motionState);
        if (anim && player.userData.fallback?.visible !== false) {
          const swing = moving ? Math.sin(stride) * (running ? 0.85 : 0.55) : 0;
          anim.legPivots[0].rotation.x = swing;
          anim.legPivots[1].rotation.x = -swing;
          anim.armPivots[0].rotation.x = -swing * 0.72;
          anim.armPivots[1].rotation.x = swing * 0.72;
          anim.torso.position.y = 1.36 + (moving && onGround ? Math.abs(Math.sin(stride)) * 0.05 : 0);
        }
        const distance = (car ? 10 + Math.abs(carSpeed) * 0.12 : running ? 8.4 : 7.2) * zoom;
        let reach = 1;
        while (reach > 0.25 && blocked(player.position.x + Math.sin(yaw) * distance * reach, player.position.z + Math.cos(yaw) * distance * reach)) reach -= 0.05;
        const camOffset = new THREE.Vector3(Math.sin(yaw) * distance * reach, 1.8 + pitch * 7, Math.cos(yaw) * distance * reach);
        const targetCam = new THREE.Vector3(player.position.x, player.position.y + 1.35, player.position.z).add(camOffset);
        camera.position.lerp(targetCam, 1 - Math.exp(-dt * (pointerLocked ? 9 : 5.5)));
        camera.lookAt(player.position.x, player.position.y + 1.45, player.position.z);

        if (!pausedRef.current) life?.(dt, player);
        window.citylifePosition = player.position;
        window.citylifeHeading = player.rotation.y;
        beacon.visible = Boolean(window.citylifeTarget);
        if (beacon.visible) beacon.position.set(window.citylifeTarget[0], 15, window.citylifeTarget[1]);
        updateRemotePlayers(dt);
        if (networkRef?.current?.socket?.readyState === WebSocket.OPEN && now - lastNetworkSend >= 100) {
          lastNetworkSend = now;
          networkRef.current.socket.send(JSON.stringify({
            type: 'move',
            x: player.position.x,
            z: player.position.z,
            rotation: player.rotation.y,
          }));
        }
      }

      if (composer) composer.render(dt);
      else renderer.render(scene, camera);
    };
    animationId = requestAnimationFrame(animate);

    return () => {
      sceneAlive = false;
      player.userData.disposed = true;
      player.userData.modelMixer?.stopAllAction();
      cancelAnimationFrame(animationId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      renderer.domElement.removeEventListener('wheel', onWheel);
      audio?.close();
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      renderer.domElement.removeEventListener('click', onCanvasClick);
      if (document.pointerLockElement === renderer.domElement) document.exitPointerLock?.();
      const geometries = new Set();
      const materials = new Set();
      const textures = new Set(scene.userData.ownedTextures || []);
      scene.traverse((object) => {
        if (object.userData?.fallback) object.userData.disposed = true;
        object.userData?.modelMixer?.stopAllAction();
        if (object.geometry) geometries.add(object.geometry);
        if (object.material) {
          const mats = Array.isArray(object.material) ? object.material : [object.material];
          mats.forEach((mat) => {
            materials.add(mat);
            for (const value of Object.values(mat)) if (value?.isTexture) textures.add(value);
          });
        }
      });
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((mat) => mat.dispose());
      textures.forEach((texture) => texture.dispose());
      composer?.dispose();
      renderer.dispose();
      remoteAvatars.clear();
      renderer.domElement.remove();
    };
  }, [mode, character, night, graphics, spawn, onNotice, networkRef]);

  return <div className={`three-mount three-${mode}`} ref={mountRef} aria-label="CITYLIFE RP 3D sahnesi" />;
}

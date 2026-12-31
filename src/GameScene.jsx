import React, { useEffect, useRef } from 'react';
import { createCityLife } from './life.js';
import { getCameraRelativeMove } from './game/movement.js';
import { attachCharacterModel, attachVehicleModel, updateCharacterModel, addCityAsset, loadCityManifest, disposeAssetTree } from './assets/modelLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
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

function createSurfaceMaps(kind = 'asphalt', seedValue = 1931) {
  const size = 512;
  const albedoCanvas = document.createElement('canvas');
  const roughnessCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  [albedoCanvas, roughnessCanvas, bumpCanvas].forEach((canvas) => { canvas.width = size; canvas.height = size; });
  const albedo = albedoCanvas.getContext('2d');
  const roughness = roughnessCanvas.getContext('2d');
  const bump = bumpCanvas.getContext('2d');
  const isRoad = kind === 'asphalt';
  albedo.fillStyle = isRoad ? '#a0a2a3' : '#c2c0b9';
  albedo.fillRect(0, 0, size, size);
  roughness.fillStyle = isRoad ? '#d1d1d1' : '#bcbcbc';
  roughness.fillRect(0, 0, size, size);
  bump.fillStyle = '#808080';
  bump.fillRect(0, 0, size, size);
  let seed = seedValue >>> 0;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const grainCount = isRoad ? 14500 : 7200;
  for (let i = 0; i < grainCount; i++) {
    const x = random() * size;
    const y = random() * size;
    const amount = Math.floor(105 + random() * 90);
    const tiny = random() > 0.96 ? 3 : random() > 0.72 ? 2 : 1;
    albedo.fillStyle = `rgba(${amount},${amount},${amount},${isRoad ? 0.11 : 0.07})`;
    albedo.fillRect(x, y, tiny, tiny);
    const rough = Math.floor((isRoad ? 165 : 145) + random() * 72);
    roughness.fillStyle = `rgb(${rough},${rough},${rough})`;
    roughness.fillRect(x, y, tiny, tiny);
    const height = Math.floor(94 + random() * 70);
    bump.fillStyle = `rgb(${height},${height},${height})`;
    bump.fillRect(x, y, tiny, tiny);
  }
  if (isRoad) {
    // Fine, low-contrast tar seams and aggregate streaks.
    for (let i = 0; i < 18; i++) {
      const x = random() * size;
      const y = random() * size;
      albedo.strokeStyle = 'rgba(30,38,42,.12)';
      albedo.lineWidth = 1 + random() * 2;
      albedo.beginPath();
      albedo.moveTo(x, y);
      albedo.lineTo(x + random() * 45, y + random() * 6 - 3);
      albedo.stroke();
    }
  } else {
    // Subtle concrete slab joints.
    albedo.strokeStyle = 'rgba(74,78,78,.13)';
    albedo.lineWidth = 2;
    for (let y = 0; y < size; y += 128) {
      albedo.beginPath(); albedo.moveTo(0, y); albedo.lineTo(size, y); albedo.stroke();
    }
  }
  const makeTexture = (canvas, colorSpace = null) => {
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(isRoad ? 8 : 5, isRoad ? 8 : 5);
    texture.anisotropy = 8;
    if (colorSpace) texture.colorSpace = colorSpace;
    return texture;
  };
  return {
    map: makeTexture(albedoCanvas, THREE.SRGBColorSpace),
    roughnessMap: makeTexture(roughnessCanvas),
    bumpMap: makeTexture(bumpCanvas),
  };
}

function createSoftShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  gradient.addColorStop(0, 'rgba(0,0,0,.34)');
  gradient.addColorStop(0.42, 'rgba(0,0,0,.19)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createLensGlow() {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(128, 128, 2, 128, 128, 124);
  gradient.addColorStop(0, 'rgba(255,244,218,.52)');
  gradient.addColorStop(0.12, 'rgba(255,222,170,.24)');
  gradient.addColorStop(0.38, 'rgba(255,190,128,.07)');
  gradient.addColorStop(1, 'rgba(255,170,110,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, color: '#fff2d7', transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  sprite.scale.set(28, 28, 1);
  sprite.renderOrder = 4;
  return sprite;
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
  // Readable facial features keep the fallback citizen from looking like a blank capsule.
  const eyeWhite = material('#f1eee8', 0.46, 0.02);
  const eyeMat = material('#202833', 0.38, 0.02);
  const browMat = material(options.hair || '#292329', 0.9, 0.01);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.031, 12, 10), eyeWhite);
    eye.position.set(side * 0.087, 2.105, -0.207);
    eye.scale.set(1, 0.82, 0.48);
    fallback.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 8), eyeMat);
    pupil.position.set(side * 0.087, 2.103, -0.222);
    fallback.add(pupil);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.018, 0.025), browMat);
    brow.position.set(side * 0.087, 2.158, -0.205);
    fallback.add(brow);
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), skinMat);
  nose.scale.set(0.7, 0.85, 0.7);
  nose.position.set(0, 2.045, -0.235);
  fallback.add(nose);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.012, 0.016), material('#744b42', 0.9));
  mouth.position.set(0, 1.99, -0.225);
  fallback.add(mouth);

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
  const housingMat = material('#242a30', 0.32, 0.55);
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.14, 0.28), housingMat);
  housing.position.set(x + 0.73, 5.0, z);
  parent.add(housing);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), bulbMat);
  bulb.position.set(x + 0.76, 4.91, z);
  parent.add(bulb);
  if (shared.dynamicLights) {
    const light = new THREE.PointLight('#ffcf91', night ? 1.25 : 0, 18, 1.75);
    light.position.set(x + 0.72, 4.7, z);
    parent.add(light);
    (parent.userData.streetLightFixtures ||= []).push({ light, bulbMat });
  }
  if (shared.volumetric) {
    const beamMaterial = new THREE.ShaderMaterial({
      uniforms: { uIntensity: { value: night ? 0.12 : 0 }, uColor: { value: new THREE.Color('#f7d9a8') } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uIntensity; uniform vec3 uColor; varying vec2 vUv; void main(){ float edge = 1.0 - smoothstep(0.18, 0.5, abs(vUv.x - 0.5)); float fade = smoothstep(0.0, 0.2, vUv.y) * (1.0 - smoothstep(0.78, 1.0, vUv.y)); float alpha = edge * fade * uIntensity * 0.16; gl_FragColor = vec4(uColor, alpha); }',
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.95, 4.8, 18, 1, true), beamMaterial);
    beam.position.set(x + 0.72, 2.52, z);
    beam.renderOrder = 2;
    parent.add(beam);
    (parent.userData.volumetricBeams ||= []).push(beam);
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

function makeStreetBench(parent, x, z, rotation = 0, shared = {}) {
  const group = new THREE.Group();
  const wood = shared.benchWood || material('#80664b', 0.84, 0.02);
  const metal = shared.benchMetal || material('#28343a', 0.38, 0.72);
  for (let i = 0; i < 4; i++) {
    addBox(group, 0, 0.52 + i * 0.115, -0.28, 2.0, 0.085, 0.105, wood, true, true);
  }
  for (let i = 0; i < 4; i++) {
    addBox(group, 0, 0.85 + i * 0.12, 0.34, 2.0, 0.075, 0.095, wood, true, true);
  }
  for (const side of [-0.78, 0.78]) {
    addBox(group, side, 0.31, 0, 0.11, 0.62, 0.82, metal, true, true);
    addBox(group, side, 0.66, 0.28, 0.11, 0.62, 0.1, metal, true, true);
  }
  group.position.set(x, 0, z);
  group.rotation.y = rotation;
  group.traverse((node) => { if (node.isMesh) { node.castShadow = true; node.receiveShadow = true; } });
  parent.add(group);
  return group;
}

function makeBusShelter(parent, x, z, rotation = 0) {
  const group = new THREE.Group();
  const frame = material('#27333c', 0.38, 0.78);
  const glass = new THREE.MeshPhysicalMaterial({ color: '#8da9b9', roughness: 0.16, metalness: 0.12, transmission: 0.48, transparent: true, opacity: 0.62, thickness: 0.12, ior: 1.42 });
  addBox(group, 0, 2.42, 0, 4.4, 0.16, 1.55, frame, true, true);
  for (const side of [-1.95, 1.95]) {
    addBox(group, side, 1.23, -0.66, 0.1, 2.45, 0.1, frame, true, true);
    addBox(group, side, 1.23, 0.42, 0.1, 2.45, 0.1, frame, true, true);
  }
  addBox(group, 0, 1.3, 0.42, 3.85, 2.1, 0.035, glass, false, true);
  addBox(group, 0, 0.56, -0.34, 3.15, 0.16, 0.62, material('#64717a', 0.48, 0.45), true, true);
  addBox(group, -1.48, 2.18, -0.03, 0.62, 0.24, 0.07, material('#356b9e', 0.55, 0.1, { emissive: '#153d66', emissiveIntensity: 0.18 }), false, false);
  group.position.set(x, 0, z);
  group.rotation.y = rotation;
  parent.add(group);
  return group;
}

function makeStreetBin(parent, x, z, shared = {}) {
  const metal = shared.binMetal || material('#3c4a50', 0.48, 0.68);
  const bin = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.82, 12), metal);
  body.position.y = 0.42; body.castShadow = true; body.receiveShadow = true; bin.add(body);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.08, 12), material('#202a31', 0.42, 0.58));
  lid.position.y = 0.86; bin.add(lid);
  bin.position.set(x, 0, z);
  parent.add(bin);
  return bin;
}

function makeStreetSign(parent, x, z, label, rotation = 0) {
  const poleMat = material('#3b454a', 0.42, 0.72);
  const signMat = material('#1d5b4b', 0.62, 0.04);
  const group = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 3.1, 10), poleMat);
  pole.position.y = 1.55; pole.castShadow = true; group.add(pole);
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.36, 0.075), signMat);
  board.position.set(0.48, 2.77, 0); board.castShadow = true; group.add(board);
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 144;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f2f4e9'; ctx.font = '700 62px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(label).slice(0, 18), 256, 74);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.29), new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide }));
  face.position.set(0.48, 2.77, 0.041); group.add(face);
  group.position.set(x, 0, z); group.rotation.y = rotation; parent.add(group);
  (parent.userData.ownedTextures ||= []).push(texture);
  return group;
}

function createCity(scene, night, graphics) {
  const colliders = [];
  const low = graphics === 'Low';
  const mid = graphics === 'Medium';
  const groundMat = material('#65736a', 1, 0);
  const asphaltMat = new THREE.MeshPhysicalMaterial({ color: '#252d36', roughness: 0.96, metalness: 0.04, clearcoat: 0.08, clearcoatRoughness: 0.68 });
  const sidewalkMat = material('#8c9698', 0.9, 0.02);
  const asphaltMaps = createSurfaceMaps('asphalt', 1931);
  const concreteMaps = createSurfaceMaps('concrete', 8167);
  asphaltMat.map = asphaltMaps.map;
  asphaltMat.roughnessMap = asphaltMaps.roughnessMap;
  asphaltMat.bumpMap = asphaltMaps.bumpMap;
  asphaltMat.bumpScale = 0.026;
  (scene.userData.weatherMaterials ||= []).push({ material: asphaltMat, dryRoughness: 0.96, dryMetalness: 0.04, wetRoughness: 0.38, wetMetalness: 0.18 });
  sidewalkMat.map = concreteMaps.map;
  sidewalkMat.roughnessMap = concreteMaps.roughnessMap;
  sidewalkMat.bumpMap = concreteMaps.bumpMap;
  sidewalkMat.bumpScale = 0.018;
  const lineMat = material('#d7c99b', 0.82, 0.02);
  const trunkMat = material('#594333', 0.98);
  const leafMat = material('#385b48', 0.95);
  const poleMat = material('#303944', 0.45, 0.68);
  const wheelMat = material('#11151b', 0.88, 0.15);
  const shared = { trunk: trunkMat, leaf: leafMat, pole: poleMat, wheel: wheelMat, dynamicLights: graphics !== 'Low', volumetric: graphics === 'Ultra' };
  (scene.userData.ownedTextures ||= []).push(...Object.values(asphaltMaps), ...Object.values(concreteMaps));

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
    const roughCanvas = document.createElement('canvas');
    const bumpCanvas = document.createElement('canvas');
    [canvas, roughCanvas, bumpCanvas].forEach((item) => { item.width = 512; item.height = 512; });
    const ctx = canvas.getContext('2d');
    const rough = roughCanvas.getContext('2d');
    const bump = bumpCanvas.getContext('2d');
    ctx.fillStyle = baseColor; ctx.fillRect(0, 0, 512, 512);
    rough.fillStyle = '#c4c4c4'; rough.fillRect(0, 0, 512, 512);
    bump.fillStyle = '#808080'; bump.fillRect(0, 0, 512, 512);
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
        rough.fillStyle = lit ? '#777777' : '#595959'; rough.fillRect(x, y, 42, 34);
        bump.fillStyle = '#575757'; bump.fillRect(x - 2, y - 2, 46, 38);
        bump.fillStyle = '#a5a5a5'; bump.fillRect(x, y, 42, 3);
      }
    }
    ctx.fillStyle = 'rgba(255,255,255,.12)';
    for (let y = 0; y < 512; y += 62) ctx.fillRect(0, y, 512, 3);
    const colorMap = new THREE.CanvasTexture(canvas);
    colorMap.colorSpace = THREE.SRGBColorSpace;
    colorMap.anisotropy = 8;
    const roughnessMap = new THREE.CanvasTexture(roughCanvas);
    const bumpMap = new THREE.CanvasTexture(bumpCanvas);
    [colorMap, roughnessMap, bumpMap].forEach((texture) => { texture.wrapS = THREE.RepeatWrapping; texture.wrapT = THREE.RepeatWrapping; texture.anisotropy = 8; });
    return { map: colorMap, roughnessMap, bumpMap };
  };
  const facadeTextures = facadeColors.map((color, index) => makeFacadeTexture(color, index));
  (scene.userData.ownedTextures ||= []).push(...facadeTextures.flatMap((maps) => Object.values(maps)));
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
      const facade = facadeTextures[facadeIndex];
      const baseMat = new THREE.MeshStandardMaterial({ map: facade.map, roughnessMap: facade.roughnessMap, bumpMap: facade.bumpMap, bumpScale: 0.028, roughness: 0.82, metalness: 0.12 });
      const body = addBox(scene, x, height / 2, z, width, height, depth, baseMat);
      body.receiveShadow = true;
      colliders.push({ minX: x - width / 2 - 0.5, maxX: x + width / 2 + 0.5, minZ: z - depth / 2 - 0.5, maxZ: z + depth / 2 + 0.5 });
      const roofMat = material('#3e4850', 0.68, 0.34);
      const trimMat = material('#c2c2b9', 0.7, 0.16);
      const darkTrimMat = material('#38434b', 0.48, 0.42);
      addBox(scene, x, height + 0.12, z, width + 0.25, 0.24, depth + 0.25, roofMat, true, true);
      // Architectural plinth, vertical pilasters, sill bands and storefront entrance.
      addBox(scene, x, 0.72, z - depth / 2 - 0.035, width, 1.38, 0.11, trimMat, true, true);
      addBox(scene, x - width / 2 + 0.16, height / 2, z - depth / 2 - 0.09, 0.22, height, 0.18, darkTrimMat, true, true);
      addBox(scene, x + width / 2 - 0.16, height / 2, z - depth / 2 - 0.09, 0.22, height, 0.18, darkTrimMat, true, true);
      addBox(scene, x, 1.0, z - depth / 2 - 0.12, Math.min(2.4, width * 0.25), 1.65, 0.08, material('#1b2d3a', 0.22, 0.28), false, true);
      addBox(scene, x, 1.87, z - depth / 2 - 0.15, Math.min(2.8, width * 0.34), 0.12, 0.16, trimMat, false, false);
      if (height > 20 && !low) {
        const balconyCount = Math.min(5, Math.max(2, Math.floor(floors / 2)));
        for (let balcony = 0; balcony < balconyCount; balcony++) {
          const balconyY = 3.2 + balcony * 5.8;
          if (balconyY > height - 2) break;
          addBox(scene, x, balconyY, z - depth / 2 - 0.55, Math.min(width * 0.72, 7.2), 0.12, 0.95, trimMat, true, true);
          addBox(scene, x, balconyY + 0.42, z - depth / 2 - 0.94, Math.min(width * 0.72, 7.2), 0.08, 0.07, darkTrimMat, false, false);
        }
      }
      // Some buildings receive roof equipment and a thin parapet for a less blocky skyline.
      if (rand() > 0.54) {
        addBox(scene, x + width * 0.18, height + 0.62, z, width * 0.3, 0.78, depth * 0.28, material('#60696e', 0.8, 0.24));
        addBox(scene, x - width * 0.25, height + 0.42, z + depth * 0.18, 0.16, 0.82, 0.16, darkTrimMat, true, false);
      }
    }
  }));

  // Crosswalks at the main grid intersections. Instancing keeps the extra detail inexpensive.
  if (!low) {
    const stripeGeometry = new THREE.BoxGeometry(0.9, 0.025, 4.8);
    const stripeMaterial = new THREE.MeshStandardMaterial({ color: '#d8dfe0', roughness: 0.9, metalness: 0.0 });
    const stripeCount = roadPositions.length * roadPositions.length * 16;
    const stripes = new THREE.InstancedMesh(stripeGeometry, stripeMaterial, stripeCount);
    const dummy = new THREE.Object3D();
    let stripeIndex = 0;
    for (const rx of roadPositions) {
      for (const rz of roadPositions) {
        if (Math.abs(rx) < 1 && Math.abs(rz) < 1) continue;
        for (let i = 0; i < 4; i++) {
          const offset = -4.0 + i * 2.6;
          for (const sign of [-1, 1]) {
            dummy.position.set(rx + offset, 0.012, rz + sign * 8.0);
            dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); stripes.setMatrixAt(stripeIndex++, dummy.matrix);
            dummy.position.set(rx + sign * 8.0, 0.012, rz + offset);
            dummy.rotation.set(0, Math.PI / 2, 0); dummy.updateMatrix(); stripes.setMatrixAt(stripeIndex++, dummy.matrix);
          }
        }
      }
    }
    stripes.count = stripeIndex;
    stripes.instanceMatrix.needsUpdate = true;
    stripes.receiveShadow = true;
    scene.add(stripes);
  }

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

  // Public-realm props add human scale and visual landmarks to the generated blocks.
  if (!low) {
    makeStreetBench(scene, -28, -23, Math.PI / 2, shared);
    makeStreetBench(scene, 31, 23, -Math.PI / 2, shared);
    makeStreetBench(scene, -86, 78, Math.PI / 2, shared);
    makeStreetBin(scene, -25, -19, shared);
    makeStreetBin(scene, 34, 20, shared);
    makeBusShelter(scene, -43, 8.6, Math.PI / 2);
    makeBusShelter(scene, 76, -51.4, Math.PI / 2);
    makeStreetSign(scene, -8.6, 38, 'MARINA', Math.PI / 2);
    makeStreetSign(scene, 68.6, -8, 'MERKEZ', -Math.PI / 2);
  }

  // Signal heads and lane poles make the intersections legible at street level.
  if (!low) {
    const signalPoleMat = material('#303940', 0.5, 0.55);
    const signalHousingMat = material('#202830', 0.38, 0.38);
    for (const road of [-120, -60, 0, 60, 120]) {
      for (const side of [-1, 1]) {
        const sx = road + side * 8.8;
        const sz = -8.8;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 4.8, 10), signalPoleMat);
        pole.position.set(sx, 2.4, sz); pole.castShadow = true; scene.add(pole);
        const housing = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.0, 0.32), signalHousingMat);
        housing.position.set(sx, 4.75, sz - 0.25); scene.add(housing);
        const lampColors = ['#e84b4b', '#e9b94f', '#58c47a'];
        lampColors.forEach((color, index) => {
          const lens = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: index === 2 ? 0.35 : 0.06, roughness: 0.25 }));
          lens.position.set(sx, 5.05 - index * 0.3, sz - 0.43); scene.add(lens);
        });
      }
    }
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
    renderer.toneMappingExposure = night ? 0.96 : 1.08;
    renderer.useLegacyLights = false;
    renderer.setClearColor(scene.background, 1);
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
        if (graphics === 'Ultra') {
          const ao = new SSAOPass(scene, camera, width, height);
          ao.kernelRadius = 12;
          ao.minDistance = 0.004;
          ao.maxDistance = 0.12;
          composer.addPass(ao);
        }
        const bloom = new UnrealBloomPass(
          new THREE.Vector2(width, height),
          graphics === 'Ultra' ? 0.3 : 0.17,
          graphics === 'Ultra' ? 0.42 : 0.28,
          0.9,
        );
        composer.addPass(bloom);
        composer.addPass(new SMAAPass());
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
    const lensGlow = graphics === 'High' || graphics === 'Ultra' ? createLensGlow() : null;
    if (lensGlow) scene.add(lensGlow);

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
      player.rotation.y = Math.PI - 0.4;
    } else if (isPreview) {
      player.position.set(0, 0, 0);
      // The character preview camera is in front of the avatar (+Z).
      // Turn the fallback's -Z-facing front toward the preview camera.
      player.rotation.y = Math.PI;
    } else {
      if (spawn === 'Marina Sahili') player.position.set(150, 0, 57);
      else if (spawn === 'Çınar Mahallesi') player.position.set(-120, 0, 0);
      else player.position.set(0, 0, 19);
    }
    scene.add(player);
    const playerShadow = !isPreview && !isBackdrop ? new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 2.2),
      new THREE.MeshBasicMaterial({ map: createSoftShadowTexture(), transparent: true, opacity: 0.72, depthWrite: false, toneMapped: false }),
    ) : null;
    if (playerShadow) {
      playerShadow.rotation.x = -Math.PI / 2;
      playerShadow.position.set(player.position.x, 0.012, player.position.z);
      playerShadow.renderOrder = 1;
      scene.add(playerShadow);
      (scene.userData.ownedTextures ||= []).push(playerShadow.material.map);
    }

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
          // Build movement from an explicit camera-relative basis to avoid inverted A/D or W/S.
          const movement = getCameraRelativeMove(ahead, strafe, yaw);
          const wish = new THREE.Vector3(movement.x, 0, movement.z);
          if (wish.lengthSq()) wish.multiplyScalar(running ? 8.2 : 4.8);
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
          const breath = Math.sin(elapsed * 2.1) * (moving ? 0.018 : 0.028);
          anim.torso.position.y = 1.36 + breath + (moving && onGround ? Math.abs(Math.sin(stride)) * 0.045 : 0);
        }
        const distance = (car ? 10 + Math.abs(carSpeed) * 0.12 : running ? 8.4 : 7.2) * zoom;
        let reach = 1;
        while (reach > 0.25 && blocked(player.position.x + Math.sin(yaw) * distance * reach, player.position.z + Math.cos(yaw) * distance * reach)) reach -= 0.05;
        const camOffset = new THREE.Vector3(Math.sin(yaw) * distance * reach, 1.8 + pitch * 7, Math.cos(yaw) * distance * reach);
        const targetCam = new THREE.Vector3(player.position.x, player.position.y + 1.35, player.position.z).add(camOffset);
        camera.position.lerp(targetCam, 1 - Math.exp(-dt * (pointerLocked ? 12 : 7.5)));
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

      if (playerShadow && !isPreview && !isBackdrop) {
        playerShadow.position.set(player.position.x, 0.012, player.position.z);
        playerShadow.material.opacity = car ? 0 : Math.max(0.38, 0.74 - player.position.y * 0.09);
        const shadowScale = 1 + player.position.y * 0.08;
        playerShadow.scale.set(shadowScale, shadowScale, 1);
      }
      if (lensGlow) {
        lensGlow.position.copy(sun.position).multiplyScalar(0.78);
        lensGlow.material.opacity = clamp(sun.intensity / 2.3, 0.04, 0.28);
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

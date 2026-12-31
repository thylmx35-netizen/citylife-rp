import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';

const loader = new GLTFLoader();
const cache = new Map();
const warned = new Set();

/**
 * Drop-in, locally hosted GLB/GLTF assets. The project intentionally does not
 * hotlink third-party models: copy licensed files into public/assets first.
 */
const DEFAULT_MODEL_PATHS = Object.freeze({
  male: '/assets/characters/citizen-male.glb',
  female: '/assets/characters/citizen-female.glb',
  animations: {
    idle: '/assets/animations/idle.glb',
    walk: '/assets/animations/walk.glb',
    run: '/assets/animations/run.glb',
    jump: '/assets/animations/jump.glb',
  },
  downtown: '/assets/city/downtown-building.glb',
  residential: '/assets/city/residential-building.glb',
  landmark: '/assets/city/city-landmark.glb',
  streetProps: '/assets/city/street-props.glb',
  waterfront: '/assets/city/waterfront-building.glb',
  parkProps: '/assets/city/park-props.glb',
  sedan: '/assets/vehicles/sedan.glb',
  suv: '/assets/vehicles/suv.glb',
  coupe: '/assets/vehicles/coupe.glb',
});

let activeModelPaths = DEFAULT_MODEL_PATHS;
let modelConfigPromise = null;

function safeAssetPath(candidate, fallback) {
  if (typeof candidate !== 'string') return fallback;
  const path = candidate.trim();
  return path.startsWith('/assets/') && !path.includes('..') && !path.includes('\\') ? path : fallback;
}

async function getModelPaths() {
  if (!modelConfigPromise) {
    modelConfigPromise = (async () => {
      try {
        const response = await fetch('/assets/models.json', { cache: 'no-cache' });
        if (!response.ok) return activeModelPaths;
        const config = await response.json();
        if (!config || typeof config !== 'object') return activeModelPaths;
        const animations = {};
        for (const key of ['idle', 'walk', 'run', 'jump']) {
          animations[key] = safeAssetPath(config.animations?.[key], DEFAULT_MODEL_PATHS.animations[key]);
        }
        activeModelPaths = Object.freeze({
          ...DEFAULT_MODEL_PATHS,
          male: safeAssetPath(config.characters?.male, DEFAULT_MODEL_PATHS.male),
          female: safeAssetPath(config.characters?.female, DEFAULT_MODEL_PATHS.female),
          animations: Object.freeze(animations),
          sedan: safeAssetPath(config.vehicles?.sedan, DEFAULT_MODEL_PATHS.sedan),
          suv: safeAssetPath(config.vehicles?.suv, DEFAULT_MODEL_PATHS.suv),
          coupe: safeAssetPath(config.vehicles?.coupe, DEFAULT_MODEL_PATHS.coupe),
        });
      } catch {
        // Asset manifest is optional; keep built-in fallbacks when it is absent.
      }
      return activeModelPaths;
    })();
  }
  return modelConfigPromise;
}


function loadCached(url) {
  if (!cache.has(url)) {
    cache.set(url, loader.loadAsync(url).catch((error) => {
      cache.delete(url);
      if (!warned.has(url)) {
        warned.add(url);
        console.info(`[CITYLIFE assets] Optional model not found; procedural fallback remains active: ${url}`, error?.message || '');
      }
      return null;
    }));
  }
  return cache.get(url);
}

// GLTFLoader's cached source geometry is shared by all instances. Clone geometry
// and materials per instance so one scene can be disposed without breaking others.
function cloneForInstance(source) {
  const root = cloneSkeleton(source);
  const textures = new Map();
  const materials = new Map();
  const cloneMaterial = (sourceMaterial) => {
    if (materials.has(sourceMaterial)) return materials.get(sourceMaterial);
    const cloned = sourceMaterial.clone();
    for (const [key, value] of Object.entries(cloned)) {
      if (!value?.isTexture) continue;
      if (!textures.has(value)) textures.set(value, value.clone());
      cloned[key] = textures.get(value);
    }
    materials.set(sourceMaterial, cloned);
    return cloned;
  };
  root.traverse((node) => {
    if (!node.isMesh) return;
    if (node.geometry) node.geometry = node.geometry.clone();
    if (node.material) {
      node.material = Array.isArray(node.material)
        ? node.material.map(cloneMaterial)
        : cloneMaterial(node.material);
    }
    node.castShadow = true;
    node.receiveShadow = true;
  });
  return root;
}

function normalizeCharacter(model, targetHeight = 1.9) {
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  if (!Number.isFinite(size.y) || size.y < 0.05) return model;
  const factor = targetHeight / size.y;
  model.scale.multiplyScalar(factor);
  model.position.x -= center.x * factor;
  model.position.z -= center.z * factor;
  model.position.y -= bounds.min.y * factor;
  model.traverse((node) => {
    if (!node.isMesh || !node.material) return;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    materials.forEach((mat) => {
      if ('envMapIntensity' in mat) mat.envMapIntensity = Math.min(1.35, mat.envMapIntensity || 1);
      if ('roughness' in mat) mat.roughness = Math.max(0.28, mat.roughness ?? 0.7);
    });
  });
  return model;
}

function findClip(clips, patterns) {
  return clips.find((clip) => patterns.some((pattern) => pattern.test(clip.name)));
}

export async function attachCharacterModel(root, gender = 'Erkek', appearance = {}) {
  const paths = await getModelPaths();
  const url = gender === 'Kadın' ? paths.female : paths.male;
  const gltf = await loadCached(url);
  if (!gltf || !root || root.userData.disposed || root.userData.externalModel) return false;

  const model = normalizeCharacter(cloneForInstance(gltf.scene), 1.9);
  const palette = {
    skin: appearance.skin,
    hair: appearance.hair,
    outfit: appearance.outfit,
    pants: appearance.pants,
  };
  model.traverse((node) => {
    if (!node.isMesh || !node.material) return;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of materials) {
      const label = String(mat.name || '').toLowerCase();
      const key = /hair|brow/.test(label) ? 'hair'
        : /pant|trouser|jean/.test(label) ? 'pants'
          : /shirt|top|jacket|hoodie|cloth|upper/.test(label) ? 'outfit'
            : /skin|face|body/.test(label) ? 'skin' : null;
      if (key && palette[key] && mat.color) mat.color.set(palette[key]);
    }
  });
  root.add(model);
  if (root.userData.fallback) root.userData.fallback.visible = false;

  // Character pack clips are preferred. Separate in-place GLB animation clips
  // are supported for compatible humanoid rigs (the recommended asset workflow).
  const externalAnimations = await Promise.all(Object.entries(paths.animations).map(async ([key, path]) => {
    const pack = await loadCached(path);
    return [key, pack?.animations?.[0] || null];
  }));
  const clips = [...(gltf.animations || [])];
  const clipByKey = Object.fromEntries(externalAnimations.filter(([, clip]) => clip));
  const find = (key, patterns) => clipByKey[key] || findClip(clips, patterns);
  const mixer = new THREE.AnimationMixer(model);
  const actions = {
    idle: find('idle', [/idle/i, /stand/i, /breath/i]) ? mixer.clipAction(find('idle', [/idle/i, /stand/i, /breath/i])) : null,
    walk: find('walk', [/walk/i, /locomotion/i]) ? mixer.clipAction(find('walk', [/walk/i, /locomotion/i])) : null,
    run: find('run', [/run/i, /jog/i, /sprint/i]) ? mixer.clipAction(find('run', [/run/i, /jog/i, /sprint/i])) : null,
    jump: find('jump', [/jump/i, /fall/i]) ? mixer.clipAction(find('jump', [/jump/i, /fall/i])) : null,
  };
  const initial = actions.idle || actions.walk || actions.run || actions.jump;
  initial?.play();
  root.userData.externalModel = model;
  root.userData.modelMixer = mixer;
  root.userData.modelActions = actions;
  root.userData.modelCurrentAction = initial || null;
  root.userData.modelReady = true;
  return true;
}

export async function attachVehicleModel(root, modelKey = 'sedan') {
  const paths = await getModelPaths();
  const gltf = await loadCached(paths[modelKey] || paths.sedan);
  if (!gltf || !root || root.userData.disposed || root.userData.externalModel) return false;
  const model = cloneForInstance(gltf.scene);
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());
  const length = Math.max(size.z, size.x, 0.1);
  const factor = 4.15 / length;
  model.scale.multiplyScalar(factor);
  model.position.x -= bounds.getCenter(new THREE.Vector3()).x * factor;
  model.position.z -= bounds.getCenter(new THREE.Vector3()).z * factor;
  model.position.y -= bounds.min.y * factor;
  const wheels = [];
  model.traverse((node) => {
    if (node.isMesh && /wheel|tire|tyre/i.test(node.name || '')) wheels.push(node);
  });
  root.add(model);
  if (root.userData.fallback) root.userData.fallback.visible = false;
  root.userData.externalModel = model;
  root.userData.externalWheels = wheels;
  return true;
}

export function updateCharacterModel(root, delta, motion = 'idle') {
  const mixer = root?.userData?.modelMixer;
  if (!mixer) return;
  const actions = root.userData.modelActions || {};
  const next = actions[motion] || actions.idle || actions.walk || actions.run || actions.jump;
  const current = root.userData.modelCurrentAction;
  if (next && next !== current) {
    next.reset().fadeIn(0.18).play();
    current?.fadeOut(0.18);
    root.userData.modelCurrentAction = next;
  }
  mixer.update(delta);
}

export async function addCityAsset(scene, { url, position = [0, 0, 0], rotation = 0, scale = 1, name = 'external-city-asset' }, isAlive = () => true) {
  const gltf = await loadCached(url);
  if (!gltf || !isAlive()) return null;
  const model = cloneForInstance(gltf.scene);
  model.name = name;
  model.position.set(position[0], position[1], position[2]);
  model.rotation.y = rotation;
  model.scale.setScalar(scale);
  scene.add(model);
  return model;
}


/**
 * Loads a local, data-driven city layout. Keeping the manifest in public/assets
 * lets creators assemble a map from legally obtained GLB pack pieces without
 * hard-coding pack-specific filenames into the game code.
 */
export async function loadCityManifest(scene, colliders = [], isAlive = () => true) {
  let manifest;
  try {
    const response = await fetch('/assets/city/manifest.json', { cache: 'no-cache' });
    if (!response.ok) return 0;
    manifest = await response.json();
  } catch {
    return 0;
  }

  const entries = Array.isArray(manifest) ? manifest : manifest?.items;
  if (!Array.isArray(entries)) return 0;
  const valid = entries.slice(0, 180).filter((item) => {
    if (!item || typeof item.file !== 'string') return false;
    // Only load files hosted in this project's city asset folder.
    return item.file.startsWith('/assets/city/') && !item.file.includes('..');
  });

  let loaded = 0;
  const batchSize = 6;
  for (let start = 0; start < valid.length; start += batchSize) {
    if (!isAlive()) break;
    const batch = valid.slice(start, start + batchSize);
    const results = await Promise.all(batch.map(async (item, index) => {
      const position = Array.isArray(item.position) && item.position.length === 3 ? item.position : [0, 0, 0];
      const normalizedPosition = [0, 1, 2].map((axis) => Number.isFinite(Number(position[axis])) ? Number(position[axis]) : 0);
      const scale = Number.isFinite(Number(item.scale)) ? Math.max(0.05, Math.min(30, Number(item.scale))) : 1;
      const model = await addCityAsset(scene, {
        url: item.file,
        position: normalizedPosition,
        rotation: Number.isFinite(Number(item.rotation)) ? Number(item.rotation) : 0,
        scale,
        name: String(item.name || `city-asset-${start + index}`).slice(0, 64),
      }, isAlive);
      if (model && item.collider === true && isAlive()) {
        model.updateMatrixWorld(true);
        const bounds = new THREE.Box3().setFromObject(model);
        if (!bounds.isEmpty()) {
          colliders.push({
            minX: bounds.min.x - 0.5,
            maxX: bounds.max.x + 0.5,
            minZ: bounds.min.z - 0.5,
            maxZ: bounds.max.z + 0.5,
          });
        }
      }
      return Boolean(model);
    }));
    loaded += results.filter(Boolean).length;
  }
  return loaded;
}

export function disposeAssetTree(root) {
  if (!root) return;
  root.userData.disposed = true;
  root.userData.modelMixer?.stopAllAction();
  root.traverse((node) => {
    if (node.geometry) node.geometry.dispose();
    if (node.material) {
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      materials.forEach((mat) => {
        for (const value of Object.values(mat)) if (value?.isTexture) value.dispose();
        mat.dispose();
      });
    }
  });
}

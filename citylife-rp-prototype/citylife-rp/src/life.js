import * as THREE from 'three';

const ROADS = [-120, -60, 0, 60, 120];
const COLORS = ['#8b2f39', '#d8d8d2', '#1f2a37', '#c7922f', '#3f6b5a', '#5a6f9c'];

// Day/night cycle (1 real second = 1 game minute), pedestrians, traffic and lights.
export function createCityLife({ scene, hemi, sun, night, graphics, makeCharacter, makeCar }) {
  let hour = night ? 23.7 : 16.5;
  let time = 0;
  const count = graphics === 'Low' ? 8 : graphics === 'Medium' ? 16 : 26;
  const day = new THREE.Color('#9db4c5');
  const dusk = new THREE.Color('#d98a62');
  const dark = new THREE.Color('#101a2d');

  const walkers = Array.from({ length: count }, (_, i) => {
    const x = ROADS[1 + (i % 3)] + 7.2;
    const z = ROADS[1 + (Math.floor(i / 3) % 3)] + 7.2;
    const path = [[x, z], [x + 45.6, z], [x + 45.6, z + 45.6], [x, z + 45.6]];
    const body = makeCharacter({ outfit: COLORS[i % 6], pants: COLORS[(i + 2) % 6] });
    const next = (i % 4 + 1) % 4;
    body.position.set(path[i % 4][0], 0, path[i % 4][1]);
    scene.add(body);
    return { body, path, next, speed: 1.3 + (i % 5) * 0.25, stride: i };
  });

  const traffic = Array.from({ length: count }, (_, i) => {
    const vertical = i % 2 === 0;
    const dir = i % 4 < 2 ? 1 : -1;
    const road = ROADS[i % 5];
    const [fx, fz] = vertical ? [0, dir] : [dir, 0];
    makeCar(scene, 0, 0, COLORS[i % 6]);
    const mesh = scene.userData.cars.pop(); // AI cars cannot be entered
    const start = ((i * 73) % 390) - 195;
    return { mesh, vertical, dir, x: vertical ? road - fz * 3 : start, z: vertical ? start : road + fx * 3, speed: 0 };
  });

  return (dt, player) => {
    time += dt;
    hour = (hour + dt / 60) % 24;
    const height = Math.sin(((hour - 6) / 24) * Math.PI * 2);
    const light = THREE.MathUtils.clamp(height * 2.5 + 0.35, 0, 1);
    scene.background.copy(dark).lerp(day, light).lerp(dusk, Math.max(0, 1 - Math.abs(height) * 3) * 0.7);
    scene.fog?.color.copy(scene.background);
    hemi.intensity = 0.55 + light * 0.65;
    sun.intensity = 0.45 + light * 1.8;
    sun.position.set(-Math.cos(((hour - 6) / 24) * Math.PI * 2) * 150, 40 + Math.abs(height) * 130, 70);

    for (const w of walkers) {
      const [tx, tz] = w.path[w.next];
      const dx = tx - w.body.position.x;
      const dz = tz - w.body.position.z;
      const left = Math.hypot(dx, dz);
      if (left < 0.3) { w.next = (w.next + 1) % 4; continue; }
      const near = w.body.position.distanceTo(player.position) < 1.4;
      const step = near ? 0 : Math.min(left, w.speed * dt);
      w.body.position.x += (dx / left) * step;
      w.body.position.z += (dz / left) * step;
      w.body.rotation.y = Math.atan2(-dx, -dz);
      w.stride += step * 3;
      const swing = near ? 0 : Math.sin(w.stride) * 0.5;
      const anim = w.body.userData.animation;
      anim?.legPivots.forEach((leg, i) => { leg.rotation.x = i ? -swing : swing; });
      anim?.armPivots.forEach((arm, i) => { arm.rotation.x = i ? swing * 0.7 : -swing * 0.7; });
    }

    // Lights: 8 s per axis, the last 2 s of each phase is all-red.
    const phase = time % 16;
    for (const c of traffic) {
      const open = c.vertical ? phase < 6 : phase >= 8 && phase < 14;
      const pos = c.vertical ? c.z : c.x;
      let gap = Infinity;
      for (const road of ROADS) {
        const toStop = (road - pos) * c.dir - 8.5;
        if (!open && toStop > -0.5) gap = Math.min(gap, Math.max(0, toStop));
      }
      for (const o of traffic) {
        if (o === c || o.vertical !== c.vertical || o.dir !== c.dir || Math.abs((c.vertical ? o.x - c.x : o.z - c.z)) > 1) continue;
        const d = ((c.vertical ? o.z : o.x) - pos) * c.dir;
        if (d > 0) gap = Math.min(gap, Math.max(0, d - 6));
      }
      const px = player.position.x - c.x;
      const pz = player.position.z - c.z;
      const front = (c.vertical ? pz : px) * c.dir;
      if (front > 0 && front < 12 && Math.abs(c.vertical ? px : pz) < 2.2) gap = Math.min(gap, Math.max(0, front - 4));
      const target = Math.min(11, gap * 1.6);
      c.speed = target < c.speed ? target : Math.min(target, c.speed + 5 * dt);
      let along = pos + c.dir * c.speed * dt;
      if (Math.abs(along) > 200) along = -200 * c.dir;
      if (c.vertical) c.z = along; else c.x = along;
      c.mesh.position.set(c.x, 0, c.z);
      c.mesh.rotation.y = c.vertical ? (c.dir > 0 ? Math.PI : 0) : -c.dir * Math.PI / 2;
    }

    const clockText = document.querySelector('.clock-card b');
    if (clockText) clockText.textContent = `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.floor((hour % 1) * 60)).padStart(2, '0')}`;
    const label = document.querySelector('.clock-card span');
    if (label) label.textContent = light > 0.5 ? 'GÜNDÜZ · AÇIK' : 'GECE · AÇIK';
  };
}

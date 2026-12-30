import React, { useEffect, useRef, useState } from 'react';

const ROADS = [-120, -60, 0, 60, 120];
const SIZE = 440; // world units shown on the full map

export default function MiniMap({ networkRef }) {
  const ref = useRef(null);
  const [big, setBig] = useState(false);

  useEffect(() => {
    const onKey = (e) => { if (e.code === 'KeyM' && !e.repeat && !e.target.closest?.('input')) setBig((v) => !v); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const ctx = ref.current.getContext('2d');
    const draw = () => {
      const p = window.citylifePosition || { x: 0, z: 19 };
      const view = big ? SIZE : 150;
      const k = 400 / view;
      const cx = big ? 0 : p.x;
      const cz = big ? 0 : p.z;
      const at = (x, z) => [(x - cx) * k + 200, (z - cz) * k + 200];
      const rect = (x, z, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(...at(x, z), w * k, h * k); };
      const dot = (x, z, r, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(...at(x, z), r, 0, Math.PI * 2); ctx.fill(); };
      ctx.fillStyle = '#26332f';
      ctx.fillRect(0, 0, 400, 400);
      rect(175, -260, 300, 520, '#24506b');
      for (const road of ROADS) {
        rect(road - 6, -215, 12, 430, '#8b95a1');
        rect(-215, road - 6, 430, 12, '#8b95a1');
      }
      for (const other of networkRef.current.players) dot(other.x, other.z, 7, '#5cc8ff');
      const goal = window.citylifeTarget;
      if (goal) dot(goal[0], goal[1], 10, '#ffd23f');
      ctx.save();
      ctx.translate(...at(p.x, p.z));
      ctx.rotate(-(window.citylifeHeading || 0));
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(9, 10);
      ctx.lineTo(-9, 10);
      ctx.fill();
      ctx.restore();
    };
    draw();
    const timer = setInterval(draw, 100);
    return () => clearInterval(timer);
  }, [big]);

  return <canvas ref={ref} width="400" height="400" className={big ? 'live-map big' : 'live-map'} aria-label="Şehir haritası (M)" onClick={() => setBig(!big)} />;
}

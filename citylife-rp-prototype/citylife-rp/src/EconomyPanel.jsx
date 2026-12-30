import React, { useEffect, useState } from 'react';
import { economy, isSignedIn } from './account.js';

const ITEMS = { water: ['Su', 10], sandwich: ['Sandviç', 25], medkit: ['İlk yardım çantası', 150] };
// Delivery points sit on road intersections, so they are always reachable.
const TARGETS = [[-60, -60, 'Batı Deposu'], [60, -60, 'Kuzey Ofisi'], [60, 60, 'Marina Caddesi'], [-60, 60, 'Çınar Marketi']];

export default function EconomyPanel() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState(null);
  const [amount, setAmount] = useState(100);
  const [message, setMessage] = useState('');
  const [distance, setDistance] = useState(null);
  const [busy, setBusy] = useState(false);
  const target = data?.target == null ? null : TARGETS[data.target];

  const run = async (action, extra) => {
    setBusy(true);
    try {
      setData(await economy(action, extra));
      setMessage(action === 'job_finish' ? 'Teslimat tamam: +$120' : '');
    } catch (error) { setMessage(error.message); }
    setBusy(false);
  };

  useEffect(() => {
    if (isSignedIn()) run('state');
    const onAuth = () => { if (isSignedIn()) run('state'); else setData(null); };
    const onKey = (event) => {
      if (event.code !== 'KeyI' || event.repeat || event.target.closest?.('input, textarea')) return;
      document.exitPointerLock?.();
      setOpen((value) => !value);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('citylife-auth-changed', onAuth);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('citylife-auth-changed', onAuth); };
  }, []);

  useEffect(() => {
    window.citylifeTarget = target;
    if (!target) { setDistance(null); return undefined; }
    const timer = setInterval(() => {
      const p = window.citylifePosition;
      if (p) setDistance(Math.round(Math.hypot(p.x - target[0], p.z - target[1])));
    }, 400);
    return () => { clearInterval(timer); window.citylifeTarget = null; };
  }, [target]);

  return (
    <aside className="economy">
      <button type="button" onClick={() => setOpen(!open)}>{data ? `$${data.cash} · Banka $${data.bank}` : 'Cüzdan'} (I)</button>
      {target && <p role="status">Teslimat: {target[2]}, {distance ?? '?'} m (sarı ışık)</p>}
      {target && distance !== null && distance < 6 && <button type="button" disabled={busy} onClick={() => run('job_finish')}>Paketi teslim et</button>}
      {open && !isSignedIn() && <div className="economy-body">Para, envanter ve meslek için ana ekranda giriş yap.</div>}
      {open && isSignedIn() && (
        <div className="economy-body">
          <h3>Banka</h3>
          <input type="number" min="1" value={amount} onChange={(e) => setAmount(Math.floor(Number(e.target.value)))} aria-label="Tutar" />
          <button type="button" disabled={busy} onClick={() => run('deposit', { amount })}>Yatır</button>
          <button type="button" disabled={busy} onClick={() => run('withdraw', { amount })}>Çek</button>
          <h3>Market</h3>
          {Object.entries(ITEMS).map(([key, [label, price]]) => (
            <div key={key}>
              {label} ×{data?.items?.[key] || 0}
              <button type="button" disabled={busy} onClick={() => run('buy', { item: key })}>Al ${price}</button>
              <button type="button" disabled={busy || !data?.items?.[key]} onClick={() => run('use', { item: key })}>Kullan</button>
            </div>
          ))}
          <h3>Kurye işi</h3>
          <button type="button" disabled={busy || Boolean(target)} onClick={() => run('job_start')}>Teslimat al</button>
        </div>
      )}
      {message && <p role="alert">{message}</p>}
    </aside>
  );
}

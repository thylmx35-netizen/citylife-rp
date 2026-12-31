import React, { useEffect, useState } from 'react';
import { accountsEnabled, signIn, signUp, signOut, restore, loadProfile } from './account.js';

export default function AccountPanel({ onProfile }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [signedIn, setSignedIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  const run = async (task) => {
    setBusy(true);
    setStatus('');
    try { await task(); } catch (error) { setStatus(error.message); }
    setBusy(false);
  };
  const load = async () => {
    setSignedIn(true);
    const profile = await loadProfile();
    if (profile) onProfile(profile);
    setStatus(profile ? `Kayıtlı karakter yüklendi: ${profile.name}` : 'Karakterin şehre girince kaydedilecek.');
    window.dispatchEvent(new Event('citylife-auth-changed'));
  };
  useEffect(() => { run(async () => { if (await restore()) await load(); }); }, []);

  if (!accountsEnabled) return <p className="account-panel">Misafir modu: hesap sistemi bu kurulumda ayarlı değil, ilerleme kaydedilmez.</p>;
  if (signedIn) return (
    <div className="account-panel">
      <span role="status">{status}</span>
      <button type="button" onClick={() => { signOut(); setSignedIn(false); setStatus(''); window.dispatchEvent(new Event('citylife-auth-changed')); }}>Çıkış yap</button>
    </div>
  );
  return (
    <form className="account-panel" onSubmit={(e) => { e.preventDefault(); run(async () => { await signIn(email, password); await load(); }); }}>
      <input type="email" required autoComplete="email" placeholder="E-posta" value={email} onChange={(e) => setEmail(e.target.value)} />
      <input type="password" required minLength={6} autoComplete="current-password" placeholder="Şifre" value={password} onChange={(e) => setPassword(e.target.value)} />
      <button disabled={busy}>Giriş yap</button>
      <button type="button" disabled={busy || !email || password.length < 6} onClick={() => run(async () => {
        if (await signUp(email, password)) await load();
        else setStatus('E-postana gelen onay bağlantısına tıkla, sonra giriş yap.');
      })}>Hesap aç</button>
      <span role="status">{status}</span>
    </form>
  );
}

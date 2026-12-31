import React, { useEffect, useState } from 'react';
import { citylifeAction, isSignedIn } from './account.js';

const JOBS = [
  ['courier', 'Kurye', 'Şehir içinde teslimat görevleri'],
  ['mechanic', 'Mekanik', 'Araç bakım ve servis işleri'],
  ['taxi', 'Taksi şoförü', 'Yolcu taşıma görevleri'],
  ['bus_driver', 'Otobüs şoförü', 'Belirlenmiş durak rotaları'],
  ['shop_owner', 'İşletmeci', 'Şehirde işletme yönetimi'],
  ['city_worker', 'Şehir görevlisi', 'Belediye ve bakım görevleri'],
  ['police', 'Polis memuru', 'Trafik desteği ve şehir düzeni'],
  ['doctor', 'Doktor', 'Hastane ve klinik hizmetleri'],
  ['paramedic', 'Paramedik', 'Acil sağlık desteği'],
  ['security', 'Güvenlik görevlisi', 'Bina ve etkinlik güvenliği'],
];
const VEHICLES = [
  ['sedan', 'Şehir Sedanı', 9000],
  ['suv', 'Şehir SUV', 18000],
  ['coupe', 'Sport Coupe', 26000],
];

export default function RoleplayPanel() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('job');
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [recipient, setRecipient] = useState('');
  const [body, setBody] = useState('');

  const refresh = async () => {
    if (!isSignedIn()) return setFeedback('Bu sistemler için hesapla giriş yapmalısın.');
    setBusy(true);
    try {
      setData(await citylifeAction('state'));
      setFeedback('');
    } catch (error) {
      setFeedback(error.message || 'Roleplay verileri yüklenemedi.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const onKey = (event) => {
      if (event.code !== 'KeyP' || event.repeat || event.target.closest?.('input, textarea')) return;
      event.preventDefault();
      document.exitPointerLock?.();
      setOpen((value) => !value);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => { if (open) refresh(); }, [open]);

  const run = async (action, payload) => {
    setBusy(true);
    setFeedback('');
    try {
      const result = await citylifeAction(action, payload);
      setFeedback(result?.success ? 'İşlem başarıyla tamamlandı.' : 'Bilgiler güncellendi.');
      await refresh();
    } catch (error) {
      setFeedback(error.message || 'İşlem gerçekleştirilemedi.');
    } finally {
      setBusy(false);
    }
  };

  if (!open) return <button className="roleplay-open" type="button" onClick={() => setOpen(true)}>Şehir uygulamaları <kbd>P</kbd></button>;

  return (
    <aside className="roleplay-panel">
      <header className="roleplay-head"><div><small>CITYLIFE RP / TELEFON</small><strong>Şehir yaşamı</strong></div><button type="button" onClick={() => setOpen(false)} aria-label="Kapat">×</button></header>
      <nav className="roleplay-tabs" aria-label="Şehir uygulamaları">
        {['job','garage','home','phone'].map((key) => <button key={key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>{key === 'job' ? 'Meslek' : key === 'garage' ? 'Garaj' : key === 'home' ? 'Mülk' : 'Telefon'}</button>)}
      </nav>
      {!isSignedIn() ? <p className="roleplay-empty">Kalıcı şehir sistemleri için ana ekrandan hesap oluştur veya giriş yap.</p> : (
        <div className="roleplay-content">
          {busy && <div className="roleplay-loading">Sunucu verileri yükleniyor…</div>}
          {data?.wallet && <div className="roleplay-wallet"><span>Nakit <b>${Number(data.wallet.cash || 0).toLocaleString('tr-TR')}</b></span><span>Banka <b>${Number(data.wallet.bank || 0).toLocaleString('tr-TR')}</b></span></div>}
          {tab === 'job' && <>
            <div className="roleplay-section-title">MEVCUT MESLEK</div>
            <div className="roleplay-current">{JOBS.find((job) => job[0] === data?.job?.job_key)?.[1] || 'Henüz seçilmedi'}</div>
            <div className="roleplay-section-title">MESLEK SEÇ</div>
            {JOBS.map(([key, title, description]) => <div className="roleplay-row" key={key}><div><strong>{title}</strong><small>{description}</small></div><button disabled={busy || data?.job?.job_key === key} onClick={() => run('job_select', { job: key })}>{data?.job?.job_key === key ? 'Seçili' : 'Seç'}</button></div>)}
            <p className="roleplay-note">Meslek seçimi kaydedilir. Her meslek için görev zincirleri sonraki geliştirme aşamasında genişletilebilir.</p>
          </>}
          {tab === 'garage' && <>
            <div className="roleplay-section-title">ARAÇ SATIN AL</div>
            {VEHICLES.map(([key, title, price]) => <div className="roleplay-row" key={key}><div><strong>{title}</strong><small>${price.toLocaleString('tr-TR')}</small></div><button disabled={busy} onClick={() => run('vehicle_buy', { model: key, color: '#315b87' })}>Satın al</button></div>)}
            <div className="roleplay-section-title">GARAJIN</div>
            {(data?.vehicles || []).map((vehicle) => <div className="roleplay-row" key={vehicle.id}><div><strong>{vehicle.display_name}</strong><small>{vehicle.plate} · Yakıt %{Math.round(vehicle.fuel)}</small></div><span className="roleplay-status">Kayıtlı</span></div>)}
            {!data?.vehicles?.length && <p className="roleplay-empty">Henüz kayıtlı aracın yok.</p>}
          </>}
          {tab === 'home' && <>
            <div className="roleplay-section-title">SATILIK MÜLKLER</div>
            {(data?.listings || []).map((property) => <div className="roleplay-row" key={property.property_key}><div><strong>{property.title}</strong><small>{property.district} · ${Number(property.price).toLocaleString('tr-TR')}</small></div><button disabled={busy} onClick={() => run('property_buy', { property_key: property.property_key })}>Satın al</button></div>)}
            {!data?.listings?.length && <p className="roleplay-empty">Şu anda satılık mülk yok.</p>}
            <div className="roleplay-section-title">SAHİP OLDUĞUN MÜLKLER</div>
            {(data?.properties || []).map((property) => <div className="roleplay-row" key={property.property_key}><div><strong>{property.title}</strong><small>{property.district}</small></div><span className="roleplay-status">Sahibisin</span></div>)}
          </>}
          {tab === 'phone' && <>
            <div className="roleplay-section-title">YENİ MESAJ</div>
            <label className="roleplay-label">Oyuncu adı</label>
            <input value={recipient} onChange={(event) => setRecipient(event.target.value)} maxLength={18} placeholder="Kayıtlı oyuncu adı" />
            <label className="roleplay-label">Mesaj</label>
            <textarea value={body} onChange={(event) => setBody(event.target.value)} maxLength={240} placeholder="Mesajını yaz…" />
            <button className="roleplay-send" disabled={busy || !recipient.trim() || !body.trim()} onClick={async () => { await run('phone_send', { recipient_name: recipient, body }); setBody(''); }}>Mesaj gönder</button>
            <div className="roleplay-section-title">GELEN KUTUSU</div>
            {(data?.inbox || []).map((message) => <div className="roleplay-message" key={message.id}><strong>{message.sender_name || 'Şehir sakini'}</strong><p>{message.body}</p></div>)}
            {!data?.inbox?.length && <p className="roleplay-empty">Henüz mesajın yok.</p>}
          </>}
        </div>
      )}
      {feedback && <p className="roleplay-feedback" role="status">{feedback}</p>}
      <footer className="roleplay-foot">Veritabanı: Supabase · İşlemler sunucuda doğrulanır</footer>
    </aside>
  );
}

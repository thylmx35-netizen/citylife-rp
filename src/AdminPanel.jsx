import React, { useEffect, useState } from 'react';

export default function AdminPanel({ room, players = [], networkRef }) {
  const [open, setOpen] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [feedback, setFeedback] = useState('');
  const [time, setTime] = useState(room?.settings?.time || 'auto');
  const [weather, setWeather] = useState(room?.settings?.weather || 'clear');
  useEffect(() => { setTime(room?.settings?.time || 'auto'); setWeather(room?.settings?.weather || 'clear'); }, [room?.settings?.time, room?.settings?.weather]);
  if (!room?.isOwner) return null;

  const send = (payload) => {
    const socket = networkRef?.current?.socket;
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      setFeedback('Sunucu bağlantısı bulunamadı.');
      return;
    }
    socket.send(JSON.stringify({ type: 'adminAction', ...payload }));
    setFeedback('İşlem sunucuya gönderildi.');
  };

  return (
    <aside className="admin-tools">
      <button className="admin-toggle" type="button" onClick={() => setOpen((value) => !value)}>
        {open ? 'Yönetimi kapat' : 'Dünya yönetimi'}
      </button>
      {open && (
        <div className="admin-panel">
          <div className="admin-panel-head"><strong>ODA YÖNETİMİ</strong><span>SAHİP</span></div>
          <label>Duyuru</label>
          <form onSubmit={(event) => { event.preventDefault(); if (announcement.trim()) { send({ action: 'announce', text: announcement }); setAnnouncement(''); } }}>
            <input value={announcement} maxLength={160} onChange={(event) => setAnnouncement(event.target.value)} placeholder="Oyunculara duyuru yaz..." />
            <button type="submit" disabled={!announcement.trim()}>Gönder</button>
          </form>
          <label>Dünya görünümü</label>
          <div className="admin-world-settings">
            <select value={time} onChange={(event) => setTime(event.target.value)}><option value="auto">Otomatik saat</option><option value="day">Gündüz</option><option value="sunset">Gün batımı</option><option value="night">Gece</option></select>
            <select value={weather} onChange={(event) => setWeather(event.target.value)}><option value="clear">Açık</option><option value="cloudy">Bulutlu</option><option value="rain">Yağmur</option><option value="fog">Sis</option></select>
            <button type="button" onClick={() => send({ action: 'worldSettings', settings: { time, weather } })}>Uygula</button>
          </div>
          <label>Oyuncular · {players.length + 1}</label>
          <div className="admin-player-list">
            {players.map((player) => (
              <div className="admin-player" key={player.id}>
                <span>{player.name || 'Oyuncu'}</span>
                <button type="button" onClick={() => send({ action: 'kick', playerId: player.id })}>Çıkar</button>
              </div>
            ))}
            {!players.length && <small>Şu anda başka oyuncu yok.</small>}
          </div>
          {feedback && <p role="status">{feedback}</p>}
          <small className="admin-note">Bu panel oda sahibine ait geçici oda yönetimidir; site çapında kalıcı bir yönetici paneli değildir.</small>
        </div>
      )}
    </aside>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import GameScene from './GameScene.jsx';
import EconomyPanel from './EconomyPanel.jsx';
import MiniMap from './MiniMap.jsx';
import Chat from './Chat.jsx';
import AccountPanel from './AccountPanel.jsx';
import AdminPanel from './AdminPanel.jsx';
import RoleplayPanel from './RoleplayPanel.jsx';
import { saveProfile } from './account.js';
import { connectToRoom, sendSocketMessage, getServerHealth } from './multiplayer.js';

const defaults = {
  skin: '#c88f6b',
  hair: '#292329',
  outfit: '#315b87',
  pants: '#242b37',
  style: 'Kısa',
  gender: 'Erkek',
};

const swatches = {
  skin: ['#f0c9a7', '#dba982', '#c88f6b', '#98674e', '#684735'],
  hair: ['#17171b', '#292329', '#62432f', '#a87942', '#c9c4b8'],
  outfit: ['#315b87', '#344b3f', '#722f3b', '#393d49', '#b07a3f'],
  pants: ['#242b37', '#39485a', '#38352f', '#4b4b4b'],
};

function Brand({ compact = false }) {
  return (
    <div className={`brand ${compact ? 'brand-compact' : ''}`}>
      <div className="brand-mark"><span /><span /><span /></div>
      <div className="brand-name">CITYLIFE<span>RP</span><small>LIVE YOUR CITY</small></div>
    </div>
  );
}

function Icon({ name }) {
  const paths = {
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>,
    map: <><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/></>,
    car: <><path d="m5 17-1 2v2h3l1-2h8l1 2h3v-2l-1-2"/><path d="m5 17 1-6 2-4h8l2 4 1 6zM4 13h16M7 17h.01M17 17h.01"/></>,
    settings: <><circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.8-.6a8 8 0 0 1-1.5.9l-.3 1.9h-2.8l-.3-1.9a8 8 0 0 1-1.5-.9l-1.8.6-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.8.6a8 8 0 0 1 1.5-.9l.3-1.9h2.8l.3 1.9a8 8 0 0 1 1.5.9l1.8-.6 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.8Z" transform="translate(-1 -1) scale(1.08)"/></>,
    arrow: <><path d="M5 12h14M12 5l7 7-7 7"/></>,
    volume: <><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></>,
    close: <><path d="m18 6-12 12M6 6l12 12"/></>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

function ColorPicker({ title, value, colors, onChange }) {
  return (
    <div className="picker-group">
      <div className="picker-title">{title}</div>
      <div className="swatches">
        {colors.map((color) => <button key={color} className={`swatch ${value === color ? 'selected' : ''}`} style={{ background: color }} onClick={() => onChange(color)} aria-label={`${title} ${color}`} />)}
      </div>
    </div>
  );
}

export default function App() {
  const [step, setStep] = useState('entry');
  const [playerName, setPlayerName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [character, setCharacter] = useState(defaults);
  const [spawn, setSpawn] = useState('Merkez Meydanı');
  const [notice, setNotice] = useState('');
  const [night, setNight] = useState(false);
  const [muted, setMuted] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [graphics, setGraphics] = useState('High');
  const [adminKey, setAdminKey] = useState('');
  const [room, setRoom] = useState(null);
  const [onlinePlayers, setOnlinePlayers] = useState([]);
  const [onlineStatus, setOnlineStatus] = useState('offline');
  const [worldSettings, setWorldSettings] = useState({ time: 'auto', weather: 'clear' });
  const [serverHealth, setServerHealth] = useState(null);
  const [serverCheckBusy, setServerCheckBusy] = useState(false);
  const networkRef = useRef({ socket: null, playerId: null, players: [], sendProfile: null });

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(''), 3600);
    return () => window.clearTimeout(id);
  }, [notice]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape' && step === 'game') setMenuOpen((value) => !value);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step]);

  const updateCharacter = (key, value) => setCharacter((current) => ({ ...current, [key]: value }));

  const checkGameServer = async () => {
    setServerCheckBusy(true);
    setServerHealth(null);
    const result = await getServerHealth();
    setServerHealth(result);
    setServerCheckBusy(false);
    if (!result.ok) {
      setNotice(result.error || 'Sunucu kontrolü başarısız.');
      return;
    }
    const config = result.data?.configuration || {};
    if (!config.adminKeyConfigured) {
      setNotice('Render ayarı eksik: Environment bölümüne ADMIN_KEY eklemelisin.');
    } else if (!config.allowedOriginsConfigured) {
      setNotice('Render ayarı eksik: ALLOWED_ORIGINS değerini https://citylife-rp.vercel.app yap.');
    } else if (config.frontendOriginAllowed === false) {
      setNotice('Render ALLOWED_ORIGINS içinde https://citylife-rp.vercel.app adresi yok veya farklı yazılmış.');
    } else if (config.frontendOriginAllowed === null || config.frontendOriginAllowed === undefined) {
      setNotice('Sunucu online; ancak eski health sürümü origin kontrolü göstermiyor. WebSocket bağlantısını ayrıca test etmeliyiz.');
    } else {
      setNotice('Sunucu online. ADMIN_KEY ve Vercel origin ayarları hazır görünüyor.');
    }
  };

  const handleNetworkMessage = (message) => {
    if (message.type === 'error') {
      setNotice(message.message || 'Sunucu işlemi başarısız.');
      return;
    }
    if (message.type === 'welcome') {
      networkRef.current.playerId = message.playerId;
      networkRef.current.players = message.players || [];
      setOnlinePlayers(message.players || []);
      const settings = message.settings || { time: 'auto', weather: 'clear' };
      setWorldSettings(settings);
      setRoom({ code: message.roomCode, isOwner: Boolean(message.isOwner), maxPlayers: message.maxPlayers, settings });
      setRoomCode(message.roomCode);
      setOnlineStatus('connected');
      setNotice(message.isOwner ? `Dünyan oluşturuldu. Davet kodun: ${message.roomCode}` : `${message.roomCode} odasına bağlandın.`);
      return;
    }
    if (message.type === 'playerJoined' || message.type === 'playerUpdated' || message.type === 'playerMoved') {
      const incoming = message.player;
      if (!incoming || incoming.id === networkRef.current.playerId) return;
      const next = [...networkRef.current.players.filter((item) => item.id !== incoming.id), incoming];
      networkRef.current.players = next;
      setOnlinePlayers(next);
      return;
    }
    if (message.type === 'playerLeft') {
      const next = networkRef.current.players.filter((item) => item.id !== message.playerId);
      networkRef.current.players = next;
      setOnlinePlayers(next);
      setNotice(`${message.name || 'Bir oyuncu'} şehirden ayrıldı.`);
      return;
    }
    if (message.type === 'ownerChanged') {
      if (message.playerId === networkRef.current.playerId) {
        setRoom((current) => current ? { ...current, isOwner: true } : current);
        setNotice('Oda sahibi artık sensin.');
      }
      return;
    }
    if (message.type === 'chat') {
      window.dispatchEvent(new CustomEvent('citylife-chat', { detail: message }));
      return;
    }
    if (message.type === 'announcement') {
      setNotice(`DUYURU · ${message.by || 'Yönetim'}: ${message.text}`);
      return;
    }
    if (message.type === 'worldSettings') {
      setWorldSettings(message.settings || { time: 'auto', weather: 'clear' });
      setRoom((current) => current ? { ...current, settings: message.settings } : current);
      setNotice('Dünya ayarları güncellendi.');
      return;
    }
    if (message.type === 'kicked') {
      setOnlineStatus('offline');
      setRoom(null);
      setNotice(message.reason || 'Odadan çıkarıldın.');
      setStep('entry');
      return;
    }
    if (message.type === 'reconnecting') {
      setOnlineStatus('offline');
      setNotice(`Bağlantı koptu, yeniden deneniyor (${message.attempt}/6)…`);
      return;
    }
    if (message.type === 'disconnected') {
      setOnlineStatus('offline');
      setNotice('Multiplayer bağlantısı kesildi. Sayfayı yenileyip tekrar katılabilirsin.');
    }
  };

  const createOnlineRoom = async () => {
    if (!playerName.trim()) return setNotice('Önce oyuncu adını yaz.');
    if (!adminKey.trim()) return setNotice('Dünya oluşturmak için yönetici anahtarını gir.');
    setOnlineStatus('connecting');
    setNotice('Multiplayer sunucusuna bağlanılıyor...');
    try {
      const socket = await connectToRoom({ action: 'createRoom', name: playerName.trim(), adminKey: adminKey.trim(), onMessage: handleNetworkMessage });
      networkRef.current.socket = socket;
      networkRef.current.sendProfile = (profile) => sendSocketMessage(socket, { type: 'profile', profile });
      setStep('character');
    } catch (error) {
      setOnlineStatus('offline');
      setNotice(error.message || 'Dünya oluşturulamadı.');
      // Fetch safe health flags in the background so the owner can see which Render setting is missing.
      getServerHealth().then(setServerHealth).catch(() => {});
    }
  };

  const attemptRoomJoin = async () => {
    if (!playerName.trim()) return setNotice('Önce kullanıcı adını yaz.');
    if (!roomCode.trim()) return setNotice('Katılmak için oda kodu gir.');
    setOnlineStatus('connecting');
    setNotice('Odaya bağlanılıyor...');
    try {
      const socket = await connectToRoom({ action: 'joinRoom', name: playerName.trim(), code: roomCode.trim(), onMessage: handleNetworkMessage });
      networkRef.current.socket = socket;
      networkRef.current.sendProfile = (profile) => sendSocketMessage(socket, { type: 'profile', profile });
      setStep('character');
    } catch (error) {
      setOnlineStatus('offline');
      setNotice(error.message || 'Odaya katılınamadı.');
      getServerHealth().then(setServerHealth).catch(() => {});
    }
  };

  const startCharacter = () => {
    if (!playerName.trim()) {
      setNotice('Önce karakter adını yazmalısın.');
      return;
    }
    setStep('character');
  };

  const enterCity = () => {
    const profile = { name: playerName.trim(), character, spawn };
    networkRef.current.sendProfile?.(profile);
    setStep('game');
    saveProfile(profile)
      .then((saved) => saved && setNotice('Karakterin kaydedildi.'))
      .catch((error) => setNotice(`Karakter kaydedilemedi: ${error.message}`));
  };

  const leaveToEntry = () => {
    networkRef.current.socket?.close?.();
    networkRef.current = { socket: null, playerId: null, players: [], sendProfile: null };
    setRoom(null);
    setOnlinePlayers([]);
    setOnlineStatus('offline');
    setRoomCode('');
    setMenuOpen(false);
    setStep('entry');
  };

  if (step === 'entry') {
    return (
      <main className="entry-screen">
        <div className="entry-world"><GameScene mode="backdrop" character={character} night={night} graphics={graphics} /></div>
        <div className="entry-vignette" />
        <header className="topbar"><Brand /><div className="topbar-right"><span className="status-dot" /> DEVELOPMENT BUILD <span className="topbar-divider" /> WEB CLIENT 0.3</div></header>
        <section className="entry-content">
          <AccountPanel onProfile={(p) => { setPlayerName(p.name); setCharacter({ ...defaults, ...p.character }); setSpawn(p.spawn); }} />
          <div className="eyebrow"><span className="eyebrow-line" /> YOUR CITY. YOUR STORY.</div>
          <h1>Şehir seni<br /><em>bekliyor.</em></h1>
          <p className="entry-copy">Kendi hikâyeni yaz. Yeni sokaklar keşfet, karakterini oluştur ve CITYLIFE dünyasına adım at.</p>
          <div className="entry-card">
            <label className="field-label" htmlFor="player-name">OYUNCU ADI</label>
            <div className="input-wrap"><span className="input-prefix">@</span><input id="player-name" maxLength={18} placeholder="Oyuncu adını gir..." value={playerName} onChange={(e) => setPlayerName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && startCharacter()} /></div>
            <button className="primary-button" onClick={startCharacter}>TEK OYUNCULU GİR <Icon name="arrow" /></button>
            <div className="entry-separator"><span /> <small>VEYA DAVET KODU</small> <span /></div>
            <div className="input-wrap code-input"><input maxLength={12} placeholder="Örn. CL-7K2P9" value={roomCode} onChange={(e) => setRoomCode(e.target.value.toUpperCase())} /></div>
            <button className="secondary-button" onClick={attemptRoomJoin}>ODA KODUYLA KATIL <Icon name="users" /></button>
            <div className="entry-separator"><span /> <small>SADECE DÜNYA SAHİBİ</small> <span /></div>
            <div className="input-wrap code-input"><input type="password" placeholder="Yönetici anahtarı" value={adminKey} onChange={(e) => setAdminKey(e.target.value)} autoComplete="off" /></div>
            <button className="secondary-button" onClick={createOnlineRoom}>YENİ DÜNYA OLUŞTUR <Icon name="arrow" /></button>
            <div className="online-note"><span className={onlineStatus === 'connected' ? 'status-dot' : 'amber-dot'} /> {onlineStatus === 'connecting' ? 'Sunucuya bağlanılıyor...' : onlineStatus === 'connected' ? `Çevrimiçi · ${onlinePlayers.length + 1} oyuncu` : 'Oda oluşturmak için yönetici anahtarı gerekir. Tek oyunculu şehir önizlemesi de kullanılabilir.'}</div>
            <button className="server-test-button" type="button" onClick={checkGameServer} disabled={serverCheckBusy}>
              {serverCheckBusy ? 'SUNUCU KONTROL EDİLİYOR…' : 'SUNUCU BAĞLANTISINI TEST ET'}
            </button>
            {serverHealth && (
              <div className={`server-diagnostics ${serverHealth.ok ? 'server-diagnostics-ok' : 'server-diagnostics-error'}`} role="status">
                <strong>{serverHealth.ok ? 'RENDER SUNUCUSU ONLINE' : 'SUNUCUYA ULAŞILAMADI'}</strong>
                {serverHealth.ok ? (
                  <>
                    <span>Aktif odalar: {serverHealth.data.activeRooms ?? '—'} · Oyuncular: {serverHealth.data.activePlayers ?? '—'}</span>
                    <span>ADMIN_KEY: {serverHealth.data.configuration?.adminKeyConfigured ? 'Ayarlı' : 'Eksik'}</span>
                    <span>ALLOWED_ORIGINS: {serverHealth.data.configuration?.allowedOriginsConfigured ? 'Ayarlı' : 'Eksik'}</span>
                    {serverHealth.data.configuration?.frontendOriginAllowed !== null && serverHealth.data.configuration?.frontendOriginAllowed !== undefined && <span>Bu Vercel adresine izin: {serverHealth.data.configuration.frontendOriginAllowed ? 'Evet' : 'Hayır'}</span>}
                  </>
                ) : <span>{serverHealth.error}</span>}
              </div>
            )}
          </div>
          <div className="entry-footer"><span><b>01</b> KARAKTERİNİ OLUŞTUR</span><i /> <span><b>02</b> ŞEHRİ KEŞFET</span><i /> <span><b>03</b> KENDİ HİKÂYENİ YAZ</span></div>
        </section>
        <div className="entry-bottom"><span>© 2026 CITYLIFE RP</span><span>BU SÜRÜM GELİŞTİRME ÖNİZLEMESİDİR</span></div>
        {notice && <div className="toast">{notice}</div>}
      </main>
    );
  }

  if (step === 'character') {
    return (
      <main className="creator-screen">
        <div className="creator-preview"><GameScene mode="preview" character={character} night={false} graphics={graphics} /><div className="preview-vignette" /><div className="preview-label"><span className="live-dot" /> KARAKTER ÖNİZLEMESİ <small>3D MODEL</small></div><div className="preview-bottom"><span>MODEL 01 / CITYLIFE CITIZEN</span><span>360° ÖNİZLEME</span></div></div>
        <section className="creator-panel">
          <header className="creator-header"><Brand compact /><button className="icon-button" onClick={() => setStep('entry')} aria-label="Geri dön"><Icon name="close" /></button></header>
          <div className="step-kicker">KARAKTER OLUŞTURMA <span>01 / 02</span></div>
          <h2>Hikâyen<br /><em>burada başlıyor.</em></h2>
          <p className="panel-copy">Şehirde seni temsil edecek karakteri oluştur. Görünümünü dilediğin gibi özelleştir.</p>
          <div className="form-section"><div className="section-heading">TEMEL BİLGİLER <span>01</span></div><div className="gender-options">{['Erkek', 'Kadın'].map((item) => <button key={item} className={`gender-option ${character.gender === item ? 'active' : ''}`} onClick={() => updateCharacter('gender', item)}><span className="gender-symbol">{item === 'Erkek' ? '♂' : '♀'}</span>{item}</button>)}</div></div>
          <div className="form-section"><div className="section-heading">GÖRÜNÜM <span>02</span></div><ColorPicker title="TEN RENGİ" value={character.skin} colors={swatches.skin} onChange={(v) => updateCharacter('skin', v)} /><ColorPicker title="SAÇ RENGİ" value={character.hair} colors={swatches.hair} onChange={(v) => updateCharacter('hair', v)} /><ColorPicker title="ÜST KIYAFET" value={character.outfit} colors={swatches.outfit} onChange={(v) => updateCharacter('outfit', v)} /><ColorPicker title="PANTOLON" value={character.pants} colors={swatches.pants} onChange={(v) => updateCharacter('pants', v)} /></div>
          <div className="character-name"><label className="field-label">KARAKTER ADI</label><div className="input-wrap"><input value={playerName} onChange={(e) => setPlayerName(e.target.value)} maxLength={18} /></div></div>
          <div className="creator-actions"><button className="text-button" onClick={() => setStep('entry')}>GERİ DÖN</button><button className="primary-button" onClick={() => setStep('spawn')}>DEVAM ET <Icon name="arrow" /></button></div>
        </section>
        {notice && <div className="toast">{notice}</div>}
      </main>
    );
  }

  if (step === 'spawn') {
    const locations = [
      { name: 'Merkez Meydanı', type: 'ŞEHİR MERKEZİ', desc: 'Şehrin kalbinde, yüksek binaların ve ana caddelerin arasında.', icon: '⌂' },
      { name: 'Marina Sahili', type: 'SAHİL BÖLGESİ', desc: 'Deniz havası, yürüyüş yolu ve kıyı manzarası.', icon: '≈' },
      { name: 'Çınar Mahallesi', type: 'YERLEŞİM', desc: 'Sakin sokaklar, apartmanlar ve küçük işletmeler.', icon: '⌂' },
    ];
    return (
      <main className="spawn-screen"><div className="spawn-backdrop"><GameScene mode="backdrop" character={character} night={night} graphics={graphics} /></div><div className="spawn-shade" /><header className="topbar"><Brand /><div className="topbar-right">KARAKTER HAZIR <span className="status-dot" /></div></header><section className="spawn-content"><div className="eyebrow"><span className="eyebrow-line" /> SON ADIM</div><h1>Nerede<br /><em>başlayacaksın?</em></h1><p>Şehirdeki ilk konumunu seç. Dilediğinde şehri keşfedebilirsin.</p><div className="spawn-options">{locations.map((item, index) => <button key={item.name} className={`spawn-option ${spawn === item.name ? 'selected' : ''}`} onClick={() => setSpawn(item.name)}><span className="spawn-index">0{index + 1}</span><span className="spawn-symbol">{item.icon}</span><span className="spawn-text"><small>{item.type}</small><b>{item.name}</b><em>{item.desc}</em></span><span className="spawn-check">✓</span></button>)}</div><button className="primary-button spawn-enter" onClick={enterCity}>ŞEHRE DOĞ <Icon name="arrow" /></button><button className="text-button spawn-back" onClick={() => setStep('character')}>KARAKTERİ DÜZENLE</button></section>{notice && <div className="toast">{notice}</div>}</main>
    );
  }

  return (
    <main className="game-screen">
      <GameScene mode="game" character={character} night={night} graphics={graphics} onNotice={setNotice} spawn={spawn} networkRef={networkRef} paused={menuOpen} muted={muted} worldSettings={worldSettings} />
      <div className="game-vignette" />
      <EconomyPanel />
      <RoleplayPanel />
      <AdminPanel room={room} players={onlinePlayers} networkRef={networkRef} />
      <header className="game-top-left"><div className="hud-brand"><Brand compact /></div><div className="player-card"><div className="player-avatar">{playerName.slice(0, 1).toUpperCase() || 'C'}</div><div><b>{playerName || 'Şehir Sakini'}</b><small>{room ? `${room.isOwner ? 'DÜNYA SAHİBİ' : 'VATANDAŞ'} · ${onlinePlayers.length + 1} OYUNCU` : 'TEK OYUNCULU ÖNİZLEME'}</small></div><span className="player-online" /></div></header>
      <div className="game-top-right"><div className="clock-card"><small>ŞEHİR SAATİ</small><b>{night ? '23:42' : '16:28'}</b><span>{night ? 'GECE · AÇIK' : 'GÜNDÜZ · AÇIK'}</span></div><button className="game-icon-button" onClick={() => setNight((v) => !v)} title="Gündüz/gece"><span>{night ? '☾' : '☀'}</span></button><button className="game-icon-button" onClick={() => setMuted((v) => !v)} title="Ses aç/kapat"><Icon name="volume" /></button><button className="game-icon-button" onClick={() => setMenuOpen(true)} title="Menü"><Icon name="settings" /></button></div>
      <div className="location-card"><span className="location-pin">⌖</span><div><small>{room ? `ODA KODU · ${room.code}` : 'ŞU AN BULUNDUĞUN YER'}</small><b>{spawn}</b></div></div>
      <MiniMap networkRef={networkRef} />
      <Chat networkRef={networkRef} />
      <div className="controls-hint"><span><b>W A S D</b> HAREKET</span><i /><span><b>SHIFT</b> KOŞ</span><i /><span><b>SPACE</b> ZIPLA</span><i /><span><b>MOUSE</b> KAMERA</span><i /><span><b>F</b> ARACA BİN / İN</span><i /><span><b>I</b> CÜZDAN</span><i /><span><b>P</b> TELEFON</span><i /><span><b>ESC</b> MENÜ</span></div>
      <div className="crosshair" />
      {menuOpen && <div className="pause-overlay"><div className="pause-panel"><div className="pause-head"><Brand compact /><button className="icon-button" onClick={() => setMenuOpen(false)}><Icon name="close" /></button></div><div className="step-kicker">OYUN MENÜSÜ</div><h2>Bir mola<br /><em>verelim.</em></h2><div className="setting-row"><div><b>Grafik kalitesi</b><small>Görüntü ve performans dengesi</small></div><select value={graphics} onChange={(e) => setGraphics(e.target.value)}><option>Low</option><option>Medium</option><option>High</option><option>Ultra</option></select></div><div className="setting-row"><div><b>Şehir zamanı</b><small>Gündüz ve gece görünümü</small></div><button className="secondary-small" onClick={() => setNight((v) => !v)}>{night ? 'Gece' : 'Gündüz'}</button></div><div className="setting-row"><div><b>Ses efektleri</b><small>Temel Web Audio efektleri aktif; kayıtlı ses paketi eklenmedi</small></div><button className="secondary-small" onClick={() => setMuted((v) => !v)}>{muted ? 'Kapalı' : 'Açık'}</button></div><button className="primary-button resume-button" onClick={() => setMenuOpen(false)}>OYUNA DÖN <Icon name="arrow" /></button><button className="text-button leave-button" onClick={leaveToEntry}>ANA MENÜYE DÖN</button></div></div>}
      {notice && <div className="toast game-toast">{notice}</div>}
      <div className="build-watermark">CITYLIFE RP <span>·</span> DEVELOPMENT BUILD 0.3</div>
    </main>
  );
}

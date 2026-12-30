# CITYLIFE RP — 3D Web Prototype + Multiplayer Room Server

Bu proje Vercel'de çalışan Vite + React + Three.js istemcisi ve Render üzerinde çalışacak WebSocket oda sunucusundan oluşur.

## Özellikler

- Türkçe giriş ve oyuncu adı
- Karakter görünümü seçimi ve 3D önizleme
- Başlangıç noktası seçimi
- Prosedürel 3D şehir sahnesi
- Üçüncü şahıs kamera, WASD, koşma ve zıplama
- Gündüz/gece ve grafik ayarları
- Render WebSocket sunucusunda oda oluşturma (yönetici anahtarıyla)
- Oda koduyla katılma
- Aynı odadaki oyuncuların karakterlerinin ve konumlarının senkronizasyonu
- Oyuncu ayrılma ve oda sahibi devri

## Mimari

- **Vercel:** Oyunun React/Three.js web istemcisi.
- **Render Web Service:** Sürekli çalışan Node.js + WebSocket oda sunucusu.
- **Oda kayıtları:** Şimdilik sunucu belleğinde tutulur. Render servisi yeniden başlatılırsa açık odalar ve kodlar silinir.

Bu sürümde hesap sistemi, kalıcı oyuncu kaydı, veri tabanı, araç fiziği, meslekler, ekonomi ve envanter henüz yoktur. Multiplayer şu an oda içi temel oyuncu/konum senkronizasyonudur.

## Render'a multiplayer sunucusunu dağıtma

1. Render Dashboard'da **New + → Web Service** seç.
2. Git sağlayıcısını bağla ve `thylmx35-netizen/citylife-rp` deposunu seç.
3. **Root Directory** değerini `citylife-rp-prototype/citylife-rp` yap.
4. Runtime: **Node**.
5. Build Command: `npm install`.
6. Start Command: `npm run start:server`.
7. Environment Variables ekle:
   - `ADMIN_KEY`: Kendin belirlediğin uzun, tahmin edilmesi zor yönetici anahtarı. Bunu kimseyle paylaşma ve istemci kodlarına yazma.
   - `MAX_PLAYERS`: `16`
   - `ALLOWED_ORIGINS`: `https://citylife-rp.vercel.app` (Vercel projendeki gerçek alan adını kullan; Vercel preview alan adlarını da kullanacaksan virgülle ekle).
8. Deploy tamamlanınca Render'ın verdiği `https://...onrender.com` servis adresini kopyala.
9. Vercel Dashboard → `citylife-rp` → Settings → Environment Variables bölümünde şunu ekle:
   - Name: `VITE_GAME_SERVER_URL`
   - Value: `wss://RENDER-SERVIS-ADRESIN.onrender.com/ws`
   `RENDER-SERVIS-ADRESIN` kısmını Render'ın verdiği gerçek servis adıyla değiştir.
10. Vercel'de yeni deployment başlat. Ortam değişkeni build sırasında frontend'e gömüldüğü için yeni deployment gerekir.

Sunucu sağlık kontrolü: `https://RENDER-SERVIS-ADRESIN.onrender.com/health`

## Yerelde çalıştırma

Node.js 20 veya üzeri gerekir.

Terminal 1 — multiplayer sunucusu:

```bash
npm install
ADMIN_KEY=yerel-test-anahtari npm run start:server
```

Windows PowerShell'de:

```powershell
$env:ADMIN_KEY="yerel-test-anahtari"
npm run start:server
```

Terminal 2 — web istemcisi:

```bash
npm run dev
```

Yerel istemci `ws://localhost:10000/ws` adresine bağlanır.

## Güvenlik ve çalışma notları

- `ADMIN_KEY` sadece Render Environment Variables içinde saklanmalı. GitHub'a, Vercel frontend değişkenlerine veya sohbete yazılmamalı.
- Oda oluşturma isteği sunucuda yönetici anahtarıyla doğrulanır.
- Oda kodları rastgele üretilir; oyuncu hareketleri sunucuda temel sınır kontrollerinden geçer.
- Şu an odalar RAM üzerinde tutulur; sunucu yeniden başlarsa odalar kapanır. Kalıcı dünya/karakter kaydı için daha sonra veritabanı eklenmeli.
- Render ücretsiz web servisleri uzun süre boşta kalınca uykuya geçebilir. İlk bağlantıda yeniden başlaması zaman alabilir ve deploy/yeniden başlatma sırasında WebSocket oyuncuları tekrar bağlanmalıdır.

## Vercel ayarları

- Framework Preset: Vite
- Root Directory: `citylife-rp-prototype/citylife-rp`
- Build Command: `npm run build`
- Output Directory: `dist`

## Kontroller

- `W A S D`: hareket
- `Shift`: koş
- `Space`: zıpla
- Mouse: kamerayı döndür (oyun alanına tıklayınca fare kilidi alınır)
- `Esc`: oyun menüsü / fare kilidini bırakma

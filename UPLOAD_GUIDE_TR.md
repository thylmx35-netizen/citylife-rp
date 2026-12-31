# CITYLIFE RP v0.3.1 — GitHub / Vercel / Render kurulum rehberi

## 1) ZIP'i aç

`CITYLIFE_RP_v8.zip` dosyasını bilgisayarında bir klasöre çıkar. Açtığında `package.json`, `index.html`, `src/`, `server/`, `supabase/` ve `public/` doğrudan aynı seviyede görünmeli. ZIP dosyasını GitHub'a tek dosya olarak yükleme.

## 2) GitHub'daki doğru klasöre yükle

Önceki konuşmada GitHub projesinin dosyaları şu klasörde görünüyordu:

`citylife-rp-prototype/citylife-rp/`

Vercel ve Render için önemli olan, `package.json` dosyasının bulunduğu klasördür. Yeni ZIP'in içindeki proje dosyalarını bu klasörün içine yükle. Sonuçta şu yapı oluşmalı:

```text
citylife-rp (repository)
└── citylife-rp-prototype/
    └── citylife-rp/
        ├── package.json
        ├── index.html
        ├── vite.config.js
        ├── src/
        ├── server/
        ├── public/
        └── supabase/
```

Dikkat: yanlışlıkla `citylife-rp-prototype/citylife-rp/citylife-rp/` şeklinde bir klasör daha oluşturma. `package.json` bir seviye daha aşağıya düşmemeli. Eski dosyalarla çakışan yeni dosyaların güncel sürümlerini yükle ve commit et. `.env` veya gerçek gizli anahtarları GitHub'a yükleme; `.env.example` güvenli örnek dosyadır.

## 3) Vercel

Vercel Project → Settings → Build and Deployment → Root Directory:

`citylife-rp-prototype/citylife-rp`

Build Command: `npm run build`  
Output Directory: `dist`  
Install Command: `npm install`

Environment Variables:

- `VITE_GAME_SERVER_URL` = `wss://SENIN-RENDER-ADRESIN.onrender.com/ws`
- `VITE_SUPABASE_URL` = Supabase proje URL'si
- `VITE_SUPABASE_ANON_KEY` = Supabase public anon/publishable key

Vercel değişkeni ekledikten veya değiştirdikten sonra yeniden deployment yap.

## 4) Render Web Service

Aynı GitHub deposunu seç. Root Directory yine:

`citylife-rp-prototype/citylife-rp`

- Runtime: Node
- Build Command: `npm install`
- Start Command: `npm run start:server`

Render Environment Variables:

- `ADMIN_KEY` = uzun ve tahmin edilmesi zor, gizli anahtar
- `MAX_PLAYERS` = `16`
- `ALLOWED_ORIGINS` = `https://SENIN-VERCEL-ADRESIN.vercel.app`

`ADMIN_KEY` değerini Vercel'e, GitHub'a veya herkese açık dosyalara koyma. Render'daki `/health` adresi sunucu durumunu JSON olarak gösterir.

## 5) Supabase

Supabase SQL Editor içinde şu migration dosyalarını sırayla çalıştır:

1. `supabase/migrations/001_profiles.sql`
2. `supabase/migrations/002_economy.sql`
3. `supabase/migrations/003_roleplay_systems.sql`

Yalnızca `anon` / publishable key web uygulamasına verilir. `service_role` anahtarı asla frontend'e konmaz.

## 6) Hazır 3D modelleri ekleme

Önce `MODEL_ASSET_GUIDE.md` dosyasını oku. Bu ZIP'e Quaternius/Kenney'nin model paketleri dahil edilmedi. `public/assets/models.example.json` dosyasını `models.json` olarak kopyalayıp yol manifestini düzenle. Resmî sayfalarından CC0 olarak sunulan paketleri indirip modelleri GLB formatına dönüştürdükten sonra `public/assets/` içindeki ilgili klasörlere yerleştirmen gerekir. Şehir parçaları için `public/assets/city/manifest.example.json` dosyasını `manifest.json` olarak kopyalayıp kendi model dosya adlarına göre düzenle.

Model dosyaları eklenmeden oyun fallback modellerle açılır. Gerçek GLB modellerinin görünmesi için dosya adlarının loader'daki yollarla eşleşmesi gerekir.

## 7) İlk test

- Render `/health` yanıtında `status: online` olmalı.
- Vercel ana sayfası Vite başlangıç ekranı yerine CITYLIFE arayüzünü göstermeli.
- Hesap/kalıcı kayıt özellikleri ancak Supabase migration'ları çalıştırılıp ortam değişkenleri girildikten sonra kullanılabilir.
- Oda kurma için Render'da `ADMIN_KEY` bulunmalı ve Vercel adresi `ALLOWED_ORIGINS` içinde olmalı.
- İki ayrı tarayıcı oturumuyla aynı oda koduna girerek multiplayer bağlantısını test et.

## Bilinen sınırlamalar

Bu paket genişletilmiş bir prototip ve teknik temel sunar; tamamlanmış GTA/FiveM ölçeğinde bir oyun değildir. Gerçek GLB model paketleri bu ZIP'e eklenmemiştir; Render oda durumu hâlâ bellek içindedir; bazı mesleklerin görev döngüsü yoktur; NPC/traffic simülasyonu istemci tarafındadır. Bu ortamda `npm install` zaman aşımına uğradığı için production build ve gerçek tarayıcı/WebGL testi doğrulanamadı.

## 8) Multiplayer bağlantısı çalışmazsa

Vercel entry ekranında `SUNUCU BAĞLANTISINI TEST ET` butonu bulunur. Bu buton Render `/health` uç noktasından gizli olmayan ayar durumlarını okur. Render yeni kodu deploy ettikten sonra `/health` yanıtında şunları kontrol et:

- `configuration.adminKeyConfigured` = `true` olmalı.
- `configuration.allowedOriginsConfigured` = `true` olmalı.
- Vercel sayfasının içinden health testi yapınca `configuration.frontendOriginAllowed` = `true` olmalı.

Render Environment değerleri:

- `ADMIN_KEY`: kullanıcı giriş ekranına yazdığı değerle birebir aynı, uzun gizli anahtar.
- `ALLOWED_ORIGINS`: `https://citylife-rp.vercel.app` (şema dahil, virgülle ayrılan diğer Vercel origin'leri gerekiyorsa ekle).
- `MAX_PLAYERS`: `16`.

`ADMIN_KEY` değerini web sayfasına, GitHub'a veya `VITE_` değişkenlerine koyma. `VITE_GAME_SERVER_URL` yalnızca WebSocket adresidir ve Config türünde tarayıcıya açık olmalıdır. Bu adres: `wss://citylife-server.onrender.com/ws`.

Not: Render'da sunucu kodu değiştiyse Render servisini de aynı GitHub commit'inden redeploy et. Yalnızca Vercel'i redeploy etmek Render backend kodunu güncellemez.

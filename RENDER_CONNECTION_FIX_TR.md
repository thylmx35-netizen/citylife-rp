# CITYLIFE RP v0.3.1 — Render bağlantı kontrolü

Bu rehber, Vercel'de `Yeni Dünya Oluştur` düğmesine basınca WebSocket bağlantısı kesilirse kullanılır.

## 1. Render servisi

Render Web Service şu depoyu ve `package.json` dosyasının bulunduğu alt klasörü kullanmalı:

- Repository: `thylmx35-netizen/citylife-rp`
- Root Directory: `citylife-rp-prototype/citylife-rp`
- Build: `npm install`
- Start: `npm run start:server`

Bu repo yolu farklıysa gerçek dosya konumuna göre düzelt.

## 2. Render Environment

- `ADMIN_KEY`: uzun, özel, tahmin edilmesi zor değer. Kullanıcı oyunda aynı değeri girmeli.
- `ALLOWED_ORIGINS`: tam olarak `https://citylife-rp.vercel.app`
- `MAX_PLAYERS`: `16`

Origin değerine `wss://`, `/ws`, ekstra path veya boşluk ekleme. Bu değişken yalnızca site origin'lerini kabul eder. Birden fazla origin gerekiyorsa virgülle ayır.

## 3. Sağlık kontrolü

`https://citylife-server.onrender.com/health` açıldığında:

- `status` = `online`
- `configuration.adminKeyConfigured` = `true`
- `configuration.allowedOriginsConfigured` = `true`

Vercel oyununun giriş ekranındaki `SUNUCU BAĞLANTISINI TEST ET` düğmesi ile kontrol yapıldığında `configuration.frontendOriginAllowed` = `true` olmalı.

Eğer `adminKeyConfigured` false ise Render'da `ADMIN_KEY` eksik. `allowedOriginsConfigured` false ise Render'da `ALLOWED_ORIGINS` eksik. `frontendOriginAllowed` false ise Vercel adresi yanlış yazılmış veya yeni backend henüz deploy edilmemiş.

## 4. Vercel Environment

Vercel Project → Settings → Environment Variables:

- Key: `VITE_GAME_SERVER_URL`
- Value: `wss://citylife-server.onrender.com/ws`
- Type: `Config` (Vite bu adresi tarayıcı koduna alır; bu gizli bir anahtar değildir)
- Environment: Production (Preview'da da test edilecekse Preview da seç)

Kaydet ve yeni Production deployment al.

## 5. Sıralama

1. Önce Render Environment değişkenlerini kaydet.
2. Render backend kodunu GitHub commit'inden redeploy et.
3. `/health` JSON'daki üç config işaretini kontrol et.
4. Vercel'de `VITE_GAME_SERVER_URL` Config değişkenini kaydet.
5. Vercel Production'ı redeploy et.
6. Giriş ekranında `SUNUCU BAĞLANTISINI TEST ET` düğmesine bas.
7. Her üç kontrol de doğruysa yönetici anahtarını girip dünya oluştur.

## Güvenlik

`ADMIN_KEY`, Supabase `service_role` ve diğer özel anahtarları Vercel'e, GitHub'a, ZIP'e veya herkese açık sohbete koyma. `VITE_` ile başlayan değişkenler tarayıcıya gönderilir.

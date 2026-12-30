# Durum (30.12.2026)

## Bu turda eklenen
- Yayalar, yapay trafik (kavşak ışık sırası, takip mesafesi, oyuncuda durma), gün/gece döngüsü ve canlı saat: `src/life.js`
- Otomatik yeniden bağlanma (6 deneme, artan bekleme), 60 sn içinde odaya ve konuma geri dönüş
- Hızlı araç kullanımında konumun reddedilmesi hatası düzeltildi

## Testler
- Geçti (iki istemci): oda oluşturma, katılma, hareket, araç hızı, ışınlanma reddi, yeniden bağlanma.
  Gerçek `ws` paketi yerine yalnızca testte kullanılan küçük bir taklit ile yapıldı.
- Geçti: değişen istemci dosyalarında sözdizimi kontrolü.
- YAPILAMADI: npm install, npm run build, npm run dev, tarayıcıda oynanış (paket sunucusuna erişim yok).

## Kurulum ve yayın
1. `npm install && npm run build`
2. Render: build `npm install`, start `npm run start:server`; `ADMIN_KEY`, `MAX_PLAYERS`, `ALLOWED_ORIGINS`
3. Vercel: `VITE_GAME_SERVER_URL=wss://SERVIS.onrender.com/ws`

## Tamamlanmayanlar
Supabase (SQL, hesap, kalıcı kayıt), ekonomi, banka, envanter, meslekler, evler, işletmeler, telefon, sohbet,
yönetici paneli, karakter modelleri ve animasyon paketleri, PBR/post-processing, yağmur, gerçek mini harita,
ses ayarları ve konumsal ses, araç fiziği/hasar/yakıt, araç senkronizasyonu.
Trafik ve yayalar her oyuncuda ayrı hesaplanır. Trafik ışıklarının görsel direği yoktur.
Yeniden bağlanan oyuncunun ilk hareketi mesafe kontrolünden muaftır.

## Supabase hesap ve karakter kaydı (yeni)
1. supabase.com'da proje aç, SQL Editor'da `supabase/migrations/001_profiles.sql` dosyasını bir kez çalıştır.
2. Project Settings içinden Project URL ve anon (publishable) anahtarını al.
3. Vercel'e `VITE_SUPABASE_URL` ve `VITE_SUPABASE_ANON_KEY` ekleyip yeniden dağıt (yerelde `.env.local`). service_role anahtarını kullanma.
4. E-posta onayı açıksa Authentication > URL Configuration içinde Site URL'yi Vercel adresin yap.

Testler: giriş, kaydetme, yükleme, oturum geri yükleme ve çıkış taklit edilmiş bir Supabase ile geçti. Gerçek Supabase, SQL ve arayüz denenmedi.
Kayıt kapsamı: ad, karakter görünümü, başlangıç noktası. Para, envanter ve konum henüz kaydedilmiyor.

## Ekonomi, envanter, kurye (yeni)
Kurulum: Supabase SQL Editor'da 001'den sonra `supabase/migrations/002_economy.sql` dosyasını bir kez çalıştır.
Oyunda `I` ile cüzdan açılır. Bakiye ve eşyalar yalnızca veritabanı fonksiyonuyla değişir.
Test: yalnızca JavaScript sözdizimi kontrolü. SQL (Postgres yok), arayüz, teslimat akışı ve build DENENMEDİ.
Sınırlar: teslimat noktasına varış yalnızca istemcide kontrol edilir (sunucu sadece en az 8 sn bekletir);
eşya kullanmak envanterden düşer ama henüz etkisi yoktur; oyuncular arası transfer yoktur.

## Harita ve sohbet (yeni)
M: büyük harita. T: sohbet (yalnızca çevrimiçi odada).
Sohbet sunucu testi taklit ws ile yapıldı. Harita, sohbet arayüzü ve build DENENMEDİ.

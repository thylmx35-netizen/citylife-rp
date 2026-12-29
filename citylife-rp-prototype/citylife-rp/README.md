# CITYLIFE RP — 3D Web Prototype

Bu paket, Vercel'de yayınlanabilen Vite + React + Three.js tabanlı ilk oynanabilir CITYLIFE RP prototipidir.

## İçindekiler

- Türkçe giriş ekranı ve oyuncu adı
- Karakter görünümü için temel renk seçenekleri ve 3D önizleme
- Başlangıç noktası seçimi
- Prosedürel oluşturulan 3D şehir sahnesi
- Üçüncü şahıs kamera ve karakter hareketi
- WASD, Shift, Space, mouse kamera kontrolleri
- Binalarla temel çarpışma
- Gündüz/gece görünüm seçimi
- Düşük / Orta / Yüksek / Ultra grafik seçenekleri
- Şehir HUD'u ve mini harita taslağı

## Yerelde çalıştırma

Node.js 20 veya güncel LTS sürümünü kurduktan sonra:

```bash
npm install
npm run dev
```

Vite'ın verdiği yerel adresi tarayıcıda aç.

Üretim derlemesi:

```bash
npm run build
```

## Vercel'e yükleme

1. ZIP'i bilgisayarında çıkar.
2. GitHub'daki `citylife-rp` deposuna gir.
3. `Add file` → `Upload files` seçeneğini aç.
4. ZIP içindeki dosyaları (ZIP dosyasının kendisini değil) depo köküne yükle. `src` klasörünü klasör olarak koru.
5. Commit changes yap.
6. Vercel, GitHub deposundaki yeni commit'i algılayıp otomatik deploy eder.

Vercel ayarları:
- Framework Preset: Vite
- Build Command: `npm run build`
- Output Directory: `dist`

## Önemli: Multiplayer durumu

Bu sürüm oynanabilir bir 3D istemci prototipidir. Henüz gerçek hesap, oda oluşturma, oda kodu, arkadaşların aynı dünyada görünmesi, sohbet, kalıcı kayıt, ekonomi, araç sürüşü veya meslek sistemleri bağlı değildir. Giriş ekranındaki oda kodu alanı bu durumu açıkça belirtir; gerçek multiplayer varmış gibi davranmaz.

Gerçek multiplayer için sonraki aşamada kimlik doğrulama ve kalıcı veritabanı (ör. Supabase) ile ayrı bir sürekli çalışan authoritative oyun sunucusu (ör. Colyseus) yapılandırılmalıdır. Yönetici yetkisi ve oda kodu sunucu tarafında doğrulanmalıdır. Gizli anahtarları `VITE_` değişkenleriyle frontend'e koyma.

## Kontroller

- `W A S D`: hareket
- `Shift`: koş
- `Space`: zıpla
- Mouse: kamerayı döndür (oyun sahnesine tıklayınca fare kilidi alınır)
- `E`: etkileşim bildirimi (etkileşim sistemi henüz eklenmedi)
- `F`: araç sistemi bildirimi (araç sistemi henüz eklenmedi)
- `Esc`: oyun menüsü / fare kilidini bırakma

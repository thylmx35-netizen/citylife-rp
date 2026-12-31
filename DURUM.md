# CITYLIFE RP — Uygulama Durumu

Güncelleme: 30 Aralık 2026

## Bu turda güncellenenler

- Arayüz sürüm etiketleri v0.3.1 olarak güncellendi; bildirim giriş animasyonundaki yatay merkezleme çakışması düzeltildi. Ses menüsü, Web Audio ile üretilen temel efektleri kayıtlı/harici ses paketinden doğru biçimde ayırıyor.

### 3D / GFX
- Local GLB/GLTF loader; erkek/kadın rigli karakter, ayrı in-place animasyon klipleri, sedan/SUV/coupe ve şehir landmark modelleri için dosya yolları eklendi. Şehir için `public/assets/city/manifest.json` üzerinden 180 adede kadar modüler GLB yerleşimi destekleniyor; örnek manifest eklendi.
- Model dosyası yoksa prosedürel fallback korunuyor; model varsa fallback gizleniyor.
- Harita model yuvaları şehir merkezi, yerleşim, sahil ve park bölgelerine genişletildi; yüklenen bina GLB'leri için basit bounding-box çarpışma alanı ekleniyor.
- Character model materyal adları `skin`, `hair`, `shirt/top/jacket`, `pants` gibi eşleşiyorsa seçilen renkleri uygulamayı deniyor.
- Ayrı GLB animasyon klipleri `idle.glb`, `walk.glb`, `run.glb`, `jump.glb` yoluyla yüklenebiliyor; rig kemik adları uyumlu ve root-motion kapalı olmalı.
- Procedural environment reflection map, asphalt bump map, High/Ultra bloom, ACES tone mapping, shadow map ve kalite profilleri korunup genişletildi.
- Admin panelinden gelen saat ve hava durumu artık GameScene/life simülasyonuna aktarılıyor.
- Açık hava, bulutlu, yağmur ve sis modları; yağmur parçacığı, değişen sis mesafesi, güneş yoğunluğu ve sokak lambası yoğunluğu ile uygulanıyor.
- Pause menüsü açıkken oyun girdileri bastırılıyor ve pointer lock bırakılıyor.
- Mouse yatay hareketi kamera orbit yönünü kontrol ediyor; WASD vektörleri aynı yaw referansından üretiliyor. Kodda yönler tutarlı görünse de gerçek tarayıcıda kontrol testi henüz yapılmadı.
- Park edilmiş ve trafik araçları için basit tekerlek animasyonu; harici araç modelinde wheel/tire node isimleri varsa onların da döndürülmesi eklendi.

### Multiplayer / server
- Oda sahipliği, oda sahibi geçici bağlantı kaybederse 60 saniye içinde geri dönmesine izin verecek şekilde düzeltildi; süre dolarsa mevcut oyunculardan biri sahipliği devralıyor.
- Reconnect döngüsü kullanıcı bağlantıyı kapatınca duruyor; tekrar denemeler sınırlı ve exponential backoff kullanıyor.
- Production Origin allowlist, room message rate limit, max player sınırı, health endpoint, duyuru/kick/world settings işlemleri var.
- World settings mesajı admin panelinden odadaki tüm istemcilere aktarılıyor.

### Kalıcı roleplay
- Supabase SQL migration 003 ile meslekler, araçlar, mülkler, telefon mesajları ve player settings tabloları eklendi. Meslek listesi polis, doktor, paramedik ve güvenlik gibi ek roleplay seçenekleriyle genişletildi.
- `citylife_action` RPC; state yükleme, meslek seçme, araç/mülk satın alma ve mesaj yollama işlemlerini auth kontrolüyle yürütüyor.
- Roleplay panelinde nakit/banka özeti ve gelen mesajda gönderen oyuncu adı gösteriliyor.

### 3D hazır model kaynakları
- `MODEL_ASSET_GUIDE.md` içinde Quaternius ve Kenney'nin resmi, CC0 olarak belirtilen model pack sayfaları ve tam dosya isimleri belgelendi.
- Üçüncü taraf model dosyaları ZIP içine alınmadı; paket indirme aracı bu ortamda erişemedi ve dosya içerikleri gerçek zamanlı doğrulanamadı. Loader yalnızca modelleri eklediğinde kullanıma hazır.

## Kontrol/test sonuçları

- `node --check server/index.js`, `src/life.js`, `src/multiplayer.js`, `src/account.js`, `src/assets/modelLoader.js`: başarılı.
- TypeScript transpile syntax scan: 13 JS/JSX dosyası, 0 sözdizimi hatası (son güncelleme sonrası yeniden kontrol edildi).
- `npm install --no-audit --no-fund` bu ortamda zaman aşımına uğradı; `node_modules` oluşmadı.
- Bu nedenle `npm run build`, gerçek WebGL tarayıcı testi, iki ayrı istemciyle multiplayer testi, Supabase migration execution ve Render/Vercel deployment testi yapılmadı. Bu turda ayrıca proje klasörü içi yükleme rehberi eklendi ve sahneden çıkarken WebSocket oturumunun düzgün kapatılması düzeltildi.

## Bilinen eksikler

- GLB şehir, karakter, araç ve animasyon dosyaları ayrıca indirilip `public/assets/` içine yerleştirilmeli. Bu ortamdan model arşivleri indirilemedi; gerçek GLB dosyaları teslim ZIP’inde bulunmuyor.
- Quaternius/Kenney varlıkları stilize game-ready pack'ler; fotogerçekçi GTA V varlıkları değiller.
- Harita hâlâ prosedürel temel + isteğe bağlı landmark GLB'lerden oluşuyor; bütün şehir blokları hazır model paketinden birleştirilmiş değil.
- Fizik ve araç sürüşü hâlâ arcade tabanlı; gelişmiş süspansiyon/lastik fiziği yok.
- NPC ve trafik istemci tarafında simüle ediliyor; server-authoritative multiplayer entity değiller.
- Meslek seçimi kaydoluyor; kurye dışında işlere ait tam görev zincirleri yok.
- Araç/mülk alımı kaydoluyor; satın alınan aracın garajdan gerçek networked spawn'ı ve ev iç mekânı henüz yapılmadı.
- Telefon ilk mesajlaşma altyapısı; tam arama, kişi listesi ve bildirimler yok.
- Admin paneli oda sahibi araçları; global admin paneli değil.
- Render oda kodları ve canlı oda state'i bellekte; servis restartında silinir.
- Supabase tabloları ve RPC'ler canlı projede çalıştırılıp doğrulanmalı.

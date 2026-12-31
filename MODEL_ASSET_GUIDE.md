# CITYLIFE RP — Hazır 3D model ve animasyon kurulumu

Bu proje üçüncü taraf modelleri çalışma anında internetten hotlink etmez. Modelleri lisans koşullarına uygun biçimde indirip proje içindeki `public/assets/` klasörlerine koyduğunda Vercel bunları kendi sitesinden sunar. Böylece oyun dış sitelerin bağlantılarına bağımlı kalmaz.

## Önerilen resmi kaynaklar

1. **Şehir / binalar — Quaternius Downtown City MegaKit**  
   https://quaternius.itch.io/downtown-city-megakit  
   300'den fazla modüler şehir ve sokak modeli; glTF dâhil birden fazla format; yayıncı sayfasında CC0 olarak belirtiliyor. Bu paket tek parça hazır GTA haritası değildir; modüler parçalarla şehir blokları kurulmalıdır.

2. **Karakterler — Quaternius Universal Base Characters**  
   https://quaternius.itch.io/universal-base-characters  
   Erkek/kadın rigli oyun karakterleri ve glTF sürümü sunuluyor; yayıncı sayfası CC0 lisansını belirtiyor. Stilize oyun sanatıdır, fotogerçekçi insan modeli değildir.

3. **Araçlar — Kenney Car Kit**  
   https://kenney-assets.itch.io/car-kit  
   40'tan fazla araç modeli, glTF dâhil formatlar ve CC0 lisansı. Görsel tarzı stilizedir.

4. **Ek şehir parçaları — Kenney City Kit Suburban**  
   https://kenney-assets.itch.io/city-kit-suburban  
   Mahalle ve banliyö çevresi için ilave modüler modeller.

İndirmeden önce her paketin güncel lisans metnini tekrar kontrol et ve orijinal lisans/README dosyasını sakla. CC0 olması, modelin fotogerçekçi olduğu veya başka oyundan alınabileceği anlamına gelmez. GTA V/FiveM'den çıkarılmış telifli harita veya modelleri kullanma.

## Configurable model paths (new in v0.3.1)

`public/assets/models.example.json` dosyasını `public/assets/models.json` olarak kopyala. İçindeki karakter, animasyon ve araç yollarını indirdiğin GLB/GLTF dosyalarına göre değiştir. Loader hem `.glb` hem `.gltf` dosyalarını okuyabilir; `.gltf` kullanırsan ilişkili `.bin` ve texture dosyalarını da aynı göreli klasör yapısıyla kopyala. Güvenlik için manifest yalnızca `/assets/` altındaki yerel yolları kabul eder.

## Projenin beklediği dosyalar

```text
public/assets/
  city/
    manifest.json
    downtown-block-a.glb
    residential-block-a.glb
    park-props-a.glb
  characters/
    citizen-male.glb
    citizen-female.glb
  animations/
    idle.glb
    walk.glb
    run.glb
    jump.glb
  vehicles/
    sedan.glb
    suv.glb
    coupe.glb
```

`public/assets/city/manifest.example.json` dosyasını `manifest.json` olarak kopyalayıp içindeki dosya adları, konumlar, dönüşler ve ölçekleri indirdiğin modellerine göre değiştir. Manifest, modüler şehir GLB'lerini oyun dünyasına yerleştirir. Şehir için hazır bir tek parça harita indirmiş olmazsın; blokların yerleşimini manifestte sen veya bir 3D editöründe hazırlaman gerekir.

GLTF formatındaki modellerde doku ve `.bin` dosyaları ayrı gelebilir. En kolay dağıtım için Blender gibi bir 3D editörde modeli açıp dokularla birlikte GLB olarak dışa aktar. Dosya adlarını `models.json` içindeki yollarla eşleştir. Karakter modelinin ayakları zeminde, ileri yönü yerel `-Z` olmalı. Araçların önü de yerel `-Z` olmalı.

## Animasyon uyumluluğu

Karakter GLB'sinin içinde idle/walk/run/jump klipleri varsa öncelikle onlar kullanılır. Ayrı klipler yüklenecekse aynı humanoid rig, aynı kemik adları/hiyerarşisi ve in-place locomotion kullanılmalı. Farklı rig'lerin klipleri otomatik ve kusursuz biçimde retarget edilmez.

## Eksik model dosyalarının davranışı

Model dosyaları eklenmemişse oyun açılmaya devam eder ve prosedürel yedek karakter/araç/şehir görünümü kullanılır. Bu sürüm ZIP'inde üçüncü taraf GLB paketlerinin kendisi bulunmuyor; sadece yükleyici, örnek manifest ve kurulum kılavuzu var. Bu yüzden model dosyaları eklenmeden oyunda hazır Quaternius/Kenney modelleri görünmez.

## Animasyon kaynağı

Quaternius Universal Animation Library sayfası 120+ humanoid animasyon ve CC0 lisansı bildiriyor. Aynı humanoid iskelete retarget edilmiş, root-motion kapalı in-place klipleri dışa aktar. Ayrı klip dosyalarını `models.json` içindeki `animations` alanına yaz.

Not: Hazır model paketleri stilize oyun varlıklarıdır; gerçekçi insan fotoğrafçılığı veya GTA V düzeyinde fotogerçekçilik vaat etmez. Daha yüksek gerçekçilik için ayrı, lisansı açıkça izin veren yüksek detaylı varlıklar ve daha büyük texture setleri gerekir. Bu ZIP'e hiçbir üçüncü taraf model veya ses arşivi gömülü değildir.

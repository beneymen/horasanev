# HorasanEv

Home Assistant için otomatik, oda tabanlı tablet paneli. Cihazlarını tanır, odalara yerleştirir ve evine özel bir kontrol paneli kurar. Bütün özellikler açıktır; lisans, hesap ya da bulut yoktur.

## Kurulum (uygulama mağazası)

Home Assistant OS gerekir.

1. **Depoyu ekle.** Bu bağlantıya bas, Home Assistant açılınca **Ekle**'ye bas:

   [![Depoyu Home Assistant'a ekle](https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fbeneymen%2Fhorasanev)

   Bağlantı çalışmazsa: Ayarlar → Uygulamalar → Uygulama mağazası → sağ üstteki menü → Depolar. Şu adresi ekle: `https://github.com/beneymen/horasanev`
2. **Kur ve başlat.** Mağazada **HorasanEv**'i aç, **Kur**'a, sonra **Başlat**'a bas. Home Assistant bir kez yeniden başlar.
3. **Paneli aç.** Kenar çubuğundaki **HorasanEv**'e bas. Kurulum sihirbazı cihazlarını bulur ve odalara yerleştirir.

Depoyu eklerken Home Assistant, kendi mağazası dışındaki uygulamalar için standart bir uyarı gösterir.

## Diğer kurulum yolları

- **HACS:** HACS → Özel depolar → `https://github.com/beneymen/horasanev`, tür "Integration". Kur, Home Assistant'ı yeniden başlat, Ayarlar → Cihazlar ve servisler → Entegrasyon ekle → HorasanEv.
- **Elle:** `custom_components/horasanev` klasörünü `/config/custom_components/` içine kopyala, yeniden başlat, entegrasyonu ekle. Container ve Core kurulumlarında bu yolu kullan.

## Özellikler

**Temel**
- Kurulum sihirbazı ve otomatik oda yerleşimi
- Bütün cihaz kartları: ışık (parlaklık, renk sıcaklığı, renk, efekt), perde/panjur, klima/termostat, fan, medya, alarm (tuş takımı), kilit, kamera, robot süpürge, nem cihazı, kombi/su ısıtıcı, vana, siren, sayaç, sayı ve seçim
- Her cihaz yalnız yapabildiği düğmeleri gösterir
- Ana ekranda oda karoları: sıcaklık, nem, açık ışık, açık kapı, hareket, çalan medya
- Güvenlik ve Robot Süpürge sayfaları kendiliğinden açılır
- Duman, gaz, karbonmonoksit ve su kaçağı sensörleri, adı ne olursa olsun bütün ekranlarda kritik uyarı verir
- Kapı zili çalınca kamera ekranın ortasında açılır; kilit düğmesi ve kapanma süresi ayarlanır
- Kalan süre kartı: sayaçlar, çamaşır ve bulaşık makinesinin bitişi
- Koyu, açık ve ek temalar; özel gün ve mevsim temaları; canlı hava arka planı
- Saate göre gece görünümü
- Ekran koruyucu: saat ve hava, fotoğraf slaytı, kararmış panel, siyah ekran
- Panel kilidi (PIN), temizlik modu, performans modu
- Belirli süre sonra ana ekrana dönüş

**Ekranlar**
- Sınırsız tablet; her tablet kendi odalarını, açılış sayfasını, temasını gösterebilir
- Tabletleri tek yerden adlandırma, ayarlama, yenileme, tanımlama
- Hareketle uyanma (hareket ya da varlık sensörü)
- Tablet başına "Rahatsız etmeyin" ve ekran saatleri
- Büyük kartlar
- Uzun basma ve çift dokunma eylemleri
- Koşullu kart: cihaz durumu, saat aralığı, ekran genişliği, kullanıcı; "hepsi" ya da "biri yeter"
- Süreli özet çipleri ve zamanlayıcı geri sayımı

**İletişim**
- Panel otomasyonları: ekran uyarısı, cihaz penceresi, sayfa, kamera ya da sesli duyuru; hazır şablonlar (çamaşır bitti, garaj açık kaldı, su kaçağı ve daha fazlası). Kurallar Home Assistant içinde çalışır.
- Sesli duyuru (TTS) ve tabletler arası interkom mesajı
- Home Assistant otomasyonlarından panele servisler: `horasanev.notify`, `horasanev.navigate`, `horasanev.show_camera`, `horasanev.wake`

**Evinin kendisi**
- Sınırsız kendi sayfan ve kartın
- Sensör grafiği: 6 saat, 24 saat, 7 gün, 30 gün, 1 yıl, canlı
- Enerji akışı, anlık tüketim, dinamik tarife ve anlık maliyet
- Medya sayfası: müziği başka odaya taşıma, grup sesi, kısayollar, kaynak filtresi
- Mutfak zamanlayıcısı (Home Assistant'ta çalışır; bitince `horasanev_timer_finished` olayı)
- Robot süpürge bakım paneli ve temizlik geçmişi
- İklim ve kombi sayfası
- Aile takvimi ve yapılacaklar
- Evin 3D görünümü ve kat planı çizici (oda, duvar, kapı, pencere, eşya, cihaz)
- Kişiler, ev sağlığı (pili azalan ve ulaşılamayan cihazlar)
- Arama ve Assist komut kutusu
- Ayarları dışa ve içe aktarma, otomatik yedekler (son 15)

## Geliştirme

```bash
npm install
npm run build
```

Arayüz kaynakları `src/` altındadır; derlenmiş dosya `custom_components/horasanev/frontend/horasanev-panel.js`.
Backend testleri `tests/` altındadır (pytest-homeassistant-custom-component).

## Güvenlik

HorasanEv bir ekran ve kumandadır; güvenlik ya da alarm ürünü değildir. Alarm, kilit ve ısıtıcı gibi cihazlarda yalnız panele güvenme. Paneli ve Home Assistant'ı internete doğrudan açma.

# HorasanEv

HorasanEv, Home Assistant için otomatik, oda tabanlı bir tablet panelidir.

## Kurulum

1. **Başlat**'a bas.
2. Eklenti paneli Home Assistant'a kurar. Home Assistant bir kez kendiliğinden yeniden başlar.
3. Yaklaşık bir dakika sonra kenar çubuğunda **HorasanEv** görünür. Sayfayı yenilemen gerekebilir.
4. HorasanEv'i aç. Kurulum sihirbazı cihazlarını bulur ve odalara yerleştirir.

Kayıtta "HorasanEv is ready" yazınca kurulum bitmiştir.

## Ayarlar

- **Gerekince Home Assistant'ı yeniden başlat**: Açıkken eklenti, panel ilk kez kurulduğunda ya da güncellendiğinde Home Assistant'ı yeniden başlatır. Kapatırsan yeniden başlatmayı sen yaparsın.

## Güncelleme

Eklenti güncellenince panel de güncellenir. Home Assistant bir kez yeniden başlar.

## Kaldırma

1. Ayarlar → Cihazlar ve servisler → HorasanEv → Sil.
2. Eklentiyi kaldır.
3. `/config/custom_components/horasanev` klasörünü sil ve Home Assistant'ı yeniden başlat.

## Ne yapar, neye dokunur?

Eklenti yalnız `custom_components/horasanev` klasörünü yazar ve HorasanEv entegrasyonunu ekler. Cihazlarına, ayarlarına ve otomasyonlarına dokunmaz. Panel düzeni Home Assistant'ın kendi deposunda tutulur. İnternete bağlanmaz.

HorasanEv bir ekran ve kumandadır; güvenlik ya da alarm ürünü değildir.

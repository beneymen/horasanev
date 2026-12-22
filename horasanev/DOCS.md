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

## Eski iPad'ler (iOS 9-14)

Eski iPad'in tarayıcısı HorasanEv panelini açamaz. Bu iPad'lerde App Store'daki "HA Dashboard" uygulamasını kullan ve pano olarak **HorasanEv Eski iPad**'i seç ("HorasanEv Kiosk" bu uygulamada çalışmaz). Pano, HorasanEv'deki odalarından kendiliğinden oluşur; odaları HorasanEv'de düzenle. Panoyu elle değiştirirsen değişiklik sonraki güncellemede silinir. Duyuru ve ekran koruyucu bu panoda yoktur.

**Diafon:** iPad'in Safari'sinde `https://<Home Assistant adresin>/horasanev-ipad` sayfasını aç, giriş yap, "Diafonu başlat"a dokun ve mikrofona izin ver. Büyük düğmeyi basılı tutup konuş. Mikrofon için adres HTTPS olmalıdır. Ses yalnız bu sayfa ekranda açıkken gelir: Ayarlar › Ekran ve Parlaklık › Otomatik Kilit'i "Asla" yap. Sayfayı ana ekrana ekleyip oradan açma; iOS 12 orada mikrofona izin vermez.

## Güncelleme

Eklenti güncellenince panel de güncellenir. Home Assistant bir kez yeniden başlar.

## Kaldırma

1. Ayarlar → Cihazlar ve servisler → HorasanEv → Sil.
2. Eklentiyi kaldır.
3. `/config/custom_components/horasanev` klasörünü sil ve Home Assistant'ı yeniden başlat.

## Ne yapar, neye dokunur?

Eklenti yalnız `custom_components/horasanev` klasörünü yazar ve HorasanEv entegrasyonunu ekler. Panel iki gizli pano oluşturur: "HorasanEv Kiosk" ve "HorasanEv Eski iPad". Cihazlarına, ayarlarına ve otomasyonlarına dokunmaz. Panel düzeni Home Assistant'ın kendi deposunda tutulur. İnternete bağlanmaz.

HorasanEv bir ekran ve kumandadır; güvenlik ya da alarm ürünü değildir.

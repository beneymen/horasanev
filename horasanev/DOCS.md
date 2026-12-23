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

**iOS 12 ve üstü:** Safari'de `https://<Home Assistant adresin>/horasanev-ipad` sayfasını aç ve giriş yap. Bu sayfa HorasanEv'in eski iPad'ler için yapılmış panelidir: ev, odalar, güvenlik, medya, takvim, mutfak ve diafon. Odaları tam panelde düzenle, bu sayfa aynı odaları gösterir.

- **Diafon:** "Diafonu aç"a dokun, mikrofona izin ver, sonra büyük düğmeyi basılı tutup konuş. Sayfa yeniden açılırsa bir kez daha dokun; Safari sesi dokunmadan açmaz. Adres HTTPS olmalıdır.
- **Ekran açık kalsın:** Ses ve uyarılar yalnız sayfa ekrandayken gelir. Ayarlar › Ekran ve Parlaklık › Otomatik Kilit'i "Asla" yap.
- **Ana ekrana ekleme:** iOS 12, ana ekrandan açılan sayfaya mikrofon izni vermez. Sayfayı Safari sekmesinde açık bırak.

**Daha eski iPad'ler (iOS 9-11):** App Store'daki "HA Dashboard" uygulamasını kullan ve pano olarak **HorasanEv Eski iPad**'i seç ("HorasanEv Kiosk" bu uygulamada çalışmaz). Pano odalarından kendiliğinden oluşur; elle yaptığın değişiklik sonraki güncellemede silinir. Bu uygulamada diafon, duyuru ve ekran koruyucu yoktur.

## Güncelleme

Eklenti güncellenince panel de güncellenir. Home Assistant bir kez yeniden başlar.

## Kaldırma

1. Ayarlar → Cihazlar ve servisler → HorasanEv → Sil.
2. Eklentiyi kaldır.
3. `/config/custom_components/horasanev` klasörünü sil ve Home Assistant'ı yeniden başlat.

## Ne yapar, neye dokunur?

Eklenti yalnız `custom_components/horasanev` klasörünü yazar ve HorasanEv entegrasyonunu ekler. Panel iki gizli pano oluşturur: "HorasanEv Kiosk" ve "HorasanEv Eski iPad". Cihazlarına, ayarlarına ve otomasyonlarına dokunmaz. Panel düzeni Home Assistant'ın kendi deposunda tutulur. İnternete bağlanmaz.

HorasanEv bir ekran ve kumandadır; güvenlik ya da alarm ürünü değildir.

# Değişiklikler

## 1.10.0

- Eski iPad'in Safari sayfası (`/horasanev-ipad`) artık HorasanEv panelinin kendisi: ev, odalar, güvenlik, medya, takvim ve listeler, mutfak zamanlayıcısı ve diafon tek sayfada. Panel açılır açılmaz kullanılır; diafon için "Diafonu aç"a bir kez dokunmak yeter.
- Işık parlaklığı ve rengi, klima, perde, süpürge ve medya bu sayfadan ayarlanır. Kilitler yalnız kilitlenebilir, açılamaz.
- Bu sayfada ekran koruyucu, kapı zili, duman, gaz ve su kaçağı uyarıları var.
- HA Dashboard uygulamasındaki "Diafon" düğmesinin adı "HorasanEv" oldu; bu paneli açar.

## 1.9.2

- Eski iPad panosu: takvim başlıklarından e-posta adresi kaldırıldı, dik ekranda tarih artık simgelerle çakışmıyor.

## 1.9.1

- Eski iPad panosu: takvim sayfasında her takvim kendi adıyla ve haftalık listeyle görünür. Önceden aynı ay görünümü adsız olarak tekrarlanıyordu.
- Eski iPad panosu: ana sayfadaki kısayollar iki sıraya bölündü, "Hepsini kapat" yazısı artık kesilmiyor.

## 1.9.0

- Eski iPad'lerde bas-konuş diafon: iPad'in Safari'sinde `https://<adresin>/horasanev-ipad` sayfasını aç. Konuşur, gelen sesleri çalar; saat, hava ve oda ışıkları da aynı sayfadadır.
- "HorasanEv Eski iPad" panosuna bu sayfayı açan **Diafon** düğmesi eklendi.

## 1.8.0

- Eski iPad'ler (iOS 9-14) için ayrı bir HorasanEv: "HA Dashboard" uygulamasında **HorasanEv Eski iPad** panosunu seç. Saat, hava, oda kartları, ışık parlaklığı, "hepsini kapat", oda sayfaları ve takvim bulunur.
- Bu pano odalarından kendiliğinden oluşur ve HorasanEv'de odaları değiştirince güncellenir. Panoda elle yapılan değişiklikler korunmaz.

## 1.7.1

- Hava kartındaki ve arka plandaki bulutlar gerçekçi oldu: parçalı havada ayrı beyaz bulutlar, kapalı ve yağmurlu havada gri bulut örtüsü, gece ay ışığında koyu bulutlar.
- Parçalı bulutlu gecelerde yıldızlar da görünür.

## 1.7.0

- Pil koruma (tablet ayarları): tabletin takılı olduğu akıllı priz, pil %30'a inince açılır, %80'e çıkınca kapanır. Sınırlar değiştirilebilir.

## 1.6.0

- Ana sayfa kaydırmadan tek ekrana sığar: gökyüzü, 7 günlük takvim, çalan müzik ve bütün odalar birlikte görünür.
- Enerji tasarrufu (tablet ayarları): oda boşalınca ekran kararır ve tabletin gerçek parlaklığı kısılır, sensör birini görünce ekran açılır.

## 1.5.2

- Açık televizyon, oda kartında açık cihaz sayılır.

## 1.5.1

- Home Assistant menüsü açıkken ana sayfa kartları dar alana sığar.

## 1.5.0

- Lamba parlaklığı kartın üstünden ayarlanır: kartı sağa sola kaydır ya da yüzde çubuğuna dokun. Perde, fan ve ses için de kartta çubuk var.
- Oda kartlarında bütün ışıkları açan ve kapatan düğmeler var. Işığı yanan oda kendi ışığının renginde parlar.
- Ana sayfa yenilendi: canlı gökyüzü, büyük saat, saatlik hava tahmini, ay takvimi, yaklaşan etkinlikler ve çalan müzik.
- Durum bildirmeyen lambalar (Govee gibi) panelden kullanılabilir.

## 1.4.0

- Home Assistant uygulamasının kiosk modunda HorasanEv seçilebilir: "HorasanEv Kiosk" panosu kendiliğinden oluşturulur.

## 1.3.0

- Panel açıkken sesli mesaj bazen çalmıyor, yalnız bildirim geliyordu. Düzeldi: ses her dokunuşta açılır, engellenirse Web Audio ile çalınır.
- Kaçan sesli mesaj, uygulama öne gelince kendiliğinden çalar (5 dakika içinde).
- Android telefonlarda sesli mesaj uygulama kapalıyken de kendiliğinden çalar (telsiz gibi).

## 1.2.1

- Telefon adları Türkçe karakterlerle doğru gösterilir.

## 1.2.0

- Duyurularda ve bas konuşta telefonlar (Home Assistant uygulaması) seçilebilir.
- Telefonlara uygulama kapalıyken de bildirim gider. iPhone'da bildirime basılı tutunca sesli mesaj çalar.
- Sesli mesajlar 30 dakika saklanır.

## 1.1.1

- Sessiz ya da çok kısa ses kaydı MP3'e çevrilemeyince düz çevirme denenir.

## 1.1.0

- Bas konuş (diyafon): mikrofon düğmesini basılı tut, konuş, bırak. Ses bütün tabletlerde ve seçili hoparlörlerde çalar.
- Gelen sesli mesajda "Dinle" ve yalnız gönderene "Bas cevapla".
- Ayarlar → Duyuru ve interkom: bas konuş hoparlörleri ve aç/kapat seçenekleri.

## 1.0.0

- İlk sürüm.

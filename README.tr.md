# Clean X

Clean X, X’teki reklamları temizleyen, kalabalık arayüz bölümlerini sadeleştiren ve ne göreceğiniz üzerinde birkaç ek kontrol veren küçük bir Chrome eklentisidir. Yalnızca `x.com` ve `twitter.com` üzerinde çalışır; her şey tarayıcının içinde yerel olarak yürür.

![Clean X penceresi: ana filtreler, sidebar seçenekleri, kelime ve hesap filtreleri](docs/popup-tr.png)

## Neler yapar?

- Ana akış, yanıtlar, arama ve medya yan panellerindeki sponsorlu gönderileri gizler
- "Ad from …", "… adresinden reklam" gibi reklam etiketlerini ve reklam kartlarını gizler
- Gönderilerdeki Grok düğmelerini gizler
- Fareyle açılan profil kartlarını ve araç ipuçlarını gizler
- Görsel düzenleme düğmelerini; video oynatıcıdaki resim içinde resim, altyazı ve ayar düğmelerini gizler
- Sol sidebar öğelerini tek tek göstermenize veya gizlemenize izin verir (Anasayfa, Keşfet, Bildirimler, Takip et, Sohbet, Aramalar, Grok, Geçmiş, İçerik Üreticisi Stüdyosu, Makaleler, Premium, Profil, Daha fazla, Gönderi)
- Sağ sidebar bölümlerini göstermenize veya gizlemenize izin verir: Trendler, Kimi takip etmeli, Premium promosyonu, X'te Canlı ve altbilgi
- İsteğe bağlı olarak akıştaki yeniden paylaşımları ve/veya yanıtları gizler (ikisi de varsayılan kapalı)
- Belirli kelimeleri ve hesapları sessize almanızı sağlar; Türkçe uyumlu eşleşme ve isteğe bağlı yalnızca tam kelime modu vardır

Reklamdan bahseden veya içinde "reklam" kelimesi geçen normal gönderilere, siz bir kelime/hesap filtresi eklemedikçe dokunulmaz. X logosu, hesap menüsü, arama kutusu ve normal akış bağlantıları görünür kalır.

## Kurulum

1. [Son sürümün](https://github.com/thepinkpolo/clean-x/releases/latest) zip dosyasını indirip çıkarın veya bu depoyu klonlayın.
2. Chrome’da `chrome://extensions` adresini açın.
3. **Geliştirici modu** seçeneğini açın.
4. **Paketlenmemiş öğe yükle** düğmesine basıp çıkardığınız veya klonladığınız klasörü seçin.
5. Açık X sekmelerini yenileyin.

Chrome 111 veya üzeri gerekir.

## Kullanım

Filtreler kendiliğinden çalışır. Araç çubuğundaki simgeye tıklayarak toplamda kaç öğenin gizlendiğini görebilir ve katlanabilir bölümleri açabilirsiniz:

- **Filtreler** — ana temizleme kategorilerini açıp kapatma
- **Sidebar** — sol sidebar’da hangi öğelerin görüneceğini seçme
- **Sağ sidebar** — sağ sidebar’da hangi bölümlerin görüneceğini seçme
- **Akış** — isteğe bağlı olarak yeniden paylaşımları veya yanıtları gizleme
- **Kelime ve hesaplar** — her satıra bir sessize alınmış kelime veya hesap; filtreyi açıp kapatma ve tam kelime eşleşmesi seçeneği
- **Sayaçlar** — türlere göre dağılım
- **Ayarlar ve veri** — sayaçları sıfırlama (iki tıklamalı onay) ve ayarları JSON olarak dışa/içe aktarma

Tüm anahtarlar açık X sekmelerinde anında etki eder ve oturumlar arasında hatırlanır. Panel, Chrome’un diline göre Türkçe veya İngilizce açılır.

## Bilinmesi iyi olanlar

- Tek izin isteği `storage` içindir. Sayaçlar ve ayarlar Chrome’da yerel olarak saklanır.
- Eklenti hiçbir ağ isteği yapmaz; çerezleri veya hesap verilerini okumaz.
- X sayfa yapısını zaman zaman değiştirdiği için yeni bir reklam düzeni veya sidebar değişikliği kurallar güncellenene kadar gözden kaçabilir. Tersi de olabilir: normal bir gönderi gizleniyorsa bu bir hatadır ve bildirilmeye değer.
- Yeniden paylaşım ve yanıt tespiti yapısal işaretler kullanır ve çevrimdışı fixture’larla doğrulanır; X bu işaretleri değiştirirse kurallarda küçük bir güncelleme gerekebilir.
- Kelime/hesap filtreleri yalnızca gönderinin kendi metnine ve yazarına uygulanır; alıntılanan gönderiler veya bağlantı kartları etkilenmez.
- Bu eklenti X için odaklı bir temizleme aracıdır; genel amaçlı bir içerik engelleyici değildir.

## Geliştirme

Birim ve güvenlik testleri Node.js ile çalışır:

```sh
npm run test:unit
```

Tarayıcı testleri Playwright ve Chromium kullanır. Gerçek paketlenmemiş eklentiyi çevrimdışı fixture’larla yükler. `PLAYWRIGHT_MODULE` ve `CHROMIUM_PATH` ortamda yoksa ayarlayıp şunu çalıştırabilirsiniz:

```sh
npm test
```

English: [README.md](README.md)

## Lisans

[MIT](LICENSE)

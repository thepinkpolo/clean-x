# Clean X

Clean X, X’teki reklamları ve gözü rahatsız eden bazı arayüz öğelerini gizleyen küçük bir Chrome eklentisidir. Yalnızca `x.com` ve `twitter.com` üzerinde çalışır; her şey tarayıcının içinde yerel olarak yürür.

## Neleri gizler?

- Ana akış, yanıtlar, arama ve medya yan panellerindeki sponsorlu gönderiler
- "Ad from …", "… adresinden reklam" gibi reklam etiketleri ve reklam kartları
- Gönderilerdeki Grok düğmeleri
- Fareyle açılan profil kartları ve araç ipuçları
- Görsel düzenleme düğmeleri; video oynatıcıdaki resim içinde resim, altyazı ve ayar düğmeleri

Reklamdan bahseden veya içinde "reklam" kelimesi geçen normal gönderilere dokunulmaz.

## Kurulum

1. Bu depoyu indirin veya klonlayın.
2. Chrome’da `chrome://extensions` adresini açın.
3. **Geliştirici modu** seçeneğini açın.
4. **Paketlenmemiş öğe yükle** düğmesine basıp bu klasörü seçin.
5. Açık X sekmelerini yenileyin.

Chrome 111 veya üzeri gerekir.

## Kullanım

Filtreler kendiliğinden çalışır. Araç çubuğundaki simgeye tıklayarak toplamda kaç öğenin gizlendiğini ve türlere göre dağılımını görebilirsiniz. Panel, Chrome’un diline göre Türkçe veya İngilizce açılır.

## Bilinmesi iyi olanlar

- Tek izin isteği `storage` içindir. Sayaçlar Chrome’da yerel olarak saklanır.
- Eklenti hiçbir ağ isteği yapmaz; çerezleri veya hesap verilerini okumaz.
- X sayfa yapısını zaman zaman değiştirdiği için yeni bir reklam düzeni kurallar güncellenene kadar gözden kaçabilir. Tersi de olabilir: normal bir gönderi gizleniyorsa bu bir hatadır ve bildirilmeye değer.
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

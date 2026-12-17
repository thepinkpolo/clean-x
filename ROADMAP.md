# Clean X — Geliştirme Pipeline'ı

Bu dosya, sırayla geliştireceğimiz beş özelliğin yol haritasını ve X'in değişen arayüzüne dayanıklı ana mimariyi tanımlar. Özellikler tek tek ele alınır; bir aşama kabul kriterlerini geçmeden sonrakine geçilmez.

## 1. Neden yeni bir ana yapı?

X'in DOM'u düzenli olarak değişiyor: sarmalayıcılar, `role` değerleri, menü düğmeleri, reklam etiketleri ve medya panelleri aynı kalmıyor. Şu anki kod doğru çalışıyor, ancak X'e özel bilgiler birden fazla dosyaya dağılmış durumda. Her yeni özellik eklenirse bu dağınıklık büyür.

Hedefimiz X'e özel kırılganlığı **tek bir uyum katmanında** toplamak, özellikleri bu katmanın üzerine **kayıtlı modüller** olarak eklemek ve her değişikliği **fixture testleriyle** sabitlemek.

### Katmanlar

```text
X sayfası
   │
   ▼
X Adapter        →  X'e özel selector'lar, URL kalıpları, etiketler ve yapısal kontroller
   │
   ▼
Post Context     →  normalize edilmiş gönderi/alan modeli: yazar, metin, ekler, başlık, durum kimliği
   │
   ▼
Dedektörler      →  reklam, Grok, araç ipucu, profil kartı, medya kontrolü, kelime filtresi...
   │                (her biri kanıt listesi ve kural kimliği döndürür)
   ▼
Politika / Ayar  →  hangi özellik açık, hangi eşik uygulanıyor?
   │
   ▼
Görünürlük       →  gizle / geri göster / say / storage'a bildir
   │
   ▼
Popup + ayarlar  →  kullanıcıya kategori kontrolleri, sayaçlar, dışa/içe aktarma
```

### Temel ilkeler

1. **X'e özel selector'lar tek yerde**
   `content/x-adapter.js` (veya `content/adapters/x.js`) içinde adlandırılmış yüzeyler bulunur:
   `postShell`, `postStatus`, `authorArea`, `promotedLabel`, `menuButton`, `contentText`,
   `attachments`, `quote`, `card`, `mediaDialog`, `replySidebar` gibi.
   Bir yüzey için birden fazla aday selector ve yapısal doğrulama tanımlanabilir.
   Dedektörler doğrudan `document.querySelector` çağırmaz.

2. **Kanıt tabanlı reklam tespiti**
   Reklam tek bir selector'e bağlı kalmaz. Dedektör bağımsız kanıtlar toplar:
   reklam etiketi, `twclid` bağlantısı, kendi zaman damgasının olmaması, eski reklam simgesi,
   başlıktaki `Ad` / `Promoted` / `Reklam` bağlantısı, `data-ad-disclosure` vb.
   Her kanıt `{ rule, reason, weight }` biçiminde döner; politika katmanı bunları değerlendirir.
   Böylece X bir işareti değiştirdiğinde tüm kuralı değil, ilgili kanıtı güncellemek yeterli olur.

3. **Özellik kayıt defteri (feature registry)**
   Her özellik aynı sözleşmeyi uygular:

   ```js
   {
     id: 'ads',
     settingKey: 'ads',
     counterType: 'ads',
     detect(context) { ... },
     collect(root) { ... }
   }
   ```

   `timeline.js` hangi özelliğin açık olduğunu bilmek zorunda kalmaz; kayıt defterini gezer.
   Yeni özellik eklemek yeni bir modül ve ayar anahtarı eklemekten ibaret olur.

4. **Sürümlü ayarlar ve tek depolama**
   `chrome.storage.local` içinde `settings` kaydı `version` alanıyla tutulur.
   Varsayılanlar tek yerde tanımlanır; eski sürümler için migration fonksiyonu bulunur.
   Popup ve içerik betiği `storage.onChanged` üzerinden anlık senkronize olur.

5. **Gözlemci ve görünürlük yönetimi tek yerde**
   `MutationObserver`, aday toplama, erteleme, gizleme/geri gösterme ve sayma işlemleri
   ortak çekirdekte kalır. Özellik modülleri yalnızca "bu öğe hedef mi?" sorusuna cevap verir.

6. **Sözleşme testleri ve fixture kütüphanesi**
   Her bilinen X düzeni için en az bir pozitif (gizlenmeli) ve bir negatif (görünür kalmalı)
   fixture bulunur. Yeni bir X değişikliği geldiğinde önce fixture eklenir, sonra adapter/kural
   güncellenir. `npm test` tüm eski düzenleri de korur.

7. **Tanılama (diagnostics)**
   `diagnose(article)` fonksiyonu normalize edilmiş bağlamı ve eşleşen/kaçan kanıtları döndürür.
   Bu hem hata ayıklamayı hem de 5. özellikteki "kaçan reklamı bildir" aracını besler.

8. **Gereksiz karmaşıklıktan kaçınma**
   Uzaktan kural indirme, ağ çağrısı, kullanıcı verisi toplama veya ML yok. Kurallar yerel,
   deterministik ve denetlenebilir kalır. Amaç X'i taklit etmek değil, değişen yüzeyi
   küçük bir uyum katmanından geçirmek.

---

## Ortak kabul kriterleri

Her özellik tamamlanmış sayılmadan önce:

- [ ] Mevcut tüm testler geçiyor.
- [ ] Yeni davranış için pozitif ve negatif fixture/testler eklendi.
- [ ] Manifest izinleri artmadı; ağ isteği, çerez/hesap verisi erişimi veya sayfa JS'ine enjeksiyon yok.
- [ ] `npm test` (birim + güvenlik + tarayıcı) yeşil.
- [ ] Popup'taki yeni metinler için `en` ve `tr` locale anahtarları eklendi.
- [ ] README / ROADMAP ilgili maddeleri güncellendi.
- [ ] Canlı X'te kısa manuel kontrol yapıldı ve bilinen sınırlamalar not edildi.

---

## Aşama 0 — Mimari temel (hazırlık)

**Amaç:** Yeni özellikleri üzerine güvenle koyabileceğimiz ortak zemini kurmak. Kullanıcıya görünen davranış değişmez.

- [ ] `content/x-adapter.js` oluştur; `ad-rules.js` ve `ui-rules.js` içindeki X'e özel selector, regex, etiket ve URL kalıplarını buraya taşı.
- [ ] `PostContext` modelini netleştir: `shell`, `row`, `status`, `author`, `text`, `attachments`, `quote`, `card`, `header`, `mediaReply` alanları.
- [ ] `content/features/` klasörünü kur; mevcut reklam/arayüz kurallarını kayıt defterine bağla (`ads`, `grok`, `profileCards`, `tooltips`, `pip`, `captions`, `videoSettings`, `imageEdit`).
- [ ] `content/settings.js` ekle: sürümlü varsayılanlar, okuma/yazma, migration, `storage.onChanged` dinleme.
- [ ] Sayaç türlerini feature registry'den türet; popup satırlarının senkron kaldığını testle doğrula.
- [ ] `diagnose()` çıktısını test edilebilir hale getir.
- [ ] Fixture sözleşmesini dokümante et: yeni DOM değişikliğinde hangi dosyaya pozitif/negatif örnek eklenecek.
- [ ] Tüm mevcut 14 test + yeni adapter/context testleri geçsin.

**Çıkış kriteri:** X'e özel hiçbir selector dedektör dosyalarında kalmaz; mevcut davranış ve sayaçlar birebir korunur.

---

## Aşama 1 — Popup'tan kategori açma/kapama

**Bağımlılık:** Aşama 0 (ayarlar + feature registry)

- [ ] `settings` şemasına kategori bayrakları ekle: `ads`, `grok`, `profileCards`, `tooltips`, `mediaControls` (veya alt kırılımları).
- [ ] Popup'a erişilebilir açma/kapama kontrolleri ekle; dar popup düzenini koru.
- [ ] Ayar değişince içerik betiği anında tepki versin: kapatılan özellikte gizli öğeler geri gelsin, açılan özellikte hemen uygulansın.
- [ ] Kapalı özellikler yeni gizleme sayacı üretmesin; geçmiş toplamlar korunsun.
- [ ] Ayar kalıcılığı ve sekmeler arası senkronizasyonu test et.
- [ ] Klavye erişimi, odak durumu ve `aria` etiketlerini kontrol et.

**Kabul:** Kullanıcı her kategoriyi tek başına kapatıp açabilir; sayfa yenilenince tercih hatırlanır; normal gönderiler etkilenmez.

---

## Aşama 2 — Sayaç sıfırlama + ayar dışa/içe aktarma

**Bağımlılık:** Aşama 0 ve 1

- [ ] Worker'a yalnızca popup'tan kabul edilen `resetStats` mesajı ekle; yarış durumunda sıralı yazımı koru.
- [ ] Popup'a "sayaçları sıfırla" düğmesi ve onay adımı ekle.
- [ ] Ayarları JSON olarak dışa aktarma ve içe aktarma akışı ekle.
- [ ] İçe aktarılan JSON'u şemaya göre doğrula: bilinmeyen alanları at, geçersiz değerlerde mevcut ayarı bozma, sürüm migration'ını uygula.
- [ ] Dışa aktarmada yalnızca ayarlar olsun; sayaçlar veya kişisel veri olmasın.
- [ ] Yeni izin eklemeden dosya indirme/yükleme veya panoya kopyalama yolunu güvenlik testiyle birlikte doğrula.
- [ ] Sıfırlama sonrası toplamın sıfır olduğunu, ayarların korunduğunu ve diğer sekmelerin güncellendiğini test et.

**Kabul:** Sayaç sıfırlama geri alınamaz ama onaylıdır; ayar yedeği başka bir tarayıcıda içe aktarıldığında aynı davranışı üretir.

---

## Aşama 3 — Daha fazla X arayüz temizliği

**Bağımlılık:** Aşama 0 ve 1 (kategori ayarları)

Özellikler bağımsız bayraklar olarak eklenir; varsayılanları kullanıcıyı şaşırtmayacak şekilde muhafazakâr seçilir.

- [ ] Önerilen hesaplar / "Who to follow" bloklarını gizleme.
- [ ] Sponsorlu trendleri ve önerilen konuları gizleme.
- [ ] Yeniden paylaşımları gizleme (opsiyonel, varsayılan kapalı).
- [ ] Yanıtları gizleme veya yalnızca ana gönderileri gösterme (opsiyonel, varsayılan kapalı).
- [ ] Her biri için adapter yüzeyi + pozitif/negatif fixture + popup ayarı + sayaç türü ekle.
- [ ] Normal gönderi, alıntı ve medya panellerinde yanlış gizleme olmadığını test et.

**Kabul:** Her ek filtre tek başına açılıp kapatılabilir; kapalıyken X'in varsayılan görünümü değişmez.

---

## Aşama 4 — Kelime ve hesap filtresi

**Bağımlılık:** Aşama 0, 1 ve 2 (ayar içe/dışa aktarma)

- [ ] Ayarlara `mutedWords` ve `mutedAccounts` listeleri ekle.
- [ ] Kelime eşleşmesini netleştir: büyük/küçük harf duyarsız, Türkçe `İ/I/ı/i` katlaması, tam kelime mi parça mı seçimi.
- [ ] Hesap eşleşmesini `@handle` ve profil URL'si üzerinden normalize et.
- [ ] Filtreyi yalnızca gönderi metnine ve yazar alanına uygula; alıntı içeriğini karıştırma.
- [ ] Popup'a liste yönetimi için sade bir bölüm ekle (ekle/sil, boş liste durumu).
- [ ] Filtreyi kapatma/açma ve liste değişince mevcut sayfadaki gizlemeleri anında güncelleme.
- [ ] Sayaçta ayrı bir tür kullan (`filters`) ve popup dökümünü buna göre güncelle.
- [ ] Türkçe karakter, tekrar eden kelime, regex özel karakteri ve performans testleri ekle.

**Kabul:** Kullanıcı eklediği kelime/hesap anında etki eder; listeyi temizleyince gizlenen normal gönderiler geri gelir; filtre ayarları dışa/içe aktarılabilir.

---

## Aşama 5 — Kaçan reklamı bildirme yardımcısı

**Bağımlılık:** Aşama 0 (diagnostics), tercihen Aşama 1

- [ ] Yetki modelini koruyarak popup → aktif X sekmesi iletişim yolunu doğrula (yeni geniş izin almadan).
- [ ] Kullanıcının seçtiği/ortadaki gönderinin güvenli HTML özetini çıkaran yardımcıyı ekle.
- [ ] Özetten `style`, `srcset`, `srcdoc`, takip parametreleri (`?twclid=...` vb.), kişisel veriler ve script içerikleri temizlensin.
- [ ] Kopyalanan metne eklenti sürümü, adapter sürümü ve `diagnose()` özeti eklensin; hiçbir veri otomatik gönderilmesin.
- [ ] Popup'ta "reklam HTML'ini kopyala" / "teşhis bilgisini kopyala" akışı ve başarı/hata geri bildirimi.
- [ ] Panoya kopyalama izinleri ve güvenlik testi kurallarıyla uyumluluğu doğrula.
- [ ] Üretilen özetin doğrudan yeni bir fixture'a dönüştürülebilmesi için test ekle.

**Kabul:** Kullanıcı tek tıkla temizlenmiş HTML alır, hiçbir veri dışarı sızmaz ve raporlanan örnek fixture olarak testlere eklenebilir.

---

## Aşama 6 — Kapanış ve yayın hazırlığı

- [ ] Tüm özellikler açık/kapalı kombinasyonlarıyla duman testi.
- [ ] README, ROADMAP ve sürüm numarası güncellemesi.
- [ ] Bilinen sınırlamalar ve gizlilik notlarının gözden geçirilmesi.
- [ ] Temiz commit geçmişi ve gerekirse etiket (`v1.6.0` gibi).

---

## İlerleme takibi

| Aşama | Durum | Not |
| --- | --- | --- |
| 0 — Mimari temel | Bekliyor | Önce bu yapılacak |
| 1 — Popup kategori açma/kapama | Bekliyor | |
| 2 — Sıfırlama + ayar dışa/içe aktarma | Bekliyor | |
| 3 — Ek X arayüz temizliği | Bekliyor | |
| 4 — Kelime ve hesap filtresi | Bekliyor | |
| 5 — Kaçan reklamı bildirme | Bekliyor | |
| 6 — Kapanış | Bekliyor | |

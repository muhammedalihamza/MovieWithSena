# MovieWithSena

Hamza ve Sena için ortak izleme odası. İki kişi de YouTube ve doğrudan videoyu oynatabilir, duraklatabilir ve sarabilir. Sohbet son 100 mesajı gösterir. Ses ve tam ekran her cihazda ayrı yönetilir.

## Hemen dene

Bu klasörde `python -m http.server 8000` çalıştır. Aynı tarayıcıda [Hamza](http://localhost:8000/) ve [Sena](http://localhost:8000/?demo=sena) sekmelerini aç. Örnek video ile oynatma ve sohbeti dene. Normal kurulumda bu yerel demo Firebase odasına dönüşür.

## İki farklı cihazdan kullanım

1. Firebase Console’da bir proje ve Web uygulaması oluştur. **Authentication → Sign-in method** altında **Email/Password** yöntemini aç. **Users** bölümünde Hamza ve Sena için iki ayrı hesap oluştur ve UID’lerini kopyala.
2. **Realtime Database** oluştur. **Rules** sekmesine `database.rules.json` içeriğini yapıştır. İki yer tutucuyu gerçek UID’lerle değiştir ve **Publish** seç.
3. `config.js` dosyasındaki örnek bloğu etkinleştir. Firebase Web SDK yapılandırmasını ve Realtime Database adresini gir. `users` nesnesindeki iki yer tutucuyu aynı UID’lerle değiştir. Hesap şifreleri yalnızca giriş ekranına yazılır.
4. ZIP içeriğini GitHub deponun köküne yükle. **Settings → Pages → Deploy from a branch** altında `main` ve `/ (root)` seç. Pages adresini açıp iki ayrı tarayıcıda farklı hesaplarla dene. Firebase girişinde alan adı hatası çıkarsa Pages alan adını **Authentication → Settings → Authorized domains** bölümüne ekle.
5. Biri odaya YouTube veya doğrudan MP4/WebM bağlantısı eklesin ve oynatsın. İkinci cihazda gerekiyorsa **Sesi aç** veya **Bu cihazda oynat** seçilsin.

## Video kaynakları

Önceki sürümden güncelliyorsan Firebase Console’da yeni `database.rules.json` içeriğini uygulayıp iki UID’yi tekrar gir.

- **YouTube** için video bağlantısını tek kutuya yapıştır. Normal video bağlantıları, youtu.be ve Shorts adresleri tanınır. Video sahibi gömmeye izin verdiyse görüntü ve ses oda içinde oynar. Ses her cihazın kendi düğmesinden açılır.

- **Doğrudan video** için iki cihaza da açık, oynatılabilir, HTTPS MP4 veya WebM bağlantısı gerekir. Örnek video MDN’den yüklenir. Uzun videolarda sunucunun aralık isteklerini desteklemesi ileri sarmaya yardımcı olur.
- **Prime Video · ayrı sekme** ortak bağlantıyı, süreyi ve oynatma durumunu gösterir. Herkes Prime Video’yu kendi erişimiyle açar ve odadaki süreyi kendi oynatıcısına girer. Prime Video görüntüsü ve sesi odaya taşınmaz. Otomatik senkron YouTube ve doğrudan video kaynaklarında çalışır.
- Video her cihazda kaynağından yüklenir. Firebase yalnızca oda durumu ve mesajları taşır. Video akıcılığı kaynak sunucuya, bağlantıya ve cihaza bağlıdır.
- GitHub Pages bağlantısını bilenler giriş ekranını görebilir. Oda ve mesajlar Firebase kurallarındaki iki UID’ye açıktır.

[GitHub Pages dokümanı](https://docs.github.com/en/pages/getting-started-with-github-pages/about-github-pages) · [Firebase Realtime Database dokümanı](https://firebase.google.com/docs/database/web/read-and-write)

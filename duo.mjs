const cards = [
  ["Bu akşam planımız?", "Evde film maratonu", "Gece yürüyüşü"],
  ["Birlikte kaçsak?", "Sahilde küçük bir kasaba", "Ormanda bir kulübe"],
  ["Tatlı molası?", "Çikolatalı sufle", "Çilekli cheesecake"],
  ["Yağmur başladı…", "Battaniyeye sarılalım", "Şemsiyeyle dışarı çıkalım"],
  ["Bir anı saklasak?", "Birlikte çekilmiş fotoğraf", "El yazısıyla bir not"],
  ["Pazar sabahı?", "Uzun bir kahvaltı", "Kahveyle sahil turu"],
  ["Film gecesi türü?", "Romantik komedi", "Gerilim"],
  ["Birlikte bir şey öğrensek?", "Dans etmek", "Bir yemek pişirmek"],
  ["Gün batımı nerede?", "Deniz kenarında", "Şehre bakan bir tepede"],
  ["Yolda ne dinleyelim?", "Birlikte yaptığımız listeyi", "Sırayla seçtiğimiz şarkıları"],
  ["Bir masa bulduk…", "İki kişilik yapboz", "İki kişilik satranç"],
  ["Bugünün küçük hediyesi?", "En sevdiğin tatlı", "Sürpriz bir mektup"],
  ["Günün sonunda hangisi?", "Sarılarak uzun uzun konuşmak", "El ele sessizce oturmak"],
  ["İkimize özel bir akşam?", "Mum ışığında birlikte yemek yapmak", "Balkonda müzik açıp dans etmek"],
  ["Sürpriz bir buluşma?", "Sevdiğimiz yerde beni beklemen", "Daha önce gitmediğimiz bir yere götürmen"],
  ["Bana senden bir hatıra kalsa?", "Sesinden kısa bir mesaj", "Kokun sinmiş bir sweatshirt"],
  ["Ayrı kalacağımız bir hafta öncesi?", "Gün doğana kadar sohbet etmek", "Erkenden kalkıp birlikte kahvaltı etmek"],
  ["Bu akşam hangi dizi?", "Medcezir", "Son Yaz"],
  ["Bu gece hangi dünyaya girelim?", "Harry Potter maratonu", "Yüzüklerin Efendisi maratonu"],
  ["Bir filmin ilk yarısında ne olsun?", "Çözmeye çalışacağımız bir gizem", "Sonunda kavuşmasını umduğumuz bir çift"],
  ["Bir diziyi izlerken hangisi?", "Her bölümden sonra teoriler üretmek", "Ara vermeden üç bölüm izlemek"],
  ["Sinema bileti alıyoruz. Hangisi?", "Büyük perdede bilim kurgu", "Birlikte güleceğimiz bir komedi"],
  ["Gece acıktık. Ne yiyelim?", "Evde kaşarlı tost", "Dışarıdan waffle"],
  ["Sokakta hangisinin kokusuna dayanamayız?", "Fırından çıkan simit", "Taze pişmiş kestane"],
  ["Dondurmada hangisi?", "Fıstık ve çikolata", "Limon ve vişne"],
  ["Paylaşmalık ne söyleyelim?", "Karışık pizza", "Çıtır tavuk ve patates"],
  ["Tatlıyı biz yapalım desek?", "Fırından sıcak brownie", "Buzdolabından soğuk tiramisu"],
  ["İstanbul’da boş bir günümüz var. Nereye?", "Adalar’da bisiklet turu", "Karaköy’de sokak sokak keşif"],
  ["Yol tatilinde hangisi?", "Trenle manzaralı bir rota", "Arabayla istediğimiz yerde mola"],
  ["İlk kez birlikte hangisini deneyelim?", "Gece kampında yıldız izlemek", "Gün doğarken kanoya binmek"],
  ["Bir şehirde kaybolacak olsak?", "Roma’nın ara sokaklarında", "Tokyo’nun gece ışıkları arasında"],
  ["Yağmur tatil planını bozdu. Şimdi ne yapalım?", "Yakındaki müzeyi gezelim", "Bir kafede oturup rotayı baştan çizelim"],
  ["Sevildiğini en çok ne zaman hissedersin?", "Anlattığım küçük bir detay hatırlandığında", "Zor bir günümde yanımda kalındığında"],
  ["Beraber neleri çoğaltalım?", "Ufak ama düzenli buluşmaları", "Ayda bir uzun ve özel planı"],
  ["Bir anı defteri açsak ilk neyi yazalım?", "İlk tanıştığımız günü", "Birlikte en çok güldüğümüz günü"],
  ["Sana nasıl destek olayım?", "Sorunu birlikte çözmeye çalışayım", "Hazır olana kadar seni dinleyeyim"],
  ["Birlikte geçirdiğimiz zamanı hangisi daha iyi anlatır?", "Kendim gibi hissediyorum", "Her seferinde yeni bir şey keşfediyorum"],
  ["Bir yıl boyunca birinden vazgeçsen?", "Müzik", "Film ve dizi"],
  ["Sadece birini tekrar yaşayabilsen?", "En mutlu gününü", "Hayatını değiştiren bir günü"],
  ["Bir yeteneği anında kazanabilsen?", "İstediğin her dili konuşmak", "İstediğin her enstrümanı çalmak"],
  ["Bugünden bir şeyi seçebilseydin?", "Günde iki saat daha boş vakit", "Haftada bir tam gün daha tatil"],
  ["Geleceğinle ilgili tek bir hak verilse?", "Beş yıl sonraki hayatını görmek", "Geçmişteki kendine bir tavsiye göndermek"]
];
const bridgeStarts = [
  "deniz", "kitap", "yağmur", "kahve", "piyano", "orman",
  "kar", "dolunay", "şehir", "balon", "radyo", "kiraz"
];
const randomIndex = count => crypto.getRandomValues(new Uint32Array(1))[0] % count;
const nextIndex = (count,previous) => Number.isInteger(previous)
  ? (previous + 1 + randomIndex(count-1)) % count : randomIndex(count);
const get = id => document.getElementById(id);

export function recordChoice(state, round, uid, other, choice) {
  if (!state || state.round !== round || !other || uid === other || !["a","b"].includes(choice) || state.choices?.[uid]) return;
  const choices = { ...state.choices, [uid]:choice };
  return { ...state, choices, matches:state.matches + Number(choices[other] === choice) };
}
const bridgeWords = state => state?.chain?.split("|") || [];
const normalize = raw => raw.trim().normalize("NFC").toLocaleLowerCase("tr-TR");
const validWord = word => /^[a-zçğıöşü]{2,24}$/u.test(word);
export function extendBridge(state, round, uid, raw) {
  if (!state || state.round !== round || !bridgeStarts[state.route] || state.next !== uid) return;
  const word = normalize(raw);
  const words = bridgeWords(state);
  if (!validWord(word) || words.includes(word) || words.length >= 16) return;
  return { ...state, chain:[...words,word].join("|"), next:state.last, last:uid };
}

function mountActivity(api, status, render) {
  let ready=false, busy=false, closed=false, state=null;
  const paint = () => render(state,ready,busy);
  paint();
  const off=api.subscribe(next => {
    if (!closed) { state=next; ready=true; paint(); }
  }, () => { if (!closed) status.textContent="Oyun yüklenemedi. Biraz sonra tekrar deneyin."; });
  return {
    current: () => state,
    async write(update) {
      if (!ready || busy || closed) return false;
      if (!api.enabled()) { status.textContent="Bağlantı gelince tekrar deneyin."; return false; }
      busy=true;
      paint();
      let ok=false;
      try { ok=(await api.transact(update)) !== false; } catch {}
      busy=false;
      if (!closed) {
        paint();
        if (!ok) status.textContent="Tur değişti veya işlem kaydedilemedi. Tekrar deneyin.";
      }
      return ok;
    },
    close() { closed=true;off(); }
  };
}

export function mountChoices(api) {
  const start=get("choice-start"), a=get("choice-a"), b=get("choice-b");
  const status=get("choice-status"), question=get("choice-question"), tally=get("choice-tally");
  const results=get("choice-results");
  const other=Object.keys(api.users).find(uid=>uid!==api.uid);
  const complete = state => Boolean(state?.choices?.[api.uid] && state?.choices?.[other]);
  const activity=mountActivity(api,status,(state,ready,busy)=>{
    const card=state && cards[state.card];
    const mine=state?.choices?.[api.uid];
    const done=complete(state);
    start.hidden=Boolean(card && !done);
    start.disabled=!ready || busy || !other;
    start.textContent=state ? "Sonraki soru" : "İlk soruyu aç";
    question.textContent=card?.[0] || "İlk kartı birlikte açın.";
    tally.textContent=state ? state.matches+" eşleşme · "+state.round+" soru" : "";
    a.hidden=b.hidden=!card;
    a.textContent=card?.[1] || "";
    b.textContent=card?.[2] || "";
    a.disabled=b.disabled=busy || Boolean(mine);
    a.setAttribute("aria-pressed",String(mine==="a"));
    b.setAttribute("aria-pressed",String(mine==="b"));
    results.hidden=!done;
    results.replaceChildren();
    if (done) {
      for (const uid of [api.uid,other]) {
        const item=document.createElement("li");
        item.textContent=(api.users[uid] || "Oyuncu")+" · "+card[state.choices[uid]==="a"?1:2];
        results.append(item);
      }
    }
    status.textContent=!ready ? "Kartlar yükleniyor…" : !card ? "İkiniz de seçince cevaplar açılır."
      : done ? (mine===state.choices[other] ? "Aynı şeyi seçtiniz! ♡" : "Bu tur iki farklı cevap çıktı.")
      : mine ? "Seçimin tamam. Diğer cevap bekleniyor." : "İçinden geçeni seç.";
  });
  start.onclick=()=>{
    const state=activity.current();
    const card=nextIndex(cards.length,state?.card);
    activity.write(current=>{
      if ((current?.round || 0)!==(state?.round || 0) || (current && !complete(current))) return;
      return {round:(current?.round || 0)+1,card,matches:current?.matches || 0};
    });
  };
  a.onclick=()=>{ const round=activity.current()?.round; activity.write(state=>recordChoice(state,round,api.uid,other,"a")); };
  b.onclick=()=>{ const round=activity.current()?.round; activity.write(state=>recordChoice(state,round,api.uid,other,"b")); };
  return ()=>{activity.close();start.onclick=a.onclick=b.onclick=null;};
}

export function mountBridge(api) {
  const status=get("bridge-status"), start=get("bridge-start"), path=get("bridge-path");
  const progress=get("bridge-progress"), form=get("bridge-form"), input=form.elements.word;
  const other=Object.keys(api.users).find(uid=>uid!==api.uid);
  const activity=mountActivity(api,status,(state,ready,busy)=>{
    const seed=state && bridgeStarts[state.route];
    const words=bridgeWords(state);
    const full=words.length>=16;
    start.disabled=!ready || busy || !other;
    start.textContent=seed ? "Yeni köprü" : "Köprü kur";
    progress.textContent=seed ? (words.length-1)+" adım" : "";
    form.hidden=!seed || full;
    input.disabled=form.querySelector("button").disabled=busy || state?.next!==api.uid;
    const chips=words.map(word=>{
      const chip=document.createElement("li");
      chip.textContent=word;
      return chip;
    });
    path.replaceChildren(...chips);
    status.textContent=!ready ? "Köprü yükleniyor…" : !seed ? "Son kelimeyle bağlantılı bir kelime ekleyin."
      : full ? "Bu köprü 15 adıma ulaştı. Yeni bir tane kurabilirsiniz."
      : state.next===api.uid ? "Sıra sende. “"+words.at(-1)+"” sana neyi çağrıştırıyor?"
      : (api.users[state.next] || "Diğer oyuncu")+" düşünüyor…";
  });
  start.onclick=()=>{
    const state=activity.current();
    const words=bridgeWords(state);
    if (state && words.length>1 && words.length<16 &&
        !window.confirm("İkiniz için de yeni bir köprü başlasın mı?")) return;
    const route=nextIndex(bridgeStarts.length,state?.route);
    const round=crypto.randomUUID();
    activity.write(current=>{
      if (current?.round!==state?.round) return;
      return {round,route,chain:bridgeStarts[route],next:api.uid,last:other};
    });
  };
  form.onsubmit=async event=>{
    event.preventDefault();
    const state=activity.current(), word=normalize(input.value);
    if (!state || state.next!==api.uid) return;
    if (!validWord(word)) { status.textContent="2–24 harfli tek bir kelime yaz."; return; }
    if (bridgeWords(state).includes(word)) { status.textContent="Bu kelime köprüde zaten var. Başka bir kelime dene."; return; }
    if (await activity.write(current=>extendBridge(current,state.round,api.uid,word))) input.value="";
  };
  return ()=>{activity.close();start.onclick=form.onsubmit=null;};
}

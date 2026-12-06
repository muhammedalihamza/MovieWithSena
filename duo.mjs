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
  ["Bugünün küçük hediyesi?", "En sevdiğin tatlı", "Sürpriz bir mektup"]
];
const routes = [
  ["deniz","uçak"],["kitap","yıldız"],["yağmur","sinema"],
  ["kahve","tren"],["piyano","okyanus"],["orman","çikolata"],
  ["kar","fotoğraf"],["dolunay","bahçe"],["şehir","kelebek"],["balon","mektup"],
  ["radyo","dağ"],["kiraz","müze"]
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
  if (!state || state.round !== round || !routes[state.route] || state.next !== uid) return;
  const word = normalize(raw);
  const words = bridgeWords(state);
  if (!validWord(word) || words.includes(word) || words.length >= 16 ||
      words.at(-1) === routes[state.route][1]) return;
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
  const goal=get("bridge-goal"), progress=get("bridge-progress"), form=get("bridge-form"), input=form.elements.word;
  const other=Object.keys(api.users).find(uid=>uid!==api.uid);
  const activity=mountActivity(api,status,(state,ready,busy)=>{
    const route=state && routes[state.route];
    const words=bridgeWords(state);
    const done=route && words.at(-1)===route[1];
    const full=words.length>=16;
    start.disabled=!ready || busy || !other;
    start.textContent=route ? "Yeni köprü" : "Köprü kur";
    goal.textContent=route ? "Hedef: "+route[1] : "";
    progress.textContent=route ? (words.length-1)+" adım" : "";
    form.hidden=!route || Boolean(done) || full;
    input.disabled=form.querySelector("button").disabled=busy || state?.next!==api.uid;
    const chips=words.map(word=>{
      const chip=document.createElement("li");
      chip.textContent=word;
      return chip;
    });
    path.replaceChildren(...chips);
    status.textContent=!ready ? "Köprü yükleniyor…" : !route ? "Son kelimeyle bağlantılı bir kelime ekleyin."
      : done ? "Hedefe birlikte "+(words.length-1)+" adımda ulaştınız! ♡"
      : full ? "Bu köprü 15 adıma ulaştı. Yeni bir tane kurabilirsiniz."
      : state.next===api.uid ? "Sıra sende. “"+words.at(-1)+"” sana neyi çağrıştırıyor?"
      : (api.users[state.next] || "Diğer oyuncu")+" düşünüyor…";
  });
  start.onclick=()=>{
    const state=activity.current();
    const words=bridgeWords(state);
    if (state && words.length>1 && words.length<16 && words.at(-1)!==routes[state.route]?.[1] &&
        !window.confirm("İkiniz için de yeni bir köprü başlasın mı?")) return;
    const route=nextIndex(routes.length,state?.route);
    const round=crypto.randomUUID();
    activity.write(current=>{
      if (current?.round!==state?.round) return;
      return {round,route,chain:routes[route][0],next:api.uid,last:other};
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

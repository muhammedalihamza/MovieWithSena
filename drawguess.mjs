const words = {
  Meyve: ["Elma","Muz","Çilek","Karpuz","Ananas","Kiraz","Üzüm","Armut","Limon","Nar"],
  Obje: ["Şemsiye","Makas","Gözlük","Çalar saat","Diş fırçası","Anahtar","Kumbara","El feneri","Bavul","Kum saati"],
  Meslek: ["Doktor","İtfaiyeci","Aşçı","Öğretmen","Pilot","Kuaför","Astronot","Postacı","Veteriner","Diş hekimi"],
  Hobi: ["Gitar çalmak","Fotoğraf çekmek","Balık tutmak","Kamp yapmak","Bisiklete binmek","Dans etmek","Yüzmek","Örgü örmek","Kitap okumak","Kaykay sürmek"]
};

export const drawingCards = Object.entries(words).flatMap(([category, entries]) => entries.map(word => ({category, word})));
const get = id => document.getElementById(id);
const normalize = text => text.normalize("NFC").trim().replace(/\s+/g," ").toLocaleLowerCase("tr-TR");
const pick = count => crypto.getRandomValues(new Uint32Array(1))[0] % count;

export function mountDrawGuess(api) {
  const canvas=get("dg-canvas"), ctx=canvas.getContext("2d"), start=get("dg-start"), clear=get("dg-clear");
  const clue=get("dg-clue"), status=get("dg-status"), form=get("dg-form"), input=form.elements.guess;
  const other=Object.keys(api.users).find(uid=>uid!==api.uid);
  let state, ready=false, busy=false, closed=false, notice="", pointer=null, points=[], previousPoint=null, queue=Promise.resolve();
  const now=api.now || Date.now;
  const active=()=>state && !state.solved && now()<state.until;
  const draw=()=>{
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.lineWidth=5; ctx.lineCap="round"; ctx.lineJoin="round"; ctx.strokeStyle="#29233c"; ctx.fillStyle="#29233c";
    const strokes=Object.values(state?.strokes || {});
    for (const stroke of [...strokes, points.join(",")]) {
      if (!stroke) continue;
      const xy=stroke.split(",").map(Number);
      ctx.beginPath();
      ctx.moveTo(xy[0],xy[1]);
      if(xy.length===2){ctx.arc(xy[0],xy[1],2.5,0,2*Math.PI);ctx.fill();continue;}
      for(let j=2;j<xy.length;j+=2)ctx.lineTo(xy[j],xy[j+1]);
      ctx.stroke();
    }
  };
  function paint() {
    const card=drawingCards[state?.card], live=active(), mine=state?.drawer===api.uid;
    start.hidden=Boolean(live); start.disabled=!ready || busy || !other;
    start.textContent=state ? "Sonraki tur" : "Turu başlat";
    clear.hidden=!(live && mine); clear.disabled=busy;
    form.hidden=!(live && !mine);
    form.querySelector("button").disabled=busy;
    clue.textContent=!card ? "" : card.category+" · "+(mine || !live ? card.word : "Kelimeyi tahmin et");
    status.textContent=notice || (!ready ? "Oyun yükleniyor…" : !state ? "Biriniz çizer, diğeriniz tahmin eder."
      : state.solved ? "Doğru bildiniz! · "+state.points+" puan"
      : !live ? "Süre doldu · "+state.points+" puan"
      : (mine ? "Sıra sende. Kelimeyi çiz." : "Çizimi izle ve tahminini yaz.")+" · "+Math.ceil((state.until-now())/1000)+" sn");
  }
  const off=api.subscribe(next=>{
    if(next?.id!==state?.id){points=[];pointer=null;previousPoint=null;notice="";input.value="";}
    state=next;ready=true;draw();paint();
  },()=>{notice="Çiz ve Bul yüklenemedi.";paint();});
  async function write(change) {
    if(!api.enabled() || closed)return false;
    try{return await api.transact(change);}catch{return false;}
  }
  async function submit(change) {
    if(busy)return false;
    busy=true;notice="";paint();
    const ok=await write(change);
    busy=false;if(!closed){if(!ok)notice="İşlem kaydedilemedi. Tekrar deneyin.";paint();}
    return ok;
  }
  function flush() {
    if(!points.length || !active())return;
    const segment=points.join(","), id=state.id;
    points=pointer!==null && previousPoint ? [...previousPoint] : [];
    queue=queue.then(()=>write(current=>{
      if(current?.id!==id || current.drawer!==api.uid || current.solved || now()>=current.until)return;
      const strokes=Object.values(current.strokes || {});
      if(strokes.length>=200)return;
      return {...current,strokes:[...strokes,segment]};
    })).then(ok=>{if(!ok && !closed && active() && state.id===id){notice="Çizim gönderilemedi veya tuval doldu. Gerekirse tahtayı temizle.";paint();}});
  }
  function point(event) {
    const box=canvas.getBoundingClientRect();
    return [Math.round(Math.max(0,Math.min(600,(event.clientX-box.left)*600/box.width))),
      Math.round(Math.max(0,Math.min(360,(event.clientY-box.top)*360/box.height)))];
  }
  canvas.onpointerdown=event=>{
    if(!active() || state.drawer!==api.uid || pointer!==null || event.button!==0)return;
    pointer=event.pointerId; canvas.setPointerCapture(pointer);
    previousPoint=point(event);points=[...previousPoint];draw();
  };
  canvas.onpointermove=event=>{
    if(event.pointerId!==pointer || !active())return;
    const next=point(event);
    if(Math.hypot(next[0]-previousPoint[0],next[1]-previousPoint[1])<3)return;
    previousPoint=next;points.push(...next);draw();
    if(points.length>=80)flush();
  };
  canvas.onpointerup=canvas.onpointercancel=event=>{
    if(event.pointerId!==pointer)return;
    pointer=null;flush();points=[];previousPoint=null;
  };
  const timer=setInterval(()=>{if(points.length>2)flush();paint();},220);
  start.onclick=()=>{
    const id=crypto.randomUUID(), previous=state?.card;
    const card=Number.isInteger(previous) ? (previous+1+pick(drawingCards.length-1))%drawingCards.length : pick(drawingCards.length);
    const prior=state?.id;
    submit(current=>{
      if(current?.id!==prior || (current && !current.solved && now()<current.until))return;
      return {id,card,drawer:current ? Object.keys(api.users).find(uid=>uid!==current.drawer) : api.uid,
        until:now()+75000,solved:false,points:current?.points || 0};
    });
  };
  clear.onclick=async()=>{
    const id=state?.id;
    points=[];pointer=null;previousPoint=null;
    await queue;
    submit(current=>{
      if(current?.id!==id || current.solved || now()>=current.until || current.drawer!==api.uid)return;
      const {strokes,...rest}=current;
      return rest;
    });
  };
  form.onsubmit=async event=>{
    event.preventDefault();
    if(!active() || state.drawer===api.uid)return;
    const guess=normalize(input.value);
    if(!guess)return;
    if(guess!==normalize(drawingCards[state.card].word)){notice="Bu tahmin tutmadı. Tekrar dene.";input.select();paint();return;}
    const id=state.id;
    if(await submit(current=>{
      if(current?.id!==id || current.drawer===api.uid || current.solved || now()>=current.until)return;
      return {...current,solved:true,points:current.points+1};
    }))input.value="";
  };
  return ()=>{closed=true;off();clearInterval(timer);start.onclick=clear.onclick=form.onsubmit=null;
    canvas.onpointerdown=canvas.onpointermove=canvas.onpointerup=canvas.onpointercancel=null;};
}


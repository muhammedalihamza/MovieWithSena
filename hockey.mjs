const W=480, H=720, R=12, P=29, GOAL=92;
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
export function resetPuck(direction=1) {
  return {x:W/2,y:H/2,vx:105,vy:direction*265};
}
export function stepHockey(state, paddles, dt) {
  if(state.top>=5 || state.bottom>=5)return state;
  let {x,y,vx,vy,top,bottom}=state;
  x+=vx*dt;y+=vy*dt;
  if(x<R || x>W-R){vx=x<R ? Math.abs(vx) : -Math.abs(vx);x=clamp(x,R,W-R);}
  const opening=Math.abs(x-W/2)<GOAL-R;
  if(!opening && (y<R || y>H-R)){
    vy=y<R ? Math.abs(vy) : -Math.abs(vy);y=clamp(y,R,H-R);
  }
  if(y < -R || y > H+R){
    if(y<0)bottom++;else top++;
    return {...state,...resetPuck(y<0 ? -1 : 1),top,bottom};
  }
  for(const paddle of paddles){
    const dx=x-paddle.x,dy=y-paddle.y,dist=Math.hypot(dx,dy);
    if(dist>=P+R)continue;
    const nx=dist ? dx/dist : 0;
    const ny=dist ? dy/dist : paddle.y<H/2 ? 1 : -1;
    const approaching=vx*nx+vy*ny;
    const swing=clamp((paddle.vx || 0)*nx+(paddle.vy || 0)*ny,0,450);
    if(approaching<0 || swing>0) {
      const impulse=Math.max(310,swing*1.45, -approaching*1.08);
      vx=nx*impulse+(vx-nx*approaching)*0.45;
      vy=ny*impulse+(vy-ny*approaching)*0.45;
    }
    x=paddle.x+nx*(P+R+0.5);y=paddle.y+ny*(P+R+0.5);
  }
  const limit=Math.max(1,Math.hypot(vx,vy)/790);
  return {...state,x:clamp(x,R,W-R),y,vx:vx/limit,vy:vy/limit,top,bottom};
}
const get=id=>document.getElementById(id);
const initial={bottom:{x:W/2,y:H-90},top:{x:W/2,y:90}};
const bounded=(side,x,y)=>({x:clamp(x,P,W-P),y:side==="top" ? clamp(y,P,H/2-P) : clamp(y,H/2+P,H-P)});
export function mountHockey(game, frames, bottomInput, topInput) {
  const canvas=get("hk-canvas"),ctx=canvas.getContext("2d"),start=get("hk-start"),status=get("hk-status"),score=get("hk-score");
  const other=Object.keys(game.users).find(uid=>uid!==game.uid);
  const inputs={bottom:bottomInput,top:topInput};
  let match=null,frame=null,sim=null,visiblePuck=null,ready=false,busy=false,closed=false,issue="";
  let controls={},target=null,pointer=null,last=0,lastSend=0,sequence=0,sent=-1,saving=false,snapshotSaving=false,lastSnapshot=0,raf=0;
  const paddles={bottom:{...initial.bottom},top:{...initial.top}};
  const matchIsLive=()=>match?.joined && (frame?.id!==match.id || (frame.top<5 && frame.bottom<5));
  const sideFor=()=>!match ? null : match.host===game.uid ? "bottom" : "top";
  const validFrame=()=>frame?.id===match?.id ? frame : null;
  const paint=()=>{
    const view=validFrame(), finished=view && (view.top>=5 || view.bottom>=5);
    start.hidden=Boolean(match && !finished && (match.joined || match.host===game.uid));
    start.disabled=!ready || !other || busy;
    start.textContent=finished ? "Yeni maç" : match ? "Maça katıl" : "Maç kur";
    score.textContent=(game.users[match?.guest] || "Üst")+" "+(view?.top || 0)+" – "+(view?.bottom || 0)+" "+(game.users[match?.host] || "Alt");
    status.textContent=issue || (!ready ? "Masa yükleniyor…" : !match ? "Biriniz maç kurun, diğeriniz katılın."
      : finished ? (game.users[view.top>=5 ? match.guest : match.host] || "Oyuncu")+" kazandı!"
      : !match.joined ? "İkinci oyuncu bekleniyor."
      : "Raketin: "+(sideFor()==="bottom" ? "mor" : "turkuaz")+" · Parmakla sürükle veya ok tuşlarını kullan.");
  };
  const draw=()=>{
    ctx.fillStyle="#102138";ctx.fillRect(0,0,W,H);
    ctx.strokeStyle="#6683a5";ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(0,H/2);ctx.lineTo(W,H/2);ctx.stroke();
    ctx.beginPath();ctx.arc(W/2,H/2,78,0,Math.PI*2);ctx.stroke();
    for(const side of ["top","bottom"]){
      const tint=side==="top" ? "#55ebd7" : "#b69aff";
      const p=paddles[side];
      ctx.fillStyle=tint;
      ctx.fillRect(W/2-GOAL,side==="top" ? 0 : H-7,GOAL*2,7);
      ctx.beginPath();ctx.arc(p.x,p.y,P,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle="#e6f1ff";ctx.stroke();
    }
    const puck=sim || visiblePuck || resetPuck();
    ctx.fillStyle="#fff4cc";ctx.beginPath();ctx.arc(puck.x,puck.y,R,0,Math.PI*2);ctx.fill();
  };
  const error=()=>{issue="Hokey bağlantısı kurulamadı.";paint();};
  const offGame=game.subscribe(next=>{
    if(next?.id!==match?.id){
      sim=null;target=null;sent=-1;sequence=0;pointer=null;visiblePuck=null;
      Object.assign(paddles.bottom,initial.bottom);Object.assign(paddles.top,initial.top);
    }
    match=next;ready=true;paint();
  },error);
  const offFrames=frames.subscribe(next=>{frame=next;paint();},error);
  const offInputs=Object.entries(inputs).map(([side,api])=>api.subscribe(next=>{controls[side]=next;},error));
  start.onclick=async()=>{
    if(busy || !game.enabled() || !other)return;
    busy=true;issue="";paint();
    const expected=match?.id, id=crypto.randomUUID(), finished=Boolean(validFrame() && (frame.top>=5 || frame.bottom>=5));
    const guest=match && !match.joined && match.guest===game.uid;
    try {
      const ok=await game.transact(current=>{
        if(current?.id!==expected)return;
        if(guest && !current.joined)return {...current,joined:true};
        if(!current || finished)return {id,host:game.uid,guest:other,joined:false};
      });
      if(!ok)issue="Maç durumu değişti. Tekrar dene.";
    } catch {issue="Maç kaydedilemedi.";}
    busy=false;if(!closed)paint();
  };
  function aim(x,y){
    if(!matchIsLive())return;
    target=bounded(sideFor(),x,y);sequence++;
  }
  function pointerAim(event){
    const rect=canvas.getBoundingClientRect();
    aim((event.clientX-rect.left)*W/rect.width,(event.clientY-rect.top)*H/rect.height);
  }
  canvas.onpointerdown=event=>{
    if(pointer!==null || event.button!==0 || !matchIsLive())return;
    pointer=event.pointerId;canvas.setPointerCapture(pointer);pointerAim(event);
  };
  canvas.onpointermove=event=>{if(event.pointerId===pointer)pointerAim(event);};
  canvas.onpointerup=canvas.onpointercancel=event=>{if(event.pointerId===pointer)pointer=null;};
  canvas.onkeydown=event=>{
    const move={ArrowUp:[0,-25],ArrowDown:[0,25],ArrowLeft:[-25,0],ArrowRight:[25,0]}[event.key];
    if(!move || !matchIsLive())return;
    event.preventDefault();
    const p=target || paddles[sideFor()];
    aim(p.x+move[0],p.y+move[1]);
  };
  const write=(api,value)=>(api.publish ? api.publish(value) : api.transact(()=>value)).catch(()=>false);
  function loop(time){
    if(closed)return;
    const dt=Math.min(0.032,(time-(last || time))/1000);
    last=time;
    const side=sideFor(), view=validFrame();
    if(side && match?.joined && game.enabled()){
      if(target && sent!==sequence && !saving && time-lastSend>=45 && matchIsLive()){
        const version=sequence,id=match.id;
        lastSend=time;saving=true;
        write(inputs[side],{id,uid:game.uid,...target}).then(ok=>{
          saving=false;if(ok && match?.id===id)sent=version;
        });
      }
      for(const name of ["top","bottom"]){
        const p=paddles[name], remote=controls[name];
        const wanted=(name===side && target) || (remote?.id===match.id && remote) || initial[name];
        const next=bounded(name,wanted.x,wanted.y), oldX=p.x,oldY=p.y;
        const amount=Math.min(1,dt*16);
        p.x+=(next.x-p.x)*amount;p.y+=(next.y-p.y)*amount;
        p.vx=dt ? (p.x-oldX)/dt : 0;p.vy=dt ? (p.y-oldY)/dt : 0;
      }
      if(side==="bottom"){
        sim ||= view || {id:match.id,host:game.uid,...resetPuck(),top:0,bottom:0};
        const running=sim.top<5 && sim.bottom<5;
        if(running){
          const steps=Math.max(1,Math.ceil(dt/0.008));
          for(let i=0;i<steps;i++)sim=stepHockey(sim,Object.values(paddles),dt/steps);
        }
        const dirty=running || !view || view.top!==sim.top || view.bottom!==sim.bottom;
        if(dirty && !snapshotSaving && time-lastSnapshot>=50){
          snapshotSaving=true;lastSnapshot=time;
          write(frames,sim).finally(()=>{snapshotSaving=false;});
        }
      } else if(view){
        visiblePuck ||= {x:view.x,y:view.y};
        const jump=Math.hypot(visiblePuck.x-view.x,visiblePuck.y-view.y)>180 || view.top>=5 || view.bottom>=5;
        const amount=jump ? 1 : Math.min(1,dt*23);
        visiblePuck.x+=(view.x-visiblePuck.x)*amount;visiblePuck.y+=(view.y-visiblePuck.y)*amount;
      }
    }
    if(!canvas.closest("[hidden]"))draw();
    raf=requestAnimationFrame(loop);
  }
  raf=requestAnimationFrame(loop);
  return ()=>{
    closed=true;cancelAnimationFrame(raf);offGame();offFrames();offInputs.forEach(off=>off());
    start.onclick=canvas.onpointerdown=canvas.onpointermove=canvas.onpointerup=canvas.onpointercancel=canvas.onkeydown=null;
  };
}

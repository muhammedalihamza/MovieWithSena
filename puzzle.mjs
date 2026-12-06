const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const maxImageLength = 250000;
const sizes = [3, 4, 5, 6];
const get = id => document.getElementById("puzzle-" + id);

export function shufflePuzzle(size, random = Math.random) {
  if (!sizes.includes(size)) throw new RangeError("Invalid puzzle size");
  const solved = alphabet.slice(0, size * size);
  const pieces = [...solved];
  for (let i = pieces.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pieces[i], pieces[j]] = [pieces[j], pieces[i]];
  }
  if (pieces.join("") === solved) [pieces[0], pieces[1]] = [pieces[1], pieces[0]];
  return pieces.join("");
}

export function placePiece(board, round, piece, slot) {
  if (!board || board.id !== round || !sizes.includes(board.size) ||
      !Number.isInteger(slot) || slot < 0 || slot >= board.size ** 2 ||
      piece !== alphabet[slot] || !board.order.includes(piece) || (board.placed || "").includes(piece)) return;
  return { ...board, placed:(board.placed || "") + piece, turns:board.turns + 1 };
}

export function puzzleEdges(index, size) {
  const row = Math.floor(index / size), col = index % size;
  const sign = n => (Math.imul(n + 39, 2654435761) >>> 28) & 1 ? 1 : -1;
  return [
    row > 0 ? -sign(index-size) : 0,
    col < size-1 ? sign(index+36) : 0,
    row < size-1 ? sign(index) : 0,
    col > 0 ? -sign(index-1+36) : 0
  ];
}

function outline(ctx, index, size) {
  const corners = [[0,0],[1,0],[1,1],[0,1],[0,0]];
  ctx.beginPath();
  ctx.moveTo(0,0);
  puzzleEdges(index,size).forEach((sign, side) => {
    const [x,y] = corners[side], [endX,endY] = corners[side+1];
    const dx = endX-x, dy = endY-y;
    const p = (u,v=0) => [x + dx*u + dy*v*sign, y + dy*u - dx*v*sign];
    if (sign) {
      ctx.lineTo(...p(.34));
      ctx.bezierCurveTo(...p(.46),...p(.35,.23),...p(.5,.23));
      ctx.bezierCurveTo(...p(.65,.23),...p(.54),...p(.66));
    }
    ctx.lineTo(endX,endY);
  });
  ctx.closePath();
}

function pieceCanvas(image, index, size, width, height, filled) {
  const w=Math.max(48,Math.round(width/size)), h=Math.max(48,Math.round(height/size));
  const canvas=document.createElement("canvas");
  canvas.width=Math.ceil(w*1.5);
  canvas.height=Math.ceil(h*1.5);
  const ctx=canvas.getContext("2d");
  ctx.setTransform(w,0,0,h,w*.25,h*.25);
  outline(ctx,index,size);
  ctx.fillStyle=filled ? "#332333" : "#271d2b";
  ctx.fill();
  if (filled && image) {
    ctx.save();
    ctx.clip();
    ctx.drawImage(image,-index%size,-Math.floor(index/size),size,size);
    ctx.restore();
  }
  ctx.lineWidth=filled ? .012 : .018;
  ctx.strokeStyle=filled ? "#352138a8" : "#a4799e";
  ctx.stroke();
  canvas.setAttribute("aria-hidden","true");
  return canvas;
}

async function prepareImage(file) {
  if (!file || file.size > 15 * 1024 ** 2) throw new Error("En fazla 15 MB boyutunda bir fotoğraf seçin.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    try { await image.decode(); } catch { throw new Error("Görsel açılamadı. JPG, PNG veya WebP deneyin."); }
    const scale = Math.min(1, 1000 / Math.max(image.naturalWidth,image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(width,Math.ceil(height/2));
    canvas.height = Math.max(height,Math.ceil(width/2));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#f7eff5";
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(image,(canvas.width-width)/2,(canvas.height-height)/2,width,height);
    for (const quality of [.85,.7,.55,.4]) {
      const src = canvas.toDataURL("image/jpeg",quality);
      if (src.startsWith("data:image/jpeg;base64,") && src.length <= maxImageLength) {
        return { src, width:canvas.width, height:canvas.height };
      }
    }
    throw new Error("Fotoğraf çok büyük kaldı. Daha küçük bir görsel seçin.");
  } finally { URL.revokeObjectURL(url); }
}

export function mountPuzzle(api) {
  const form = get("form"), grid = get("grid"), reference = get("reference");
  const status = get("status"), preview = get("preview"), restart = get("restart");
  const tray = get("tray"), traySection = get("tray-section");
  let game = null, ready = false, busy = false, disposed = false;
  let selected = null, showing = false, texture = null, textureSrc = "";

  function paint() {
    const board = game?.board;
    const placed = board?.placed || "";
    const solved = board && placed.length === board.size ** 2;
    form.querySelector("button").disabled = !ready || busy;
    preview.hidden = restart.hidden = !board;
    preview.setAttribute("aria-pressed",String(showing));
    preview.textContent = showing ? "Fotoğrafı gizle" : "Fotoğrafı göster";
    restart.disabled = busy;
    grid.hidden = !board;
    traySection.hidden = !board || solved;
    reference.hidden = !board || !showing;
    status.textContent = !ready ? "Yapboz yükleniyor…" : !board ? "Başlamak için bir fotoğraf seçin."
      : solved ? "Birlikte tamamladınız! " + placed.length + " parça yerinde."
      : placed.length + " / " + board.size ** 2 + " parça yerinde. Tepsiden bir parça seçip yuvasına koyun.";
    if (!board) { grid.replaceChildren(); tray.replaceChildren(); reference.removeAttribute("src"); return; }
    if (textureSrc !== game.src) {
      textureSrc=game.src;
      texture=null;
      const image=new Image();
      image.onload=() => {
        if (!disposed && textureSrc === image.src) { texture=image; paint(); }
      };
      image.src=game.src;
    }
    grid.style.setProperty("--puzzle-size",board.size);
    grid.style.aspectRatio = game.width + " / " + game.height;
    if (reference.getAttribute("src") !== game.src) reference.src = game.src;
    const renderPiece = (index, filled) => pieceCanvas(texture,index,board.size,game.width,game.height,filled);
    const slots = [...alphabet.slice(0,board.size ** 2)].map((piece,index) => {
      const filled = placed.includes(piece);
      const cell = document.createElement("button");
      cell.type="button";
      cell.className="puzzle-slot" + (filled ? " filled" : "");
      cell.disabled=filled || busy;
      cell.setAttribute("aria-label",(Math.floor(index/board.size)+1)+". sıra, "+(index%board.size+1)+". yuva"+(filled ? ", dolu" : ""));
      cell.append(renderPiece(index,filled));
      cell.onclick=() => attempt(selected,index);
      cell.ondragover=event => event.preventDefault();
      cell.ondrop=event => {
        event.preventDefault();
        const drag=event.dataTransfer.getData("text/plain");
        if (drag.startsWith(board.id+":")) attempt(drag.slice(board.id.length+1),index);
      };
      return cell;
    });
    const tiles = [...board.order].filter(piece => !placed.includes(piece)).map((piece,index) => {
      const cell=document.createElement("button");
      cell.type="button";
      cell.className="puzzle-loose";
      cell.style.setProperty("--tilt", ((alphabet.indexOf(piece)%7)-3)*1.3+"deg");
      cell.style.aspectRatio=game.width+" / "+game.height;
      cell.disabled=busy;
      cell.draggable=!busy;
      cell.setAttribute("aria-pressed",String(selected === piece));
      cell.setAttribute("aria-label","Tepsideki "+(index+1)+". parça");
      cell.append(renderPiece(alphabet.indexOf(piece),true));
      cell.onclick=() => {
        selected=selected === piece ? null : piece;
        for (const button of tray.children) button.setAttribute("aria-pressed",String(button === cell && selected === piece));
      };
      cell.ondragstart=event => {
        event.dataTransfer.setData("text/plain",board.id+":"+piece);
        event.dataTransfer.effectAllowed="move";
      };
      return cell;
    });
    grid.replaceChildren(...slots);
    tray.replaceChildren(...tiles);
  }
  async function write(change) {
    if (!ready || busy || disposed) return;
    if (!api.enabled()) { status.textContent = "Bağlantı gelince tekrar deneyin."; return; }
    busy = true;
    paint();
    let error = "";
    try { if ((await change()) === false) error = "Tahta değişti. Hamleyi tekrar deneyin."; }
    catch (failure) { error = failure.message || "Yapboz kaydedilemedi."; }
    finally {
      busy = false;
      if (!disposed) { paint(); if (error) status.textContent = error; }
    }
  }
  function attempt(piece,index) {
    const board=game?.board;
    if (!board || !piece) { status.textContent="Önce tepsiden bir parça seçin."; return; }
    if (alphabet[index] !== piece) { status.textContent="Bu parça buraya uymuyor. Başka bir yuva deneyin."; return; }
    selected=null;
    write(() => api.move(current => placePiece(current,board.id,piece,index)));
  }
  const newBoard = size => ({id:crypto.randomUUID(),size,order:shufflePuzzle(size),turns:0});
  form.onsubmit = event => {
    event.preventDefault();
    const file = form.elements.image.files[0], size = Number(form.elements.size.value);
    if (game && !window.confirm("İkiniz için de yeni bir yapboz başlasın mı?")) return;
    write(async () => {
      const image = await prepareImage(file);
      if (disposed) return false;
      const result = await api.create({...image,board:newBoard(size)});
      if (result !== false) form.reset();
      return result;
    });
  };
  preview.onclick = () => { showing = !showing; paint(); };
  restart.onclick = () => {
    const board = game?.board;
    if (!board || !window.confirm("Aynı fotoğraf yeniden karıştırılsın mı?")) return;
    const next = newBoard(board.size);
    write(() => api.move(current => current?.id === board.id ? next : undefined));
  };
  paint();
  const off = api.subscribe(next => {
    if (next?.board?.id !== game?.board?.id) { selected=null; showing=false; }
    else if (selected !== null && (next?.board?.placed || "").includes(selected)) selected=null;
    game = next;
    ready = true;
    paint();
  }, () => { status.textContent = "Yapboz odası açılamadı. Firebase kurallarını kontrol edin."; });
  return () => { disposed=true; off(); form.onsubmit=preview.onclick=restart.onclick=null; };
}

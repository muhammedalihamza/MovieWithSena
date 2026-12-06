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

export function swapPuzzle(board, round, first, second, expectedFirst, expectedSecond) {
  if (!board || board.id !== round || !sizes.includes(board.size)) return;
  const solved = alphabet.slice(0, board.size ** 2);
  const order = board.order;
  if (typeof order !== "string" || order.length !== solved.length || order === solved ||
      first === second || !Number.isInteger(first) || !Number.isInteger(second) ||
      first < 0 || second < 0 || first >= order.length || second >= order.length ||
      order[first] !== expectedFirst || order[second] !== expectedSecond) return;
  const tiles = [...order];
  [tiles[first], tiles[second]] = [tiles[second], tiles[first]];
  return { ...board, order:tiles.join(""), turns:board.turns + 1 };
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
  let game = null, ready = false, busy = false, disposed = false;
  let selected = null, dragged = null, showing = false;

  function paint() {
    const board = game?.board;
    const solved = board && board.order === alphabet.slice(0,board.size ** 2);
    form.querySelector("button").disabled = !ready || busy;
    preview.hidden = restart.hidden = !board;
    preview.setAttribute("aria-pressed",String(showing));
    preview.textContent = showing ? "Fotoğrafı gizle" : "Fotoğrafı göster";
    restart.disabled = busy;
    grid.hidden = !board;
    reference.hidden = !board || !showing;
    status.textContent = !ready ? "Yapboz yükleniyor…" : !board ? "Başlamak için bir fotoğraf seçin."
      : solved ? "Birlikte tamamladınız! · " + board.turns + " hamle"
      : board.size ** 2 + " parça · " + board.turns + " hamle. Yer değiştirecek iki parçayı seçin.";
    if (!board) { grid.replaceChildren(); reference.removeAttribute("src"); return; }
    grid.style.setProperty("--puzzle-size",board.size);
    grid.style.aspectRatio = game.width + " / " + game.height;
    reference.src = game.src;
    const tiles = [...board.order].map((piece,index) => {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "puzzle-piece";
      const tile = alphabet.indexOf(piece);
      const pct = v => 100 * v / (board.size - 1) + "%";
      cell.style.backgroundImage = 'url("' + game.src + '")';
      cell.style.backgroundPosition = pct(tile % board.size) + " " + pct(Math.floor(tile / board.size));
      cell.setAttribute("aria-label", (Math.floor(index/board.size)+1)+"."+(index%board.size+1)+". parça");
      cell.setAttribute("aria-pressed", String(selected === index));
      cell.disabled = busy || solved;
      cell.draggable = !cell.disabled;
      cell.onclick = () => {
        if (selected === null || index === selected) { selected = selected === index ? null : index; paint(); }
        else swap(selected,index);
      };
      cell.ondragstart = event => { dragged=index; event.dataTransfer.setData("text/plain",String(index)); };
      cell.ondragover = event => { if (dragged !== null) event.preventDefault(); };
      cell.ondrop = event => {
        event.preventDefault();
        if (dragged !== null && dragged !== index) swap(dragged,index);
        dragged=null;
      };
      cell.ondragend = () => { dragged=null; };
      return cell;
    });
    grid.replaceChildren(...tiles);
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
  function swap(first,second) {
    const board = game?.board;
    if (!board) return;
    selected = null;
    write(() => api.move(current => swapPuzzle(current,board.id,first,second,board.order[first],board.order[second])));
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
    if (next?.board?.id !== game?.board?.id) { selected=null; dragged=null; showing=false; }
    else if (selected !== null && next?.board?.order[selected] !== game?.board?.order[selected]) selected=null;
    game = next;
    ready = true;
    paint();
  }, () => { status.textContent = "Yapboz odası açılamadı. Firebase kurallarını kontrol edin."; });
  return () => { disposed=true; off(); form.onsubmit=preview.onclick=restart.onclick=null; };
}

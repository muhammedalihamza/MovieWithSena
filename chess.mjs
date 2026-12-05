const engineUrl = "./chess-engine.mjs";
const pieces = { wp:"♙", wn:"♘", wb:"♗", wr:"♖", wq:"♕", wk:"♔", bp:"♟", bn:"♞", bb:"♝", br:"♜", bq:"♛", bk:"♚" };
const names = { p:"piyon", n:"at", b:"fil", r:"kale", q:"vezir", k:"şah" };
const controls = { "180+0":[180,0], "300+0":[300,0], "300+3":[300,3], "600+0":[600,0], "900+10":[900,10] };
const other = color => color === "w" ? "b" : "w";
const playerColor = (game, uid) => game?.white === uid ? "w" : game?.black === uid ? "b" : null;
const moves = game => (game?.moves || "").split(" ").filter(Boolean);
const clock = (game, turn, color, now) => Math.max(0, game[color + "Ms"] - (
  game.phase === "playing" && turn === color ? Math.max(0, now - game.turnAt) : 0));
function restore(Chess, history) {
  const board = new Chess();
  for (const san of history) board.move(san);
  return board;
}
function result(board) {
  if (board.isCheckmate()) return { reason:"Mat", winner:other(board.turn()) };
  if (board.isStalemate()) return { reason:"Pat", winner:"draw" };
  if (board.isThreefoldRepetition()) return { reason:"Üç tekrar", winner:"draw" };
  if (board.isInsufficientMaterial()) return { reason:"Yetersiz taş", winner:"draw" };
  if (board.isDraw()) return { reason:"Elli hamle kuralı", winner:"draw" };
  return null;
}
function fmt(ms) {
  const n = Math.ceil(ms / 1000);
  return Math.floor(n / 60) + ":" + String(n % 60).padStart(2,"0");
}

export function mountChess(api) {
  const get = id => document.getElementById("chess-" + id);
  const grid = get("grid"), status = get("status");
  let Chess, loading, game = null, board, ready = false, pending = false, disposed = false;
  let selected = null, flipped = false, replay = null, promotion = null, timer, expiring = "";
  const uid = api.uid;
  const display = id => api.users[id] || "Rakip";
  const participants = game => [game.white, game.black].filter(Boolean);
  const viewing = () => Boolean(Chess && !document.getElementById("chess").hidden);
  function updateClocks() {
    if (!game || !board) return;
    const now = api.now(), turn = board.turn();
    for (const color of ["w","b"]) {
      const element = get(color + "-clock");
      element.textContent = fmt(clock(game,turn,color,now));
      element.classList.toggle("on-turn", game.phase === "playing" && turn === color);
    }
    const key = game.id + ":" + moves(game).length;
    if (viewing() && game.phase === "playing" && clock(game,turn,turn,now) === 0 && expiring !== key && !pending && api.enabled()) {
      expiring = key;
      write(current => {
        if (!same(current)) return;
        const active = restore(Chess,moves(current)).turn();
        if (clock(current,active,active,api.now()) > 0) return;
        return { ...current, phase:"ended", reason:"Süre doldu", winner:other(active), [active+"Ms"]:0 };
      }).then(ok => { if (!ok) expiring = ""; });
    }
  }
  const same = current => current?.id === game?.id && current?.phase === "playing" && Boolean(playerColor(current,uid));
  function paint() {
    const phase = game?.phase;
    const color = playerColor(game,uid);
    const history = moves(game);
    const count = replay ?? history.length;
    const canMove = phase === "playing" && color === board?.turn() && replay === null && !pending;
    const options = selected && canMove ? board.moves({ square:selected, verbose:true }) : [];
    const targets = new Set(options.map(move => move.to));
    get("create").hidden = phase === "playing" || phase === "waiting";
    get("create").disabled = !Chess || !ready || pending;
    get("join").hidden = phase !== "waiting" || game.host === uid;
    get("cancel").hidden = phase !== "waiting" || game.host !== uid;
    get("actions").hidden = phase !== "playing";
    get("accept").hidden = !game?.offer || game.offer === uid;
    get("offer").disabled = pending || Boolean(game?.offer);
    get("resign").disabled = pending;
    get("accept").disabled = pending;
    get("promotion").hidden = !promotion;
    get("details").hidden = !game;
    get("pgn").disabled = !history.length;
    get("prev").disabled = count === 0 || !game;
    get("next").disabled = replay === null || count >= history.length;
    get("first").disabled = count === 0 || !game;
    get("last").disabled = replay === null;
    if (!Chess) return;
    status.textContent = !ready ? "Oda yükleniyor…" : !game ? "Süreyi seçip maç kurun."
      : phase === "waiting" ? (game.host === uid ? "Rakibin katılması bekleniyor." : display(game.host) + " maç kurdu. Katılabilirsin.")
      : phase === "ended" ? (game.winner === "draw" ? "Berabere" : display(game[game.winner === "w" ? "white" : "black"]) + " kazandı") + " · " + game.reason
      : (board.turn() === color ? "Sıra sende" : "Rakibin sırası") + (board.isCheck() ? " · Şah" : "") +
        (game.offer ? (game.offer === uid ? " · Beraberlik teklif edildi" : " · Beraberlik teklifi var") : "");
    get("white").textContent = game?.white ? display(game.white) : "Beyaz";
    get("black").textContent = game?.black ? display(game.black) : "Siyah";
    if (!board) return;
    const shown = replay === null ? board : restore(Chess,history.slice(0,count));
    const last = shown.history({verbose:true}).at(-1);
    const reverse = (color === "b") !== flipped;
    const squares = Array.from({length:64},(_,i) => {
      const row = Math.floor(i / 8), col = i % 8;
      const square = "abcdefgh"[reverse ? 7-col : col] + (reverse ? row+1 : 8-row);
      const piece = shown.get(square);
      const cell = document.createElement("button");
      cell.type="button";
      cell.className = "chess-square " + ((row+col)%2 ? "dark" : "light");
      cell.classList.toggle("selected", selected === square);
      cell.classList.toggle("target", targets.has(square));
      cell.classList.toggle("last-move", last?.from === square || last?.to === square);
      cell.classList.toggle("checked", piece?.type === "k" && piece.color === shown.turn() && shown.isCheck());
      cell.setAttribute("aria-label", square + (piece ? " " + (piece.color === "w" ? "beyaz " : "siyah ") + names[piece.type] : ""));
      const glyph = document.createElement("span");
      glyph.className = "chess-piece " + (piece?.color === "w" ? "white" : "black");
      glyph.textContent = piece ? pieces[piece.color + piece.type] : "";
      cell.append(glyph);
      if (row === 7 || col === 0) {
        const label = document.createElement("small");
        label.textContent = (col === 0 ? square[1] : "") + (row === 7 ? square[0] : "");
        cell.append(label);
      }
      cell.onclick = () => {
        if (!canMove) return;
        const choice = options.find(move => move.to === square);
        if (choice?.promotion) {
          promotion = { from:selected, to:square };
          paint();
        } else if (choice) play(selected,square);
        else { selected = piece?.color === color ? square : null; promotion = null; paint(); }
      };
      return cell;
    });
    grid.replaceChildren(...squares);
    const list = get("history");
    const rows = [];
    for (let i = 0; i < history.length; i += 2) {
      const row = document.createElement("li");
      row.append(document.createTextNode((i / 2 + 1) + ". "));
      for (let j = i; j < i + 2 && j < history.length; j++) {
        const button = document.createElement("button");
        button.type="button";
        button.textContent=history[j];
        button.setAttribute("aria-pressed", String(count === j + 1));
        button.onclick=() => setReplay(j + 1);
        row.append(button);
      }
      rows.push(row);
    }
    list.replaceChildren(...rows);
    if (replay === null) list.scrollTop = list.scrollHeight;
    updateClocks();
  }
  async function write(update) {
    if (pending || !api.enabled() || !ready) return false;
    pending = true;
    paint();
    let committed = false;
    try { committed = await api.transact(update); } catch {}
    pending = false;
    if (!disposed) {
      paint();
      if (!committed) status.textContent = "İşlem kaydedilemedi. Tahtayı kontrol edip tekrar deneyin.";
    }
    return committed;
  }
  function play(from,to,promote) {
    const id = game.id, expected = game.moves || "";
    selected = null;
    promotion = null;
    write(current => {
      if (!same(current) || current.id !== id || (current.moves || "") !== expected) return;
      const position = restore(Chess,moves(current)), turn = position.turn();
      if (turn !== playerColor(current,uid)) return;
      const now = api.now(), remaining = clock(current,turn,turn,now);
      if (!remaining) return { ...current, phase:"ended", reason:"Süre doldu", winner:other(turn), [turn+"Ms"]:0 };
      let move;
      try { move = position.move({from,to,promotion:promote}); } catch { return; }
      const next = { ...current, moves:[...moves(current),move.san].join(" "), turnAt:now,
        [turn+"Ms"]:remaining+current.increment, offer:current.offer === uid ? uid : null };
      const finish = result(position);
      return finish ? { ...next, ...finish, phase:"ended" } : next;
    });
  }
  function setReplay(count) {
    replay = count >= moves(game).length ? null : Math.max(0,count);
    selected = promotion = null;
    paint();
  }
  const handlers = {
    create() {
      const [seconds, increment] = controls[get("time").value] || controls["600+0"];
      const preferred = get("color").value;
      const color = preferred === "random" ? (crypto.getRandomValues(new Uint8Array(1))[0] % 2 ? "w" : "b") : preferred;
      const id = crypto.randomUUID();
      write(current => {
        if (current && current.phase !== "ended") return;
        return { id, phase:"waiting", host:uid, white:color === "w" ? uid : "", black:color === "b" ? uid : "",
          wMs:seconds*1000, bMs:seconds*1000, increment:increment*1000, turnAt:0 };
      });
    },
    join() {
      const id=game?.id;
      write(current => {
        if (current?.id !== id || current.phase !== "waiting" || current.host === uid || !api.users[uid]) return;
        return { ...current, phase:"playing", white:current.white || uid, black:current.black || uid, turnAt:api.now() };
      });
    },
    cancel() {
      const id=game?.id;
      write(current => current?.id === id && current.phase === "waiting" && current.host === uid ? null : undefined);
    },
    async pgn() {
      const pgn = restore(Chess,moves(game));
      pgn.setHeader("White",display(game.white));
      pgn.setHeader("Black",display(game.black));
      pgn.setHeader("Result",game.winner === "draw" ? "1/2-1/2" : game.winner === "w" ? "1-0" : game.winner === "b" ? "0-1" : "*");
      try { await navigator.clipboard.writeText(pgn.pgn()); status.textContent = "PGN kopyalandı."; }
      catch { status.textContent = "PGN panoya kopyalanamadı."; }
    },
    flip() { flipped=!flipped; paint(); },
    first() { setReplay(0); },
    prev() { setReplay((replay ?? moves(game).length)-1); },
    next() { setReplay((replay ?? moves(game).length)+1); },
    last() { setReplay(moves(game).length); },
    offer() { write(current => same(current) && !current.offer ? {...current,offer:uid} : undefined); },
    accept() { write(current => same(current) && current.offer && current.offer !== uid ?
      {...current,phase:"ended",reason:"Anlaşma",winner:"draw",offer:null} : undefined); },
    resign() {
      if (!window.confirm("Maçı bırakmak istiyor musun?")) return;
      write(current => same(current) ? {...current,phase:"ended",reason:"Terk",winner:other(playerColor(current,uid)),offer:null} : undefined);
    }
  };
  for (const [key, fn] of Object.entries(handlers)) get(key).onclick = fn;
  get("promotion").onclick = event => {
    const piece = event.target.dataset.piece;
    if (piece && promotion) play(promotion.from,promotion.to,piece);
    else if (event.target.dataset.cancel !== undefined) { promotion=null; paint(); }
  };
  let off = () => {};
  function activate() {
    if (disposed || Chess || loading) return;
    status.textContent = "Satranç yükleniyor…";
    loading = import(engineUrl).then(module => {
      if (disposed) return;
      Chess = module.Chess;
      board = new Chess();
      off = api.subscribe(next => {
        if (disposed) return;
        try {
          if (game?.id !== next?.id) { replay=null; flipped=false; selected=null; promotion=null; expiring=""; }
          else if (game?.moves !== next?.moves) { selected=null; promotion=null; }
          board = restore(Chess,moves(next));
          game = next;
          ready = true;
          paint();
        } catch { status.textContent = "Maç verisi okunamadı."; }
      }, () => { status.textContent = "Satranç odası açılamadı. Firebase kurallarını kontrol edin."; });
      timer = setInterval(updateClocks,250);
      paint();
    }).catch(() => { status.textContent = "Satranç yüklenemedi. Film Odası’na dönüp tekrar açın."; })
      .finally(() => { loading = null; });
  }
  // The engine is loaded only when this activity is opened.
  const panel = document.getElementById("chess");
  const observer = new MutationObserver(() => { if (!panel.hidden) activate(); });
  observer.observe(panel,{attributes:true,attributeFilter:["hidden"]});
  if (!panel.hidden) activate();
  return () => {
    disposed=true;
    clearInterval(timer);
    observer.disconnect();
    off();
    for (const key of Object.keys(handlers)) get(key).onclick=null;
    get("promotion").onclick=null;
  };
}

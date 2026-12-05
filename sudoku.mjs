const puzzle = "530070000600195000098000060800060003400803001700020006060000280000419005000080079";
const solution = "534678912672195348198342567859761423426853791713924856961537284287419635345286179";

function shuffle(values, random) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function makePuzzle(seed) {
  let value = seed >>> 0;
  const random = () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
  const order = () => shuffle([0, 1, 2], random).flatMap(
    block => shuffle([0, 1, 2], random).map(offset => block * 3 + offset)
  );
  const rows = order(), columns = order();
  const digits = ["0", ...shuffle("123456789", random)];
  const transpose = random() < .5;
  const transform = board => rows.flatMap(row => columns.map(col =>
    digits[board[transpose ? col * 9 + row : row * 9 + col]]
  )).join("");
  return { clues: transform(puzzle), answer: transform(solution) };
}

export function move(game, id, uid, index, digit) {
  if (!game || game.id !== id || game.winner || !Number.isInteger(index) || index < 0 || index >= 81 || !/^[0-9]$/.test(digit)) return;
  const { clues, answer } = makePuzzle(game.seed);
  if (clues[index] !== "0" || (digit !== "0" && digit !== answer[index])) return;
  const key = game.mode === "together" ? "shared" : uid;
  const board = game.boards?.[key] || clues;
  if (board[index] === digit) return;
  const next = board.slice(0, index) + digit + board.slice(index + 1);
  return {
    ...game, boards: { ...game.boards, [key]: next },
    ...(next === answer ? { winner: uid } : {})
  };
}

export function mountSudoku({ uid, users, subscribe, transact, enabled }) {
  const get = id => document.getElementById(id);
  const panel = get("sudoku");
  const grid = get("sudoku-grid");
  const status = get("sudoku-status");
  const cells = [];
  let game = null, selected = null, pending = false, ready = false, disposed = false;

  for (let index = 0; index < 81; index++) {
    const cell = document.createElement("button");
    cell.type = "button";
    cell.onclick = () => { selected = index; paint(); };
    cells.push(cell);
  }
  grid.replaceChildren(...cells);

  const paint = () => {
    grid.hidden = !game;
    get("sudoku-keys").hidden = !game;
    for (const button of get("sudoku-start").querySelectorAll("button")) button.disabled = !ready || pending;
    if (!game) {
      status.textContent = ready ? "Bir oyun modu seçin." : "Sudoku yükleniyor…";
      return;
    }
    const { clues, answer } = makePuzzle(game.seed);
    const board = game.boards?.[game.mode === "together" ? "shared" : uid] || clues;
    status.textContent = game.winner
      ? game.mode === "together" ? "Sudokuyu birlikte çözdünüz!" : (users[game.winner] || "Oyuncu") + " kazandı!"
      : game.mode === "together" ? "Ortak tahta · Hamleleriniz iki ekranda da görünür." : "Yarış · İlk doğru çözüm kazanır.";
    if (!game.winner && !board.includes("0") && board !== answer) status.textContent += " Bazı hücreleri kontrol edin.";
    cells.forEach((cell, i) => {
      const digit = board[i] === "0" ? "" : board[i];
      const fixed = clues[i] !== "0";
      cell.textContent = digit;
      cell.disabled = fixed || Boolean(game.winner);
      cell.classList.toggle("given", fixed);
      cell.classList.toggle("selected", selected === i);
      cell.setAttribute("aria-label", (Math.floor(i / 9) + 1) + ". satır, " + (i % 9 + 1) + ". sütun, " + (digit || "boş"));
      cell.setAttribute("aria-pressed", String(selected === i));
    });
    for (const button of get("sudoku-keys").querySelectorAll("button")) button.disabled = selected === null || pending || Boolean(game.winner);
  };

  async function write(update) {
    if (pending || disposed || !ready) return;
    if (!enabled()) { status.textContent = "Bağlantı gelince tekrar deneyin."; return; }
    pending = true;
    paint();
    let failed = false;
    try { await transact(update); }
    catch { failed = true; }
    finally {
      pending = false;
      if (!disposed) {
        paint();
        if (failed) status.textContent = "Hamle kaydedilemedi. Bağlantıyı kontrol edip tekrar deneyin.";
      }
    }
  }

  const start = get("sudoku-start");
  start.onclick = event => {
    const mode = event.target.dataset.mode;
    if (!["together", "race"].includes(mode)) return;
    if (game && !game.winner && !window.confirm("İkiniz için de yeni oyun başlasın mı?")) return;
    const id = crypto.randomUUID(), seed = crypto.getRandomValues(new Uint32Array(1))[0];
    write(() => ({ id, seed, mode }));
  };
  const enter = digit => {
    if (!game || selected === null) return;
    const { id } = game;
    const index = selected;
    if (digit !== "0" && makePuzzle(game.seed).answer[index] !== digit) {
      status.textContent = "Hatalı sayı. Başka bir sayı dene.";
      return;
    }
    write(current => move(current, id, uid, index, digit));
  };
  const keys = get("sudoku-keys");
  keys.onclick = event => { if (event.target.dataset.digit) enter(event.target.dataset.digit); };
  panel.onkeydown = event => {
    if (!/^[1-9]$/.test(event.key) && !["Backspace", "Delete", "0"].includes(event.key)) return;
    event.preventDefault();
    enter(/^[1-9]$/.test(event.key) ? event.key : "0");
  };
  paint();
  const unsubscribe = subscribe(next => {
    if (next?.id !== game?.id) selected = null;
    game = next;
    ready = true;
    paint();
  }, () => { status.textContent = "Sudoku açılamadı. Biraz sonra tekrar deneyin."; });
  return () => {
    disposed = true;
    unsubscribe();
    start.onclick = keys.onclick = panel.onkeydown = null;
  };
}

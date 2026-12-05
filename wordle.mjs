const words = "ARMUT AYRAN BAHÇE BALIK BAŞAK BEYAZ BİBER BİLET BÖCEK BULUT BUKET CEVİZ ÇADIR ÇAKIL ÇANTA ÇELİK ÇİÇEK ÇORBA DENİZ DİLEK DOLAP EKMEK ESNAF FENER FİDAN GEYİK GÖLGE GÜNEŞ HALAT HAVUÇ HEDEF İNCİR KALEM KANAT KAPAK KARGA KAVUN KAYIK KAZAK KEMAN KILIÇ KİRAZ KİTAP KÖMÜR KÖPEK KÖPRÜ KUMRU LİMON MARTI MASAL MELEK MERAK NEDEN NEHİR ORMAN OYNAK ÖRDEK PAMUK PARÇA PATİK PİLAV POŞET RADYO RESİM SABAH SABUN SAKIZ SAMAN SEPET SERÇE SEVGİ SİNEK SİYAH SOKAK ŞEKER ŞEHİR TAHTA TARAK TARLA TATLI TAVAN TAVUK TERAS TORBA TURNA TÜRBE UTANÇ ÜCRET VAPUR YAMAÇ YAYLA YEMEK YEŞİL YILAN YONCA YÜREK ZAFER ZAMAN ZEBRA".split(" ");
const alphabet = /^[ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ]{5}$/;

export function wordMarks(guess, answer) {
  const marks = Array(5).fill("absent");
  const remaining = {};
  for (let i = 0; i < 5; i++) {
    if (guess[i] === answer[i]) marks[i] = "correct";
    else remaining[answer[i]] = (remaining[answer[i]] || 0) + 1;
  }
  for (let i = 0; i < 5; i++) {
    if (marks[i] !== "correct" && remaining[guess[i]] > 0) {
      marks[i] = "present";
      remaining[guess[i]]--;
    }
  }
  return marks;
}

export function mountWordle(api) {
  const form = document.getElementById("wordle-form");
  const board = document.getElementById("wordle-grid");
  const start = document.getElementById("wordle-start");
  const status = document.getElementById("wordle-status");
  const input = form.elements.guess;
  let game = null, ready = false, busy = false, disposed = false;
  const ended = () => game && ((game.guesses || []).includes(game.word) || game.guesses?.length >= 6);
  function paint() {
    start.disabled = !ready || busy;
    input.disabled = form.querySelector("button").disabled = !game || Boolean(ended()) || busy;
    status.textContent = !ready ? "Wordle yükleniyor…" : !game ? "Bir tur başlatın."
      : (game.guesses || []).includes(game.word) ? "Buldunuz! Kelime " + game.word + "."
      : ended() ? "Cevap " + game.word + "." : (game.guesses?.length || 0) + " / 6 tahmin";
    const cells = Array.from({ length: 30 }, (_, i) => {
      const cell = document.createElement("span");
      const guess = game?.guesses?.[Math.floor(i / 5)];
      if (guess) {
        const mark = wordMarks(guess, game.word)[i % 5];
        cell.textContent = guess[i % 5];
        cell.className = mark;
        cell.setAttribute("aria-label", cell.textContent + ({ correct: " doğru yerde", present: " yanlış yerde", absent: " kelimede yok" })[mark]);
      }
      return cell;
    });
    board.replaceChildren(...cells);
  }
  async function write(change) {
    if (busy || !ready) return false;
    if (!api.enabled()) { status.textContent = "Bağlantıyı kontrol edin."; return false; }
    busy = true;
    paint();
    let ok = false;
    try { ok = (await api.transact(change)) !== false; } catch {}
    busy = false;
    if (!disposed) {
      paint();
      if (!ok) status.textContent = "İşlem kaydedilemedi. Tekrar deneyin.";
    }
    return ok;
  }
  start.onclick = () => {
    if (game && !ended() && !window.confirm("İkiniz için de yeni kelime gelsin mi?")) return;
    const id = crypto.randomUUID();
    const pick = crypto.getRandomValues(new Uint32Array(1))[0];
    write(current => {
      const pool = words.filter(word => word !== current?.word);
      return { id, word: pool[pick % pool.length] };
    });
  };
  form.onsubmit = async event => {
    event.preventDefault();
    const guess = input.value.trim().normalize("NFC").toLocaleUpperCase("tr-TR");
    if (!alphabet.test(guess)) { status.textContent = "Beş harfli bir tahmin yazın."; return; }
    const id = game?.id;
    if (await write(current => {
      const guesses = current?.guesses || [];
      if (!current || current.id !== id || guesses.includes(current.word) || guesses.length >= 6) return;
      return { ...current, guesses: [...guesses, guess] };
    })) input.value = "";
  };
  paint();
  const off = api.subscribe(next => {
    if (next?.id !== game?.id) input.value = "";
    game = next;
    ready = true;
    paint();
  }, () => { status.textContent = "Wordle açılamadı."; });
  return () => { disposed = true; off(); form.onsubmit = start.onclick = null; };
}

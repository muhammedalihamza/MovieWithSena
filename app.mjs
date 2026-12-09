import { openShare } from "./share.mjs?v=5";
import { mountSudoku } from "./sudoku.mjs?v=5";
import { mountWordle } from "./wordle.mjs?v=5";
import { mountDrawing } from "./drawing.mjs?v=5";
import { mountChess } from "./chess.mjs?v=6";
import { mountPuzzle } from "./puzzle.mjs?v=8";
import { mountChoices, mountBridge } from "./duo.mjs?v=12";
import { mountDrawGuess } from "./drawguess.mjs?v=13";
import { mountHockey } from "./hockey.mjs?v=13";

const el = id => document.getElementById(id);
const video = el("video");
let youtube, youtubeApi, ytReady = false, ytMuted = true, ytRequested = false;
const config = window.MOVIE_CONFIG;
const reactionOptions = { heart: "❤️", laugh: "😂", wow: "😮", clap: "👏", like: "👍" };
let viewerUid = "";
const roomPanels = { film: "film-room", sudoku: "sudoku", wordle: "wordle", drawing: "drawing", chess: "chess", puzzle: "puzzle", choices: "choices", bridge: "bridge", drawguess: "drawguess", hockey: "hockey" };
function roomTab(tab) {
  el("room").dataset.view = tab;
  for (const [name, panel] of Object.entries(roomPanels)) {
    const current = name === tab;
    el(panel).hidden = !current;
    el(name + "-tab").setAttribute("aria-pressed", String(current));
  }
}
for (const name of Object.keys(roomPanels)) el(name + "-tab").onclick = () => roomTab(name);

function addReactions(row, message) {
  if (!message.id || !viewerUid) return;
  const previous = message.reactions?.[viewerUid];
  const counts = Object.values(message.reactions || {});
  const bar = document.createElement("div");
  bar.className = "reactions";
  const picker = document.createElement("details");
  const summary = document.createElement("summary");
  summary.textContent = "☺";
  summary.setAttribute("aria-label", "Emoji tepkisi bırak");
  picker.append(summary);
  const options = document.createElement("div");
  options.className = "reaction-options";
  for (const [key, emoji] of Object.entries(reactionOptions)) {
    const count = counts.filter(value => value === key).length;
    const build = (withCount = false) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = emoji + (withCount ? " " + count : "");
      button.setAttribute("aria-label", emoji + " tepkisi" + (withCount ? ", " + count + " kişi" : ""));
      button.setAttribute("aria-pressed", String(key === previous));
      button.onclick = async () => {
        if (!online || !roomReady) return notice("Bağlantı gelince tekrar deneyin.");
        button.disabled = true;
        try { await transport.react(message.id, key === previous ? null : key); }
        catch { notice("Tepki kaydedilemedi."); }
        finally { button.disabled = false; }
      };
      return button;
    };
    if (count) bar.append(build(true));
    options.append(build());
  }
  picker.append(options);
  bar.append(picker);
  row.append(bar);
}
const demo = !config;
const demoKey = "moviewithsena-v1";
const controls = ["play", "back", "forward", "timeline"].map(el);
const sampleUrl = "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4";
let state = null, identity = "", clockOffset = 0, online = demo, syncing = false;
let roomReady = false, transport, closeRoom = () => {}, pending = false;
let mediaVersion = "", needsGesture = false, scrubbing = false;
let playbackAttempt = null;
let ytSeekGuardUntil = 0;

function notice(message = "") {
  el("notice").textContent = message;
  el("notice").hidden = !message;
}
function format(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(whole / 3600);
  const parts = [Math.floor(whole / 60) % 60, whole % 60].map(n => String(n).padStart(2, "0"));
  return hours ? [hours, ...parts].join(":") : parts.join(":");
}
function maxTime() {
  if (state?.mode === "direct" && Number.isFinite(video.duration)) return video.duration;
  return state?.mode === "youtube" && ytReady && youtube.getDuration() > 0 ? youtube.getDuration() : 43200;
}
function position() {
  if (!state) return 0;
  const elapsed = state.playing ? Math.max(0, Date.now() + clockOffset - state.updatedAt) / 1000 : 0;
  return Math.min(maxTime(), state.position + elapsed);
}
function paint() {
  const at = position();
  const atEnd = at >= maxTime() - .08;
  const directReady = state?.mode !== "direct" || Number.isFinite(video.duration);
  el("play").textContent = state?.playing && !atEnd ? "Duraklat" : "Oynat";
  for (const button of controls) button.disabled = !online || pending || !state || !directReady || (state.mode === "youtube" && !ytReady);
  if (!scrubbing) {
    el("timeline").max = String(maxTime());
    el("timeline").value = String(at);
    el("clock").value = format(at) + (state?.mode === "direct" && directReady ? " / " + format(maxTime()) : "");
  }
  el("connection").textContent = demo ? "Yerel demo · aynı tarayıcı"
    : !identity ? "Özel oda" : online && roomReady ? "Oda bağlı" : "Bağlanıyor…";
  for (const field of el("source").elements) field.disabled = !online || !roomReady || pending;
  for (const field of el("chat").elements) field.disabled = !online || !roomReady;
}
function sync(force = false) {
  if (state?.mode === "youtube") { syncYouTube(force); return; }
  if (!state || state.mode !== "direct" || !video.readyState) return;
  const at = position();
  const drift = at - video.currentTime;
  if (force || Math.abs(drift) > (state.playing ? 1.4 : .15)) {
    if (!video.seeking && Math.abs(drift) > .035) video.currentTime = at;
  }
  if (!state.playing || at >= maxTime() - .08) {
    video.pause();
    video.playbackRate = 1;
    return;
  }
  video.playbackRate = Math.abs(drift) > .25 && Math.abs(drift) < 1.4
    ? (drift > 0 ? 1.05 : .95) : 1;
  if (video.paused && !needsGesture && !playbackAttempt) {
    const version = mediaVersion;
    playbackAttempt = video.play().catch(error => {
      if (version === mediaVersion && error.name === "NotAllowedError") {
        needsGesture = true;
        el("sound").textContent = "Bu cihazda oynat";
      }
    }).finally(() => { playbackAttempt = null; });
  }
}
function apply(next) {
  const key = next ? next.mode + "|" + next.url : "";
  const sourceChanged = key !== mediaVersion;
  state = next;
  if (sourceChanged) {
    mediaVersion = key;
    needsGesture = false;
    video.pause();
    video.removeAttribute("src");
    if (next?.mode === "direct") video.src = next.url;
    video.load();
    youtube?.destroy();
    youtube = null;
    ytReady = false;
    ytRequested = false;
    ytSeekGuardUntil = 0;
    el("youtube").replaceChildren();
    notice();
    if (next?.mode === "youtube") mountYouTube(next, key);
  }
  const direct = next?.mode === "direct";
  const prime = next?.mode === "prime";
  const yt = next?.mode === "youtube";
  video.hidden = !direct;
  el("youtube").hidden = !yt;
  el("placeholder").hidden = direct || yt;
  el("fullscreen").hidden = !(direct || yt);
  el("sound").hidden = !(direct || yt);
  updateSound();
  el("external").hidden = !prime;
  if (prime) el("external").href = next.url;
  else el("external").removeAttribute("href");
  el("screen-title").textContent = prime ? "Prime Video" : "Video seç";
  el("screen-detail").textContent = prime
    ? "İkiniz de videoyu kendi sekmenizde açın. Odadaki süreyi ve oynatma durumunu kendi oynatıcınıza uygulayın."
    : "Bir video bağlantısı ekleyerek başlayın.";
  sync(true);
  paint();
}
function updateSound() {
  const muted = state?.mode === "youtube" ? ytMuted : video.muted;
  el("sound").textContent = needsGesture ? "Bu cihazda oynat" : muted ? "Sesi aç" : "Sesi kapat";
}
function youtubeId(url) {
  if (url.hostname === "youtu.be") return url.pathname.split("/")[1];
  if (url.pathname === "/watch") return url.searchParams.get("v");
  return /^\/(?:shorts|embed|live)\/([^/]+)/.exec(url.pathname)?.[1];
}
function loadYouTube() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  youtubeApi ??= new Promise((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () => resolve(window.YT);
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => { script.remove(); reject(new Error("YouTube SDK yüklenemedi.")); };
    document.head.append(script);
  }).catch(error => { youtubeApi = null; throw error; });
  return youtubeApi;
}
async function mountYouTube(next, key) {
  try {
    const YT = await loadYouTube();
    if (key !== mediaVersion || state?.url !== next.url || youtube) return;
    const id = youtubeId(new URL(next.url));
    if (!/^[\w-]{11}$/.test(id ?? "")) throw new Error("Geçersiz video kimliği.");
    const iframe = document.createElement("iframe");
    const embed = new URL("https://www.youtube.com/embed/" + id);
    embed.search = new URLSearchParams({
      enablejsapi: "1", origin: location.origin, playsinline: "1",
      controls: "1", rel: "0"
    });
    iframe.title = "YouTube oynatıcı";
    iframe.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture";
    iframe.src = embed.href;
    el("youtube").replaceChildren(iframe);
    let captionsReset = false;
    const resetCaptions = player => {
      if (captionsReset || !player.getOptions?.().includes("captions")) return;
      captionsReset = true;
      try {
        player.setOption?.("captions", "track", {});
        player.unloadModule?.("captions");
      } catch {
        // Some player builds only expose the viewer's caption preference.
      }
    };
    youtube = new YT.Player(iframe, { events: {
      onReady(event) {
        if (event.target !== youtube) return;
        ytReady = true;
        if (ytMuted) youtube.mute();
        resetCaptions(youtube);
        syncYouTube(true);
        paint();
      },
      onApiChange(event) {
        if (event.target === youtube) resetCaptions(youtube);
      },
      onStateChange(event) {
        if (event.target !== youtube || !ytReady || state?.mode !== "youtube") return;
        if (event.data !== 1 && event.data !== 2) return;
        const playing = event.data === 1;
        if (playing === state.playing) return;
        if (pending || !online || !roomReady) return;
        if (Date.now() < ytSeekGuardUntil) {
          if (playing && !state.playing) youtube.pauseVideo();
          return;
        }
        command(playing, youtube.getCurrentTime());
      },
      onAutoplayBlocked(event) {
        if (event.target !== youtube) return;
        needsGesture = true;
        updateSound();
      },
      onError(event) {
        if (event.target !== youtube) return;
        ytReady = false;
        paint();
        notice([101, 150].includes(event.data)
          ? "Video sahibi sitede oynatmaya izin vermiyor. Başka bir YouTube bağlantısı dene."
          : "YouTube videosu açılamadı. Bağlantıyı veya video erişimini kontrol et.");
      }
    } });
  } catch {
    if (key === mediaVersion) notice("YouTube oynatıcısı yüklenemedi. Bağlantıyı kontrol et.");
  }
}
function syncYouTube(force = false) {
  if (!ytReady || (pending && !force)) return;
  const at = position();
  const status = youtube.getPlayerState();
  const playing = state.playing && at < maxTime() - .1;
  if (force) ytRequested = false;
  if ((force || (playing && status === 1)) && Math.abs(at - youtube.getCurrentTime()) > (force ? .3 : 2)) {
    if (!playing && (status === -1 || status === 5)) youtube.cueVideoById(youtubeId(new URL(state.url)), at);
    else {
      ytSeekGuardUntil = Date.now() + 750;
      youtube.seekTo(at, true);
    }
  }
  if (!playing && (status === 1 || status === 3)) youtube.pauseVideo();
  if (playing && !needsGesture && !ytRequested && status !== 1 && status !== 3) {
    ytRequested = true;
    youtube.playVideo();
  }
}
function validSource(value) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password || url.href.length > 2048) {
    throw new Error("Geçerli bir HTTPS bağlantısı gir.");
  }
  if (["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"].includes(url.host)) {
    const id = youtubeId(url);
    if (!/^[\w-]{11}$/.test(id ?? "")) throw new Error("Geçerli bir YouTube video bağlantısı gir.");
    return { mode: "youtube", url: "https://www.youtube.com/watch?v=" + id };
  }
  if (["www.primevideo.com", "primevideo.com", "www.amazon.com", "www.amazon.com.tr"].includes(url.host)) {
    return { mode: "prime", url: url.href };
  }
  return { mode: "direct", url: url.href };
}
async function publish(change) {
  if (!online || !roomReady || pending) return;
  const previous = state?.revision ?? null;
  pending = true;
  paint();
  try {
    if (!await transport.write({ ...change, revision: crypto.randomUUID() }, previous)) {
      notice("Bu sırada oda güncellendi. İşlemi bir kez daha dene.");
    }
  } catch {
    notice("Oda güncellenemedi. Bağlantıyı kontrol edip tekrar dene.");
  } finally {
    pending = false;
    paint();
  }
}
function command(playing, target) {
  if (!state || !Number.isFinite(target)) return;
  publish({ mode: state.mode, url: state.url, playing, position: Math.max(0, Math.min(43200, maxTime(), target)) });
}
function renderMessages(messages) {
  const log = el("messages");
  const follow = !log.children.length || log.scrollHeight - log.clientHeight - log.scrollTop < 60;
  const rows = messages.map(message => {
    const row = document.createElement("div");
    row.className = "message";
    const author = document.createElement("strong");
    author.textContent = demo ? message.author : config.users[message.uid] || "Üye";
    row.append(author, document.createTextNode(message.text));
    addReactions(row, message);
    return row;
  });
  log.replaceChildren(...rows);
  if (follow) log.scrollTop = log.scrollHeight;
}
function showRoom(visible) {
  el("room").hidden = !visible;
  el("sample").hidden = !demo;
  if (!visible) roomTab("film");
  el("invite").disabled = !visible || demo;
  el("login").hidden = visible || demo;
  el("signout").hidden = demo;
  el("chat-name").textContent = identity;
  paint();
}
function startDemo() {
  const tabName = new URLSearchParams(location.search).get("demo") === "sena" ? "Sena" : "Hamza";
  const read = () => JSON.parse(localStorage.getItem(demoKey) || "{}");
  const gameListeners = {};
  const refresh = () => {
    const data = read();
    for (const [name, callback] of Object.entries(gameListeners)) callback(data[name] || null);
    if ((data.state?.revision ?? null) !== (state?.revision ?? null)) apply(data.state || null);
    renderMessages((data.messages || []).map((message, index) => ({ ...message, id: message.id || "old-" + index })));
  };
  const save = data => {
    localStorage.setItem(demoKey, JSON.stringify(data));
    refresh();
  };
  transport = {
    write(change, previous) {
      const data = read();
      if ((data.state?.revision ?? null) !== previous) return false;
      save({ ...data, state: { ...change, updatedAt: Date.now() } });
      return true;
    },
    send(text) {
      const data = read();
      save({ ...data, messages: [...(data.messages || []), { id: crypto.randomUUID(), author: tabName, text }].slice(-100) });
    },
    react(id, value) {
      const data = read();
      const messages = (data.messages || []).map((message, index) => {
        if ((message.id || "old-" + index) !== id) return message;
        const reactions = { ...message.reactions };
        if (value === null) delete reactions[tabName];
        else reactions[tabName] = value;
        return { ...message, id, reactions };
      });
      save({ ...data, messages });
    }
  };
  identity = viewerUid = tabName;
  const demoGame = name => ({
    uid: tabName, users: { Hamza: "Hamza", Sena: "Sena" }, enabled: () => true,
    subscribe(callback) {
      gameListeners[name] = callback;
      callback(read()[name] || null);
      return () => { delete gameListeners[name]; };
    },
    transact(update) {
      const data = read();
      const next = update(data[name] || null);
      if (next === undefined) return false;
      save({ ...data, [name]: next });
      return true;
    }
  });
  mountSudoku(demoGame("sudoku"));
  mountWordle(demoGame("wordle"));
  mountDrawing(demoGame("drawing"));
  mountChess({ ...demoGame("chess"), now: () => Date.now() });
  mountChoices(demoGame("choices"));
  mountBridge(demoGame("bridge"));
  mountDrawGuess(demoGame("drawguess"));
  mountHockey(...["match","frame","bottom","top"].map(part=>demoGame("hockey/"+part)));
  const puzzle = demoGame("puzzle");
  mountPuzzle({
    ...puzzle,
    create: next => puzzle.transact(() => next),
    move: update => puzzle.transact(current => {
      const board = update(current?.board);
      if (board !== undefined) return { ...current, board };
    })
  });
  roomReady = true;
  showRoom(true);
  refresh();
  window.addEventListener("storage", event => { if (event.key === demoKey) refresh(); });
  notice("İki sekmede denemek için bu sayfanın ikinci kopyasını ?demo=sena ile aç.");
}
async function startOnline() {
  const sdk = "https://www.gstatic.com/firebasejs/12.5.0/";
  const [app, authSdk, dbSdk] = await Promise.all(
    ["app", "auth", "database"].map(module => import(sdk + "firebase-" + module + ".js"))
  );
  const firebase = app.initializeApp(config.firebase);
  const auth = authSdk.getAuth(firebase);
  const db = dbSdk.getDatabase(firebase);
  const { ref, onValue, query, limitToLast, push, set, serverTimestamp, runTransaction } = dbSdk;
  const stateRef = ref(db, "room/playback");
  const chatRef = ref(db, "room/messages");
  onValue(ref(db, ".info/serverTimeOffset"), snap => { clockOffset = snap.val() || 0; });
  const loginDate = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit"
  });

  function dayKey(time) {
    const date = Object.fromEntries(loginDate.formatToParts(time).map(({type,value}) => [type,value]));
    return [date.year, date.month, date.day].join("-");
  }

  const recordedVisits = new Set();
  const pendingVisits = new Set();

  async function recordDailyVisit() {
    const uid = viewerUid;
    if (!online || !uid || auth.currentUser?.uid !== uid || document.visibilityState !== "visible") return;
    const key = uid + "/" + dayKey(Date.now() + clockOffset);
    if (recordedVisits.has(key) || pendingVisits.has(key)) return;
    pendingVisits.add(key);
    try {
      await runTransaction(ref(db, "dailySiteVisits/" + key), current =>
        current === null ? serverTimestamp() : undefined, { applyLocally: false });
      recordedVisits.add(key);
    } catch {
      console.warn("Günlük site ziyareti kaydedilemedi.");
    } finally {
      pendingVisits.delete(key);
    }
  }

  onValue(ref(db, ".info/connected"), snap => {
    online = snap.val() === true;
    paint();
    recordDailyVisit();
  });
  document.addEventListener("visibilitychange", recordDailyVisit);
  setInterval(recordDailyVisit, 60000);

  async function recordDailyLogin(user) {
    const authTime = Date.parse(user.metadata.lastSignInTime);
    const time = Number.isFinite(authTime) ? authTime : Date.now() + clockOffset;
    await push(ref(db, "dailyLoginHistory/" + user.uid + "/" + dayKey(time)), serverTimestamp());
  }

  async function recordLogin(uid) {
    const history = ref(db, "loginHistory/" + uid);
    await runTransaction(history, current => ({
      lastLoginAt: serverTimestamp(),
      ...(current ? { previousLoginAt: current.lastLoginAt } : {})
    }), { applyLocally: false });
  }

  el("login").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const button = form.querySelector("button");
    button.disabled = true;
    try {
      notice();
      const { user } = await authSdk.signInWithEmailAndPassword(auth, fields.get("email"), fields.get("password"));
      if (Object.hasOwn(config.users, user.uid)) {
        recordDailyLogin(user).catch(() => console.warn("Günlük giriş kaydı yazılamadı."));
        recordLogin(user.uid).catch(() => console.warn("Son iki giriş özeti yazılamadı."));
      }
    } catch {
      notice("Giriş yapılamadı. E-posta, şifre ve Firebase ayarlarını kontrol et.");
    } finally {
      form.elements.password.value = "";
      button.disabled = false;
    }
  });
  el("signout").onclick = () => authSdk.signOut(auth).catch(() => notice("Çıkış yapılamadı."));
  authSdk.onAuthStateChanged(auth, user => {
    closeRoom();
    roomReady = false;
    identity = user && Object.hasOwn(config.users, user.uid) ? config.users[user.uid] : "";
    viewerUid = identity ? user.uid : "";
    recordDailyVisit();
    if (!identity) {
      apply(null);
      renderMessages([]);
      showRoom(false);
      if (user) {
        authSdk.signOut(auth).catch(() => {});
        notice("Bu hesap oda listesinde yok.");
      }
      return;
    }
    notice();
    transport = {
      async write(change, previous) {
        const result = await runTransaction(stateRef, current => {
          // A cold transaction starts with null until Firebase reads the remote value.
          if (current && current.revision !== previous) return;
          return { ...change, updatedAt: serverTimestamp() };
        }, { applyLocally: false });
        return result.committed;
      },
      send(text) { return push(chatRef, { uid: user.uid, text, createdAt: serverTimestamp() }); },
      react(id, value) { return set(ref(db, "room/messages/" + id + "/reactions/" + user.uid), value); }
    };
    showRoom(true);
    const denied = () => {
      roomReady = false;
      paint();
      notice("Oda erişimi reddedildi. Firebase kurallarındaki iki kullanıcı UID’sini kontrol et.");
    };
    const offState = onValue(stateRef, snap => {
      roomReady = true;
      const next = snap.val();
      if ((next?.revision ?? null) !== (state?.revision ?? null)) apply(next);
      else paint();
    }, denied);
    const offChat = onValue(query(chatRef, limitToLast(100)), snap => {
      const messages = [];
      snap.forEach(child => { messages.push({ ...child.val(), id: child.key }); });
      renderMessages(messages);
    }, denied);
    const stopShare = openShare(dbSdk, db, user.uid);
    function gameApi(name) {
      const path = ref(db, "room/" + name);
      return {
        uid: user.uid, users: config.users, enabled: () => online && roomReady,
        subscribe: (callback, denied) => onValue(path, snap => callback(snap.val()), denied),
        publish: async value => { await set(path,value); return true; },
        transact: async update => (await runTransaction(path, update, { applyLocally: false })).committed
      };
    }
    const stopSudoku = mountSudoku(gameApi("sudoku"));
    const stopWordle = mountWordle(gameApi("wordle"));
    const stopDrawing = mountDrawing(gameApi("drawing"));
    const stopChess = mountChess({ ...gameApi("chess"), now: () => Date.now() + clockOffset });
    const puzzleRoom = ref(db,"room/puzzle");
    const puzzleBoard = ref(db,"room/puzzle/board");
    const stopPuzzle = mountPuzzle({
      ...gameApi("puzzle"),
      create: next => set(puzzleRoom,next),
      move: async update => (await runTransaction(puzzleBoard,update,{ applyLocally:false })).committed
    });
    const stopChoices = mountChoices(gameApi("choices"));
    const stopBridge = mountBridge(gameApi("bridge"));
    const stopDrawGuess = mountDrawGuess({ ...gameApi("drawguess"), now: () => Date.now()+clockOffset });
    const stopHockey = mountHockey(...["match","frame","bottom","top"].map(part=>gameApi("hockey/"+part)));
    closeRoom = () => { stopHockey(); stopDrawGuess(); stopBridge(); stopChoices(); stopPuzzle(); stopChess(); stopDrawing(); stopWordle(); stopSudoku(); stopShare(); offState(); offChat(); };
  });
}
video.muted = true;
video.addEventListener("loadedmetadata", () => { sync(true); paint(); });
video.addEventListener("canplay", () => sync());
video.addEventListener("error", () => {
  if (state?.mode === "direct") notice("Video açılamadı. İndirme sayfası yerine doğrudan bir MP4 veya WebM bağlantısı dene.");
});
el("play").onclick = () => {
  const at = position();
  const atEnd = at >= maxTime() - .08;
  const playerTime = state.mode === "youtube" && ytReady ? youtube.getCurrentTime() : at;
  command(!state.playing || atEnd, atEnd ? 0 : state.playing ? playerTime : at);
};
el("back").onclick = () => command(state.playing, position() - 10);
el("forward").onclick = () => command(state.playing, position() + 10);
el("timeline").addEventListener("input", event => {
  scrubbing = true;
  el("clock").value = format(Number(event.target.value));
});
el("timeline").addEventListener("change", event => {
  scrubbing = false;
  command(state.playing, Number(event.target.value));
});
el("timeline").addEventListener("blur", () => { scrubbing = false; paint(); });
el("sound").onclick = async () => {
  const retry = needsGesture;
  if (state?.mode === "youtube") {
    if (!ytReady) return;
    ytMuted = retry ? false : !ytMuted;
    if (ytMuted) youtube.mute();
    else youtube.unMute();
    needsGesture = false;
    if (state.playing && (retry || youtube.getPlayerState() === -1)) youtube.playVideo();
    updateSound();
    return;
  }
  video.muted = retry ? false : !video.muted;
  needsGesture = false;
  el("sound").textContent = video.muted ? "Sesi aç" : "Sesi kapat";
  if (state?.playing && video.paused) {
    try { await video.play(); }
    catch { sync(true); }
  }
};
const stage = el("player-stage");
function fullscreenLabel() {
  const active = document.fullscreenElement === stage || stage.classList.contains("expanded");
  el("fullscreen").textContent = active ? "Tam ekrandan çık" : "Tam ekran";
}
function setExpanded(expanded) {
  stage.classList.toggle("expanded", expanded);
  document.body.classList.toggle("stage-expanded", expanded);
  fullscreenLabel();
}
el("fullscreen").onclick = async () => {
  if (stage.classList.contains("expanded")) { setExpanded(false); return; }
  if (document.fullscreenElement === stage) { await document.exitFullscreen(); return; }
  if (stage.requestFullscreen && document.fullscreenEnabled) {
    try { await stage.requestFullscreen(); return; } catch {}
  }
  setExpanded(true);
};
document.addEventListener("fullscreenchange", fullscreenLabel);
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && stage.classList.contains("expanded")) setExpanded(false);
});
el("source").addEventListener("submit", event => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  try {
    const source = validSource(data.get("url"));
    publish({ ...source, position: 0, playing: false });
  } catch (error) { notice(error.message); }
});
el("sample").onclick = () => publish({ mode: "direct", url: sampleUrl, playing: false, position: 0 });
el("chat").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const field = form.elements.text;
  const original = field.value;
  const message = original.trim();
  if (!message || !online || !roomReady || syncing) return;
  syncing = true;
  try {
    await transport.send(message);
    if (field.value === original) field.value = "";
    el("messages").scrollTop = el("messages").scrollHeight;
  } catch { notice("Mesaj gönderilemedi. Tekrar dene."); }
  finally { syncing = false; }
});
el("invite").onclick = async () => {
  try { await navigator.clipboard.writeText(new URL("./", location.href).href); notice("Oda bağlantısı kopyalandı."); }
  catch { notice("Oda bağlantısını tarayıcının adres çubuğundan kopyala."); }
};
setInterval(() => { if (!document.hidden) { sync(); paint(); } }, 350);
document.addEventListener("visibilitychange", () => { if (!document.hidden) { sync(true); paint(); } });
try {
  if (demo) startDemo();
  else await startOnline();
} catch {
  el("connection").textContent = "Bağlantı kurulamadı";
  notice("Uygulama başlatılamadı. Siteyi HTTPS veya localhost üzerinden açıp yapılandırmayı kontrol et.");
}

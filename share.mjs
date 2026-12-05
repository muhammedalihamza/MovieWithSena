const get = id => document.getElementById(id);
const profiles = {
  smooth: { width: 1280, height: 720, bitrate: 2500000 },
  sharp: { width: 1920, height: 1080, bitrate: 5000000 }
};

async function tuneSender(sender, profile) {
  const parameters = sender.getParameters();
  if (!parameters.encodings?.length) return;
  parameters.encodings[0].maxBitrate = profile.bitrate;
  parameters.encodings[0].maxFramerate = 30;
  parameters.degradationPreference = "maintain-framerate";
  try { await sender.setParameters(parameters); } catch {
    // Capture constraints still apply when the browser declines sender hints.
  }
}

function completeIce(peer) {
  if (peer.iceGatheringState === "complete") return Promise.resolve();
  return new Promise(resolve => {
    const finish = () => {
      if (peer.iceGatheringState === "gathering") return;
      cleanup();
    };
    const cleanup = () => {
      clearTimeout(timer);
      peer.removeEventListener("icegatheringstatechange", finish);
      resolve();
    };
    const timer = setTimeout(cleanup, 15000);
    peer.addEventListener("icegatheringstatechange", finish);
  });
}

export function openShare(api, db, uid) {
  const { ref, onValue, onDisconnect, push, set, remove } = api;
  const root = ref(db, "room/liveShares");
  const panel = get("share");
  const start = get("share-start");
  const watch = get("share-watch");
  const stop = get("share-stop");
  const video = get("share-video");
  const status = get("share-status");
  let shown = true, current = null, shares = [];
  const captureSupported = Boolean(navigator.mediaDevices?.getDisplayMedia);
  const incoming = () => shares.find(share => share.host !== uid && !share.answer);
  const iceServers = [
    { urls: "stun:stun.l.google.com:19302" },
    ...(Array.isArray(window.MOVIE_CONFIG?.iceServers) ? window.MOVIE_CONFIG.iceServers : [])
  ];
  function paint() {
    panel.hidden = !shown;
    start.hidden = !captureSupported;
    get("share-quality-label").hidden = !captureSupported;
    get("share-quality").disabled = Boolean(current);
    start.disabled = Boolean(current);
    watch.hidden = Boolean(current) || !incoming();
    stop.hidden = !current;
  }
  function close(session, message) {
    if (current !== session) return;
    current = null;
    session.stream?.getTracks().forEach(track => track.stop());
    session.peer?.close();
    session.offAnswer?.();
    clearTimeout(session.timeout);
    if (session.hostRef) {
      const hostRef = session.hostRef;
      Promise.resolve(session.publish).catch(() => {}).then(() => remove(hostRef))
        .then(() => session.disconnect?.cancel()).catch(() => {});
    }
    video.srcObject = null;
    video.hidden = true;
    status.textContent = message;
    paint();
  }
  function peerFor(session) {
    const peer = new RTCPeerConnection({ iceServers });
    session.peer = peer;
    peer.onconnectionstatechange = () => {
      if (current !== session) return;
      if (peer.connectionState === "connected") {
        clearTimeout(session.timeout);
        status.textContent = session.stream && !session.stream.getAudioTracks().length
          ? "Canlı yayın bağlandı. Paylaşılan sekmede ses seçilmedi."
          : session.tapToPlay ? "Bağlandı. İzlemek için videodaki oynat düğmesine dokun."
          : "Canlı yayın bağlandı.";
      }
      if (peer.connectionState === "failed") {
        close(session, "Cihazlar doğrudan bağlanamadı. Bu ağda yayın için TURN gerekebilir.");
      }
    };
    return peer;
  }
  function waitForPeer(session) {
    if (session.peer.connectionState === "connected") return;
    session.timeout = setTimeout(() => {
      close(session, "Firebase bağlantı bilgilerini aldı, fakat görüntü bağlantısı zaman aşımına uğradı. Aynı Wi-Fi ağında deneyin. Farklı ağlar için TURN gerekebilir.");
    }, 40000);
  }
  start.onclick = async () => {
    if (current) return;
    const session = { broadcasting: true };
    current = session;
    status.textContent = "Video sekmesini seç ve sekme sesini paylaş.";
    paint();
    try {
      const profile = profiles[get("share-quality").value] || profiles.smooth;
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { ideal: profile.width, max: profile.width },
          height: { ideal: profile.height, max: profile.height },
          frameRate: { ideal: 30, max: 30 }
        },
        audio: true
      });
      if (current !== session) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      session.stream = stream;
      stream.getVideoTracks()[0].onended = () => close(session, "Sekme paylaşımı sona erdi.");
      const peer = peerFor(session);
      const capture = stream.getVideoTracks()[0];
      if ("contentHint" in capture) capture.contentHint = "motion";
      const sender = peer.addTrack(capture, stream);
      for (const audio of stream.getAudioTracks()) peer.addTrack(audio, stream);
      await peer.setLocalDescription(await peer.createOffer());
      await tuneSender(sender, profile);
      await completeIce(peer);
      if (current !== session) return;
      const hostRef = push(ref(db, "room/liveShares/" + uid));
      session.hostRef = hostRef;
      session.disconnect = onDisconnect(hostRef);
      await session.disconnect.remove();
      if (current !== session) { await session.disconnect.cancel(); return; }
      session.publish = set(hostRef, { offer: peer.localDescription.sdp });
      await session.publish;
      if (current !== session) return;
      status.textContent = stream.getAudioTracks().length
        ? "Sena’nın yayına katılması bekleniyor."
        : "Yayın hazır, ancak ses alınmadı. Gerekirse durdurup sekme sesiyle tekrar paylaş.";
      session.offAnswer = onValue(ref(db, "room/liveShares/" + uid + "/" + hostRef.key + "/answer"), async snap => {
        if (current !== session || !snap.exists() || peer.remoteDescription || session.accepting) return;
        session.accepting = true;
        try {
          await peer.setRemoteDescription({ type: "answer", sdp: snap.val() });
          waitForPeer(session);
        } catch { close(session, "İzleyiciye bağlanılamadı. Yayını yeniden başlat."); }
      });
    } catch (error) {
      close(session, error.name === "NotAllowedError"
        ? "Sekme paylaşımı iptal edildi."
        : String(error.code).toLowerCase() === "permission_denied"
          ? "Firebase yayın kaydını reddetti. Paketteki güncel kuralları doğru veritabanında yayımla."
          : "Yayın başlatılamadı. Tarayıcı izinlerini ve bağlantıyı kontrol et.");
    }
  };
  watch.onclick = async () => {
    const offer = incoming();
    if (current || !offer) return;
    const share = offer;
    const session = { path: share.path };
    let sendingAnswer = false;
    current = session;
    status.textContent = "Yayına bağlanıyor…";
    paint();
    try {
      const peer = peerFor(session);
      const stream = new MediaStream();
      peer.ontrack = ({ track }) => {
        if (current !== session) return;
        stream.addTrack(track);
        if (track.kind !== "video") return;
        video.srcObject = stream;
        video.hidden = false;
        video.play().catch(() => {
          if (current !== session) return;
          session.tapToPlay = true;
          status.textContent = "Yayını açmak için videodaki oynat simgesine dokun.";
        });
      };
      await peer.setRemoteDescription({ type: "offer", sdp: share.offer });
      await peer.setLocalDescription(await peer.createAnswer());
      await completeIce(peer);
      if (current !== session) return;
      sendingAnswer = true;
      status.textContent = "İzleyici yanıtı Firebase’e gönderiliyor…";
      await set(ref(db, share.path + "/answer"), peer.localDescription.sdp);
      if (current !== session) return;
      if (peer.connectionState !== "connected" && !session.tapToPlay) {
        status.textContent = "Yanıt Firebase’e ulaştı. Görüntü bağlantısı kuruluyor…";
      }
      waitForPeer(session);
    } catch (error) {
      const code = String(error.code || "").toLowerCase();
      console.warn("MovieWithSena: katılma", error.name, error.code);
      close(session, code === "permission_denied"
        ? "Firebase izleyici yanıtını reddetti. Farklı hesapla katıl ve Firebase’de liveShares > answer kuralını kontrol et."
        : sendingAnswer ? "İzleyici yanıtı Firebase’e gönderilemedi. Bağlantıyı kontrol et."
        : "Telefonun tarayıcısı yayın bağlantısını hazırlayamadı. Safari veya Chrome’da sayfayı doğrudan açıp tekrar dene.");
    }
  };
  stop.onclick = () => close(current, "Bağlantı kapatıldı.");
  const unsubscribe = onValue(root, snap => {
    shares = Object.entries(snap.val() || {}).flatMap(([host, sessions]) =>
      Object.entries(sessions).filter(([, share]) => typeof share?.offer === "string").map(([id, share]) => ({
        ...share, host, id, path: "room/liveShares/" + host + "/" + id
      }))
    ).sort((a, b) => b.id.localeCompare(a.id));
    if (current?.path && !shares.some(share => share.path === current.path)) {
      close(current, "Sekme paylaşımı sona erdi.");
    }
    paint();
  }, () => { status.textContent = "Yayın odasına erişilemedi. Firebase kurallarını kontrol et."; });
  status.textContent = captureSupported
    ? "Bilgisayarda video sekmesini sesle paylaşın."
    : "Bilgisayardan bir yayın açılınca burada katılabilirsiniz.";
  paint();
  return () => {
    shown = false;
    unsubscribe();
    if (current) close(current, "");
    paint();
  };
}

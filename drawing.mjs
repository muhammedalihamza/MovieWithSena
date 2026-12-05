const maxStrokes = 120;
const allowedTools = ["pen", "marker", "eraser", "line", "rectangle", "ellipse"];
const clamp = v => Math.max(0, Math.min(1, v));

export function mountDrawing(api) {
  const get = id => document.getElementById(id);
  const canvas = get("draw-canvas");
  const ctx = canvas.getContext("2d");
  const status = get("draw-status");
  const form = get("draw-tools");
  const clear = get("draw-clear"), undo = get("draw-undo"), save = get("draw-save");
  let data = null, ready = false, active = null, pointer = null, disposed = false;
  const pending = new Map();
  const strokes = () => Object.entries(data?.strokes || {}).sort(([a],[b]) => a.localeCompare(b));
  function draw(mark) {
    const [x,y] = mark.points[0];
    const [lastX,lastY] = mark.points.at(-1);
    const w = canvas.width, h = canvas.height;
    ctx.save();
    ctx.strokeStyle = ctx.fillStyle = mark.color;
    ctx.lineWidth = mark.width;
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.globalAlpha = mark.tool === "marker" ? .32 : 1;
    ctx.globalCompositeOperation = mark.tool === "eraser" ? "destination-out" : "source-over";
    ctx.beginPath();
    if (mark.tool === "rectangle") ctx.rect(x*w,y*h,(lastX-x)*w,(lastY-y)*h);
    else if (mark.tool === "ellipse") ctx.ellipse((x+lastX)*w/2,(y+lastY)*h/2,Math.abs(lastX-x)*w/2,Math.abs(lastY-y)*h/2,0,0,2*Math.PI);
    else if (mark.points.length === 1) { ctx.arc(x*w,y*h,mark.width/2,0,2*Math.PI); ctx.fill(); }
    else {
      ctx.moveTo(x*w,y*h);
      for (const [a,b] of mark.points.slice(1)) ctx.lineTo(a*w,b*h);
    }
    ctx.stroke();
    ctx.restore();
  }
  function repaint() {
    ctx.clearRect(0,0,canvas.width,canvas.height);
    for (const [id, raw] of strokes()) {
      let mark;
      try { mark = JSON.parse(raw); } catch { continue; }
      if (validMark(mark)) draw(mark);
      pending.delete(id);
    }
    for (const mark of pending.values()) draw(mark);
    if (active) draw(active);
    const mine = strokes().some(([,raw]) => { try { return JSON.parse(raw).uid === api.uid; } catch { return false; } });
    undo.disabled = !ready || !mine;
    clear.disabled = !ready;
    canvas.classList.toggle("with-grid", form.elements.grid.checked);
  }
  function validMark(mark) {
    return mark && allowedTools.includes(mark.tool) && /^#[0-9a-f]{6}$/i.test(mark.color) &&
      Number.isFinite(mark.width) && mark.width >= 1 && mark.width <= 64 &&
      Array.isArray(mark.points) && mark.points.length > 0 && mark.points.length <= 240 &&
      mark.points.every(point => Array.isArray(point) && point.length === 2 &&
        point.every(v => Number.isFinite(v) && v >= 0 && v <= 1));
  }
  function point(event) {
    const r = canvas.getBoundingClientRect();
    return [clamp((event.clientX-r.left)/r.width),clamp((event.clientY-r.top)/r.height)]
      .map(v => Math.round(v*10000)/10000);
  }
  const id = () => Date.now().toString(36).padStart(9,"0") + "-" + crypto.randomUUID();
  async function write(update) {
    if (!ready || !api.enabled()) { status.textContent = "Bağlantıyı kontrol edin."; return false; }
    try {
      const ok = (await api.transact(update)) !== false;
      if (!ok && !disposed) status.textContent = "Tahta değişti veya doldu. Geri alıp tekrar deneyin.";
      return ok;
    } catch { if (!disposed) status.textContent = "Çizim kaydedilemedi."; return false; }
  }
  canvas.onpointerdown = event => {
    if (!ready || !api.enabled() || active || event.button !== 0) return;
    if (strokes().length + pending.size >= maxStrokes) { status.textContent = "Tahta doldu. Bir çizgiyi geri alın veya tahtayı temizleyin."; return; }
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
    active = { uid: api.uid, generation: data?.generation || "initial", tool: form.elements.tool.value,
      color: form.elements.color.value, width: Number(form.elements.width.value), points: [point(event)] };
    repaint();
  };
  canvas.onpointermove = event => {
    if (!active || pointer !== event.pointerId) return;
    const next = point(event);
    if (["line","rectangle","ellipse"].includes(active.tool)) active.points[1] = next;
    else if (active.points.length < 240) active.points.push(next);
    else active.points[239] = next;
    repaint();
  };
  canvas.onpointerup = async event => {
    if (!active || pointer !== event.pointerId) return;
    const mark = active;
    active = null;
    pointer = null;
    const key = id();
    pending.set(key,mark);
    repaint();
    await write(current => {
      const generation = current?.generation || "initial";
      if (generation !== mark.generation || Object.keys(current?.strokes || {}).length >= maxStrokes) return;
      return { generation, strokes: { ...current?.strokes, [key]: JSON.stringify(mark) } };
    });
    pending.delete(key);
    if (!disposed) repaint();
  };
  canvas.onpointercancel = () => { active = null; pointer = null; repaint(); };
  undo.onclick = () => {
    const generation = data?.generation || "initial";
    write(current => {
      if (current?.generation !== generation) return;
      const entries = Object.entries(current.strokes || {}).sort(([a],[b]) => b.localeCompare(a));
      const mine = entries.find(([, raw]) => { try { return JSON.parse(raw).uid === api.uid; } catch { return false; } });
      if (!mine) return;
      const next = { ...current.strokes };
      delete next[mine[0]];
      return { generation, strokes: next };
    });
  };
  clear.onclick = () => {
    if (!window.confirm("Ortak tahta ikiniz için de temizlensin mi?")) return;
    const generation = crypto.randomUUID();
    write(() => ({ generation }));
  };
  save.onclick = () => {
    const out = document.createElement("canvas");
    out.width = canvas.width; out.height = canvas.height;
    const paint = out.getContext("2d");
    paint.fillStyle = "#ffffff";
    paint.fillRect(0, 0, out.width, out.height);
    paint.drawImage(canvas,0,0);
    const link = document.createElement("a");
    link.download = "moviewithsenam-cizim.png";
    link.href = out.toDataURL();
    link.click();
  };
  form.oninput = () => {
    get("draw-width").textContent = form.elements.width.value;
    repaint();
  };
  repaint();
  const off = api.subscribe(next => {
    if ((next?.generation || "initial") !== (data?.generation || "initial")) {
      active = null; pointer = null; pending.clear();
    }
    data = next;
    ready = true;
    status.textContent = "Ortak tahta · Tamamlanan çizgiler ikinizde de görünür.";
    repaint();
  }, () => { status.textContent = "Çizim tahtası açılamadı."; });
  return () => {
    disposed = true;
    off();
    active = null;
    pointer = null;
    pending.clear();
    data = null;
    repaint();
    canvas.onpointerdown = canvas.onpointermove = canvas.onpointerup = canvas.onpointercancel = null;
    undo.onclick = clear.onclick = save.onclick = form.oninput = null;
  };
}

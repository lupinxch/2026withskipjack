const MEMBERS = ["스킵잭", "남건욱", "김민수", "남유식", "강산터"]; // 스킵잭 = 멤버 전체
const AWARDS = [
  { key: "show", label: "올해의 공연" },
  { key: "visual", label: "올해의 비주얼" },
  { key: "song", label: "올해의 노래" },
  { key: "memory", label: "올해의 추억" },
];
const PAGES = [
  { file: "1-of", name: "SKIPJACK of 2026", draw: (g, m, cards) => drawSummary(g, m, cards) },
  { file: "2-with", name: "with SKIPJACK 2026", draw: (g, m) => drawList(g, m) },
  { file: "3-setlist", name: "SKIPJACK setlist", draw: (g, m) => drawSetlist(g, m) },
];
const STORE = "skipjack-wrapped-2026";
const $ = s => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

let data = { shows: [], names: {} };
let state = { seen: [], pick: { show: "", visual: "", member: "", song: "", memory: "", memoryShow: "" }, crop: {}, color: false };
try { const s = JSON.parse(localStorage.getItem(STORE)); if (s) state = { ...state, ...s, pick: { ...state.pick, ...s.pick } }; } catch {}
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch {} };
const images = {}, grays = {};

// 흑백 사본 (Safari에서도 동작하도록 픽셀을 직접 변환)
function grayscale(img) {
  const c = el("canvas", { width: img.width, height: img.height }), g = c.getContext("2d");
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = .299 * p[i] + .587 * p[i + 1] + .114 * p[i + 2];
  g.putImageData(d, 0, 0);
  return c;
}
function photo(key) {
  const img = images[key];
  if (!img || state.color) return img;
  if (grays[key]?.src !== img) grays[key] = { src: img, canvas: grayscale(img) };
  return grays[key].canvas;
}

// 사진은 IndexedDB에 보관 (실패해도 이번 방문에는 사용 가능)
function db(mode, fn) {
  return new Promise((ok, no) => {
    const open = indexedDB.open(STORE, 1);
    open.onupgradeneeded = () => open.result.createObjectStore("img");
    open.onerror = () => no(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction("img", mode), req = fn(tx.objectStore("img"));
      tx.oncomplete = () => { open.result.close(); ok(req.result); };
      tx.onerror = tx.onabort = () => { open.result.close(); no(tx.error); };
    };
  });
}
function loadImage(blob) {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(blob), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); ok(img); };
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error("image")); };
    img.src = url;
  });
}
// 큰 사진은 줄여서 보관
async function shrink(file) {
  const img = await loadImage(file), k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = el("canvas", { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return new Promise(ok => c.toBlob(ok, "image/jpeg", .9));
}

const todayStart = () => {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date()).split("-").map(Number);
  return new Date(p[0], p[1] - 1, p[2]).getTime();
};
// 예정 공연도 (티켓이 있으면) 본 공연으로 선택 가능
const seenShows = () => data.shows.filter(s => state.seen.includes(s.id));
const showLabel = s => s ? `${s.date} ${s.title}` : "";

function model() {
  const seen = seenShows(), d = new Date(todayStart());
  const song = mostFrequent(seen.flatMap(s => s.songs));
  return {
    today: `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`,
    total: data.shows.length, shows: data.shows, seen,
    song: { count: song.count, items: song.items.map(k => data.names[k]) },
    songs: rankSongs(seen.flatMap(s => s.songs), data.names),
    venue: mostFrequent(seen.map(s => s.venue)),
  };
}
function awardCards() {
  const p = state.pick, find = id => seenShows().find(s => s.id === id);
  const heard = new Set(seenShows().flatMap(s => s.songs));
  const show = find(p.show), visual = find(p.visual), mem = find(p.memoryShow);
  const content = {
    show: [show?.title, show && `${show.date} · ${show.venue}`],
    visual: [p.member, showLabel(visual)],
    song: [heard.has(p.song) ? data.names[p.song] : "", ""],
    memory: [p.memory.trim(), showLabel(mem)],
  };
  return AWARDS.map(a => ({ label: a.label, main: content[a.key][0], sub: content[a.key][1], img: photo(a.key),
    zoom: 1, x: .5, y: .5, ...state.crop[a.key] }));
}

// 좌표는 1080×1350 기준으로 두고 SCALE배로 그림
function context(canvas) {
  const g = canvas.getContext("2d");
  g.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  g.imageSmoothingQuality = "high";
  return g;
}
let queued = 0;
async function render() {
  const run = ++queued, m = model(), cards = awardCards();
  // 캔버스에 그리기 전에 사용할 글자의 웹폰트를 불러옴
  const chars = JSON.stringify([m, cards.map(c => [c.label, c.main, c.sub])]);
  const fonts = [...[500, 600, 700].map(w => font(20, w)), titleFont(46)];
  await Promise.race([
    Promise.allSettled(fonts.map(f => document.fonts.load(f, chars))),
    new Promise(ok => setTimeout(ok, 4000)),
  ]);
  if (run !== queued) return;
  PAGES.forEach(p => p.draw(context(p.canvas), m, cards));
  AWARDS.forEach((a, i) => drawCard(context(a.canvas), cards[i], 0, 0, CARD_W));
}

function renderShows() {
  const now = todayStart();
  $("#shows").replaceChildren(...data.shows.map(s => {
    const soon = s.time > now;
    const box = el("input", { type: "checkbox", checked: state.seen.includes(s.id) });
    box.onchange = () => {
      state.seen = box.checked ? [...new Set([...state.seen, s.id])] : state.seen.filter(id => id !== s.id);
      changed();
    };
    return el("li", {}, el("label", {}, box, el("b", { textContent: s.date }),
      el("span", {}, s.title + (soon ? " (예정)" : ""), el("small", { textContent: s.venue }))));
  }));
}

function options(select, placeholder, list, value) {
  select.replaceChildren(new Option(placeholder, ""), ...list.map(([v, t]) => new Option(t, v)));
  select.value = list.some(([v]) => v === value) ? value : "";
}
const selects = {};
function updateOptions() {
  const seen = seenShows(), shows = seen.map(s => [s.id, `${showLabel(s)} (${s.venue})`]);
  const empty = seen.length ? "" : " (본 공연을 먼저 고르세요)";
  const songs = [...new Set(seen.flatMap(s => s.songs))].map(k => [k, data.names[k]]).sort((a, b) => a[1].localeCompare(b[1], "ko"));
  options(selects.show, "공연 선택" + empty, shows, state.pick.show);
  options(selects.visual, "공연 선택" + empty, shows, state.pick.visual);
  options(selects.member, "멤버 선택", MEMBERS.map(m => [m, m]), state.pick.member);
  options(selects.song, "노래 선택" + empty, songs, state.pick.song);
  options(selects.memoryShow, "관련 공연 (선택 사항)", shows, state.pick.memoryShow);
  $("#count").textContent = `${seen.length} / ${data.shows.length}개 선택`;
}
function changed() { save(); updateOptions(); render(); }

function buildPicks() {
  const select = (key, label) => {
    const s = el("select", { ariaLabel: label });
    s.onchange = () => { state.pick[key] = s.value; save(); render(); };
    return (selects[key] = s);
  };
  $("#picks").replaceChildren(...AWARDS.map(a => {
    const f = el("fieldset", {}, el("legend", { textContent: a.label }));
    if (a.key === "show") f.append(select("show", a.label));
    if (a.key === "visual") f.append(select("visual", "비주얼 공연"), select("member", "비주얼 멤버"));
    if (a.key === "song") f.append(select("song", a.label));
    if (a.key === "memory") {
      const t = el("input", { type: "text", maxLength: 40, value: state.pick.memory, ariaLabel: a.label });
      t.oninput = () => { state.pick.memory = t.value; save(); render(); };
      f.append(t, select("memoryShow", "추억 관련 공연"));
    }
    const input = el("input", { type: "file", accept: "image/*" });
    const remove = el("button", { type: "button", className: "small remove", textContent: "사진 삭제" });
    const sliders = el("div", { className: "sliders" });
    const sync = () => {
      remove.hidden = sliders.hidden = !images[a.key];
      const c = { zoom: 1, x: .5, y: .5, ...state.crop[a.key] };
      sliders.replaceChildren(...[["zoom", "확대", 1, 3], ["x", "좌우", 0, 1], ["y", "상하", 0, 1]].map(([k, name, min, max]) => {
        const r = el("input", { type: "range", min, max, step: .01 });
        r.value = c[k];
        r.oninput = () => { c[k] = +r.value; state.crop[a.key] = { ...c }; save(); render(); };
        return el("label", {}, el("span", { textContent: name }), r);
      }));
    };
    input.onchange = async () => {
      const file = input.files[0];
      input.value = "";
      if (!file) return;
      let blob;
      try { blob = await shrink(file); images[a.key] = await loadImage(blob); }
      catch { return alert("이 사진은 열 수 없어요. JPG나 PNG로 다시 시도해 주세요."); }
      delete state.crop[a.key]; save(); sync(); render();
      db("readwrite", s => s.put(blob, a.key)).catch(() => {});
    };
    remove.onclick = () => {
      delete images[a.key]; delete state.crop[a.key]; save(); sync(); render();
      db("readwrite", s => s.delete(a.key)).catch(() => {});
    };
    a.canvas = el("canvas", { width: CARD_W * SCALE, height: CARD_H * SCALE, className: "mini", role: "img", ariaLabel: `${a.label} 미리보기` });
    f.append(el("label", { className: "file" }, "사진 넣기", input), remove, a.canvas, sliders);
    a.sync = sync; sync();
    return f;
  }));
  AWARDS.forEach(async a => {
    try {
      const blob = await db("readonly", s => s.get(a.key));
      if (blob && !images[a.key]) { images[a.key] = await loadImage(blob); a.sync(); render(); }
    } catch {}
  });
}

async function saveImage(page, button) {
  button.disabled = true;
  try {
    await render();
    const blob = await new Promise(ok => page.canvas.toBlob(ok, "image/png"));
    const name = `skipjack2026-${page.file}.png`;
    const touch = matchMedia("(pointer: coarse)").matches;
    if (touch) {
      // 모바일: 공유 시트의 '이미지 저장', 안 되면 길게 눌러 저장
      const file = new File([blob], name, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file] }); return; }
        catch (e) { if (e.name === "AbortError") return; }
      }
      const reader = new FileReader();
      reader.onload = () => { $("#modalImg").src = reader.result; $("#modal").hidden = false; };
      reader.readAsDataURL(blob);
    } else {
      const url = URL.createObjectURL(blob);
      el("a", { href: url, download: name }).click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }
  } finally { button.disabled = false; }
}

function buildPages() {
  $("#pages").replaceChildren(...PAGES.map((p, i) => {
    p.canvas = el("canvas", { width: W * SCALE, height: H * SCALE, role: "img", ariaLabel: `${p.name} 미리보기` });
    const b = el("button", { type: "button", className: "save", textContent: `${i + 1}. ${p.name} 저장` });
    b.onclick = () => saveImage(p, b);
    return el("figure", {}, p.canvas, b);
  }));
}

let built = false, loadedText = "";
async function load() {
  try {
    const res = await fetch(SHEET_CSV, { cache: "no-store" });
    if (!res.ok) throw new Error(res.status);
    const text = await res.text();
    if (text !== loadedText) {
      const parsed = parseShows(text);
      if (!parsed.shows.length) throw new Error("empty");
      data = parsed; loadedText = text;
      if (!built) {
        built = true; buildPicks(); buildPages();
        $("#mono").checked = !state.color;
        $("#mono").onchange = e => { state.color = !e.target.checked; save(); render(); };
      }
      showView();
      renderShows(); updateOptions(); render();
    }
    $("#status").hidden = $("#retry").hidden = true;
  } catch (e) {
    console.error(e);
    if (built) return; // 이미 불러온 데이터는 계속 사용
    $("#status").textContent = "시트를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.";
    $("#status").hidden = $("#retry").hidden = false;
  }
}
// 입력 화면 ↔ 저장 화면 (#save). 휴대폰 뒤로 가기로도 돌아올 수 있음
let inputScroll = 0, pushed = false;
function showView() {
  const saving = location.hash === "#save";
  $("#app").hidden = saving;
  $("#saveView").hidden = !saving;
}
history.scrollRestoration = "manual";
window.addEventListener("hashchange", () => {
  if (!built) return;
  showView();
  if (location.hash === "#save") { render(); window.scrollTo(0, 0); $("#saveTitle").focus({ preventScroll: true }); }
  else window.scrollTo(0, inputScroll);
});
$("#go").onclick = () => { inputScroll = window.scrollY; pushed = true; location.hash = "save"; };
$("#back").onclick = () => {
  if (pushed) { pushed = false; history.back(); }
  else { history.replaceState(null, "", location.pathname + location.search); showView(); window.scrollTo(0, inputScroll); }
};
$("#retry").onclick = load;
$("#close").onclick = () => ($("#modal").hidden = true);
$("#all").onclick = () => { state.seen = data.shows.map(s => s.id); renderShows(); changed(); };
$("#none").onclick = () => { state.seen = []; renderShows(); changed(); };
// 다시 돌아오면 시트를 새로 읽음
document.addEventListener("visibilitychange", () => { if (!document.hidden) load(); });
load();

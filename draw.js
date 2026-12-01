const W = 1080, H = 1350;
const SCALE = 2; // 저장 해상도 2160×2700 (4:5)
const C = { bg: "#f4f4f2", card: "#ffffff", ink: "#161616", gray: "#565656", line: "#dcdcd9", empty: "#d6d6d6", yellow: "#ffd60a" };
const M = 90; // 좌우 여백
// 제목은 마루부리, 본문은 Pretendard (작은 글씨도 또렷하도록 최소 굵기 500)
const titleFont = size => `700 ${size}px "MaruBuri", serif`;
const font = (size, weight = 500) => `${weight} ${size}px "Pretendard", sans-serif`;

function text(g, str, x, y, f, color = C.ink, align = "left") {
  g.font = f; g.fillStyle = color; g.textAlign = align; g.textBaseline = "middle";
  g.fillText(str, x, y);
}

// 폭에 맞게 줄바꿈. 넘치면 마지막 줄에 …
function wrap(g, str, f, width, maxLines) {
  g.font = f;
  const lines = [];
  let line = "";
  for (const token of str.match(/\S+\s*|\s+/g) || []) {
    if (g.measureText((line + token).trimEnd()).width <= width) { line += token; continue; }
    if (line) lines.push(line.trimEnd());
    line = "";
    for (const ch of token) {
      if (g.measureText(line + ch).width > width && line) { lines.push(line); line = ""; }
      line += ch;
    }
  }
  if (line.trim()) lines.push(line.trimEnd());
  if (lines.length > maxLines) {
    lines.length = maxLines;
    let last = lines[maxLines - 1];
    while (last && g.measureText(last + "…").width > width) last = last.slice(0, -1);
    lines[maxLines - 1] = last + "…";
  }
  return lines;
}

function box(g, x, y, w, h, r, color) {
  g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill();
}

// 한 줄에 들어가도록 글자를 min까지 줄임
function fit(g, str, size, min, weight, width) {
  g.font = font(size, weight);
  while (size > min && g.measureText(str).width > width) g.font = font(--size, weight);
  return size;
}

// 세 페이지 공통: 단일 배경 + 여백을 줄인 제목
function page(g, title) {
  g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
  text(g, title, W / 2, 76, titleFont(46), C.ink, "center");
}

// 노란 선이 있는 일정 카드
function card(g, x, y, w, h) {
  box(g, x, y, w, h, 10, C.card);
  box(g, x + 14, y + 14, 5, h - 28, 2.5, C.yellow);
}

// 1. 올해의 SKIPJACK: 통계 2×2 + 올해의 선택 2×2
function drawSummary(g, s, cards) {
  page(g, "SKIPJACK of 2026");
  const gap = 20, w = (W - M * 2 - gap) / 2;
  // 동률은 2개까지 표시
  const names = t => {
    const more = t.items.length - 2;
    return (t.items.slice(0, 2).join(" · ") + (more > 0 ? ` 외 ${more}` : "")) || "-";
  };
  [["총 공연 수", `${s.total}회`], ["본 공연 수", `${s.seen.length}회`],
   ["가장 자주 들은 곡", names(s.song), s.song.count], ["가장 자주 간 공연장", names(s.venue), s.venue.count]]
    .forEach(([label, value, count], i) => {
      const x = M + (i % 2) * (w + gap), y = 144 + Math.floor(i / 2) * 156, h = 140;
      card(g, x, y, w, h);
      const tx = x + 40, width = w - 62;
      text(g, label, tx, y + 40, font(19, 600), C.gray);
      if (count) text(g, `${count}회`, x + w - 22, y + 40, font(17), C.gray, "right");
      const size = fit(g, value, 34, 22, 700, width);
      const lines = wrap(g, value, font(size, 700), width, 2), lh = size * 1.3;
      lines.forEach((t, j) => text(g, t, tx, y + 95 - (lines.length - 1) * lh / 2 + j * lh, font(size, 700)));
    });

  cards.forEach((c, i) => drawCard(g, c, M + (i % 2) * (w + gap), 480 + Math.floor(i / 2) * 420, w));
}

// 올해의 선택 카드 1개 (저장 이미지와 입력 화면 미리보기가 함께 사용)
const CARD_W = 440, CARD_H = 400;
function drawCard(g, c, x, y, w) {
  const h = CARD_H;
  const px = x + 12, py = y + 12, pw = w - 24, ph = 274, cx = x + w / 2;
  box(g, x, y, w, h, 10, C.card);
  if (c.img) {
    // 칸을 채우고 확대/위치 반영
    const sc = Math.max(pw / c.img.width, ph / c.img.height) * c.zoom, sw = pw / sc, sh = ph / sc;
    g.save(); g.beginPath(); g.roundRect(px, py, pw, ph, 6); g.clip();
    g.drawImage(c.img, (c.img.width - sw) * c.x, (c.img.height - sh) * c.y, sw, sh, px, py, pw, ph);
    g.restore();
  } else box(g, px, py, pw, ph, 6, C.empty);
  g.font = font(16, 600);
  const lw = g.measureText(c.label).width + 20;
  box(g, cx - lw / 2, y + 299, lw, 26, 4, C.yellow);
  text(g, c.label, cx, y + 313, font(16, 600), C.ink, "center");
  const main = c.main || "", size = fit(g, main, 25, 20, 700, pw);
  const mid = c.sub || !main ? y + 348 : y + 360;
  text(g, wrap(g, main, font(size, 700), pw, 1)[0] || "", cx, mid, font(size, 700), C.ink, "center");
  if (c.sub) text(g, wrap(g, c.sub, font(15), pw, 1)[0], cx, y + 378, font(15), C.gray, "center");
}

// 2. 본 공연 리스트
function drawList(g, s) {
  page(g, "with SKIPJACK 2026");
  // 본 공연이 있는 달에 동그라미
  const months = new Set(s.seen.map(x => x.month));
  for (let m = 1; m <= 12; m++) {
    const x = M + 22 + (m - 1) * ((W - M * 2 - 44) / 11);
    if (months.has(m)) { g.fillStyle = C.yellow; g.beginPath(); g.arc(x, 156, 22, 0, Math.PI * 2); g.fill(); }
    text(g, String(m), x, 157, font(21, 600), months.has(m) ? C.ink : C.gray, "center");
  }

  // 예정 포함 모든 공연을 표시하고, 본 공연만 선명하게
  const seen = new Set(s.seen.map(x => x.id));
  const n = s.shows.length;
  const cols = n > 9 ? 2 : 1, rows = Math.ceil(n / cols), gutter = 24;
  const colW = (W - M * 2 - gutter * (cols - 1)) / cols;
  const step = Math.min(100, 1090 / rows), h = step - Math.min(12, step * .15);
  const k = Math.min(1, step / 78);
  s.shows.forEach((show, i) => {
    const on = seen.has(show.id);
    g.globalAlpha = on ? 1 : .38;
    const x = M + Math.floor(i / rows) * (colW + gutter), y = 204 + (i % rows) * step;
    box(g, x, y, colW, h, 8, C.card);
    box(g, x + 12, y + 12 * k, 4, h - 24 * k, 2, on ? C.yellow : C.empty);
    const tx = x + 30, tw = colW - 44;
    const size = fit(g, show.title, 19 * k, 15 * k, 700, tw);
    const info = show.venue === show.title ? show.date : `${show.date}  ·  ${show.venue}`;
    text(g, wrap(g, show.title, font(size, 700), tw, 1)[0], tx, y + h / 2 - 12 * k, font(size, 700), C.ink);
    text(g, wrap(g, info, font(15 * k), tw, 1)[0], tx, y + h / 2 + 15 * k, font(15 * k), C.gray);
    g.globalAlpha = 1;
  });
}


// 3. 본 공연의 모든 곡을 많이 들은 순으로
function drawSetlist(g, s) {
  page(g, "SKIPJACK setlist");
  text(g, "올해 스킵잭 공연에서 가장 많이 들은 곡", W / 2, 128, font(22), C.gray, "center");
  const n = s.songs.length;
  if (!n) return text(g, "본 공연을 선택해 주세요", W / 2, 770, font(26), C.gray, "center");
  const cols = n > 12 ? 2 : 1, rows = Math.ceil(n / cols), gutter = 24;
  const colW = (W - M * 2 - gutter * (cols - 1)) / cols;
  const step = Math.min(78, 1114 / rows), h = step - Math.min(10, step * .16);
  const k = Math.min(1, step / 52);
  s.songs.forEach((song, i) => {
    const x = M + Math.floor(i / rows) * (colW + gutter), y = 176 + (i % rows) * step, mid = y + h / 2;
    box(g, x, y, colW, h, 8, C.card);
    // 같은 횟수는 같은 순위
    text(g, String(song.rank), x + 28, mid, font(17 * k, 700), C.gray, "center");
    const tx = x + 62, tw = colW - 140;
    const size = fit(g, song.name, 21 * k, 16 * k, 600, tw);
    text(g, wrap(g, song.name, font(size, 600), tw, 1)[0], tx, mid, font(size, 600));
    text(g, `${song.count}회`, x + colW - 18, mid, font(17 * k), C.gray, "right");
  });
}

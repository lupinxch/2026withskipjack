// 구글 시트 (웹에 게시한 CSV 주소). 시트를 바꾸려면 이 줄만 수정하세요.
const SHEET_CSV = "https://docs.google.com/spreadsheets/d/e/2PACX-1vSgipZN1XIkxzCLp60VjaCqvaAGLyEasSQPT0Y2ej9j7ooanTdM_ytAgQgWoOFuJJf_dRYkOJMn9jRq/pub?gid=63709011&single=true&output=csv";
const YEAR = 2026;

// 시트의 오타를 같은 곡으로 합치기 (키: 소문자 + 공백/기호 제거)
const SONG_ALIAS = { daedalive: "deadalive", dadydreamgirl: "daydreamgirl" };

function parseCSV(text) {
  const rows = [[]];
  let cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ",") { rows[rows.length - 1].push(cell); cell = ""; }
    else if (c === "\n") { rows[rows.length - 1].push(cell); cell = ""; rows.push([]); }
    else if (c !== "\r") cell += c;
  }
  rows[rows.length - 1].push(cell);
  return rows;
}

function songKey(name) {
  const k = name.toLowerCase().replace(/\(\s*cover\s*\)/g, "").replace(/[\s!?:/.,'’\-]/g, "");
  return SONG_ALIAS[k] || k || name;
}

// 시트 구조: 열 = 공연 1개 / 1행 날짜, 2행 공연명, 3행 공연장, 4행 구분, 5행부터 셋리스트
function parseShows(text) {
  const rows = parseCSV(text.replace(/^﻿/, ""));
  const get = (r, c) => ((rows[r] && rows[r][c]) || "").trim();
  const shows = [], spellings = {}, seen = {};
  (rows[0] || []).forEach((_, c) => {
    const m = get(0, c).match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
    if (!m) return;
    const month = +m[1], day = +m[2];
    const venue = get(2, c), type = get(3, c);
    const title = get(1, c) || type || venue || "공연";
    const songs = [];
    for (let r = 4; r < rows.length; r++) {
      const name = get(r, c);
      if (!name) continue;
      const key = songKey(name);
      songs.push(key);
      spellings[key] = spellings[key] || {};
      spellings[key][name] = (spellings[key][name] || 0) + 1;
    }
    // id는 날짜+공연장: 공연이 추가돼도 기존 선택이 유지됨
    let id = `${month}-${day}|${venue}`;
    seen[id] = (seen[id] || 0) + 1;
    if (seen[id] > 1) id += `#${seen[id]}`;
    shows.push({ id, month, day, date: `${month}.${String(day).padStart(2, "0")}`, title, venue, songs,
      time: new Date(YEAR, month - 1, day).getTime() });
  });
  shows.sort((a, b) => a.time - b.time);
  const names = {};
  for (const [key, v] of Object.entries(spellings)) {
    // 가장 많이 쓴 표기, 같으면 대문자가 있는 표기
    names[key] = Object.keys(v).sort((a, b) => v[b] - v[a] || (/[A-Z]/.test(b) - /[A-Z]/.test(a)))[0];
  }
  return { shows, names };
}

// 가장 많이 나온 값들 (동률 모두)
function mostFrequent(list) {
  const n = {};
  list.forEach(x => { if (x) n[x] = (n[x] || 0) + 1; });
  const max = Math.max(0, ...Object.values(n));
  return { count: max, items: Object.keys(n).filter(k => n[k] === max) };
}

// 곡별 횟수: 많은 순, 같으면 이름순. 같은 횟수는 같은 순위
function rankSongs(keys, names) {
  const n = {};
  keys.forEach(k => (n[k] = (n[k] || 0) + 1));
  const list = Object.keys(n).map(k => ({ name: names[k], count: n[k] }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "ko"));
  list.forEach((s, i) => (s.rank = i && s.count === list[i - 1].count ? list[i - 1].rank : i + 1));
  return list;
}

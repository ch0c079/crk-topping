/* =========================================================
 * 토핑작 도우미 - 계산 엔진
 *  - 모든 수치를 ×100 정수로 바꿔 계산 → 부동소수점 오차 없음
 *  - 화면 표시값 = 반올림(소수 1자리). "정확히 일치" = 표시값이 목표값과 같음
 *  - Web Worker로도, 일반 스크립트로도 동작
 * ========================================================= */
'use strict';
var IS_WORKER = (typeof window === 'undefined' && typeof importScripts === 'function');
if (IS_WORKER) {
  importScripts('data.js' + (self.location && self.location.search ? self.location.search : ''));
}

var SCALE = 100;
var NS = 11; // 장착효과 개수

function toInt(v) { return Math.round(Number(v) * SCALE); }
/* 정수(×100) → 표시용 문자열(소수 1자리, 반올림) */
function fmt1(iv) { return (Math.round(iv / 10) / 10).toFixed(1); }
/* 정수(×100) → 표시 단위 정수(×10) */
function toTenths(iv) { return Math.round(iv / 10); }

function zeroVec() { return new Int32Array(NS); }

function toppingVec(p) {
  var v = zeroVec(); var T = TOP_BY_KEY[p.type];
  if (T) v[STAT_INDEX[T.stat]] += toInt(T.main);
  (p.subs || []).forEach(function (s) {
    var i = STAT_INDEX[s[0]];
    if (i !== undefined && s[1] !== '' && s[1] != null) v[i] += toInt(s[1]);
  });
  return v;
}
function toppingMainVec(p) {
  var v = zeroVec(); var T = TOP_BY_KEY[p.type];
  if (T) v[STAT_INDEX[T.stat]] += toInt(T.main);
  return v;
}
function tartVec(t) {
  var v = zeroVec(); var T = TOP_BY_KEY[t.type];
  if (T && t.main !== '' && t.main != null) v[STAT_INDEX[T.stat]] += toInt(t.main);
  return v;
}
function biscuitBaseVec() {
  var v = zeroVec();
  Object.keys(BISCUIT_BASE).forEach(function (k) { v[STAT_INDEX[k]] += toInt(BISCUIT_BASE[k]); });
  return v;
}
function biscuitSubVec(b) {
  var v = zeroVec();
  (b.subs || []).forEach(function (s) {
    var i = STAT_INDEX[s[0]];
    if (i !== undefined && s[1] !== '' && s[1] != null) v[i] += toInt(s[1]);
  });
  return v;
}
function biscuitVec(b) { var v = biscuitBaseVec(); addTo(v, biscuitSubVec(b)); return v; }
function addTo(a, b) { for (var i = 0; i < a.length; i++) a[i] += b[i]; return a; }

/* 세트 단계: 개수 → 적용 단계(2/3/5/6), 없으면 0 */
function setStep(n) {
  var step = 0;
  for (var i = 0; i < SET_STEPS.length; i++) if (n >= SET_STEPS[i]) step = SET_STEPS[i];
  return step;
}
/* counts: TOPPINGS 순서의 개수 배열(토핑+타르트) */
function setBonusVec(counts) {
  var v = zeroVec();
  for (var ti = 0; ti < TOPPINGS.length; ti++) {
    var st = setStep(counts[ti]);
    if (st) v[STAT_INDEX[TOPPINGS[ti].stat]] += toInt(TOPPINGS[ti].set[st]);
  }
  return v;
}

/* 한 세트(토핑 5 + 타르트 1 + 비스킷 1)의 전체 장착 효과와 계산 내역 */
function calcBuild(tops, tart, bis) {
  var parts = {
    topMain: zeroVec(), topSub: zeroVec(), tart: zeroVec(),
    bisBase: zeroVec(), bisSub: zeroVec(), set: zeroVec()
  };
  var counts = new Array(TOPPINGS.length).fill(0);
  tops.forEach(function (p) {
    if (!p) return;
    var m = toppingMainVec(p); addTo(parts.topMain, m);
    var all = toppingVec(p); for (var i = 0; i < NS; i++) parts.topSub[i] += all[i] - m[i];
    counts[TOP_INDEX[p.type]]++;
  });
  if (tart) { addTo(parts.tart, tartVec(tart)); counts[TOP_INDEX[tart.type]]++; }
  if (bis) { addTo(parts.bisBase, biscuitBaseVec()); addTo(parts.bisSub, biscuitSubVec(bis)); }
  parts.set = setBonusVec(counts);
  var total = zeroVec();
  Object.keys(parts).forEach(function (k) { addTo(total, parts[k]); });
  var setInfo = [];
  counts.forEach(function (n, ti) {
    var st = setStep(n);
    if (n > 0) setInfo.push({ type: TOPPINGS[ti].key, count: n, step: st, bonus: st ? TOPPINGS[ti].set[st] : 0 });
  });
  return { total: total, parts: parts, setInfo: setInfo };
}

/* =========================================================
 * 추천 탐색
 * inp = { toppings, tarts, biscuits, cookie, onlyNormal, form, bisElement, tartOpt,
 *         targets: {statKey: number}, maxResults, timeLimit }
 * ========================================================= */
function solve(inp, onProgress) {
  var T0 = Date.now();
  var timeLimit = inp.timeLimit || 10000;
  var deadline = T0 + timeLimit;
  var cap = inp.maxResults || 30;

  var D = STAT_KEYS.filter(function (k) {
    var v = inp.targets[k]; return v !== undefined && v !== null && v !== '' && !isNaN(Number(v));
  });
  if (!D.length) return { error: '목표 장착 효과를 하나 이상 입력하세요.' };
  var ND = D.length;
  var DI = D.map(function (k) { return STAT_INDEX[k]; });
  var tgt = D.map(function (k) { return Math.round(Number(inp.targets[k]) * 10); }); // ×10 (보정 단계에서 바뀔 수 있음)
  var origTgt = tgt.slice();

  function proj(full) { var p = new Int32Array(ND); for (var j = 0; j < ND; j++) p[j] = full[DI[j]]; return p; }
  function keyOf(p) { return Array.prototype.join.call(p, ','); }

  /* ---- 후보 필터 ---- */
  var allowed = {};
  allowedSeriesFor(inp.cookie, inp.onlyNormal).forEach(function (s) { allowed[s] = true; });
  var NT = TOPPINGS.length;

  var topU = [], topCnt = new Int32Array(NT), topBot = [], topTop = [];
  for (var ti = 0; ti < NT; ti++) {
    var key = TOPPINGS[ti].key;
    var map = {}; var list = [];
    var perDim = []; for (var d0 = 0; d0 < ND; d0++) perDim.push([]);
    inp.toppings.forEach(function (p) {
      if (p.type !== key || !allowed[p.series || NORMAL_SERIES]) return;
      var pr = proj(toppingVec(p)); var k = keyOf(pr);
      if (!map[k]) { map[k] = { p: pr, ids: [] }; list.push(map[k]); }
      map[k].ids.push(p.id);
      for (var d = 0; d < ND; d++) perDim[d].push(pr[d]);
    });
    list.sort(function (a, b) {
      for (var d = 0; d < ND; d++) if (a.p[d] !== b.p[d]) return a.p[d] - b.p[d];
      return 0;
    });
    topU.push(list);
    var cnt = 0; list.forEach(function (u) { cnt += u.ids.length; }); topCnt[ti] = cnt;
    // k개 선택 시 차원별 최솟값/최댓값 합 (k = 0..5)
    var bot = [], top = [];
    for (var d1 = 0; d1 < ND; d1++) {
      var arr = perDim[d1].sort(function (a, b) { return a - b; });
      var b6 = [0], t6 = [0];
      for (var k2 = 1; k2 <= 5; k2++) {
        b6.push(k2 <= arr.length ? b6[k2 - 1] + arr[k2 - 1] : b6[k2 - 1]);
        t6.push(k2 <= arr.length ? t6[k2 - 1] + arr[arr.length - k2] : t6[k2 - 1]);
      }
      bot.push(b6); top.push(t6);
    }
    topBot.push(bot); topTop.push(top);
  }

  var bisMap = {}, bisU = [];
  inp.biscuits.forEach(function (b) {
    if (inp.form && b.form !== inp.form) return;
    if (inp.bisElement && b.element !== inp.bisElement) return;
    var pr = proj(biscuitVec(b)); var k = keyOf(pr);
    if (!bisMap[k]) { bisMap[k] = { p: pr, ids: [] }; bisU.push(bisMap[k]); }
    bisMap[k].ids.push(b.id);
  });
  var tarU = []; for (var t1 = 0; t1 < NT; t1++) tarU.push([]);
  var tarMaps = []; for (var t2 = 0; t2 < NT; t2++) tarMaps.push({});
  inp.tarts.forEach(function (t) {
    if (inp.tartOpt && t.opt !== inp.tartOpt) return;
    var ti2 = TOP_INDEX[t.type]; if (ti2 === undefined) return;
    var pr = proj(tartVec(t)); var k = keyOf(pr);
    if (!tarMaps[ti2][k]) { tarMaps[ti2][k] = { p: pr, ids: [] }; tarU[ti2].push(tarMaps[ti2][k]); }
    tarMaps[ti2][k].ids.push(t.id);
  });

  var totalTop = 0; for (var c0 = 0; c0 < NT; c0++) totalTop += topCnt[c0];
  var totalTart = 0; tarU.forEach(function (l) { l.forEach(function (u) { totalTart += u.ids.length; }); });
  if (!bisU.length) return { error: '조건에 맞는 비스킷이 없습니다. (비스킷 형태/속성을 확인하세요)' };
  if (!totalTart) return { error: '조건에 맞는 타르트가 없습니다.' };
  if (totalTop < 5) return { error: '이 쿠키가 착용 가능한 토핑이 5개 미만입니다. (현재 ' + totalTop + '개)' };

  function minmax(list) {
    var mn = new Int32Array(ND).fill(2147483647), mx = new Int32Array(ND).fill(-2147483647);
    list.forEach(function (u) { for (var d = 0; d < ND; d++) { if (u.p[d] < mn[d]) mn[d] = u.p[d]; if (u.p[d] > mx[d]) mx[d] = u.p[d]; } });
    return { mn: mn, mx: mx };
  }
  var bB = minmax(bisU);
  var tB = tarU.map(function (l) { return l.length ? minmax(l) : null; });

  /* ---- 토핑 종류 구성(5개) × 타르트 종류 ---- */
  var comps = [];
  var n = new Int32Array(NT);
  function pushComps() {
    for (var tt = 0; tt < NT; tt++) {
      if (!tarU[tt].length) continue;
      var counts = Array.prototype.slice.call(n); counts[tt]++;
      var F = proj(setBonusVec(counts));
      var mn = new Int32Array(ND), mx = new Int32Array(ND);
      for (var d = 0; d < ND; d++) {
        var a = F[d] + bB.mn[d] + tB[tt].mn[d], b = F[d] + bB.mx[d] + tB[tt].mx[d];
        for (var ti3 = 0; ti3 < NT; ti3++) if (n[ti3]) { a += topBot[ti3][d][n[ti3]]; b += topTop[ti3][d][n[ti3]]; }
        mn[d] = a; mx[d] = b;
      }
      comps.push({ n: Int32Array.from(n), tt: tt, F: F, mn: mn, mx: mx });
    }
  }
  (function gen(ti4, left) {
    if (ti4 === NT - 1) {
      if (left <= topCnt[ti4]) { n[ti4] = left; pushComps(); }
      n[ti4] = 0; return;
    }
    var m = Math.min(left, topCnt[ti4]);
    for (var c = 0; c <= m; c++) { n[ti4] = c; gen(ti4 + 1, left - c); }
    n[ti4] = 0;
  })(0, 5);

  // 진단용: 각 목표 스탯의 대략적 가능 범위
  var ranges = D.map(function (k, d) {
    var a = Infinity, b = -Infinity;
    comps.forEach(function (c) { if (c.mn[d] < a) a = c.mn[d]; if (c.mx[d] > b) b = c.mx[d]; });
    return { key: k, min: a, max: b };
  });

  /* ---- 탐색 ----
   * 1) 구성마다 '아이템 사전 필터'(다른 슬롯의 최소/최대 합으로 불가능한 아이템 제거)를 반복 적용
   * 2) 깊이 우선 탐색 + 남은 슬롯 최소/최대 합으로 가지치기, 마지막 토핑은 이분 탐색
   * 3) 한 구성에 오래 갇히지 않도록 노드 예산을 늘려 가며 구성들을 번갈아 탐색 */
  var results = [], resultKeys = {};
  var aborted = false, timedOut = false, capped = false, earlyStop = false;
  var iter = 0, lastProg = Date.now();
  var lo = new Int32Array(ND), hi = new Int32Array(ND);
  var phaseIdx = 0, compsDone = 0, compsTotal = 0, roundIdx = 0;
  var nodeBudget = Infinity, nodes = 0, budgetHit = false;

  function tick() {
    if (++nodes > nodeBudget) { budgetHit = true; return; }
    if ((++iter & 2047) === 0) {
      var now = Date.now();
      if (now > deadline) { aborted = true; timedOut = true; }
      else if (phaseIdx === 0 && results.length && now - T0 > timeLimit * 0.4) { aborted = true; earlyStop = true; }
      if (onProgress && now - lastProg > 250) {
        lastProg = now;
        onProgress({ phase: phaseIdx, round: roundIdx, done: compsDone, total: compsTotal, found: results.length, elapsed: now - T0 });
      }
    }
  }

  /* k개 선택 시 차원별 최솟값 합/최댓값 합 (중복 개수 고려) */
  function kSums(list, k) {
    if (list._ks && list._ks[k]) return list._ks[k];
    var bot = new Int32Array(ND), top = new Int32Array(ND);
    if (k > 0) {
      var sm = new Array(k), lg = new Array(k);
      for (var d = 0; d < ND; d++) {
        var ns = 0, nl = 0;
        for (var u = 0; u < list.length; u++) {
          var v = list[u].p[d], c = list[u].ids.length < k ? list[u].ids.length : k;
          for (var r = 0; r < c; r++) {
            // 작은 값 k개 (오름차순 유지)
            if (ns < k) { var a = ns++; while (a > 0 && sm[a - 1] > v) { sm[a] = sm[a - 1]; a--; } sm[a] = v; }
            else if (v < sm[k - 1]) { var a2 = k - 1; while (a2 > 0 && sm[a2 - 1] > v) { sm[a2] = sm[a2 - 1]; a2--; } sm[a2] = v; }
            // 큰 값 k개 (내림차순 유지)
            if (nl < k) { var b = nl++; while (b > 0 && lg[b - 1] < v) { lg[b] = lg[b - 1]; b--; } lg[b] = v; }
            else if (v > lg[k - 1]) { var b2 = k - 1; while (b2 > 0 && lg[b2 - 1] < v) { lg[b2] = lg[b2 - 1]; b2--; } lg[b2] = v; }
          }
        }
        var s1 = 0, s2 = 0;
        for (var i = 0; i < ns; i++) s1 += sm[i];
        for (var j = 0; j < nl; j++) s2 += lg[j];
        bot[d] = s1; top[d] = s2;
      }
    }
    if (!list._ks) list._ks = [];
    list._ks[k] = { bot: bot, top: top };
    return list._ks[k];
  }
  /* 정확 일치 단계에서 마지막 토핑을 해시로 바로 찾기 (모든 값이 0.1 단위일 때) */
  function hashP(p) { var h = 17; for (var d = 0; d < ND; d++) h = (Math.imul(h, 31) + p[d]) | 0; return h; }
  function lastIndex(list) {
    if (list._hx) return list._hx;
    var m = new Map();
    for (var u = 0; u < list.length; u++) {
      var h = hashP(list[u].p), b = m.get(h);
      if (b) b.push(u); else m.set(h, [u]);
    }
    list._hx = m; return m;
  }
  var allTenth = true;
  (function () {
    function chk(l) { l.forEach(function (u) { for (var d = 0; d < ND; d++) if (u.p[d] % 10) allTenth = false; }); }
    topU.forEach(chk); chk(bisU); tarU.forEach(chk);
  })();
  var hashMode = false, needBuf = new Int32Array(ND);
  function countIds(list) { var c = 0; for (var u = 0; u < list.length; u++) c += list[u].ids.length; return c; }

  /* 구성별 그룹: [비스킷(1), 타르트(1), 토핑 종류별(n개)] */
  function buildGroups(comp, useFilter) {
    var groups = [{ kind: 'B', list: bisU, k: 1 }, { kind: 'T', list: tarU[comp.tt], k: 1 }];
    for (var ti = 0; ti < NT; ti++) if (comp.n[ti]) groups.push({ kind: 'P', ti: ti, list: topU[ti], k: comp.n[ti] });
    if (!useFilter) return groups;
    for (var it = 0; it < 4; it++) {
      var sums = groups.map(function (g) { return { all: kSums(g.list, g.k), rest: kSums(g.list, g.k - 1) }; });
      var totMin = new Int32Array(ND), totMax = new Int32Array(ND);
      for (var d = 0; d < ND; d++) {
        totMin[d] = comp.F[d]; totMax[d] = comp.F[d];
        for (var g = 0; g < groups.length; g++) { totMin[d] += sums[g].all.bot[d]; totMax[d] += sums[g].all.top[d]; }
        if (totMin[d] > hi[d] || totMax[d] < lo[d]) return null;
      }
      var changed = false;
      for (var g2 = 0; g2 < groups.length; g2++) {
        var gr = groups[g2], s = sums[g2];
        var ub = new Int32Array(ND), lb = new Int32Array(ND);
        for (var d2 = 0; d2 < ND; d2++) {
          ub[d2] = hi[d2] - (totMin[d2] - s.all.bot[d2] + s.rest.bot[d2]);
          lb[d2] = lo[d2] - (totMax[d2] - s.all.top[d2] + s.rest.top[d2]);
        }
        var nl = gr.list.filter(function (u) {
          for (var d = 0; d < ND; d++) if (u.p[d] > ub[d] || u.p[d] < lb[d]) return false;
          return true;
        });
        if (nl.length !== gr.list.length) {
          changed = true; gr.list = nl;
          if (countIds(nl) < gr.k) return null;
        }
      }
      if (!changed) break;
    }
    return groups;
  }

  /* ---- 마지막 토핑 2개 쌍(pair) 해시 테이블 — 정확 일치 단계 전용 ----
   * 같은 (종류A, 종류B) 조합을 쓰는 구성끼리 공유. 메모리 보호를 위해 최근 4개만 보관 */
  var pairCache = [], PAIR_MAX = 2000000;
  function getPairTable(ta, tb) {
    var key = ta * 16 + tb;
    for (var i = 0; i < pairCache.length; i++) if (pairCache[i].key === key) return pairCache[i];
    var A = topU[ta], B = topU[tb], same = ta === tb;
    var P = same ? A.length * (A.length + 1) / 2 : A.length * B.length;
    if (P > PAIR_MAX || P === 0) return null;
    var pu = new Int32Array(P), pv = new Int32Array(P), nxt = new Int32Array(P);
    var cap = 1; while (cap < P * 2) cap <<= 1;
    var heads = new Int32Array(cap).fill(-1), mask = cap - 1;
    var tmp = new Int32Array(ND), k = 0;
    for (var u = 0; u < A.length; u++) {
      for (var v = same ? u : 0; v < B.length; v++) {
        if (same && u === v && A[u].ids.length < 2) continue;
        var pa = A[u].p, pb = B[v].p;
        for (var d = 0; d < ND; d++) tmp[d] = pa[d] + pb[d];
        var h = hashP(tmp) & mask;
        pu[k] = u; pv[k] = v; nxt[k] = heads[h]; heads[h] = k; k++;
      }
    }
    var tbl = { key: key, pu: pu, pv: pv, nxt: nxt, heads: heads, mask: mask, n: k };
    pairCache.push(tbl); if (pairCache.length > 4) pairCache.shift();
    return tbl;
  }

  /* 토핑 used 카운트는 원본(필터 전) 목록 인덱스(oi) 기준 */
  topU.forEach(function (l) { l.forEach(function (u, i) { u.oi = i; }); });
  var usedG = topU.map(function (l) { return new Int32Array(l.length); });

  /* 한 구성 탐색. 반환: true = 이 구성 전수 완료 */
  function runComp(comp, useFilter) {
    var groups = buildGroups(comp, useFilter);
    if (!groups) return true;
    var bisL = groups[0].list, tarL = groups[1].list;
    var topL = []; for (var a0 = 0; a0 < NT; a0++) topL.push(null);
    var stype = [-1, -1];
    for (var g = 2; g < groups.length; g++) {
      topL[groups[g].ti] = groups[g].list;
      for (var j = 0; j < groups[g].k; j++) stype.push(groups[g].ti);
    }
    var remMin = new Int32Array(8 * ND), remMax = new Int32Array(8 * ND);
    for (var i = 6; i >= 2; i--) {
      var cnts = new Int32Array(NT);
      for (var s = i; s <= 6; s++) cnts[stype[s]]++;
      for (var t = 0; t < NT; t++) if (cnts[t]) {
        var ks = kSums(topL[t], cnts[t]);
        for (var d = 0; d < ND; d++) { remMin[i * ND + d] += ks.bot[d]; remMax[i * ND + d] += ks.top[d]; }
      }
    }
    var tk1 = kSums(tarL, 1), bk1 = kSums(bisL, 1);
    for (var d2 = 0; d2 < ND; d2++) {
      remMin[ND + d2] = remMin[2 * ND + d2] + tk1.bot[d2];
      remMax[ND + d2] = remMax[2 * ND + d2] + tk1.top[d2];
      remMin[d2] = remMin[ND + d2] + bk1.bot[d2];
      remMax[d2] = remMax[ND + d2] + bk1.top[d2];
    }
    var cur = new Int32Array(8 * ND);
    for (var d3 = 0; d3 < ND; d3++) cur[d3] = comp.F[d3];
    var sel = new Int32Array(7);    // 비스킷/타르트: 목록 인덱스
    var selOi = new Int32Array(7);  // 토핑: 원본 목록 인덱스(oi)
    var used = usedG;
    var pairTbl = hashMode ? getPairTable(stype[5], stype[6]) : null;
    nodes = 0; budgetHit = false;

    function ok(i, p) {
      var base = i * ND, nb = base + ND;
      for (var d = 0; d < ND; d++) {
        var v = cur[base + d] + p[d];
        if (v + remMin[nb + d] > hi[d] || v + remMax[nb + d] < lo[d]) return false;
        cur[nb + d] = v;
      }
      return true;
    }
    function record() {
      var b = bisL[sel[0]], t = tarL[sel[1]];
      var tops = [], taken = {};
      for (var s = 2; s <= 6; s++) {
        var key = stype[s] + ':' + selOi[s];
        var k = taken[key] || 0; taken[key] = k + 1;
        tops.push(topU[stype[s]][selOi[s]].ids[k]);
      }
      var rk = b.ids[0] + '|' + t.ids[0] + '|' + tops.slice().sort(function (x, y) { return x - y; }).join(',');
      if (resultKeys[rk]) return;
      resultKeys[rk] = true;
      var err = 0, maxErr = 0, base = 7 * ND;
      for (var d = 0; d < ND; d++) {
        var e = Math.abs(toTenths(cur[base + d]) - origTgt[d]);
        err += e; if (e > maxErr) maxErr = e;
      }
      results.push({ bis: b.ids[0], tart: t.ids[0], tops: tops, err: err, maxErr: maxErr });
      if (results.length >= cap) { aborted = true; capped = true; }
    }
    function stop() { return aborted || budgetHit; }

    /* 슬롯 5·6을 쌍 테이블에서 한 번에 */
    function pairJoin() {
      tick(); if (stop()) return;
      var ta = stype[5], tb = stype[6], A = topU[ta], B = topU[tb], same = ta === tb;
      var minU = (stype[4] === ta) ? selOi[4] : 0;
      var base = 5 * ND;
      for (var e = 0; e < ND; e++) needBuf[e] = tgt[e] * 10 - cur[base + e];
      var k = pairTbl.heads[hashP(needBuf) & pairTbl.mask];
      var uA = used[ta], uB = used[tb];
      while (k !== -1) {
        var u = pairTbl.pu[k], v = pairTbl.pv[k];
        k = pairTbl.nxt[k];
        if (u < minU) continue;
        var pa = A[u].p, pb = B[v].p, same2 = true;
        for (var e2 = 0; e2 < ND; e2++) if (pa[e2] + pb[e2] !== needBuf[e2]) { same2 = false; break; }
        if (!same2) continue;
        if (same && u === v) { if (uA[u] + 2 > A[u].ids.length) continue; }
        else if (uA[u] >= A[u].ids.length || uB[v] >= B[v].ids.length) continue;
        for (var e3 = 0; e3 < ND; e3++) cur[7 * ND + e3] = tgt[e3] * 10;
        selOi[5] = u; selOi[6] = v; record();
        if (aborted) return;
      }
    }
    /* 슬롯 6만: 정확 단계는 해시, 오차 허용 단계는 이분 탐색 */
    function lastSlot() {
      var ti = stype[6], list = topL[ti], us = used[ti];
      var minOi = (stype[5] === ti) ? selOi[5] : -1;
      var base = 6 * ND;
      if (hashMode) {
        tick(); if (stop()) return;
        for (var e = 0; e < ND; e++) needBuf[e] = tgt[e] * 10 - cur[base + e];
        var bucket = lastIndex(list).get(hashP(needBuf));
        if (!bucket) return;
        for (var q = 0; q < bucket.length; q++) {
          var uq = list[bucket[q]];
          if (uq.oi < minOi || us[uq.oi] >= uq.ids.length) continue;
          var same = true;
          for (var e2 = 0; e2 < ND; e2++) if (uq.p[e2] !== needBuf[e2]) { same = false; break; }
          if (!same) continue;
          for (var e3 = 0; e3 < ND; e3++) cur[base + ND + e3] = tgt[e3] * 10;
          selOi[6] = uq.oi; record();
          if (aborted) return;
        }
        return;
      }
      var need0lo = lo[0] - cur[base], need0hi = hi[0] - cur[base];
      var L = 0, R = list.length;
      while (L < R) { var M = (L + R) >> 1; if (list[M].p[0] < need0lo) L = M + 1; else R = M; }
      for (var u = L; u < list.length; u++) {
        tick(); if (stop()) return;
        var x = list[u], p = x.p;
        if (p[0] > need0hi) break;
        if (x.oi < minOi || us[x.oi] >= x.ids.length) continue;
        var good = true;
        for (var d = 0; d < ND; d++) {
          var v = cur[base + d] + p[d];
          if (v < lo[d] || v > hi[d]) { good = false; break; }
          cur[base + ND + d] = v;
        }
        if (!good) continue;
        selOi[6] = x.oi; record();
        if (aborted) return;
      }
    }
    function dfs(i) {
      if (stop()) return;
      if (i === 5 && pairTbl) { pairJoin(); return; }
      if (i === 6) { lastSlot(); return; }
      if (i === 0) {
        for (var u = 0; u < bisL.length; u++) { tick(); if (stop()) return; if (ok(0, bisL[u].p)) { sel[0] = u; dfs(1); } }
      } else if (i === 1) {
        for (var u1 = 0; u1 < tarL.length; u1++) { tick(); if (stop()) return; if (ok(1, tarL[u1].p)) { sel[1] = u1; dfs(2); } }
      } else {
        var ti = stype[i], list = topL[ti], us = used[ti];
        var minOi = (stype[i - 1] === ti) ? selOi[i - 1] : -1;
        for (var u2 = 0; u2 < list.length; u2++) {
          var x = list[u2];
          if (x.oi < minOi) continue;
          tick(); if (stop()) return;
          if (us[x.oi] >= x.ids.length) continue;
          if (ok(i, x.p)) { selOi[i] = x.oi; us[x.oi]++; dfs(i + 1); us[x.oi]--; }
        }
      }
    }
    dfs(0);
    return !budgetHit && !aborted;
  }

  /* ---- 근사 탐색(분기 한정): 오차 합(0.01 단위)이 가장 작은 조합 K개 ---- */
  var NEAR_K = Math.min(cap, 10), nearRes = [], nearKeys = {};
  function nearWorst() { return nearRes.length < NEAR_K ? Infinity : nearRes[nearRes.length - 1].e100; }
  function pushNear(item) {
    if (item.err === 0) { // 표시값이 목표와 같으면 정확 일치 목록으로
      if (!resultKeys[item.key] && results.length < cap) {
        resultKeys[item.key] = true; results.push(item);
        if (results.length >= cap) { aborted = true; capped = true; }
      }
      return;
    }
    var rk = item.key;
    if (nearKeys[rk]) return;
    nearKeys[rk] = true;
    nearRes.push(item);
    nearRes.sort(function (a, b) { return a.e100 - b.e100; });
    if (nearRes.length > NEAR_K) { var rm = nearRes.pop(); delete nearKeys[rm.key]; }
  }
  function runCompNear(comp) {
    var groups = buildGroups(comp, false);
    var bisL = groups[0].list, tarL = groups[1].list;
    var topL = []; for (var a0 = 0; a0 < NT; a0++) topL.push(null);
    var stype = [-1, -1];
    for (var g = 2; g < groups.length; g++) {
      topL[groups[g].ti] = groups[g].list;
      for (var j = 0; j < groups[g].k; j++) stype.push(groups[g].ti);
    }
    var remMin = new Int32Array(8 * ND), remMax = new Int32Array(8 * ND);
    for (var i = 6; i >= 2; i--) {
      var cnts = new Int32Array(NT);
      for (var s = i; s <= 6; s++) cnts[stype[s]]++;
      for (var t = 0; t < NT; t++) if (cnts[t]) {
        var ks = kSums(topL[t], cnts[t]);
        for (var d = 0; d < ND; d++) { remMin[i * ND + d] += ks.bot[d]; remMax[i * ND + d] += ks.top[d]; }
      }
    }
    var tk1 = kSums(tarL, 1), bk1 = kSums(bisL, 1);
    for (var d2 = 0; d2 < ND; d2++) {
      remMin[ND + d2] = remMin[2 * ND + d2] + tk1.bot[d2];
      remMax[ND + d2] = remMax[2 * ND + d2] + tk1.top[d2];
      remMin[d2] = remMin[ND + d2] + bk1.bot[d2];
      remMax[d2] = remMax[ND + d2] + bk1.top[d2];
    }
    var T100 = tgt.map(function (x) { return x * 10; });
    var cur = new Int32Array(8 * ND);
    for (var d3 = 0; d3 < ND; d3++) cur[d3] = comp.F[d3];
    var sel = new Int32Array(7), selOi = new Int32Array(7), used = usedG;
    nodes = 0; budgetHit = false;
    function stop() { return aborted || budgetHit; }
    function lb(i) { // cur[i] 기준 하한
      var base = i * ND, e = 0;
      for (var d = 0; d < ND; d++) {
        var v = cur[base + d], lo2 = v + remMin[base + d], hi2 = v + remMax[base + d];
        if (T100[d] < lo2) e += lo2 - T100[d]; else if (T100[d] > hi2) e += T100[d] - hi2;
      }
      return e;
    }
    function put(i, p) { var base = i * ND, nb = base + ND; for (var d = 0; d < ND; d++) cur[nb + d] = cur[base + d] + p[d]; }
    function leaf() {
      var b = bisL[sel[0]], t = tarL[sel[1]], tops = [], taken = {};
      for (var s = 2; s <= 6; s++) {
        var key = stype[s] + ':' + selOi[s];
        var k = taken[key] || 0; taken[key] = k + 1;
        tops.push(topU[stype[s]][selOi[s]].ids[k]);
      }
      var rk = b.ids[0] + '|' + t.ids[0] + '|' + tops.slice().sort(function (x, y) { return x - y; }).join(',');
      var err = 0, maxErr = 0, e100 = 0, base = 7 * ND;
      for (var d = 0; d < ND; d++) {
        var e = Math.abs(toTenths(cur[base + d]) - origTgt[d]);
        err += e; if (e > maxErr) maxErr = e;
        e100 += Math.abs(cur[base + d] - origTgt[d] * 10);
      }
      pushNear({ bis: b.ids[0], tart: t.ids[0], tops: tops, err: err, maxErr: maxErr, e100: e100, key: rk });
    }
    function dfs(i) {
      if (stop()) return;
      if (i === 7) { leaf(); return; }
      var W = nearWorst();
      if (i === 0) {
        for (var u = 0; u < bisL.length; u++) { tick(); if (stop()) return; put(0, bisL[u].p); if (lb(1) < W) { sel[0] = u; dfs(1); W = nearWorst(); } }
      } else if (i === 1) {
        for (var u1 = 0; u1 < tarL.length; u1++) { tick(); if (stop()) return; put(1, tarL[u1].p); if (lb(2) < W) { sel[1] = u1; dfs(2); W = nearWorst(); } }
      } else {
        var ti = stype[i], list = topL[ti], us = used[ti];
        var minOi = (stype[i - 1] === ti) ? selOi[i - 1] : -1;
        for (var u2 = 0; u2 < list.length; u2++) {
          var x = list[u2];
          if (x.oi < minOi) continue;
          tick(); if (stop()) return;
          if (us[x.oi] >= x.ids.length) continue;
          put(i, x.p);
          if (lb(i + 1) < W) { selOi[i] = x.oi; us[x.oi]++; dfs(i + 1); us[x.oi]--; W = nearWorst(); }
        }
      }
    }
    dfs(0);
    return !budgetHit && !aborted;
  }

  /* ---- 실행: 1단계 정확 일치 → (없으면) 2단계 가장 가까운 조합 ---- */
  var BUDGETS = [3000, 30000, 300000, 3000000, Infinity];
  var exactComplete = false, nearComplete = false, mode = 'exact';
  function roundRobin(list, runner, useFilterFn) {
    var pending = list;
    for (roundIdx = 0; roundIdx < BUDGETS.length && pending.length && !aborted; roundIdx++) {
      nodeBudget = BUDGETS[roundIdx];
      var next = [];
      compsDone = compsTotal - pending.length;
      for (var ci = 0; ci < pending.length; ci++) {
        if (aborted) { next = next.concat(pending.slice(ci)); break; }
        var done = runner(pending[ci], useFilterFn(pending.length));
        if (done) compsDone++; else next.push(pending[ci]);
      }
      pending = next;
    }
    nodeBudget = Infinity;
    return pending.length === 0;
  }

  /* ---- 반복 국소 탐색: 아이템 1개씩 바꿔 오차(0.01 단위 거리 합)를 줄이고, 막히면 일부를 흔들어 다시 ---- */
  function localSearch(timeEnd) {
    var U = [];
    for (var ti = 0; ti < NT; ti++) topU[ti].forEach(function (u) { U.push({ ti: ti, u: u }); });
    var TA = []; for (var tt = 0; tt < NT; tt++) tarU[tt].forEach(function (u) { TA.push({ ti: tt, u: u }); });
    var BI = bisU;
    var nU = U.length, nT = TA.length, nB = BI.length;
    if (nU < 1 || !nT || !nB) return;
    var uT = new Int32Array(nU), uC = new Int32Array(nU), uP = new Int32Array(nU * ND);
    U.forEach(function (x, i) { uT[i] = x.ti; uC[i] = x.u.ids.length; for (var d = 0; d < ND; d++) uP[i * ND + d] = x.u.p[d]; });
    var tT = new Int32Array(nT), tP = new Int32Array(nT * ND);
    TA.forEach(function (x, i) { tT[i] = x.ti; for (var d = 0; d < ND; d++) tP[i * ND + d] = x.u.p[d]; });
    var bP = new Int32Array(nB * ND);
    BI.forEach(function (x, i) { for (var d = 0; d < ND; d++) bP[i * ND + d] = x.p[d]; });
    var T100 = new Int32Array(ND); for (var d0 = 0; d0 < ND; d0++) T100[d0] = origTgt[d0] * 10;
    // 세트 효과: 종류별 스탯이 목표 차원에 있으면 그 차원 번호
    var sDim = new Int32Array(NT).fill(-1), sVal = [];
    for (var t1 = 0; t1 < NT; t1++) {
      var di = D.indexOf(TOPPINGS[t1].stat); sDim[t1] = di;
      var row = []; for (var c = 0; c <= 6; c++) { var st = setStep(c); row.push(st ? toInt(TOPPINGS[t1].set[st]) : 0); }
      sVal.push(row);
    }
    var rng = 2463534242;
    function rnd(n) { rng ^= rng << 13; rng ^= rng >>> 17; rng ^= rng << 5; return ((rng >>> 0) % n); }

    var s = new Int32Array(5), tI = 0, bI = 0;
    var used = new Int32Array(nU), cnt = new Int32Array(NT), S = new Int32Array(ND), tmp = new Int32Array(ND);
    function full() {
      S.fill(0); cnt.fill(0);
      for (var i = 0; i < 5; i++) { cnt[uT[s[i]]]++; for (var d = 0; d < ND; d++) S[d] += uP[s[i] * ND + d]; }
      cnt[tT[tI]]++;
      for (var d2 = 0; d2 < ND; d2++) S[d2] += tP[tI * ND + d2] + bP[bI * ND + d2];
      for (var t = 0; t < NT; t++) if (sDim[t] >= 0) S[sDim[t]] += sVal[t][cnt[t]];
    }
    function errOf(v) { var e = 0; for (var d = 0; d < ND; d++) { var x = v[d] - T100[d]; e += x < 0 ? -x : x; } return e; }
    function randomPick() {
      for (var tries = 0; tries < 50; tries++) { var u = rnd(nU); if (used[u] < uC[u]) return u; }
      for (var u2 = 0; u2 < nU; u2++) if (used[u2] < uC[u2]) return u2;
      return -1;
    }
    function init() {
      used.fill(0);
      for (var i = 0; i < 5; i++) { var u = randomPick(); s[i] = u; used[u]++; }
      tI = rnd(nT); bI = rnd(nB); full();
    }
    function recordState() {
      var tops = [], taken = {};
      for (var i = 0; i < 5; i++) { var k = taken[s[i]] || 0; taken[s[i]] = k + 1; tops.push(U[s[i]].u.ids[k]); }
      var bid = BI[bI].ids[0], tid = TA[tI].u.ids[0];
      var rk = bid + '|' + tid + '|' + tops.slice().sort(function (x, y) { return x - y; }).join(',');
      if (resultKeys[rk] || nearKeys[rk]) return;
      var e100 = errOf(S);
      if (e100 >= nearWorst() && e100 > 5 * ND) return;
      var err = 0, maxErr = 0;
      for (var d = 0; d < ND; d++) { var e = Math.abs(toTenths(S[d]) - origTgt[d]); err += e; if (e > maxErr) maxErr = e; }
      pushNear({ bis: bid, tart: tid, tops: tops, err: err, maxErr: maxErr, e100: e100, key: rk });
    }
    // 세트 변화량: 종류 a 하나 빼고 b 하나 넣을 때
    function setDelta(a, b, out) {
      out.fill(0);
      if (a === b) return;
      if (sDim[a] >= 0) out[sDim[a]] += sVal[a][cnt[a] - 1] - sVal[a][cnt[a]];
      if (sDim[b] >= 0) out[sDim[b]] += sVal[b][cnt[b] + 1] - sVal[b][cnt[b]];
    }
    var dl = []; for (var q = 0; q < NT; q++) dl.push(new Int32Array(ND));
    function descend() {
      for (var step = 0; step < 200; step++) {
        if (Date.now() > timeEnd) return;
        var curE = errOf(S), bestE = curE, bk = -1, bi = -1, bu = -1;
        // 토핑 교체
        for (var i = 0; i < 5; i++) {
          var r = s[i], a = uT[r];
          for (var b = 0; b < NT; b++) setDelta(a, b, dl[b]);
          for (var d = 0; d < ND; d++) tmp[d] = S[d] - uP[r * ND + d];
          for (var u = 0; u < nU; u++) {
            if (u === r || used[u] >= uC[u]) continue;
            var dd = dl[uT[u]], e = 0, base = u * ND;
            for (var d2 = 0; d2 < ND; d2++) { var x = tmp[d2] + uP[base + d2] + dd[d2] - T100[d2]; e += x < 0 ? -x : x; if (e >= bestE) break; }
            if (e < bestE) { bestE = e; bk = 0; bi = i; bu = u; }
          }
        }
        // 타르트 교체
        var ta = tT[tI];
        for (var b2 = 0; b2 < NT; b2++) setDelta(ta, b2, dl[b2]);
        for (var d3 = 0; d3 < ND; d3++) tmp[d3] = S[d3] - tP[tI * ND + d3];
        for (var t = 0; t < nT; t++) {
          if (t === tI) continue;
          var dd2 = dl[tT[t]], e2 = 0, base2 = t * ND;
          for (var d4 = 0; d4 < ND; d4++) { var x2 = tmp[d4] + tP[base2 + d4] + dd2[d4] - T100[d4]; e2 += x2 < 0 ? -x2 : x2; if (e2 >= bestE) break; }
          if (e2 < bestE) { bestE = e2; bk = 1; bu = t; }
        }
        // 비스킷 교체
        for (var d5 = 0; d5 < ND; d5++) tmp[d5] = S[d5] - bP[bI * ND + d5];
        for (var bb = 0; bb < nB; bb++) {
          if (bb === bI) continue;
          var e3 = 0, base3 = bb * ND;
          for (var d6 = 0; d6 < ND; d6++) { var x3 = tmp[d6] + bP[base3 + d6] - T100[d6]; e3 += x3 < 0 ? -x3 : x3; if (e3 >= bestE) break; }
          if (e3 < bestE) { bestE = e3; bk = 2; bu = bb; }
        }
        if (bk < 0) return;
        if (bk === 0) { used[s[bi]]--; s[bi] = bu; used[bu]++; }
        else if (bk === 1) tI = bu; else bI = bu;
        full();
        recordState();
        if (bestE === 0 || aborted) return;
      }
    }
    var iters = 0;
    init(); descend(); recordState();
    var bestS = { s: Int32Array.from(s), t: tI, b: bI, e: errOf(S) };
    while (Date.now() < timeEnd) {
      iters++;
      if (iters % 12 === 0) init();               // 가끔 완전히 새로 시작
      else {                                       // 최선 상태에서 2~3칸 흔들기
        used.fill(0); for (var i0 = 0; i0 < 5; i0++) { s[i0] = bestS.s[i0]; used[s[i0]]++; }
        tI = bestS.t; bI = bestS.b;
        var kick = 2 + rnd(2);
        for (var k = 0; k < kick; k++) {
          var w = rnd(7);
          if (w < 5) { used[s[w]]--; var u0 = randomPick(); if (u0 < 0) { used[s[w]]++; continue; } s[w] = u0; used[u0]++; }
          else if (w === 5) tI = rnd(nT); else bI = rnd(nB);
        }
        full();
      }
      descend(); recordState();
      var e = errOf(S);
      if (e < bestS.e || rnd(10) === 0) bestS = { s: Int32Array.from(s), t: tI, b: bI, e: e };
      if (onProgress && Date.now() - lastProg > 250) {
        lastProg = Date.now();
        onProgress({ phase: 1, round: 0, done: iters, total: 0, found: results.length, elapsed: Date.now() - T0 });
      }
      if (aborted) return;
    }
  }

  // 1단계: 정확 일치
  phaseIdx = 0;
  for (var d4 = 0; d4 < ND; d4++) { lo[d4] = tgt[d4] * 10 - 5; hi[d4] = tgt[d4] * 10 + 4; }
  var feas = comps.filter(function (c) {
    for (var d = 0; d < ND; d++) if (c.mn[d] > hi[d] || c.mx[d] < lo[d]) return false;
    return true;
  });
  feas.forEach(function (c) {
    var s = 0; for (var d = 0; d < ND; d++) s += Math.abs((c.mn[d] + c.mx[d]) / 2 - tgt[d] * 10); c.h = s;
  });
  feas.sort(function (a, b) { return a.h - b.h; });
  if (allTenth) {
    // 쌍 테이블 재사용을 위해 마지막 두 토핑 종류가 같은 구성끼리 묶음
    feas.forEach(function (c) {
      var last = -1, prev = -1;
      for (var t = 0; t < NT; t++) if (c.n[t]) { prev = last; last = t; }
      c.pk = c.n[last] >= 2 ? last * 16 + last : prev * 16 + last;
    });
    var order = {}; feas.forEach(function (c, i) { if (order[c.pk] === undefined) order[c.pk] = i; });
    feas.sort(function (a, b) { return order[a.pk] - order[b.pk] || a.h - b.h; });
  }
  compsTotal = feas.length;
  hashMode = allTenth;
  deadline = T0 + Math.round(timeLimit * 0.3);
  exactComplete = roundRobin(feas, runComp, function (n) { return roundIdx > 0 || n < 200 || ND >= 6; });

  // 2단계: 정확 탐색이 끝나지 않았고 결과가 부족하면 국소 탐색 (정확 일치·근사 모두 수집)
  if (!(exactComplete && results.length) && results.length < cap && !earlyStop && Date.now() < T0 + timeLimit) {
    phaseIdx = 1; aborted = false; hashMode = false;
    localSearch(T0 + Math.round(timeLimit * (results.length ? 0.6 : 0.65)));
  }
  // 3단계: 정확 일치가 하나도 없으면 분기 한정으로 더 가까운 조합 찾기/최적 확인
  if (!results.length && Date.now() < T0 + timeLimit) {
    mode = 'near'; phaseIdx = 2; aborted = false; hashMode = false;
    deadline = T0 + timeLimit;
    var all = comps.slice();
    all.forEach(function (c) {
      var e = 0;
      for (var d = 0; d < ND; d++) { var t = origTgt[d] * 10; if (t < c.mn[d]) e += c.mn[d] - t; else if (t > c.mx[d]) e += t - c.mx[d]; }
      c.lb0 = e;
    });
    all.sort(function (a, b) { return a.lb0 - b.lb0; });
    compsTotal = all.length;
    nearComplete = roundRobin(all, function (c) {
      if (c.lb0 >= nearWorst()) return true; // 이 구성은 더 좋은 답이 불가능
      return runCompNear(c);
    }, function () { return false; });
  }
  if (!results.length) { mode = 'near'; results = nearRes; }

  results.sort(function (a, b) { return a.err - b.err || a.maxErr - b.maxErr || (a.e100 || 0) - (b.e100 || 0); });
  results.forEach(function (r) { delete r.key; });
  return {
    targets: D, results: results, exact: !!(results.length && results[0].err === 0), mode: mode,
    exactComplete: exactComplete, nearComplete: nearComplete, capped: capped, earlyStop: earlyStop,
    timedOut: timedOut, elapsed: Date.now() - T0, ranges: ranges,
    counts: { toppings: totalTop, tarts: totalTart, biscuits: bisU.reduce(function (s, u) { return s + u.ids.length; }, 0), comps: comps.length }
  };
}

if (IS_WORKER) {
  self.onmessage = function (e) {
    try {
      var res = solve(e.data, function (p) { self.postMessage({ type: 'progress', p: p }); });
      self.postMessage({ type: 'done', res: res });
    } catch (err) {
      self.postMessage({ type: 'done', res: { error: '계산 중 오류: ' + (err && err.message) } });
    }
  };
}

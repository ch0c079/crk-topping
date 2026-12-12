/* =========================================================
 * 토핑작 도우미 - 화면/저장 로직
 * ========================================================= */
'use strict';
(function () {
  var STORE_KEY = 'crk-topping-helper-v1';
  var PAGE = 60;

  /* ---------------- 유틸 ---------------- */
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num1(v) { return fmt1(toInt(v)); }               // 표시: 소수 1자리
  function optHtml(list, sel, ph) {
    var h = ph != null ? '<option value="">' + esc(ph) + '</option>' : '';
    return h + list.map(function (o) {
      var v = typeof o === 'object' ? o.v : o, t = typeof o === 'object' ? o.t : o;
      return '<option value="' + esc(v) + '"' + (String(v) === String(sel) ? ' selected' : '') + '>' + esc(t) + '</option>';
    }).join('');
  }
  /* 입력값 검사: 0 이상 999 이하, 소수 2자리까지 */
  function parseVal(str, allowEmpty) {
    str = String(str == null ? '' : str).trim().replace(',', '.');
    if (str === '') return allowEmpty ? null : NaN;
    if (!/^\d{1,3}(\.\d{1,2})?$/.test(str)) return NaN;
    return Number(str);
  }
  /* 숨은 소수 둘째 자리: 게임의 부옵션은 소수 둘째 자리에서 반올림되어 보이므로,
   * 사용자가 소수 1자리로 입력한 값에 [-0.05, +0.04] 난수를 더해 내부에만 저장한다(화면에는 항상 소수 1자리). */
  function fuzz(v, prev, lo, hi) {
    var iv = toInt(v);
    if (isNaN(iv) || iv % 10 !== 0) return v;                         // 사용자가 2자리까지 직접 적은 값은 그대로
    if (prev != null && prev !== '' && !isNaN(Number(prev)) && Math.round(toInt(prev) / 10) === iv / 10) return prev;   // 화면에 보이는 값이 그대로면 기존 숨은 값 유지
    var a = iv - 5, b = iv + 4;
    if (lo != null) a = Math.max(a, toInt(lo));
    if (hi != null) b = Math.min(b, toInt(hi));
    if (a < 0) a = 0;
    if (b < a) return v;
    return (a + Math.floor(Math.random() * (b - a + 1))) / 100;
  }
  /* rangeOf(stat) → [최소, 최대] 또는 null. 범위가 있으면 숨은 값을 그 안으로 제한(예: 쿨타임 1→1.00~1.04, 2→1.95~2.00) */
  function fuzzSubs(subs, prevSubs, rangeOf) {
    return subs.map(function (s, i) {
      var pv = prevSubs && prevSubs[i] && prevSubs[i][0] === s[0] ? prevSubs[i][1] : null;
      var rg = rangeOf ? rangeOf(s[0]) : null;
      return [s[0], fuzz(s[1], pv, rg ? rg[0] : null, rg ? rg[1] : null)];
    });
  }
  function topRange(series) { return function (k) { return subRange(k, series); }; }
  function fuzzTartMain(v, prev, T) {
    var inRange = T && T.tartRange && v >= T.tartRange[0] && v <= T.tartRange[1];
    return fuzz(v, prev, inRange ? T.tartRange[0] : null, inRange ? T.tartRange[1] : null);
  }
  var toastTimer = null;
  function toast(msg, action) {
    var t = $('toast');
    t.innerHTML = esc(msg) + (action ? ' <button class="btn small ghost" id="toast-act">' + esc(action.label) + '</button>' : '');
    t.style.pointerEvents = action ? 'auto' : 'none';
    t.classList.add('show');
    if (action) $('toast-act').onclick = function () { action.fn(); t.classList.remove('show'); };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, action ? 5000 : 2200);
  }
  function confirmBox(html) {
    return new Promise(function (res) {
      $('modal-body').innerHTML = html;
      $('modal').classList.remove('hidden');
      $('modal-yes').onclick = function () { $('modal').classList.add('hidden'); res(true); };
      $('modal-no').onclick = function () { $('modal').classList.add('hidden'); res(false); };
    });
  }

  /* ---------------- 저장소 ----------------
   * 저장 형식(압축 배열, 키는 문자열이라 데이터 순서가 바뀌어도 안전)
   * P: [id, type, series, s1, v1, s2, v2, s3, v3]
   * T: [id, type, main, opt, optVal]
   * B: [id, name, form, element, s1, v1, s2, v2, s3, v3, s4, v4]
   * cf: { 쿠키이름: 비스킷 형태 }  (쿠키 전투 유형 — 내장 쿠키 지정값 + 직접 추가한 쿠키)
   * cc: [직접 추가한 쿠키 이름]    (v:1 유지, 없으면 빈 목록 → 이전 백업과 호환)
   * cs: [{ n: 시리즈 이름, c: 'ALL' | [쿠키 이름…] }]  (설정에서 추가한 새 특별토핑 시리즈, 없으면 빈 목록) */
  var DB = { nid: { p: 1, t: 1, b: 1 }, toppings: [], tarts: [], biscuits: [], cookieForms: {}, customCookies: [], customSeries: [], prefs: { time: 15000, max: 30, targets: {}, cookie: '', element: '', tartOpt: '', onlyNormal: false } };

  function pack() {
    return {
      app: 'crk-topping-helper', v: 1, hv: 1, saved: new Date().toISOString(), nid: DB.nid,
      P: DB.toppings.map(function (p) { var a = [p.id, p.type, p.series]; p.subs.forEach(function (s) { a.push(s[0], s[1]); }); return a; }),
      T: DB.tarts.map(function (t) { return [t.id, t.type, t.main, t.opt, t.optVal]; }),
      B: DB.biscuits.map(function (b) { var a = [b.id, b.name || '', b.form, b.element]; b.subs.forEach(function (s) { a.push(s[0], s[1]); }); return a; }),
      cf: DB.cookieForms, cc: DB.customCookies, cs: DB.customSeries, prefs: DB.prefs
    };
  }
  function unpack(o) {
    if (!o || o.app !== 'crk-topping-helper' || !Array.isArray(o.P)) throw new Error('토핑작 도우미 백업 파일이 아닙니다.');
    var d = {
      nid: o.nid || { p: 1, t: 1, b: 1 }, toppings: [], tarts: [], biscuits: [],
      cookieForms: (o.cf && typeof o.cf === 'object') ? o.cf : {},
      customCookies: Array.isArray(o.cc) ? o.cc.filter(function (x) { return typeof x === 'string' && x; }) : [],
      customSeries: Array.isArray(o.cs) ? o.cs.filter(function (x) { return x && typeof x.n === 'string' && x.n; }).map(function (x) {
        return { n: x.n, c: x.c === 'ALL' ? 'ALL' : (Array.isArray(x.c) ? x.c.filter(function (c) { return typeof c === 'string' && c; }) : []) };
      }) : [],
      prefs: Object.assign({}, DB.prefs, o.prefs || {})
    };
    o.P.forEach(function (a) {
      if (!TOP_BY_KEY[a[1]]) return;
      var subs = []; for (var i = 3; i + 1 < a.length; i += 2) subs.push([a[i], a[i + 1]]);
      d.toppings.push({ id: a[0], type: a[1], series: a[2] || NORMAL_SERIES, subs: subs });
    });
    (o.T || []).forEach(function (a) { if (TOP_BY_KEY[a[1]]) d.tarts.push({ id: a[0], type: a[1], main: a[2], opt: a[3] || '', optVal: a[4] == null ? null : a[4] }); });
    (o.B || []).forEach(function (a) {
      var subs = []; for (var i = 4; i + 1 < a.length; i += 2) subs.push([a[i], a[i + 1]]);
      d.biscuits.push({ id: a[0], name: a[1], form: a[2], element: a[3], subs: subs });
    });
    if (o.hv !== 1) {   // 숨은 소수 둘째 자리가 없는 이전 데이터: 한 번만 난수 부여
      d.toppings.forEach(function (p) { p.subs = fuzzSubs(p.subs, null, topRange(p.series)); });
      d.tarts.forEach(function (t) { t.main = fuzzTartMain(Number(t.main), null, TOP_BY_KEY[t.type]); });
      d.biscuits.forEach(function (b) { b.subs = fuzzSubs(b.subs, null, null); });
      d.migrated = true;
    }
    ['p', 't', 'b'].forEach(function (k, i) {
      var list = [d.toppings, d.tarts, d.biscuits][i];
      var mx = list.reduce(function (m, x) { return Math.max(m, x.id); }, 0);
      d.nid[k] = Math.max(d.nid[k] || 1, mx + 1);
    });
    return d;
  }
  var saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try { localStorage.setItem(STORE_KEY, JSON.stringify(pack())); }
      catch (e) { toast('저장 실패: 브라우저 저장공간이 부족합니다. 백업 파일을 내려받아 두세요.'); }
      renderStorage();
    }, 300);
    updateCounts();
  }
  function load() {
    try {
      var s = localStorage.getItem(STORE_KEY);
      if (s) DB = unpack(JSON.parse(s));
    } catch (e) { console.error(e); toast('저장된 데이터를 읽지 못했습니다.'); }
    applyCustomSeries(DB.customSeries);
    if (DB.migrated) { delete DB.migrated; try { localStorage.setItem(STORE_KEY, JSON.stringify(pack())); } catch (e2) {} }
  }

  /* ---------------- 탭 ---------------- */
  function showTab(name) {
    document.querySelectorAll('.tab-btn').forEach(function (b) { b.classList.toggle('active', b.dataset.tab === name); });
    document.querySelectorAll('.tab').forEach(function (s) { s.classList.toggle('hidden', s.id !== 'tab-' + name); });
    if (name === 'settings') renderSettings();
    window.scrollTo(0, 0);
  }
  function updateCounts() {
    $('cnt-toppings').textContent = DB.toppings.length;
    $('cnt-tarts').textContent = DB.tarts.length;
    $('cnt-biscuits').textContent = DB.biscuits.length;
  }

  /* ---------------- 공통: 부옵션 입력 행 ---------------- */
  function buildSubRows(container, n, statList, labelFn) {
    var h = '';
    for (var i = 0; i < n; i++) {
      h += '<div class="sub-row"><span class="no">' + (i + 1) + '</span>' +
        '<select data-sub-stat="' + i + '">' + optHtml(statList.map(function (k) { return { v: k, t: labelFn(k) }; }), '', '부옵션 선택') + '</select>' +
        '<input data-sub-val="' + i + '" type="text" inputmode="decimal" placeholder="%" autocomplete="off"></div>';
    }
    container.innerHTML = h;
  }
  function readSubs(container, n, label, rangeOf) {
    var subs = [], err = null;
    for (var i = 0; i < n; i++) {
      var sEl = container.querySelector('[data-sub-stat="' + i + '"]'), vEl = container.querySelector('[data-sub-val="' + i + '"]');
      var v = parseVal(vEl.value);
      vEl.classList.toggle('invalid', isNaN(v));
      if (!sEl.value) { err = err || (label + ' ' + (i + 1) + '번 종류를 선택하세요.'); continue; }
      if (isNaN(v)) { err = err || (label + ' ' + (i + 1) + '번 수치를 확인하세요. (예: 2.5)'); continue; }
      var rg = rangeOf ? rangeOf(sEl.value) : null;
      if (rg && (v < rg[0] || v > rg[1])) { vEl.classList.add('invalid'); err = err || (label + ' ' + (i + 1) + '번: ' + STAT_NAME[sEl.value] + '은(는) ' + rg[0] + '~' + rg[1] + '% 범위입니다.'); continue; }
      subs.push([sEl.value, v]);
    }
    return { subs: subs, err: err };
  }
  function fillSubs(container, subs) {
    subs.forEach(function (s, i) {
      var sEl = container.querySelector('[data-sub-stat="' + i + '"]'), vEl = container.querySelector('[data-sub-val="' + i + '"]');
      if (sEl) sEl.value = s[0]; if (vEl) vEl.value = num1(s[1]);
    });
  }
  function clearSubVals(container) { container.querySelectorAll('[data-sub-val]').forEach(function (e) { e.value = ''; e.classList.remove('invalid'); }); }
  /* Enter 키로 다음 입력칸 이동, 마지막 칸이면 저장 */
  function enterNav(root, onLast) {
    root.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
      e.preventDefault();
      var inputs = Array.prototype.filter.call(root.querySelectorAll('input[type="text"], input[inputmode="decimal"]'), function (x) { return x.offsetParent; });
      var i = inputs.indexOf(e.target);
      if (i >= 0 && i < inputs.length - 1) inputs[i + 1].focus(); else onLast();
    });
  }
  /* 종류 선택 버튼(토핑 10종). iconFn(key) = 버튼에 넣을 아이콘 HTML */
  function typePicker(container, onPick, iconFn) {
    container.innerHTML = TOPPINGS.map(function (T) {
      return '<button type="button" class="type-btn" data-type="' + T.key + '">' + iconFn(T.key) + '<span>' + T.name + '</span><span class="stat">' + STAT_NAME[T.stat] + '</span></button>';
    }).join('');
    container.addEventListener('click', function (e) {
      var b = e.target.closest('.type-btn'); if (!b || b.disabled) return;
      onPick(b.dataset.type);
    });
  }
  function setTypeActive(container, type, allowed) {
    container.querySelectorAll('.type-btn').forEach(function (b) {
      b.classList.toggle('active', b.dataset.type === type);
      if (allowed) b.disabled = allowed.indexOf(b.dataset.type) < 0;
    });
  }
  function subText(subs, nameFn) {
    return subs.map(function (s) { return nameFn(s[0]) + ' ' + num1(s[1]); }).join(' · ');
  }
  function pager(container, total, page, onPage) {
    var pages = Math.max(1, Math.ceil(total / PAGE));
    if (pages <= 1) { container.innerHTML = ''; return; }
    var h = '', from = Math.max(1, page - 3), to = Math.min(pages, page + 3);
    if (page > 1) h += '<button data-p="' + (page - 1) + '">‹</button>';
    if (from > 1) h += '<button data-p="1">1</button>' + (from > 2 ? '<span>…</span>' : '');
    for (var i = from; i <= to; i++) h += '<button data-p="' + i + '"' + (i === page ? ' class="active"' : '') + '>' + i + '</button>';
    if (to < pages) h += (to < pages - 1 ? '<span>…</span>' : '') + '<button data-p="' + pages + '">' + pages + '</button>';
    if (page < pages) h += '<button data-p="' + (page + 1) + '">›</button>';
    container.innerHTML = h;
    container.onclick = function (e) { var b = e.target.closest('button[data-p]'); if (b) onPage(Number(b.dataset.p)); };
  }
  function sortList(list, mode, typeKey) {
    var a = list.slice();
    if (mode === 'old') a.sort(function (x, y) { return x.id - y.id; });
    else if (mode === 'type') a.sort(function (x, y) { return typeKey(x) - typeKey(y) || y.id - x.id; });
    else a.sort(function (x, y) { return y.id - x.id; });
    return a;
  }
  function deleteWithUndo(kind, id, rerender) {
    var list = DB[kind], idx = list.findIndex(function (x) { return x.id === id; });
    if (idx < 0) return;
    var removed = list.splice(idx, 1)[0];
    save(); rerender();
    toast('#' + id + ' 삭제됨', { label: '되돌리기', fn: function () { list.splice(idx, 0, removed); save(); rerender(); } });
  }

  /* =================== 토핑 =================== */
  var FT = { type: 'raspberry', edit: null, page: 1 };
  var SUBF_N = 3;                                   // 부옵션 필터 개수

  /* 시리즈 선택창에 보일 순서: 설정에서 추가한 시리즈(최근 것 먼저) → 기본 시리즈 */
  function seriesOrder() {
    return SERIES.filter(function (s) { return s.custom; }).reverse().concat(SERIES.filter(function (s) { return !s.custom; }));
  }
  /* 토핑 입력 폼의 시리즈 선택 + 목록의 시리즈 필터를 (사용자 시리즈 포함해) 다시 만든다. 현재 선택은 가능하면 유지 */
  function renderSeriesOptions() {
    var f = $('ft-series'), cur = f.value || NORMAL_SERIES;
    if (cur !== NORMAL_SERIES && !SERIES_BY_NAME[cur]) cur = NORMAL_SERIES;
    f.innerHTML = optHtml([{ v: NORMAL_SERIES, t: '일반 토핑' }].concat(seriesOrder().map(function (s) {
      return { v: s.name, t: '특별: ' + s.name + (s.types === 'limited' ? ' (5종)' : '') };
    })), cur);
    var g = $('fl-t-series'), gcur = g.value;
    g.innerHTML = optHtml([{ v: '__normal', t: '일반만' }, { v: '__special', t: '특별만' }].concat(seriesOrder().map(function (s) { return { v: s.name, t: s.name }; })), gcur, '모든 시리즈');
  }
  function initToppingForm() {
    typePicker($('ft-types'), function (t) { FT.type = t; refreshToppingForm(); }, function (k) { return Icons.topping(k, 44); });
    buildSubRows($('ft-subs'), 3, TOPPING_SUB_STATS, function (k) { return STAT_NAME[k]; });
    $('fl-t-type').innerHTML = optHtml(TOPPINGS.map(function (t) { return { v: t.key, t: t.name }; }), '', '모든 종류');
    renderSeriesOptions();
    $('ft-series').onchange = function () {
      var allowed = seriesTypes(this.value);
      if (allowed.indexOf(FT.type) < 0) FT.type = allowed[0];
      refreshToppingForm();
    };
    $('ft-subs').addEventListener('change', function (e) { if (e.target.dataset && e.target.dataset.subStat !== undefined) refreshSubHint(e.target); });
    $('form-topping').addEventListener('input', refreshToppingPreview);
    $('form-topping').addEventListener('change', refreshToppingPreview);
    $('ft-save').onclick = saveTopping;
    $('ft-cancel').onclick = cancelToppingEdit;
    enterNav($('form-topping'), saveTopping);
    // 목록 필터
    ['fl-t-type', 'fl-t-series', 'fl-t-sort'].forEach(function (id) { $(id).onchange = function () { FT.page = 1; renderToppingList(); }; });
    initSubFilters();
    refreshToppingForm();
  }

  /* ----- 부옵션 필터 3개 (종류 + 그 수치 하나) ----- */
  function initSubFilters() {
    var h = '';
    for (var i = 0; i < SUBF_N; i++) {
      h += '<div class="subf" data-i="' + i + '">' +
        '<select data-sf-stat="' + i + '" aria-label="부옵션 필터 ' + (i + 1) + ' 종류">' + optHtml(TOPPING_SUB_STATS.map(function (k) { return { v: k, t: STAT_NAME[k] }; }), '', '제한 없음') + '</select>' +
        '<label class="subf-v"><input data-sf-val="' + i + '" type="text" inputmode="decimal" placeholder="수치" autocomplete="off" disabled aria-label="부옵션 필터 ' + (i + 1) + ' 수치"><i>%</i></label></div>';
    }
    $('fl-t-subs').innerHTML = h;
    var onChange = function () { FT.page = 1; renderToppingList(); };
    $('fl-t-subs').addEventListener('input', onChange);
    $('fl-t-subs').addEventListener('change', onChange);
    $('fl-t-reset').onclick = function () {
      $('fl-t-subs').querySelectorAll('select').forEach(function (s) { s.value = ''; });
      onChange();
    };
  }
  /* 화면의 필터 입력을 읽어 [{stat, val}] (val = ×100 정수, 수치를 비우면 null = 종류만) 로 돌려준다. 종류를 고른 필터만 적용. */
  function readSubFilters() {
    var out = [], box = $('fl-t-subs');
    for (var i = 0; i < SUBF_N; i++) {
      var card = box.querySelector('.subf[data-i="' + i + '"]');
      var sEl = card.querySelector('[data-sf-stat]'), vEl = card.querySelector('[data-sf-val]');
      var stat = sEl.value;
      card.classList.toggle('on', !!stat);
      vEl.disabled = !stat;
      if (!stat) { vEl.value = ''; vEl.classList.remove('invalid'); continue; }
      var v = parseVal(String(vEl.value).replace(/[.,]\s*$/, ''), true);      // "2." 처럼 쓰는 중이어도 2 로 본다
      vEl.classList.toggle('invalid', v !== null && isNaN(v));
      out.push({ stat: stat, val: (v === null || isNaN(v)) ? null : toInt(v) });
    }
    return out;
  }
  /* 토핑의 부옵션 줄들 중, 필터마다 서로 다른 줄 하나씩 조건(종류 + 정확히 같은 수치)을 만족하게 배정할 수 있는지 */
  function matchSubFilters(p, fs) {
    if (!fs.length) return true;
    var lines = p.subs.map(function (s) { return { k: s[0], v: Math.round(toInt(s[1]) / 10) * 10 }; });   // 화면에 보이는(반올림) 값 기준
    var used = lines.map(function () { return false; });
    function go(fi) {
      if (fi === fs.length) return true;
      var f = fs[fi];
      for (var li = 0; li < lines.length; li++) {
        var l = lines[li];
        if (used[li] || l.k !== f.stat || (f.val !== null && l.v !== f.val)) continue;
        used[li] = true;
        if (go(fi + 1)) return true;
        used[li] = false;
      }
      return false;
    }
    return go(0);
  }

  /* 시리즈에 따라 부옵션 선택지(특별 토핑은 6종)와 입력칸 안내(범위) 갱신 */
  function refreshToppingSubOptions(keep) {
    var series = $('ft-series').value, list = subStatsFor(series);
    if (!keep && FT.edit) { var ep = DB.toppings.find(function (x) { return x.id === FT.edit; }); if (ep) keep = ep.subs.map(function (x) { return x[0]; }); }
    (keep || []).forEach(function (k) { if (list.indexOf(k) < 0) list.push(k); });
    $('ft-subs').querySelectorAll('[data-sub-stat]').forEach(function (sel) {
      var cur = sel.value; if (list.indexOf(cur) < 0) cur = '';
      sel.innerHTML = optHtml(list.map(function (k) { return { v: k, t: STAT_NAME[k] }; }), cur, '부옵션 선택');
      sel.value = cur;
      refreshSubHint(sel);
    });
  }
  function refreshSubHint(sel) {
    var v = $('ft-subs').querySelector('[data-sub-val="' + sel.dataset.subStat + '"]'), rg = sel.value ? subRange(sel.value, $('ft-series').value) : null;
    if (v) v.placeholder = rg ? rg[0] + '~' + rg[1] : '%';
  }
  function refreshToppingForm() {
    refreshToppingSubOptions();
    setTypeActive($('ft-types'), FT.type, seriesTypes($('ft-series').value));
    refreshToppingPreview();
  }
  function refreshToppingPreview() {
    var T = TOP_BY_KEY[FT.type], series = $('ft-series').value;
    $('ft-preview').innerHTML = Icons.topping(FT.type, 44, { special: series !== NORMAL_SERIES }) +
      '<span>' + esc(T.name) + ' · ' + STAT_NAME[T.stat] + ' ' + num1(T.main) + '%</span>';
  }
  function saveTopping() {
    var series = $('ft-series').value;
    if (seriesTypes(series).indexOf(FT.type) < 0) return toast('이 시리즈에는 ' + TOP_BY_KEY[FT.type].name + ' 토핑이 없습니다.');
    var r = readSubs($('ft-subs'), 3, '부옵션', topRange(series));
    if (r.err) return toast(r.err);
    if (FT.edit) {
      var p = DB.toppings.find(function (x) { return x.id === FT.edit; });
      if (p) { p.type = FT.type; p.series = series; p.subs = fuzzSubs(r.subs, p.subs, topRange(series)); }
      toast('토핑 #' + FT.edit + ' 수정됨');
      cancelToppingEdit();
    } else {
      var qty = Math.floor(Number($('ft-qty').value) || 1);
      if (qty < 1 || qty > 999) return toast('수량은 1~999 사이로 입력하세요.');
      if (DB.toppings.length + qty > LIMITS.toppings) return toast('토핑은 최대 ' + LIMITS.toppings + '개까지 저장할 수 있습니다.');
      for (var i = 0; i < qty; i++) DB.toppings.push({ id: DB.nid.p++, type: FT.type, series: series, subs: fuzzSubs(r.subs, null, topRange(series)) });
      toast(TOP_BY_KEY[FT.type].name + ' 토핑 ' + qty + '개 추가 (총 ' + DB.toppings.length + '개)');
      clearSubVals($('ft-subs')); $('ft-qty').value = 1;
      var first = $('ft-subs').querySelector('[data-sub-val="0"]'); if (first) first.focus();
    }
    save(); FT.page = FT.edit ? FT.page : 1; renderToppingList();
  }
  function editTopping(id) {
    var p = DB.toppings.find(function (x) { return x.id === id; }); if (!p) return;
    FT.edit = id; FT.type = p.type;
    $('ft-series').value = p.series; refreshToppingSubOptions(p.subs.map(function (x) { return x[0]; })); fillSubs($('ft-subs'), p.subs);
    $('ft-title').innerHTML = '토핑 수정 <small>#' + id + '</small>';
    $('ft-save').textContent = '수정 저장'; $('ft-cancel').classList.remove('hidden'); $('ft-qty-wrap').classList.add('hidden');
    refreshToppingForm(); renderToppingList();
    if (window.innerWidth <= 1000) $('form-topping').scrollIntoView({ behavior: 'smooth' });
  }
  function cancelToppingEdit() {
    FT.edit = null;
    $('ft-title').innerHTML = '토핑 추가 <small>12강 고급</small>';
    $('ft-save').textContent = '추가'; $('ft-cancel').classList.add('hidden'); $('ft-qty-wrap').classList.remove('hidden');
    clearSubVals($('ft-subs')); renderToppingList();
  }
  function renderToppingList() {
    var fType = $('fl-t-type').value, fSer = $('fl-t-series').value, fs = readSubFilters();
    var list = DB.toppings.filter(function (p) {
      if (fType && p.type !== fType) return false;
      if (fSer === '__normal' && p.series !== NORMAL_SERIES) return false;
      if (fSer === '__special' && p.series === NORMAL_SERIES) return false;
      if (fSer && fSer[0] !== '_' && p.series !== fSer) return false;
      return matchSubFilters(p, fs);
    });
    list = sortList(list, $('fl-t-sort').value, function (p) { return TOP_INDEX[p.type]; });
    var pages = Math.max(1, Math.ceil(list.length / PAGE)); if (FT.page > pages) FT.page = pages;
    var slice = list.slice((FT.page - 1) * PAGE, FT.page * PAGE);
    $('tl-meta').innerHTML = '<span>' + list.length + '개 표시 / 전체 ' + DB.toppings.length + '개' + (fs.length ? ' · 부옵션 필터 ' + fs.length + '개 적용' : '') + '</span><span>최대 ' + LIMITS.toppings + '개</span>';
    $('tl-list').innerHTML = slice.length ? slice.map(function (p) {
      var T = TOP_BY_KEY[p.type], sp = p.series !== NORMAL_SERIES;
      return '<div class="item' + (FT.edit === p.id ? ' editing' : '') + '">' + Icons.topping(p.type, 48, { special: sp }) +
        '<div class="info"><div class="t1"><span class="idtag">#' + p.id + '</span>' + esc(T.name) + (sp ? '<span class="ser">' + esc(p.series) + '</span>' : '') + '</div>' +
        '<div class="t2">' + esc(subText(p.subs, function (k) { return STAT_NAME[k]; })) + '</div></div>' +
        '<div class="acts"><button data-edit="' + p.id + '">수정</button><button class="del" data-del="' + p.id + '">삭제</button></div></div>';
    }).join('') : '<div class="empty-list">' + (DB.toppings.length ? '조건에 맞는 토핑이 없습니다. 필터를 바꿔 보세요.' : '토핑이 없습니다. 왼쪽에서 추가하세요.') + '</div>';
    pager($('tl-pager'), list.length, FT.page, function (pg) { FT.page = pg; renderToppingList(); });
  }

  /* =================== 타르트 =================== */
  var FA = { type: 'raspberry', edit: null, page: 1 };
  function initTartForm() {
    typePicker($('fa-types'), function (t) { FA.type = t; refreshTartForm(); }, function (k) { return Icons.tart(k, 48); });
    $('fa-opt').innerHTML = optHtml(TART_OPTIONS, '', '고유옵션 선택');
    var form = $('fa-types').closest('.inv-form');
    form.addEventListener('input', refreshTartPreview);
    form.addEventListener('change', refreshTartPreview);
    $('fa-save').onclick = saveTart;
    $('fa-cancel').onclick = cancelTartEdit;
    enterNav(form, saveTart);
    $('fl-a-type').innerHTML = optHtml(TOPPINGS.map(function (t) { return { v: t.key, t: t.name + ' 타르트' }; }), '', '모든 종류');
    $('fl-a-opt').innerHTML = optHtml(TART_OPTIONS, '', '모든 고유옵션');
    ['fl-a-type', 'fl-a-opt', 'fl-a-sort'].forEach(function (id) { $(id).onchange = function () { FA.page = 1; renderTartList(); }; });
    refreshTartForm();
  }
  function refreshTartForm() {
    setTypeActive($('fa-types'), FA.type);
    var T = TOP_BY_KEY[FA.type];
    $('fa-main-label').textContent = '주옵션: ' + STAT_NAME[T.stat] + ' (%) · 참고 ' + num1(T.tartRange[0]) + '~' + num1(T.tartRange[1]);
    refreshTartPreview();
  }
  function refreshTartPreview() {
    var T = TOP_BY_KEY[FA.type], v = parseVal($('fa-main').value, true);
    $('fa-preview').innerHTML = Icons.tart(FA.type, 46) + '<span>' + esc(T.name) + ' 타르트' + (v != null && !isNaN(v) ? ' · ' + STAT_NAME[T.stat] + ' ' + num1(v) + '%' : '') + '</span>';
  }
  function saveTart() {
    var T = TOP_BY_KEY[FA.type];
    var main = parseVal($('fa-main').value);
    $('fa-main').classList.toggle('invalid', isNaN(main));
    if (isNaN(main)) return toast('주옵션 수치를 입력하세요. (예: 9.6)');
    var opt = $('fa-opt').value;
    var ov = parseVal($('fa-optval').value, true);
    if (ov !== null && isNaN(ov)) return toast('고유옵션 수치를 확인하세요.');
    var outOfRange = main < T.tartRange[0] || main > T.tartRange[1];
    var obj = { type: FA.type, main: main, opt: opt, optVal: ov };
    var prevT = FA.edit ? DB.tarts.find(function (x) { return x.id === FA.edit; }) : null;
    if (FA.edit) {
      var t = DB.tarts.find(function (x) { return x.id === FA.edit; });
      if (t) { obj.main = fuzzTartMain(main, prevT ? prevT.main : null, T); Object.assign(t, obj); }
      toast('타르트 #' + FA.edit + ' 수정됨'); cancelTartEdit();
    } else {
      var qty = Math.floor(Number($('fa-qty').value) || 1);
      if (qty < 1 || qty > 999) return toast('수량은 1~999 사이로 입력하세요.');
      if (DB.tarts.length + qty > LIMITS.tarts) return toast('타르트는 최대 ' + LIMITS.tarts + '개까지 저장할 수 있습니다.');
      for (var i = 0; i < qty; i++) DB.tarts.push(Object.assign({ id: DB.nid.t++ }, obj, { main: fuzzTartMain(main, null, T) }));
      toast(T.name + ' 타르트 ' + qty + '개 추가' + (outOfRange ? ' (참고 범위 밖 수치 — 확인해 주세요)' : ''));
      $('fa-main').value = ''; $('fa-optval').value = ''; $('fa-qty').value = 1; $('fa-main').focus();
    }
    save(); renderTartList(); refreshTartPreview();
  }
  function editTart(id) {
    var t = DB.tarts.find(function (x) { return x.id === id; }); if (!t) return;
    FA.edit = id; FA.type = t.type;
    $('fa-main').value = num1(t.main); $('fa-opt').value = t.opt || ''; $('fa-optval').value = t.optVal == null ? '' : t.optVal;
    $('fa-title').innerHTML = '타르트 수정 <small>#' + id + '</small>';
    $('fa-save').textContent = '수정 저장'; $('fa-cancel').classList.remove('hidden'); $('fa-qty-wrap').classList.add('hidden');
    refreshTartForm(); renderTartList();
  }
  function cancelTartEdit() {
    FA.edit = null;
    $('fa-title').innerHTML = '타르트 추가 <small>10강 전설</small>';
    $('fa-save').textContent = '추가'; $('fa-cancel').classList.add('hidden'); $('fa-qty-wrap').classList.remove('hidden');
    $('fa-main').value = ''; $('fa-optval').value = ''; renderTartList(); refreshTartPreview();
  }
  function tartOptText(t) { return t.opt ? t.opt + (t.optVal != null ? ' ' + num1(t.optVal) + '%' : '') : '고유옵션 미입력'; }
  function renderTartList() {
    var fType = $('fl-a-type').value, fOpt = $('fl-a-opt').value;
    var list = DB.tarts.filter(function (t) { return (!fType || t.type === fType) && (!fOpt || t.opt === fOpt); });
    list = sortList(list, $('fl-a-sort').value, function (t) { return TOP_INDEX[t.type]; });
    var pages = Math.max(1, Math.ceil(list.length / PAGE)); if (FA.page > pages) FA.page = pages;
    var slice = list.slice((FA.page - 1) * PAGE, FA.page * PAGE);
    $('al-meta').innerHTML = '<span>' + list.length + '개 표시 / 전체 ' + DB.tarts.length + '개</span><span>최대 ' + LIMITS.tarts + '개</span>';
    $('al-list').innerHTML = slice.length ? slice.map(function (t) {
      var T = TOP_BY_KEY[t.type];
      return '<div class="item' + (FA.edit === t.id ? ' editing' : '') + '">' + Icons.tart(t.type, 54) +
        '<div class="info"><div class="t1"><span class="idtag">#' + t.id + '</span>' + esc(T.name) + ' 타르트 <span class="hint">' + STAT_NAME[T.stat] + ' ' + num1(t.main) + '%</span></div>' +
        '<div class="t2">' + esc(tartOptText(t)) + '</div></div>' +
        '<div class="acts"><button data-edit="' + t.id + '">수정</button><button class="del" data-del="' + t.id + '">삭제</button></div></div>';
    }).join('') : '<div class="empty-list">타르트가 없습니다. 왼쪽에서 추가하세요.</div>';
    pager($('al-pager'), list.length, FA.page, function (pg) { FA.page = pg; renderTartList(); });
  }

  /* =================== 비스킷 =================== */
  var FB = { edit: null, page: 1 };
  function bisLabel(k) { return biscuitSubName(k, $('fb-element').value || '해당'); }
  /* 속성에 맞게 부옵션 선택지를 다시 만든다. 무속성이면 "속성 피해 증가"를 뺀다. 선택이 지워진 줄이 있으면 true */
  function refreshBiscuitSubOptions() {
    var el = $('fb-element').value, reset = false;
    var list = biscuitSubStatsFor(el).map(function (k) { return { v: k, t: bisLabel(k) }; });
    $('fb-subs').querySelectorAll('[data-sub-stat]').forEach(function (s) {
      var cur = s.value;
      if (cur === 'el' && el === NO_ELEMENT) { cur = ''; reset = true; }
      s.innerHTML = optHtml(list, cur, '부옵션 선택');
    });
    $('fb-noel-hint').textContent = el === NO_ELEMENT ? '무속성 비스킷에는 "속성 피해 증가" 부옵션이 없습니다.' : '';
    return reset;
  }
  function initBiscuitForm() {
    $('fb-form').innerHTML = optHtml(BISCUIT_FORMS, BISCUIT_FORMS[0]);
    $('fb-element').innerHTML = optHtml(ELEMENTS.map(function (e) { return e.name; }), ELEMENTS[0].name);
    buildSubRows($('fb-subs'), 4, biscuitSubStatsFor(ELEMENTS[0].name), bisLabel);
    $('fb-element').onchange = function () {
      if (refreshBiscuitSubOptions()) toast('무속성 비스킷에는 속성 피해 증가가 없어 해당 부옵션 줄을 비웠습니다.');
      refreshBiscuitPreview();
    };
    var form = $('fb-form').closest('.inv-form');
    form.addEventListener('input', refreshBiscuitPreview);
    form.addEventListener('change', refreshBiscuitPreview);
    $('fb-save').onclick = saveBiscuit;
    $('fb-cancel').onclick = cancelBiscuitEdit;
    enterNav(form, saveBiscuit);
    $('fl-b-form').innerHTML = optHtml(BISCUIT_FORMS, '', '모든 형태');
    $('fl-b-element').innerHTML = optHtml(ELEMENTS.map(function (e) { return e.name; }), '', '모든 속성');
    ['fl-b-form', 'fl-b-element', 'fl-b-sort'].forEach(function (id) { $(id).onchange = function () { FB.page = 1; renderBiscuitList(); }; });
    refreshBiscuitPreview();
  }
  function refreshBiscuitPreview() {
    $('fb-preview').innerHTML = Icons.biscuit($('fb-form').value, $('fb-element').value, 42) + '<span>' + esc($('fb-element').value + ' ' + $('fb-form').value) + ' 비스킷</span>';
  }
  function saveBiscuit() {
    var r = readSubs($('fb-subs'), 4, '부옵션');
    if (r.err) return toast(r.err);
    var obj = { name: $('fb-name').value.trim(), form: $('fb-form').value, element: $('fb-element').value, subs: r.subs };
    if (obj.element === NO_ELEMENT && r.subs.some(function (s) { return s[0] === 'el'; })) return toast('무속성 비스킷에는 속성 피해 증가를 넣을 수 없습니다.');
    if (FB.edit) {
      var b = DB.biscuits.find(function (x) { return x.id === FB.edit; });
      if (b) Object.assign(b, obj, { subs: fuzzSubs(r.subs, b.subs, null) });
      toast('비스킷 #' + FB.edit + ' 수정됨'); cancelBiscuitEdit();
    } else {
      var qty = Math.floor(Number($('fb-qty').value) || 1);
      if (qty < 1 || qty > 999) return toast('수량은 1~999 사이로 입력하세요.');
      if (DB.biscuits.length + qty > LIMITS.biscuits) return toast('비스킷은 최대 ' + LIMITS.biscuits + '개까지 저장할 수 있습니다.');
      for (var i = 0; i < qty; i++) DB.biscuits.push(Object.assign({ id: DB.nid.b++ }, obj, { subs: fuzzSubs(obj.subs, null, null) }));
      toast('비스킷 ' + qty + '개 추가 (총 ' + DB.biscuits.length + '개)');
      clearSubVals($('fb-subs')); $('fb-qty').value = 1; $('fb-name').value = '';
    }
    save(); renderBiscuitList();
  }
  function editBiscuit(id) {
    var b = DB.biscuits.find(function (x) { return x.id === id; }); if (!b) return;
    FB.edit = id;
    $('fb-name').value = b.name || ''; $('fb-form').value = b.form; $('fb-element').value = b.element;
    refreshBiscuitSubOptions(); fillSubs($('fb-subs'), b.subs);
    $('fb-title').innerHTML = '비스킷 수정 <small>#' + id + '</small>';
    $('fb-save').textContent = '수정 저장'; $('fb-cancel').classList.remove('hidden'); $('fb-qty-wrap').classList.add('hidden');
    refreshBiscuitPreview(); renderBiscuitList();
  }
  function cancelBiscuitEdit() {
    FB.edit = null;
    $('fb-title').innerHTML = '비스킷 추가 <small>30강 전설 · 기본 공격력 30% / 체력 35%</small>';
    $('fb-save').textContent = '추가'; $('fb-cancel').classList.add('hidden'); $('fb-qty-wrap').classList.remove('hidden');
    clearSubVals($('fb-subs')); $('fb-name').value = ''; renderBiscuitList();
  }
  function renderBiscuitList() {
    var fForm = $('fl-b-form').value, fEl = $('fl-b-element').value;
    var list = DB.biscuits.filter(function (b) { return (!fForm || b.form === fForm) && (!fEl || b.element === fEl); });
    list = sortList(list, $('fl-b-sort').value, function (b) { return BISCUIT_FORMS.indexOf(b.form); });
    var pages = Math.max(1, Math.ceil(list.length / PAGE)); if (FB.page > pages) FB.page = pages;
    var slice = list.slice((FB.page - 1) * PAGE, FB.page * PAGE);
    $('bl-meta').innerHTML = '<span>' + list.length + '개 표시 / 전체 ' + DB.biscuits.length + '개</span><span>최대 ' + LIMITS.biscuits + '개</span>';
    $('bl-list').innerHTML = slice.length ? slice.map(function (b) {
      return '<div class="item' + (FB.edit === b.id ? ' editing' : '') + '">' + Icons.biscuit(b.form, b.element, 46) +
        '<div class="info"><div class="t1"><span class="idtag">#' + b.id + '</span>' + esc(b.element + ' ' + b.form) + (b.name ? ' <span class="hint">' + esc(b.name) + '</span>' : '') + '</div>' +
        '<div class="t2">' + esc(subText(b.subs, function (k) { return biscuitSubName(k, b.element); })) + '</div></div>' +
        '<div class="acts"><button data-edit="' + b.id + '">수정</button><button class="del" data-del="' + b.id + '">삭제</button></div></div>';
    }).join('') : '<div class="empty-list">비스킷이 없습니다. 왼쪽에서 추가하세요.</div>';
    pager($('bl-pager'), list.length, FB.page, function (pg) { FB.page = pg; renderBiscuitList(); });
  }

  /* =================== 쿠키(전투 유형) =================== */
  function koSort(a, b) { return a.localeCompare(b, 'ko'); }
  function noSpace(s) { return String(s).replace(/\s+/g, '').toLowerCase(); }
  function isCustomCookie(c) { return COOKIE_LIST.indexOf(c) < 0 && DB.customCookies.indexOf(c) >= 0; }
  function isKnownCookie(c) { return !!c && (COOKIE_LIST.indexOf(c) >= 0 || DB.customCookies.indexOf(c) >= 0); }
  function allCookies() {
    return COOKIE_LIST.concat(DB.customCookies.filter(function (c) { return COOKIE_LIST.indexOf(c) < 0; })).sort(koSort);
  }
  /* 쿠키의 전투 유형(=비스킷 형태). 사용자 지정 > 내장 기본값. 없으면 '' */
  function formOf(c) {
    var f = DB.cookieForms[c] || COOKIE_FORMS[c] || '';
    return BISCUIT_FORMS.indexOf(f) >= 0 ? f : '';
  }
  function renderCookieDatalist() {
    $('cookie-list').innerHTML = allCookies().map(function (c) { return '<option value="' + esc(c) + '">'; }).join('');
  }

  /* =================== 추천 =================== */
  var worker = null, running = false, lastRes = null, lastInput = null, shown = 0, formWasAuto = false;
  function initRecommend() {
    renderCookieDatalist();
    $('rec-form').innerHTML = optHtml(BISCUIT_FORMS, '', '형태 선택');
    $('rec-element').innerHTML = optHtml(ELEMENTS.map(function (e) { return e.name; }), DB.prefs.element || '', '속성 상관없음');
    $('rec-tartopt').innerHTML = optHtml(TART_OPTIONS, DB.prefs.tartOpt || '', '고유옵션 상관없음');
    $('rec-onlynormal').checked = !!DB.prefs.onlyNormal;
    $('target-grid').innerHTML = STATS.map(function (s) {
      return '<label class="target-item" data-k="' + s.key + '"><span>' + s.name + '</span><input data-target="' + s.key + '" type="text" inputmode="decimal" placeholder="–" autocomplete="off"></label>';
    }).join('');
    STATS.forEach(function (s) {
      var v = DB.prefs.targets && DB.prefs.targets[s.key];
      if (v != null) document.querySelector('[data-target="' + s.key + '"]').value = v;
    });
    markTargets();
    $('target-grid').addEventListener('input', function () { markTargets(); saveRecPrefs(); });
    $('rec-cookie').value = DB.prefs.cookie || '';
    onCookieChange();
    $('rec-cookie').addEventListener('change', function () { onCookieChange(); saveRecPrefs(); });
    $('rec-cookie').addEventListener('input', function () { onCookieChange(); if (isKnownCookie(this.value.trim())) saveRecPrefs(); });
    $('rec-form').onchange = function () {
      // 전투 유형이 아직 없는 쿠키는 한 번 고른 형태를 기억한다 (자동 선택된 쿠키는 칸이 잠겨 있어 바꿀 수 없음)
      var c = $('rec-cookie').value.trim();
      if (isKnownCookie(c) && this.value && !this.disabled) { DB.cookieForms[c] = this.value; save(); onCookieChange(); }
    };
    ['rec-element', 'rec-tartopt', 'rec-onlynormal'].forEach(function (id) { $(id).addEventListener('change', saveRecPrefs); });
    $('btn-target-clear').onclick = function () {
      document.querySelectorAll('[data-target]').forEach(function (i) { i.value = ''; });
      markTargets(); saveRecPrefs();
    };
    $('btn-recommend').onclick = runRecommend;
    $('btn-cancel').onclick = cancelRun;
    $('target-grid').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); runRecommend(); }
    });
  }
  function markTargets() {
    document.querySelectorAll('.target-item').forEach(function (l) {
      var inp = l.querySelector('input'), v = parseVal(inp.value, true);
      l.classList.toggle('on', v != null && !isNaN(v));
      inp.classList.toggle('invalid', v != null && isNaN(v));
    });
  }
  function saveRecPrefs() {
    var t = {};
    document.querySelectorAll('[data-target]').forEach(function (i) { if (i.value.trim() !== '') t[i.dataset.target] = i.value.trim(); });
    DB.prefs.targets = t;
    DB.prefs.cookie = $('rec-cookie').value;
    DB.prefs.element = $('rec-element').value;
    DB.prefs.tartOpt = $('rec-tartopt').value;
    DB.prefs.onlyNormal = $('rec-onlynormal').checked;
    save();
  }
  /* 쿠키가 바뀌면: 착용 가능한 특별토핑 안내 + 전투 유형에 맞는 비스킷 형태 자동 선택 */
  function onCookieChange() {
    var c = $('rec-cookie').value.trim();
    var known = isKnownCookie(c), inList = COOKIE_LIST.indexOf(c) >= 0, custom = isCustomCookie(c);
    var series = allowedSeriesFor(inList ? c : '', false).filter(function (s) { return s !== NORMAL_SERIES; });
    $('rec-series-hint').innerHTML = !c ? '쿠키를 고르면 착용 가능한 특별토핑이 표시됩니다.' :
      inList ? '착용 가능 특별토핑: <b>' + esc(series.join(', ')) + '</b>' :
      custom ? '직접 추가한 쿠키입니다. 일반 토핑과 "모두의 긍지가 담긴" 토핑만 사용합니다. (설정 > 새 특별 토핑 추가에서 이 쿠키가 쓸 수 있는 시리즈를 정할 수 있어요)' :
      '목록에 없는 쿠키입니다. 일반 토핑과 "모두의 긍지가 담긴" 토핑만 사용합니다. (설정 > 쿠키 관리에서 추가할 수 있어요)';

    var sel = $('rec-form'), f = known ? formOf(c) : '', auto = known && !!f;
    if (auto) sel.value = f;
    else if (known || formWasAuto) sel.value = '';      // 이전 쿠키의 자동 선택이 남지 않게 비운다
    sel.disabled = auto;
    formWasAuto = auto;
    $('rec-form-auto').classList.toggle('hidden', !auto);
    $('rec-form-hint').innerHTML = auto ? '전투 유형 <b>' + esc(f) + '</b> → 이 형태의 비스킷만 사용합니다. (바꾸려면 설정 > 쿠키 관리)' :
      known ? '이 쿠키의 전투 유형이 아직 없습니다. 형태를 한 번 고르면 기억합니다. (설정 > 쿠키 관리에서도 지정 가능)' :
      c ? '목록에 없는 쿠키입니다. 비스킷 형태를 직접 고르세요.' :
      '쿠키를 고르면 전투 유형에 맞는 비스킷 형태가 자동으로 정해집니다.';
  }
  function cancelRun() {
    if (worker) { worker.terminate(); worker = null; }
    running = false; setRunning(false); toast('계산을 중지했습니다.');
  }
  function setRunning(on) {
    $('btn-recommend').disabled = on;
    $('rec-progress').classList.toggle('hidden', !on);
    if (on) { $('rec-bar').style.width = '0'; $('rec-progress-text').textContent = '계산 준비 중…'; }
  }
  function runRecommend() {
    if (running) return;
    var targets = {}, bad = null;
    document.querySelectorAll('[data-target]').forEach(function (i) {
      var v = parseVal(i.value, true);
      if (v === null) return;
      if (isNaN(v)) bad = STAT_NAME[i.dataset.target]; else targets[i.dataset.target] = v;
    });
    if (bad) return toast(bad + ' 목표 수치를 확인하세요.');
    if (!Object.keys(targets).length) return toast('목표 수치를 하나 이상 입력하세요.');
    var cookie = $('rec-cookie').value.trim();
    var form = $('rec-form').value;
    if (!form) return toast(isKnownCookie(cookie) ? '이 쿠키의 전투 유형(비스킷 형태)을 선택하세요. 설정 > 쿠키 관리에서도 지정할 수 있습니다.' : '쿠키를 고르거나 비스킷 형태를 선택하세요.');
    if (DB.toppings.length < 5 || !DB.tarts.length || !DB.biscuits.length) return toast('토핑 5개 이상, 타르트·비스킷 1개 이상을 먼저 입력하세요.');
    var input = {
      toppings: DB.toppings, tarts: DB.tarts, biscuits: DB.biscuits,
      cookie: COOKIE_LIST.indexOf(cookie) >= 0 ? cookie : '',
      customSeries: DB.customSeries,                       // 계산용 Worker 도 같은 시리즈 목록을 쓰게 함께 보낸다
      onlyNormal: $('rec-onlynormal').checked, form: form,
      bisElement: $('rec-element').value, tartOpt: $('rec-tartopt').value,
      targets: targets, maxResults: Number(DB.prefs.max) || 30, timeLimit: Number(DB.prefs.time) || 15000
    };
    lastInput = input; running = true; setRunning(true);
    var t0 = Date.now();
    function onProg(p) {
      var frac = Math.min(1, (Date.now() - t0) / input.timeLimit);
      $('rec-bar').style.width = Math.round(frac * 100) + '%';
      var label = p.phase === 0 ? '정확히 일치하는 조합 전수 탐색 중 · 구성 ' + p.done + '/' + p.total
        : p.phase === 1 ? '장비를 바꿔 가며 맞춰 보는 중' : '가장 가까운 조합 확인 중 · 구성 ' + p.done + '/' + p.total;
      $('rec-progress-text').textContent = label + ' · 정확 일치 ' + p.found + '개';
    }
    function onDone(res) {
      running = false; worker = null; setRunning(false);
      renderResults(res, input);
    }
    try {
      worker = new Worker('js/worker.js?v=' + APP_VERSION);
      worker.onmessage = function (e) {
        if (e.data.type === 'progress') onProg(e.data.p);
        else if (e.data.type === 'done') { worker.terminate(); onDone(e.data.res); }
      };
      worker.onerror = function (e) {
        e.preventDefault(); worker && worker.terminate(); worker = null;
        runOnMain(input, onProg, onDone);
      };
      worker.postMessage(input);
    } catch (e) {
      runOnMain(input, onProg, onDone);
    }
  }
  function runOnMain(input, onProg, onDone) {
    $('rec-progress-text').textContent = '계산 중… (이 환경에서는 화면이 잠시 멈출 수 있습니다)';
    setTimeout(function () {
      var res;
      try { res = solve(input, onProg); } catch (err) { res = { error: '계산 중 오류: ' + err.message }; }
      onDone(res);
    }, 50);
  }

  /* ---------- 결과 표시 ---------- */
  function findById(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function renderResults(res, input) {
    var out = $('rec-output');
    lastRes = res; shown = 0;
    if (res.error) { out.innerHTML = '<div class="summary warn">' + esc(res.error) + '</div>'; return; }
    var n = res.results.length, sec = (res.elapsed / 1000).toFixed(1);
    var h;
    if (res.exact) {
      var exactN = res.results.filter(function (r) { return r.err === 0; }).length;
      h = '<div class="summary good">목표와 <b>정확히 일치</b>하는 조합 <b>' + exactN + '개</b>를 찾았습니다. (' + sec + '초)' +
        (res.capped ? '<div class="ranges">결과가 많아 ' + n + '개까지만 표시합니다. 목표 스탯을 더 넣으면 좁혀집니다.</div>' :
          (res.exactComplete ? '<div class="ranges">가능한 모든 조합을 확인했습니다.</div>' : '<div class="ranges">시간 제한으로 일부 조합만 확인했습니다. 더 있을 수 있습니다.</div>')) + '</div>';
    } else if (n) {
      h = '<div class="summary warn">정확히 일치하는 조합이 ' + (res.exactComplete ? '<b>없습니다</b>(전체 확인 완료).' : '시간 안에 <b>발견되지 않았습니다</b>.') +
        ' 대신 오차가 가장 작은 조합 <b>' + n + '개</b>를 보여드립니다. (' + sec + '초' + (res.nearComplete ? ', 최적 확인' : ', 시간 제한 내 최선') + ')' +
        rangeText(res) + '</div>';
    } else {
      h = '<div class="summary warn">조건에 맞는 조합을 찾지 못했습니다. 시간 제한을 늘리거나 목표를 조정해 보세요.' + rangeText(res) + '</div>';
    }
    out.innerHTML = h + '<div id="result-list"></div><div class="btn-row hidden" id="more-wrap"><button class="btn ghost big" id="btn-more">결과 더 보기</button></div>';
    $('btn-more').onclick = function () { showMore(input); };
    showMore(input);
    if (window.innerWidth <= 1000) out.scrollIntoView({ behavior: 'smooth' });
  }
  function rangeText(res) {
    if (!res.ranges) return '';
    return '<div class="ranges">참고 · 보유 장비로 가능한 대략적 범위: ' + res.ranges.map(function (r) {
      return STAT_NAME[r.key] + ' ' + fmt1(r.min) + '~' + fmt1(r.max);
    }).join(', ') + '</div>';
  }
  function showMore(input) {
    var list = $('result-list'), step = 8, res = lastRes;
    var html = '';
    for (var i = shown; i < Math.min(res.results.length, shown + step); i++) html += resultCard(res.results[i], i, input, res.targets);
    list.insertAdjacentHTML('beforeend', html);
    shown = Math.min(res.results.length, shown + step);
    $('more-wrap').classList.toggle('hidden', shown >= res.results.length);
  }
  function starSvg() {
    var pts = [];
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 62 : 136;
      pts.push((140 + Math.cos(a) * r).toFixed(1) + ',' + (140 + Math.sin(a) * r).toFixed(1));
    }
    return '<svg class="star-bg" viewBox="0 0 280 280"><defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9b877"/><stop offset="1" stop-color="#b9783a"/></linearGradient></defs>' +
      '<polygon points="' + pts.join(' ') + '" fill="url(#sg)" stroke="#8a5222" stroke-width="4" stroke-linejoin="round"/>' +
      '<circle cx="140" cy="140" r="52" fill="#a8652c" opacity=".35"/></svg>';
  }
  function resultCard(r, idx, input, targetKeys) {
    var tops = r.tops.map(function (id) { return findById(DB.toppings, id); });
    if (tops.length === 5) tops = [0, 4, 1, 3, 2].map(function (i) { return tops[i]; });   // 표시 순서: 1,5,2,4,3 → 토핑1~5
    var tart = findById(DB.tarts, r.tart), bis = findById(DB.biscuits, r.bis);
    if (tops.some(function (x) { return !x; }) || !tart || !bis) return '<div class="result"><div class="result-head">#' + (idx + 1) + ' (장비가 변경되어 표시할 수 없습니다. 다시 추천 받으세요)</div></div>';
    var calc = calcBuild(tops, tart, bis);
    var targets = input.targets;
    // 별 모양 배치: 위에서 시계 방향 5칸 + 가운데 타르트
    var slots = '';
    tops.forEach(function (p, i) {
      var a = -Math.PI / 2 + i * 2 * Math.PI / 5;
      var x = 140 + Math.cos(a) * 98, y = 140 + Math.sin(a) * 98;
      slots += '<div class="slot" style="left:' + x.toFixed(0) + 'px;top:' + y.toFixed(0) + 'px">' + Icons.topping(p.type, 64, { special: p.series !== NORMAL_SERIES }) + '<span class="tag">#' + p.id + '</span></div>';
    });
    slots += '<div class="slot center" style="left:140px;top:140px">' + Icons.tart(tart.type, 84) + '<span class="tag">타르트 #' + tart.id + '</span></div>';
    // 장착 효과 패널
    var rows = STATS.map(function (s) {
      var i = STAT_INDEX[s.key], v = calc.total[i], isT = targets[s.key] !== undefined;
      var shownV = v === 0 ? '-' : fmt1(v) + '%';
      var cls = '', extra = '';
      if (isT) {
        var diff = toTenths(v) - Math.round(targets[s.key] * 10);
        cls = diff === 0 ? 'target' : 'miss';
        if (diff !== 0) extra = '<small>목표 ' + num1(targets[s.key]) + ' (' + (diff > 0 ? '+' : '') + (diff / 10).toFixed(1) + ')</small>';
      }
      return '<div class="stat-row ' + cls + '"><span class="n">' + s.name + '</span><span class="vv"><span class="v">' + shownV + '</span>' + extra + '</span></div>';
    }).join('');
    var tartUniq = tart.opt ? esc(tart.opt) + (tart.optVal != null ? ' ' + num1(tart.optVal) + '%' : '') : '-';
    var elSubs = bis.subs.filter(function (s) { return s[0] === 'el'; });
    var elTotal = elSubs.reduce(function (a, s) { return a + toInt(s[1]); }, 0);
    var bisUniq = elSubs.length ? esc(bis.element + ' 속성 피해 증가 ' + fmt1(elTotal) + '%') : '-';
    var badge = r.err === 0 ? '<span class="badge ok">정확 일치</span>' : '<span class="badge near">오차 합 ' + (r.err / 10).toFixed(1) + '%p</span>';
    var setTxt = calc.setInfo.filter(function (s) { return s.step; }).map(function (s) {
      var T = TOP_BY_KEY[s.type]; return T.name + ' ' + s.count + '개(' + s.step + '세트) ' + STAT_NAME[T.stat] + ' +' + num1(s.bonus) + '%';
    }).join(' · ') || '세트 효과 없음';

    return '<div class="result">' +
      '<div class="result-head"><span class="rank">추천 ' + (idx + 1) + '</span>' + badge + '</div>' +
      '<div class="result-body">' +
        '<div class="equip-col"><div class="star">' + starSvg() + slots + '</div>' +
          '<div class="bis-card">' + Icons.biscuit(bis.form, bis.element, 52) + '<div><b>비스킷 #' + bis.id + ' · ' + esc(bis.element + ' ' + bis.form) + '</b>' +
          '<small>' + esc(bis.name ? bis.name + ' · ' : '') + esc(subText(bis.subs, function (k) { return biscuitSubName(k, bis.element); })) + '</small></div></div>' +
        '</div>' +
        '<div><div class="statpanel"><h3>전체 장착 효과</h3><div class="stat-grid">' + rows + '</div></div>' +
          '<div class="uniq"><div><h4>토핑 타르트 고유 옵션</h4><p>' + tartUniq + '</p></div><div><h4>비스킷 고유옵션</h4><p>' + bisUniq + '</p></div></div>' +
          '<div class="hint" style="margin-top:8px">세트: ' + esc(setTxt) + '</div></div>' +
      '</div>' +
      '<details class="detail"><summary>장비 목록 · 계산 내역 보기</summary><div class="detail-body">' +
        itemsTable(tops, tart, bis) + breakdownTable(calc, targetKeys) +
      '</div></details></div>';
  }
  function itemsTable(tops, tart, bis) {
    var h = '<table class="items"><tr><th>구분</th><th>ID</th><th>종류</th><th>주옵션</th><th>부옵션</th></tr>';
    tops.forEach(function (p, i) {
      var T = TOP_BY_KEY[p.type];
      h += '<tr><td>토핑 ' + (i + 1) + '</td><td class="idtag">#' + p.id + '</td><td><span class="mini">' + Icons.topping(p.type, 28, { special: p.series !== NORMAL_SERIES }) + '</span>' + esc(T.name) + (p.series !== NORMAL_SERIES ? ' <span class="hint">(' + esc(p.series) + ')</span>' : '') + '</td>' +
        '<td>' + STAT_NAME[T.stat] + ' ' + num1(T.main) + '%</td><td>' + esc(subText(p.subs, function (k) { return STAT_NAME[k]; })) + '</td></tr>';
    });
    var TT = TOP_BY_KEY[tart.type];
    h += '<tr><td>타르트</td><td class="idtag">#' + tart.id + '</td><td><span class="mini">' + Icons.tart(tart.type, 28) + '</span>' + esc(TT.name) + ' 타르트</td><td>' + STAT_NAME[TT.stat] + ' ' + num1(tart.main) + '%</td><td>' + esc(tartOptText(tart)) + '</td></tr>';
    h += '<tr><td>비스킷</td><td class="idtag">#' + bis.id + '</td><td><span class="mini">' + Icons.biscuit(bis.form, bis.element, 28) + '</span>' + esc(bis.element + ' ' + bis.form) + '</td><td>공격력 30.0% · 체력 35.0%</td><td>' + esc(subText(bis.subs, function (k) { return biscuitSubName(k, bis.element); })) + '</td></tr>';
    return h + '</table>';
  }
  function breakdownTable(calc, targetKeys) {
    var keys = STAT_KEYS.filter(function (k) { return calc.total[STAT_INDEX[k]] !== 0 || targetKeys.indexOf(k) >= 0; });
    var cols = [['topMain', '토핑 주옵션'], ['topSub', '토핑 부옵션'], ['tart', '타르트'], ['bisBase', '비스킷 기본'], ['bisSub', '비스킷 부옵션'], ['set', '세트 효과']];
    var h = '<table class="breakdown" style="margin-top:12px"><tr><th>장착 효과</th>' + cols.map(function (c) { return '<th>' + c[1] + '</th>'; }).join('') + '<th>합계</th></tr>';
    keys.forEach(function (k) {
      var i = STAT_INDEX[k];
      h += '<tr><td>' + STAT_NAME[k] + '</td>' + cols.map(function (c) { var v = calc.parts[c[0]][i]; return '<td>' + (v ? fmt1(v) : '·') + '</td>'; }).join('') + '<td><b>' + fmt1(calc.total[i]) + '</b></td></tr>';
    });
    return h + '</table><p class="hint">내부 계산은 소수 둘째 자리까지 정확히 더한 뒤, 표시할 때만 소수 첫째 자리로 반올림합니다.</p>';
  }

  /* =================== 설정·백업 =================== */
  function renderStorage() {
    var el = $('storage-info'); if (!el) return;
    var s = localStorage.getItem(STORE_KEY) || '';
    var kb = Math.round(s.length * 2 / 1024);
    el.innerHTML = '보유 장비: 토핑 ' + DB.toppings.length + ' / ' + LIMITS.toppings + ' · 타르트 ' + DB.tarts.length + ' / ' + LIMITS.tarts + ' · 비스킷 ' + DB.biscuits.length + ' / ' + LIMITS.biscuits +
      '<br>브라우저 저장 용량 약 ' + kb.toLocaleString() + 'KB 사용 (최대치 입력 시 약 1~2MB, 한도 약 5MB)';
  }

  /* ----- 새 특별 토핑 시리즈 (설정) ----- */
  var CS = { cookies: [], edit: null };        // 입력 중인 쿠키 목록 / 수정 중인 시리즈 이름
  function csRenderChips() {
    var all = $('cs-all').checked;
    $('cs-cookie-row').classList.toggle('hidden', all);
    $('cs-chips').classList.toggle('hidden', all);
    $('cs-chips').innerHTML = CS.cookies.length ? CS.cookies.map(function (c, i) {
      return '<span class="chip">' + esc(c) + '<button type="button" data-cs-rm="' + i + '" aria-label="' + esc(c) + ' 빼기">×</button></span>';
    }).join('') : '<span class="cs-empty">착용 가능한 쿠키를 추가하세요.</span>';
  }
  /* 쉼표/줄바꿈으로 여러 이름을 한 번에 넣을 수 있다. 목록에 있는 쿠키는 띄어쓰기 차이를 목록 표기로 맞춘다 */
  function csAddCookies(raw) {
    var parts = String(raw).split(/[,\n]/).map(function (x) { return x.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
    if (!parts.length) return;
    var known = allCookies(), unknown = [];
    parts.forEach(function (c) {
      var k = known.filter(function (x) { return noSpace(x) === noSpace(c); })[0], name = k || c;
      if (CS.cookies.some(function (x) { return noSpace(x) === noSpace(name); })) return;
      if (!k) unknown.push(c);
      CS.cookies.push(name);
    });
    $('cs-cookie').value = '';
    csRenderChips();
    if (unknown.length) toast('목록에 없는 쿠키: ' + unknown.join(', ') + ' — 이름이 맞는지 확인하세요. (새 쿠키로 등록됩니다)');
    $('cs-cookie').focus();
  }
  function csReset() {
    CS.edit = null; CS.cookies = [];
    $('cs-name').value = ''; $('cs-name').disabled = false; $('cs-all').checked = false; $('cs-cookie').value = '';
    $('cs-save').textContent = '시리즈 추가'; $('cs-cancel').classList.add('hidden');
    csRenderChips(); renderCustomSeriesList();
  }
  function csSave() {
    var name = $('cs-name').value.replace(/\s+/g, ' ').trim(), all = $('cs-all').checked;
    if (!name) return toast('시리즈 이름을 입력하세요.');
    if (!CS.edit) {
      if (name[0] === '_') return toast('이름은 _ 로 시작할 수 없습니다.');
      if (name === NORMAL_SERIES || SERIES.some(function (s) { return noSpace(s.name) === noSpace(name); })) return toast('이미 있는 시리즈 이름입니다: ' + name);
    }
    if (!all && $('cs-cookie').value.trim()) csAddCookies($('cs-cookie').value);       // 적다 만 쿠키 이름도 함께 넣는다
    if (!all && !CS.cookies.length) return toast('착용 가능한 쿠키를 하나 이상 추가하거나 "모든 쿠키 착용 가능"을 선택하세요.');
    var c = all ? 'ALL' : CS.cookies.slice();
    if (CS.edit) {
      var s = DB.customSeries.find(function (x) { return x.n === CS.edit; });
      if (s) s.c = c;
      toast('"' + CS.edit + '" 수정됨');
    } else {
      DB.customSeries.push({ n: name, c: c });
      toast('"' + name + '" 추가됨 · 토핑 탭 시리즈 선택 맨 위에 있어요');
    }
    csReset(); save(); onSeriesChanged();
  }
  function csEdit(name) {
    var s = DB.customSeries.find(function (x) { return x.n === name; }); if (!s) return;
    CS.edit = name; CS.cookies = s.c === 'ALL' ? [] : s.c.slice();
    $('cs-name').value = name; $('cs-name').disabled = true; $('cs-all').checked = s.c === 'ALL'; $('cs-cookie').value = '';
    $('cs-save').textContent = '수정 저장'; $('cs-cancel').classList.remove('hidden');
    csRenderChips(); renderCustomSeriesList();
    $('cs-name').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function csDelete(name) {
    var idx = DB.customSeries.findIndex(function (x) { return x.n === name; }); if (idx < 0) return;
    var n = DB.toppings.filter(function (p) { return p.series === name; }).length;
    if (n) return toast('"' + name + '" 토핑이 ' + n + '개 있어 지울 수 없습니다. 토핑 탭에서 이 시리즈 토핑을 먼저 지워 주세요.');
    var removed = DB.customSeries.splice(idx, 1)[0];
    if (CS.edit === name) csReset();
    save(); onSeriesChanged();
    toast('"' + name + '" 삭제됨', { label: '되돌리기', fn: function () {
      DB.customSeries.splice(Math.min(idx, DB.customSeries.length), 0, removed); save(); onSeriesChanged();
    } });
  }
  function renderCustomSeriesList() {
    var list = DB.customSeries.slice().reverse();
    $('cs-list').innerHTML = list.length ? list.map(function (s) {
      var n = DB.toppings.filter(function (p) { return p.series === s.n; }).length;
      return '<div class="cs-item' + (CS.edit === s.n ? ' editing' : '') + '" data-n="' + esc(s.n) + '">' +
        '<div class="t1">' + esc(s.n) + '<small>보유 토핑 ' + n + '개 · ' + (s.c === 'ALL' ? '모든 쿠키' : '쿠키 ' + s.c.length + '명') + '</small></div>' +
        '<div class="t2">' + (s.c === 'ALL' ? '모든 쿠키가 착용할 수 있습니다.' : esc(s.c.join(', '))) + '</div>' +
        '<div class="acts"><button type="button" data-cs-edit>쿠키 수정</button><button type="button" class="del" data-cs-del>삭제</button></div></div>';
    }).join('') : '<div class="cs-none">아직 추가한 새 특별 토핑이 없습니다.</div>';
  }
  /* 시리즈 목록이 바뀐 뒤 화면 갱신(토핑 탭 시리즈 선택·필터, 추천 탭 쿠키 안내, 쿠키 목록) */
  function onSeriesChanged() {
    applyCustomSeries(DB.customSeries);
    renderSeriesOptions(); refreshToppingForm(); renderToppingList();
    renderCustomSeriesList();
    renderCookieDatalist(); renderCookieManager(); onCookieChange();
  }
  function initSeriesManager() {
    $('cs-all').onchange = csRenderChips;
    $('cs-cookie-add').onclick = function () { csAddCookies($('cs-cookie').value); };
    $('cs-cookie').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); csAddCookies(this.value); } });
    $('cs-name').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); $('cs-cookie').focus(); } });
    $('cs-chips').addEventListener('click', function (e) {
      var b = e.target.closest('[data-cs-rm]'); if (!b) return;
      CS.cookies.splice(Number(b.dataset.csRm), 1); csRenderChips();
    });
    $('cs-save').onclick = csSave;
    $('cs-cancel').onclick = csReset;
    $('cs-list').addEventListener('click', function (e) {
      var item = e.target.closest('.cs-item'); if (!item) return;
      if (e.target.closest('[data-cs-edit]')) csEdit(item.dataset.n);
      else if (e.target.closest('[data-cs-del]')) csDelete(item.dataset.n);
    });
    csRenderChips(); renderCustomSeriesList();
  }

  /* ----- 쿠키 관리 (설정) ----- */
  var CM = { q: '', unset: false };
  function updateCookieCount() {
    var list = allCookies(), setN = list.filter(function (c) { return !!formOf(c); }).length;
    $('cm-count').textContent = '전체 ' + list.length + '개 · 지정 ' + setN + '개 · 미지정 ' + (list.length - setN) + '개';
  }
  function renderCookieManager() {
    var q = noSpace(CM.q);
    var shownList = allCookies().filter(function (c) {
      if (q && noSpace(c).indexOf(q) < 0) return false;
      if (CM.unset && formOf(c)) return false;
      return true;
    });
    updateCookieCount();
    $('cm-list').innerHTML = shownList.length ? shownList.map(function (c) {
      var f = formOf(c), cu = isCustomCookie(c);
      return '<div class="cm-item' + (cu ? ' has-del' : '') + '" data-c="' + esc(c) + '"><span class="nm" title="' + esc(c) + '">' + esc(c) + (cu ? '<em>추가</em>' : '') + '</span>' +
        '<select data-cm-form class="' + (f ? '' : 'unset') + '" aria-label="' + esc(c) + ' 전투 유형">' + optHtml(BISCUIT_FORMS, f, '미지정') + '</select>' +
        (cu ? '<button type="button" data-cm-del>삭제</button>' : '') + '</div>';
    }).join('') : '<div class="cm-empty">' + (CM.unset && !q ? '모든 쿠키의 전투 유형이 지정되어 있습니다.' : '조건에 맞는 쿠키가 없습니다.') + '</div>';
  }
  function addCookie() {
    var name = $('cm-name').value.replace(/\s+/g, ' ').trim(), form = $('cm-form').value;
    if (!name) return toast('쿠키 이름을 입력하세요.');
    if (!form) return toast('전투 유형을 선택하세요.');
    var dup = allCookies().filter(function (c) { return noSpace(c) === noSpace(name); })[0];
    if (dup) return toast('이미 있는 쿠키입니다: ' + dup + ' (아래 목록에서 전투 유형을 바꿀 수 있어요)');
    DB.customCookies.push(name); DB.cookieForms[name] = form; save();
    $('cm-name').value = ''; $('cm-search').value = name; CM.q = name; $('cm-unset').checked = false; CM.unset = false;
    renderCookieManager(); renderCookieDatalist(); onCookieChange();
    toast('"' + name + '" 추가됨 · 전투 유형 ' + form);
  }
  function deleteCookie(c) {
    var idx = DB.customCookies.indexOf(c); if (idx < 0) return;
    var prevForm = DB.cookieForms[c];
    DB.customCookies.splice(idx, 1); delete DB.cookieForms[c]; save();
    renderCookieManager(); renderCookieDatalist(); onCookieChange();
    toast('"' + c + '" 삭제됨', { label: '되돌리기', fn: function () {
      DB.customCookies.splice(Math.min(idx, DB.customCookies.length), 0, c);
      if (prevForm) DB.cookieForms[c] = prevForm;
      save(); renderCookieManager(); renderCookieDatalist(); onCookieChange();
    } });
  }
  function initCookieManager() {
    $('cm-form').innerHTML = optHtml(BISCUIT_FORMS, '', '전투 유형 선택');
    $('cm-add').onclick = addCookie;
    $('cm-name').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); addCookie(); } });
    $('cm-search').addEventListener('input', function () { CM.q = this.value; renderCookieManager(); });
    $('cm-unset').addEventListener('change', function () { CM.unset = this.checked; renderCookieManager(); });
    $('cm-list').addEventListener('change', function (e) {
      var s = e.target.closest('[data-cm-form]'); if (!s) return;
      var c = s.closest('.cm-item').dataset.c;
      if (s.value) DB.cookieForms[c] = s.value; else delete DB.cookieForms[c];
      s.classList.toggle('unset', !s.value);
      save(); updateCookieCount(); onCookieChange();     // 목록은 다시 그리지 않는다(지정하자마자 줄이 사라지지 않게)
    });
    $('cm-list').addEventListener('click', function (e) {
      var b = e.target.closest('[data-cm-del]'); if (!b) return;
      deleteCookie(b.closest('.cm-item').dataset.c);
    });
  }

  function renderSettings() {
    renderStorage();
    $('set-time').value = String(DB.prefs.time || 15000);
    $('set-max').value = String(DB.prefs.max || 30);
    renderCustomSeriesList();
    renderCookieManager();
  }
  function initSettings() {
    $('app-version').textContent = 'v' + APP_VERSION;
    $('set-time').onchange = function () { DB.prefs.time = Number(this.value); save(); };
    $('set-max').onchange = function () { DB.prefs.max = Number(this.value); save(); };
    initSeriesManager();
    initCookieManager();
    $('btn-export').onclick = function () {
      var d = new Date(), pad = function (n) { return (n < 10 ? '0' : '') + n; };
      var name = '토핑작_백업_' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '_' + pad(d.getHours()) + pad(d.getMinutes()) + '.json';
      var blob = new Blob([JSON.stringify(pack())], { type: 'application/json' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
      toast('백업 파일을 내려받았습니다.');
    };
    $('file-import').onchange = function () {
      var f = this.files[0]; this.value = ''; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        var d;
        try { d = unpack(JSON.parse(rd.result)); } catch (e) { return toast('불러오기 실패: ' + e.message); }
        confirmBox('<h2>백업 불러오기</h2><p>토핑 ' + d.toppings.length + '개, 타르트 ' + d.tarts.length + '개, 비스킷 ' + d.biscuits.length + '개가 들어 있습니다.<br>현재 데이터를 <b>모두 교체</b>할까요?</p>').then(function (ok) {
          if (!ok) return;
          delete d.migrated; DB = d; csReset(); save(); rerenderAll(); toast('백업을 불러왔습니다.');
        });
      };
      rd.readAsText(f);
    };
    document.querySelectorAll('[data-clear]').forEach(function (b) {
      b.onclick = function () {
        var k = b.dataset.clear, label = { toppings: '토핑', tarts: '타르트', biscuits: '비스킷', all: '모든 데이터' }[k];
        confirmBox('<h2>' + label + ' 삭제</h2><p>' + label + '를 모두 삭제합니다. 되돌릴 수 없으니 필요하면 먼저 백업하세요.</p>').then(function (ok) {
          if (!ok) return;
          if (k === 'all') { DB.toppings = []; DB.tarts = []; DB.biscuits = []; DB.cookieForms = {}; DB.customCookies = []; DB.customSeries = []; DB.nid = { p: 1, t: 1, b: 1 }; csReset(); }
          else DB[k] = [];
          save(); rerenderAll(); toast(label + ' 삭제 완료');
        });
      };
    });
    $('btn-sample').onclick = function () {
      confirmBox('<h2>예시 데이터</h2><p>기능 확인용으로 무작위 토핑 300개, 타르트 30개, 비스킷 24개를 <b>추가</b>합니다. 실제 장비와 섞이지 않게 하려면 나중에 삭제하세요.</p>').then(function (ok) {
        if (!ok) return; addSample(); save(); rerenderAll(); toast('예시 데이터를 추가했습니다.');
      });
    };
    var rules = [
      '토핑: 12강 고급 기준 주옵션 — ' + TOPPINGS.map(function (t) { return t.name + ' ' + STAT_NAME[t.stat] + ' ' + num1(t.main) + '%'; }).join(', '),
      '토핑 부옵션 3개, 타르트 고유옵션 1개, 비스킷 부옵션 4개',
      '세트 효과: 같은 종류 토핑+타르트 개수가 2·3·5·6개일 때 적용(4개는 3세트 효과)',
      '타르트: 10강 전설 기준, 주옵션 수치는 개체마다 다르므로 직접 입력',
      '비스킷: 30강 전설 기준, 기본 공격력 30% · 체력 35% + 부옵션',
      '비스킷 속성: 12종 + 무속성(무속성에는 속성 피해 증가 부옵션이 없음)',
      '비스킷 속성 피해 증가는 비스킷 고유옵션 칸에 표시',
      '쿠키는 자기 전투 유형과 같은 형태의 비스킷만 장착 → 추천 탭에서 쿠키를 고르면 형태가 자동 선택',
      '특별토핑은 착용 가능한 쿠키를 골랐을 때만 추천에 사용 · 새 시리즈는 설정에서 이름과 쿠키를 추가(토핑 종류는 10종 모두 가능)',
      '계산은 소수 둘째 자리까지 정확히, 표시는 소수 첫째 자리(반올림)'
    ];
    $('rules').innerHTML = rules.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('');
  }
  function addSample() {
    var seed = Date.now() % 100000;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    function pick(a) { return a[Math.floor(rnd() * a.length)]; }
    function r1(a, b) { return Math.round((a + rnd() * (b - a)) * 10) / 10; }
    for (var i = 0; i < 300 && DB.toppings.length < LIMITS.toppings; i++) {
      var sp = rnd() < 0.15, s = sp ? pick(SERIES) : null, types = seriesTypes(sp ? s.name : NORMAL_SERIES);
      var pool = subStatsFor(sp ? s.name : NORMAL_SERIES), subs = [];
      for (var k = 0; k < 3; k++) { var st = pool.splice(Math.floor(rnd() * pool.length), 1)[0], rg = subRange(st, sp ? s.name : NORMAL_SERIES); subs.push([st, r1(rg[0], rg[1])]); }
      DB.toppings.push({ id: DB.nid.p++, type: pick(types), series: sp ? s.name : NORMAL_SERIES, subs: fuzzSubs(subs, null, topRange(sp ? s.name : NORMAL_SERIES)) });
    }
    for (var j = 0; j < 30 && DB.tarts.length < LIMITS.tarts; j++) {
      var T = pick(TOPPINGS);
      DB.tarts.push({ id: DB.nid.t++, type: T.key, main: fuzzTartMain(r1(T.tartRange[0], T.tartRange[1]), null, T), opt: pick(TART_OPTIONS), optVal: r1(1, 7) });
    }
    for (var m = 0; m < 24 && DB.biscuits.length < LIMITS.biscuits; m++) {
      var el = pick(ELEMENTS).name, bpool = biscuitSubStatsFor(el), bs = [];
      for (var q = 0; q < 4; q++) bs.push([pick(bpool), r1(2, 26)]);
      DB.biscuits.push({ id: DB.nid.b++, name: '예시', form: BISCUIT_FORMS[m % 8], element: el, subs: fuzzSubs(bs, null, null) });
    }
  }

  /* =================== 시작 =================== */
  function rerenderAll() {
    applyCustomSeries(DB.customSeries);
    updateCounts(); renderSeriesOptions(); refreshToppingForm(); renderToppingList(); renderTartList(); renderBiscuitList(); renderSettings();
    renderCookieDatalist(); onCookieChange();
  }
  function bindListActions() {
    [['tl-list', 'toppings', editTopping, renderToppingList], ['al-list', 'tarts', editTart, renderTartList], ['bl-list', 'biscuits', editBiscuit, renderBiscuitList]].forEach(function (c) {
      $(c[0]).addEventListener('click', function (e) {
        var ed = e.target.closest('[data-edit]'), del = e.target.closest('[data-del]');
        if (ed) c[2](Number(ed.dataset.edit));
        if (del) deleteWithUndo(c[1], Number(del.dataset.del), c[3]);
      });
    });
  }
  document.addEventListener('DOMContentLoaded', function () {
    load();
    document.querySelectorAll('.tab-btn').forEach(function (b) { b.onclick = function () { showTab(b.dataset.tab); }; });
    initToppingForm(); initTartForm(); initBiscuitForm(); initRecommend(); initSettings();
    bindListActions();
    rerenderAll();
    var hash = (location.hash || '').replace('#', '');
    if (['recommend', 'toppings', 'tarts', 'biscuits', 'settings'].indexOf(hash) >= 0) showTab(hash);
  });
})();

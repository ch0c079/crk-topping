/* =========================================================
 * 토핑작 도우미 - 게임 데이터 (규칙/수치는 여기서만 수정)
 * 모든 수치는 % 단위. 계산 엔진은 내부적으로 ×100 정수로 변환해 오차 없이 계산한다.
 * ========================================================= */
'use strict';

var APP_VERSION = '2026.12.12-1';

/* 장착 효과 11종 — 순서 = 화면(2열) 표시 순서 */
var STATS = [
  { key: 'atk',    name: '공격력' },
  { key: 'def',    name: '방어력' },
  { key: 'hp',     name: '체력' },
  { key: 'aspd',   name: '공격속도' },
  { key: 'crit',   name: '치명타 확률' },
  { key: 'cd',     name: '쿨타임' },
  { key: 'dr',     name: '피해감소' },
  { key: 'cdr',    name: '치명타 피해감소' },
  { key: 'buff',   name: '이로운 효과 증가' },
  { key: 'debuff', name: '해로운 효과 감소' },
  { key: 'ign',    name: '피해감소 무시' }
];
var STAT_KEYS = STATS.map(function (s) { return s.key; });
var STAT_INDEX = {}; var STAT_NAME = {};
STATS.forEach(function (s, i) { STAT_INDEX[s.key] = i; STAT_NAME[s.key] = s.name; });

/* 토핑 부옵션 가능 스탯 (피해감소 무시 제외 10종) */
var TOPPING_SUB_STATS = STAT_KEYS.filter(function (k) { return k !== 'ign'; });
/* 토핑 부옵션 수치 범위(%, 사용자 제공 2026-12-12). 일반 토핑 / 특별 토핑(특별 토핑은 아래 6종만 등장) */
var SUB_RANGE_NORMAL = {
  atk: [1, 3], def: [1, 3], hp: [1, 3], aspd: [1, 3], crit: [1, 3], cd: [1, 2],
  dr: [1, 6], cdr: [3, 4], buff: [1, 2], debuff: [1, 2]
};
var SUB_RANGE_SPECIAL = { atk: [2, 3], aspd: [2, 3], crit: [2, 3], cd: [1.5, 2], dr: [4.5, 6], cdr: [3.5, 4] };
function subRange(stat, series) {
  var t = (series && series !== NORMAL_SERIES) ? SUB_RANGE_SPECIAL : SUB_RANGE_NORMAL;
  return t[stat] || null;
}
function subStatsFor(series) {
  return TOPPING_SUB_STATS.filter(function (k) { return !!subRange(k, series); });
}

/* 토핑 10종 — 12강 고급 토핑 기준
 * main: 12강 주옵션 수치, set: 토핑+타르트 개수별 세트 효과(최고 단계 1개만 적용, 4개 = 3세트 효과)
 * tartRange: 전설(=고급 M) 타르트 주옵션 참고 범위(입력 경고용, 강제 아님) */
var TOPPINGS = [
  { key: 'raspberry', name: '라즈베리',  stat: 'atk',    main: 9,   set: { 2: 4,  3: 8,  5: 10, 6: 12 }, color: '#d6284f', tartRange: [7.2, 12] },
  { key: 'walnut',    name: '호두',      stat: 'def',    main: 9,   set: { 2: 10, 3: 13, 5: 20, 6: 25 }, color: '#8d5a32', tartRange: [12, 20] },
  { key: 'peanut',    name: '땅콩',      stat: 'hp',     main: 9,   set: { 2: 4,  3: 10, 5: 12, 6: 15 }, color: '#e3b268', tartRange: [7.8, 13] },
  { key: 'caramel',   name: '캐러멜',    stat: 'aspd',   main: 4.1, set: { 2: 7,  3: 8,  5: 10, 6: 12 }, color: '#f39c27', tartRange: [5.4, 9] },
  { key: 'apple',     name: '애플젤리',  stat: 'crit',   main: 9,   set: { 2: 4,  3: 6,  5: 8,  6: 10 }, color: '#3fbf7f', tartRange: [6.6, 11] },
  { key: 'choco',     name: '초콜릿칩',  stat: 'cd',     main: 3,   set: { 2: 2,  3: 4,  5: 5,  6: 6  }, color: '#5b3a24', tartRange: [3, 5] },
  { key: 'almond',    name: '아몬드',    stat: 'dr',     main: 4.1, set: { 2: 3,  3: 7,  5: 8,  6: 10 }, color: '#d39a5f', tartRange: [6, 10] },
  { key: 'hazelnut',  name: '헤이즐넛',  stat: 'cdr',    main: 4.5, set: { 2: 20, 3: 25, 5: 30, 6: 35 }, color: '#a0522d', tartRange: [9, 15] },
  { key: 'candy',     name: '초코캔디',  stat: 'buff',   main: 3,   set: { 2: 9,  3: 10, 5: 11, 6: 12 }, color: '#c74fa3', tartRange: [6, 10] },
  { key: 'kiwi',      name: '키위',      stat: 'debuff', main: 3,   set: { 2: 10, 3: 11, 5: 12, 6: 13 }, color: '#9ccc3a', tartRange: [6, 10] }
];
var TOPPING_KEYS = TOPPINGS.map(function (t) { return t.key; });
var TOP_BY_KEY = {}; var TOP_INDEX = {};
TOPPINGS.forEach(function (t, i) { TOP_BY_KEY[t.key] = t; TOP_INDEX[t.key] = i; });
var SET_STEPS = [2, 3, 5, 6];

/* 특별토핑 시리즈별 착용 가능 쿠키
 * types: 'limited' = 라즈베리/초콜릿칩/아몬드/캐러멜/애플젤리만, 'all' = 10종 전부
 * cookies: 'ALL' = 모든 쿠키
 * custom: true = 사용자가 설정에서 추가한 시리즈(applyCustomSeries 가 넣고 뺀다. 항상 types 'all') */
var LIMITED_TYPES = ['raspberry', 'choco', 'almond', 'caramel', 'apple'];
var NORMAL_SERIES = '일반';
var SERIES = [
  { name: '달빛을 머금은', types: 'limited', cookies: ['달빛술사 쿠키', '스타더스트 쿠키', '별산호맛 쿠키', '밀케웨이맛 쿠키', '블루파이맛 쿠키', '에일리언 도넛'] },
  { name: '특별한 삼색', types: 'limited', cookies: ['캡사이신맛 쿠키', '푸룬주스맛 쿠키', '퀸아망맛 쿠키'] },
  { name: '용의 힘이', types: 'limited', cookies: ['홀리베리 쿠키', '용과 드래곤 쿠키', '스냅 드래곤 쿠키', '타르트타탕맛 쿠키', '로얄마가린맛 쿠키', '와일드베리맛 쿠키'] },
  { name: '트로피컬 락', types: 'limited', cookies: ['샤이닝글리터맛 쿠키', '락스타맛 쿠키', '블랙레모네이드맛 쿠키', '파르페맛 쿠키', '망고맛 쿠키', '웨어울프맛 쿠키'] },
  { name: '파도 소리 품은', types: 'limited', cookies: ['바다요정 쿠키', '블랙펄 쿠키', '크림슨코랄 쿠키', '프릴해파리맛 쿠키', '샤벳상어맛 쿠키', '박하사탕맛 쿠키'] },
  { name: '풍요로운 금빛 치즈', types: 'limited', cookies: ['골드치즈 쿠키', '스모크치즈맛 쿠키', '모짜렐라맛 쿠키', '올리브맛 쿠키', '페투치니맛 쿠키', '바스크치즈맛 쿠키', '블랙레이즌맛 쿠키'] },
  { name: '눈꽃결정 서린', types: 'limited', cookies: ['서리여왕 쿠키', '고드름예티 쿠키', '소르베맛 쿠키', '눈설탕맛 쿠키', '목화맛 쿠키', '솔방울맛 쿠키'] },
  { name: '생명이 움트는', types: 'limited', cookies: ['바람궁수 쿠키', '의적맛 쿠키', '민트초코 쿠키', '페스츄리맛 쿠키', '구미호맛 쿠키'] },
  { name: '파괴욕을 자극하는', types: 'limited', cookies: ['버닝스파이스 쿠키', '넛맥타이거맛 쿠키'] },
  { name: '꽃향기 감도는', types: 'limited', cookies: ['동백꽃맛 쿠키', '금계화맛 쿠키', '단계화맛 쿠키'] },
  { name: '서릿발 꼿꼿한', types: 'limited', cookies: ['초코드리즐 쿠키', '아라모드맛 쿠키', '그린티무스맛 쿠키'] },
  { name: '거짓이 스며든', types: 'limited', cookies: ['쉐도우밀크 쿠키', '캔디애플맛 쿠키', '블랙사파이어맛 쿠키'] },
  { name: '진리를 비춘', types: 'limited', cookies: ['퓨어바닐라 쿠키', '스파클링맛 쿠키', '퀸아망맛 쿠키', '마들렌맛 쿠키', '크렘브륄레맛 쿠키', '휘낭시에맛 쿠키'] },
  { name: '진실된 서약의', types: 'limited', cookies: ['웨딩케이크맛 쿠키', '포레누아맛 쿠키', '흑당맛 쿠키', '찰스', '휘낭시에맛 쿠키', '모짜렐라맛 쿠키'] },
  { name: '혼돈과 정화가 충돌한', types: 'limited', cookies: ['불꽃정령 쿠키', '우무맛 쿠키'] },
  { name: '달콤한 나태의 초대', types: 'limited', cookies: ['이터널슈가 쿠키', '파블로바맛 쿠키'] },
  { name: '열정이 넘실대는', types: 'limited', cookies: ['홀리베리 쿠키', '라즈베리맛 쿠키', '와일드베리맛 쿠키', '정글전사 쿠키', '슈가플라이맛 쿠키'] },
  { name: '몽글몽글한 우정의', types: 'limited', cookies: ['뇌신무장 쿠키', '멜로우버니 쿠키', '레몬맛 쿠키', '오렌지맛 쿠키', '라임맛 쿠키', '자몽맛 쿠키'] },
  { name: '호적수의 대결', types: 'limited', cookies: ['샤인쉘맛 쿠키', '만쥬맛 쿠키', '레몬맛 쿠키', '오렌지맛 쿠키', '라임맛 쿠키', '자몽맛 쿠키'] },
  { name: '운명을 완성하는', types: 'all', cookies: ['도우엘', '탄산수맛 쿠키', '멘톨맛 쿠키', '마들렌맛 쿠키'] },
  { name: '침묵에 잠긴', types: 'all', cookies: ['사일런트솔트 쿠키', '차콜맛 쿠키'] },
  { name: '신념이 꽃핀', types: 'all', cookies: ['세인트릴리 쿠키', '솔트셀러맛 쿠키', '은방울맛 쿠키', '그린티무스맛 쿠키'] },
  { name: '지략이 빛나는', types: 'all', cookies: ['다크카카오 쿠키', '미스틱플라워 쿠키', '체스초코 쿠키'] },
  { name: '놀라운 초록에 물든', types: 'all', cookies: ['레몬맛 쿠키', '구름해태맛 쿠키', '수은기사 쿠키'] },
  { name: '자연이 뿌리내리는', types: 'all', cookies: ['천년나무 쿠키', '불꽃정령 쿠키', '바람궁수 쿠키', '뇌신무장 쿠키', '달빛술사 쿠키', '블랙펄 쿠키', '서리여왕 쿠키', '바다요정 쿠키'] },
  { name: '어둠을 드리우는', types: 'all', cookies: ['어둠마녀 쿠키', '베놈도우맛 쿠키', '폼폼도우맛 쿠키', '몰드도우맛 쿠키', '체스초코 쿠키', '버터롤맛 쿠키', '말차맛 쿠키', '찰스', '아포가토맛 쿠키', '벨벳케이크맛 쿠키', '석류맛 쿠키', '감초맛 쿠키', '독버섯맛 쿠키'] },
  { name: '숙명이 교차하는', types: 'all', cookies: ['세인트릴리 쿠키', '홀리베리 쿠키', '퓨어바닐라 쿠키', '골드치즈 쿠키', '다크카카오 쿠키', '사일런트솔트 쿠키', '이터널슈가 쿠키', '쉐도우밀크 쿠키', '버닝스파이스 쿠키', '미스틱플라워 쿠키'] },
  { name: '생명의 힘이 깃든', types: 'all', cookies: ['설탕백조 쿠키', '어둠마녀 쿠키', '베놈도우맛 쿠키', '폼폼도우맛 쿠키', '몰드도우맛 쿠키'] },
  { name: '마음을 모으는', types: 'all', cookies: ['슈가플라이맛 쿠키', '옥춘맛 쿠키', '생토노레맛 쿠키', '모짜렐라맛 쿠키', '흑당맛 쿠키'] },
  { name: '시간을 가르는', types: 'all', cookies: ['시간지기 쿠키', '애쉬솔트맛 쿠키', '크루아상맛 쿠키'] },
  { name: '연구욕이 반짝이는', types: 'all', cookies: ['포비돈요오드맛 쿠키', '리트머스맛 쿠키'] },
  { name: '용과 바람, 희망을 품은', types: 'all', cookies: ['파인 드래곤 쿠키', '용과 드래곤 쿠키', '바람궁수 쿠키', '슈가플라이맛 쿠키', '옥춘맛 쿠키', '생토노레맛 쿠키', '모짜렐라맛 쿠키', '흑당맛 쿠키'] },
  { name: '생명이 부서지는', types: 'all', cookies: ['지하명왕 쿠키', '아스포델맛 쿠키'] },
  { name: '시간선에 그림자 진', types: 'all', cookies: ['타임쉐도우 쿠키', '불꽃정령 쿠키', '뽈뽀맛 쿠키'] },
  { name: '순환을 불태우는', types: 'all', cookies: ['필멸의 라자펜드라 쿠키', '버닝스파이스 쿠키', '모그라맛 쿠키'] },
  { name: '용의 달콤한 장난이 깃든', types: 'all', cookies: ['리치 드래곤 쿠키', '달빛술사 쿠키', '람부탄맛 쿠키'] },
  { name: '충성과 신념으로 빛나는', types: 'all', cookies: ['부쉐엘 쿠키', '트래픽캔디맛 쿠키', '수은기사 쿠키'] },
  { name: '모두의 긍지가 담긴', types: 'all', cookies: 'ALL' }
];
var SERIES_BY_NAME = {};
SERIES.forEach(function (s) { SERIES_BY_NAME[s.name] = s; });

function seriesTypes(seriesName) {
  if (!seriesName || seriesName === NORMAL_SERIES) return TOPPING_KEYS.slice();
  var s = SERIES_BY_NAME[seriesName];
  if (!s) return [];
  return s.types === 'limited' ? LIMITED_TYPES.slice() : TOPPING_KEYS.slice();
}

/* 특별토핑 목록에 등장하는 모든 쿠키 (가나다순). 사용자 시리즈가 바뀌면 applyCustomSeries 가 같은 배열을 다시 채운다 */
function buildCookieList() {
  var set = {};
  SERIES.forEach(function (s) {
    if (Array.isArray(s.cookies)) s.cookies.forEach(function (c) { set[c] = true; });
  });
  return Object.keys(set).sort(function (a, b) { return a.localeCompare(b, 'ko'); });
}
var COOKIE_LIST = buildCookieList();

/* 사용자가 추가한 특별토핑 시리즈 반영. list = [{ n: 이름, c: 'ALL' 또는 [쿠키 이름…] }]
 * 앱(저장 데이터)과 계산용 Web Worker 양쪽에서 같은 목록으로 호출한다. 여러 번 불러도 결과가 같다. */
function applyCustomSeries(list) {
  for (var i = SERIES.length - 1; i >= 0; i--) if (SERIES[i].custom) SERIES.splice(i, 1);
  (list || []).forEach(function (x) {
    if (!x || !x.n || SERIES_BY_NAME[x.n] && !SERIES_BY_NAME[x.n].custom) return;   // 기본 시리즈와 이름이 겹치면 무시
    SERIES.push({ name: x.n, types: 'all', cookies: x.c === 'ALL' ? 'ALL' : (Array.isArray(x.c) ? x.c.slice() : []), custom: true });
  });
  SERIES_BY_NAME = {};
  SERIES.forEach(function (s) { SERIES_BY_NAME[s.name] = s; });
  var cl = buildCookieList();
  COOKIE_LIST.length = 0;
  Array.prototype.push.apply(COOKIE_LIST, cl);
}

/* 쿠키가 착용 가능한 토핑 시리즈 (일반 포함) */
function allowedSeriesFor(cookie, onlyNormal) {
  var out = [NORMAL_SERIES];
  if (onlyNormal) return out;
  SERIES.forEach(function (s) {
    if (s.cookies === 'ALL' || (cookie && s.cookies.indexOf(cookie) >= 0)) out.push(s.name);
  });
  return out;
}

/* 타르트: 10강 전설 타르트. 주옵션 = 토핑 종류 스탯(수치는 개체마다 다름 → 사용자 입력), 고유(부)옵션 1개 */
var TART_OPTIONS = [
  '쿠키 대상 가하는 피해 증가',
  '전체 몬스터 가하는 피해 증가',
  '치명타 피해 증가',
  '받는 피해 감쇄',
  '전투 시작 시 체력 보호막',
  '주거나 받는 회복량 증가',
  '7초마다 체력 회복',
  '피해감소 5% 및 크기 감소',
  '최대 체력 증가 5% 및 크기 증가',
  '10초마다 폭죽 및 공격력 증가',
  '전투 시작 시 아군 가하는 피해 증가(중복 불가)'
];

/* 비스킷: 30강 전설 비스킷. 기본 공격력 30%, 체력 35% + 부옵션 4개 */
var BISCUIT_BASE = { atk: 30, hp: 35 };
/* 비스킷 형태 = 쿠키의 전투 유형. 쿠키가 장착할 수 있는 비스킷은 같은 형태뿐이다. */
var BISCUIT_FORMS = ['방어형', '돌격형', '침투형', '마법형', '사격형', '폭발형', '지원형', '회복형'];
/* 형태 → 이미지 키 (js/images.js 의 IMG_DATA.biscuit). 받은 이미지: 주먹=돌격, 별=마법, 방패=방어, 활=사격, 쉐브론=지원, 단검=침투, 폭탄=폭발, 십자=회복 */
var BISCUIT_IMG = { '방어형': 'defense', '돌격형': 'charge', '침투형': 'ambush', '마법형': 'magic', '사격형': 'ranged', '폭발형': 'bomber', '지원형': 'support', '회복형': 'healing' };
/* 속성 12종 + 무속성(무속성 비스킷에는 "속성 피해 증가" 부옵션이 붙지 않는다) */
var NO_ELEMENT = '무속성';
var ELEMENTS = [
  { name: '어둠', color: '#6b4fa0' }, { name: '전기', color: '#f2c230' }, { name: '불', color: '#e8552f' },
  { name: '땅', color: '#a0703a' }, { name: '독', color: '#8fb52f' }, { name: '빛', color: '#ffd86b' },
  { name: '얼음', color: '#7fd3f0' }, { name: '강철', color: '#9aa4ad' }, { name: '물', color: '#3a8de0' },
  { name: '풀', color: '#4caf50' }, { name: '바람', color: '#8fdcc4' }, { name: '혼돈', color: '#c0398a' },
  { name: NO_ELEMENT, color: '#b9ad98' }
];
var ELEMENT_COLOR = {};
ELEMENTS.forEach(function (e) { ELEMENT_COLOR[e.name] = e.color; });
/* 비스킷 부옵션: 장착효과 11종 + 'el'(= 해당 비스킷 속성의 "○ 속성 피해 증가") */
var BISCUIT_SUB_STATS = STAT_KEYS.concat(['el']);
/* 속성에 따라 고를 수 있는 부옵션 목록 (무속성은 'el' 제외) */
function biscuitSubStatsFor(element) {
  return element === NO_ELEMENT ? STAT_KEYS.slice() : BISCUIT_SUB_STATS.slice();
}
function biscuitSubName(stat, element) {
  if (stat === 'el') return (element || '?') + ' 속성 피해 증가';
  return STAT_NAME[stat] || stat;
}

/* 쿠키별 전투 유형(=비스킷 형태) 기본값 — 확인된 것만 채운다.
 * 사용자는 앱 설정 > 쿠키 관리에서 직접 지정/추가할 수 있고, 그 값이 이 표보다 우선한다(브라우저에 따로 저장됨).
 * 예) '퓨어바닐라 쿠키': '회복형' */
var COOKIE_FORMS = {};

/* 보유 한도 */
var LIMITS = { toppings: 9999, tarts: 999, biscuits: 999 };

/* =========================================================
 * 토핑작 도우미 - 계산용 Web Worker 진입점
 * solver.js(계산 엔진)를 불러온 뒤, 메시지를 받을 때마다 사용자가 설정에서 추가한 특별토핑 시리즈를
 * 먼저 등록하고(applyCustomSeries, data.js) 엔진을 실행한다. solver.js 는 그대로 둔다.
 * ========================================================= */
'use strict';
importScripts('solver.js' + (self.location && self.location.search ? self.location.search : ''));

var __solverOnMessage = self.onmessage;
self.onmessage = function (e) {
  try { applyCustomSeries(e.data && e.data.customSeries); } catch (err) { /* 등록 실패 시 기본 시리즈만 사용 */ }
  __solverOnMessage(e);
};

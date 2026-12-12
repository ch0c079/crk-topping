/* =========================================================
 * 토핑작 도우미 - 아이콘
 * 토핑(마름모)·타르트(별 프레임)·비스킷(형태별 문장)은 js/images.js 의 이미지(IMG_DATA, base64 WebP)를 쓴다.
 * (비스킷 이미지가 없을 때만 자체 제작 SVG로 대신 그린다.)
 * 이미지는 CSS 클래스(.im-top-키 / .im-tart-키 / .im-bis-키)에 한 번만 정의해 두고, 아이콘 HTML은 클래스만 참조한다
 * (목록에 수백 개를 그려도 base64가 반복되지 않는다).
 * ========================================================= */
'use strict';

var Icons = (function () {
  var uid = 0;
  function shade(hex, amt) { // amt: -1..1
    var n = parseInt(hex.slice(1), 16);
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    function f(c) { return Math.max(0, Math.min(255, Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt))); }
    return '#' + ((1 << 24) + (f(r) << 16) + (f(g) << 8) + f(b)).toString(16).slice(1);
  }

  /* 이미지 클래스 주입 */
  (function injectImageCss() {
    if (typeof IMG_DATA === 'undefined' || typeof document === 'undefined') return;
    var css = '';
    [['topping', 'im-top-'], ['tart', 'im-tart-'], ['biscuit', 'im-bis-']].forEach(function (kc) {
      Object.keys(IMG_DATA[kc[0]] || {}).forEach(function (k) {
        css += '.' + kc[1] + k + '{background-image:url(' + IMG_DATA[kc[0]][k] + ')}';
      });
    });
    var st = document.createElement('style');
    st.id = 'img-style'; st.textContent = css;
    document.head.appendChild(st);
  })();

  var STAR = '<svg class="sp-star" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5l3 6.6 7.2.8-5.4 4.9 1.5 7.1L12 17.2 5.7 20.9l1.5-7.1L1.8 8.9l7.2-.8z" fill="#ffc107" stroke="#9a6a00" stroke-width="1.6" stroke-linejoin="round"/></svg>';

  /* 토핑: size×size 상자 안에 마름모 이미지를 높이 100%로 표시. opts.special = 특별토핑(금색 윤곽 + 별 표시) */
  function topping(type, size, opts) {
    var T = TOP_BY_KEY[type]; if (!T) return '';
    size = size || 48; opts = opts || {};
    return '<span class="ico im im-top-' + type + (opts.special ? ' sp' : '') + '" role="img" aria-label="' + T.name + (opts.special ? ' (특별)' : '') +
      '" style="width:' + size + 'px;height:' + size + 'px">' + (opts.special ? STAR : '') + '</span>';
  }

  /* 타르트: 별 프레임 이미지 */
  function tart(type, size) {
    var T = TOP_BY_KEY[type]; if (!T) return '';
    size = size || 56;
    return '<span class="ico im im-tart-' + type + '" role="img" aria-label="' + T.name + ' 타르트" style="width:' + size + 'px;height:' + size + 'px"></span>';
  }

  /* ---------- 비스킷 ---------- */
  var FORM_GLYPH = {
    '방어형': '<path d="M32 22l9 3v7c0 5-4 8-9 10-5-2-9-5-9-10v-7z" fill="#fff"/>',
    '돌격형': '<path d="M29 20h6v15h4v3h-4v4h-6v-4h-4v-3h4z" fill="#fff"/>',
    '침투형': '<path d="M40 20l-9 15-3-3zM27 33l4 4-3 3-4-4zM24 39l2 2-4 4-2-2z" fill="#fff"/>',
    '마법형': '<path d="M32 20l3 7 7 .6-5.4 4.6 1.7 7-6.3-3.8-6.3 3.8 1.7-7L22 27.6l7-.6z" fill="#fff"/>',
    '사격형': '<circle cx="32" cy="32" r="10" fill="none" stroke="#fff" stroke-width="2.5"/><circle cx="32" cy="32" r="5" fill="none" stroke="#fff" stroke-width="2.5"/><circle cx="32" cy="32" r="1.8" fill="#fff"/>',
    '폭발형': '<circle cx="30" cy="35" r="8" fill="#fff"/><path d="M35 28l4-4M39 24l2-1M39 24l1-2" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>',
    '지원형': '<path d="M26 20v24" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M27 21h14l-3 5 3 5H27z" fill="#fff"/>',
    '회복형': '<path d="M29 21h6v8h8v6h-8v8h-6v-8h-8v-6h8z" fill="#fff"/>'
  };

  /* 이미지가 없을 때 쓰는 예비 SVG(속성 색 방패 + 형태 기호) */
  function biscuitSvg(form, element, size) {
    var id = 'b' + (++uid);
    var ec = ELEMENT_COLOR[element] || '#7a7f99';
    return '<svg class="ico" width="' + size + '" height="' + size + '" viewBox="0 0 64 64" aria-label="' + (form || '') + ' 비스킷">' +
      '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe082"/><stop offset="1" stop-color="#e0a020"/></linearGradient></defs>' +
      '<path d="M32 4l24 8v18c0 15-10 25-24 31C18 55 8 45 8 30V12z" fill="url(#' + id + ')" stroke="#a46d00" stroke-width="2"/>' +
      '<path d="M32 10l18 6v14c0 11-7 19-18 24-11-5-18-13-18-24V16z" fill="' + ec + '" stroke="' + shade(ec, -0.35) + '" stroke-width="1.5"/>' +
      (FORM_GLYPH[form] || '') +
      '</svg>';
  }

  /* 비스킷: 형태별 문장 이미지. 속성은 오른쪽 아래 색 점으로 표시 */
  function biscuit(form, element, size) {
    size = size || 56;
    var key = BISCUIT_IMG[form];
    if (!key || typeof IMG_DATA === 'undefined' || !IMG_DATA.biscuit || !IMG_DATA.biscuit[key]) return biscuitSvg(form, element, size);
    var ec = element === NO_ELEMENT ? null : ELEMENT_COLOR[element];   // 무속성은 점 없이 기본 이미지
    return '<span class="ico im im-bis-' + key + '" role="img" aria-label="' + form + ' 비스킷' + (element ? ' · ' + element + ' 속성' : '') +
      '" style="width:' + size + 'px;height:' + size + 'px">' + (ec ? '<i class="el-dot" title="' + element + '" style="background:' + ec + '"></i>' : '') + '</span>';
  }

  return { topping: topping, tart: tart, biscuit: biscuit, shade: shade };
})();

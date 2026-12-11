/* =========================================================
 * 토핑작 도우미 - 자체 제작 SVG 아이콘 (게임 리소스 미사용)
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

  var DRAW = {
    raspberry: function (c) {
      var s = '<path d="M32 14c-3-6-9-7-12-5 4 1 6 3 7 6M32 14c3-6 9-7 12-5-4 1-6 3-7 6" fill="#4caf50" stroke="#2e7d32" stroke-width="1.5"/>';
      var pts = [[26, 22], [32, 21], [38, 22], [23, 29], [29, 28], [35, 28], [41, 29], [25, 36], [31, 35], [37, 35], [28, 42], [34, 42], [31, 48]];
      pts.forEach(function (p) {
        s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="5.2" fill="' + c + '" stroke="' + shade(c, -0.35) + '" stroke-width="1.2"/>' +
             '<circle cx="' + (p[0] - 1.6) + '" cy="' + (p[1] - 1.6) + '" r="1.3" fill="#fff" opacity=".55"/>';
      });
      return s;
    },
    walnut: function (c) {
      return '<ellipse cx="32" cy="33" rx="17" ry="19" fill="' + c + '" stroke="' + shade(c, -0.4) + '" stroke-width="2"/>' +
        '<path d="M32 14v38M22 22c4 4 4 8 0 12s-4 8 0 12M42 22c-4 4-4 8 0 12s4 8 0 12" fill="none" stroke="' + shade(c, -0.45) + '" stroke-width="2" stroke-linecap="round"/>' +
        '<ellipse cx="25" cy="24" rx="3" ry="5" fill="#fff" opacity=".25"/>';
    },
    peanut: function (c) {
      return '<path d="M32 10c8 0 12 6 11 12-1 4-3 6-3 10s3 6 3 10c1 7-4 13-11 13s-12-6-11-13c0-4 3-6 3-10s-2-6-3-10c-1-6 3-12 11-12z" fill="' + c + '" stroke="' + shade(c, -0.4) + '" stroke-width="2"/>' +
        [[28, 18], [36, 20], [30, 26], [34, 40], [28, 46], [36, 48]].map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="1.4" fill="' + shade(c, -0.35) + '"/>'; }).join('') +
        '<ellipse cx="27" cy="16" rx="2.5" ry="4" fill="#fff" opacity=".3"/>';
    },
    caramel: function (c) {
      return '<rect x="14" y="16" width="36" height="32" rx="8" fill="' + c + '" stroke="' + shade(c, -0.4) + '" stroke-width="2"/>' +
        '<rect x="14" y="16" width="36" height="10" rx="6" fill="' + shade(c, 0.35) + '"/>' +
        '<path d="M20 34c6 3 18 3 24 0" fill="none" stroke="' + shade(c, -0.25) + '" stroke-width="2" stroke-linecap="round"/>' +
        '<rect x="19" y="19" width="8" height="3" rx="1.5" fill="#fff" opacity=".6"/>';
    },
    apple: function (c) {
      return '<path d="M32 20c-4-4-15-3-15 9 0 10 7 20 15 20s15-10 15-20c0-12-11-13-15-9z" fill="' + c + '" stroke="' + shade(c, -0.4) + '" stroke-width="2" opacity=".95"/>' +
        '<path d="M32 21c0-5 2-8 4-9" stroke="#6d4c2f" stroke-width="2.5" fill="none" stroke-linecap="round"/>' +
        '<path d="M35 15c3-4 9-4 10-2-3 3-7 3-10 2z" fill="#4caf50"/>' +
        '<ellipse cx="24" cy="29" rx="3" ry="6" fill="#fff" opacity=".45"/>';
    },
    choco: function (c) {
      return '<path d="M32 10c3 8 15 18 15 28 0 8-7 13-15 13s-15-5-15-13c0-10 12-20 15-28z" fill="' + c + '" stroke="' + shade(c, -0.45) + '" stroke-width="2"/>' +
        '<path d="M26 30c-2 4-3 8-2 11" stroke="#fff" stroke-width="2.5" opacity=".35" fill="none" stroke-linecap="round"/>';
    },
    almond: function (c) {
      return '<path d="M32 9c9 6 14 17 13 28-1 9-6 15-13 15s-12-6-13-15c-1-11 4-22 13-28z" fill="' + c + '" stroke="' + shade(c, -0.4) + '" stroke-width="2"/>' +
        '<path d="M32 14c-3 10-3 24 0 34M26 22c-2 6-2 14 0 22M38 22c2 6 2 14 0 22" fill="none" stroke="' + shade(c, -0.3) + '" stroke-width="1.4" stroke-linecap="round"/>';
    },
    hazelnut: function (c) {
      return '<circle cx="32" cy="36" r="15" fill="' + c + '" stroke="' + shade(c, -0.4) + '" stroke-width="2"/>' +
        '<path d="M16 28c2-9 9-13 16-13s14 4 16 13c-5-3-11-4-16-4s-11 1-16 4z" fill="' + shade(c, -0.3) + '" stroke="' + shade(c, -0.5) + '" stroke-width="1.5"/>' +
        '<path d="M32 15v-5" stroke="' + shade(c, -0.5) + '" stroke-width="3" stroke-linecap="round"/>' +
        '<ellipse cx="25" cy="38" rx="3" ry="5" fill="#fff" opacity=".3"/>';
    },
    candy: function (c) {
      return '<path d="M18 32l-9-8v16zM46 32l9-8v16z" fill="' + shade(c, 0.25) + '" stroke="' + shade(c, -0.35) + '" stroke-width="1.5" stroke-linejoin="round"/>' +
        '<circle cx="32" cy="32" r="14" fill="' + c + '" stroke="' + shade(c, -0.35) + '" stroke-width="2"/>' +
        '<path d="M22 26c6-4 14-4 20 0M21 34c7-4 15-4 22 0" stroke="#fff" stroke-width="2.5" opacity=".5" fill="none" stroke-linecap="round"/>';
    },
    kiwi: function (c) {
      var s = '<circle cx="32" cy="32" r="19" fill="#8d6e3f"/><circle cx="32" cy="32" r="16.5" fill="' + c + '"/>' +
        '<circle cx="32" cy="32" r="6" fill="#f4f8d8"/>';
      for (var i = 0; i < 12; i++) {
        var a = i / 12 * Math.PI * 2, x = 32 + Math.cos(a) * 9.5, y = 32 + Math.sin(a) * 9.5;
        s += '<ellipse cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" rx="1" ry="1.8" transform="rotate(' + (a * 180 / Math.PI + 90).toFixed(0) + ' ' + x.toFixed(1) + ' ' + y.toFixed(1) + ')" fill="#2b2b1a"/>';
      }
      return s;
    }
  };

  function topping(type, size, opts) {
    var T = TOP_BY_KEY[type]; if (!T) return '';
    size = size || 48; opts = opts || {};
    var id = 'g' + (++uid);
    var bg = opts.special ? '#fff3c4' : '#ffffff';
    return '<svg class="ico" width="' + size + '" height="' + size + '" viewBox="0 0 64 64" aria-label="' + T.name + '">' +
      '<defs><radialGradient id="' + id + '" cx="50%" cy="35%" r="70%"><stop offset="0" stop-color="' + bg + '"/><stop offset="1" stop-color="' + shade(T.color, 0.65) + '"/></radialGradient></defs>' +
      '<rect x="2" y="2" width="60" height="60" rx="14" fill="url(#' + id + ')" stroke="' + (opts.special ? '#e0a400' : shade(T.color, 0.2)) + '" stroke-width="' + (opts.special ? 3 : 2) + '"/>' +
      DRAW[type](T.color) +
      (opts.special ? '<path d="M50 6l2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4-3.9-3.8 5.4-.8z" fill="#ffc107" stroke="#b07d00" stroke-width="1"/>' : '') +
      '</svg>';
  }

  function tart(type, size) {
    var T = TOP_BY_KEY[type]; if (!T) return '';
    size = size || 56;
    var s = '<svg class="ico" width="' + size + '" height="' + size + '" viewBox="0 0 64 64" aria-label="' + T.name + ' 타르트">';
    // 물결 모양 크러스트
    var path = '';
    for (var i = 0; i < 16; i++) {
      var a = i / 16 * Math.PI * 2, a2 = (i + 0.5) / 16 * Math.PI * 2;
      var x = 32 + Math.cos(a) * 28, y = 32 + Math.sin(a) * 28, x2 = 32 + Math.cos(a2) * 30.5, y2 = 32 + Math.sin(a2) * 30.5;
      path += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1) + 'Q' + x2.toFixed(1) + ' ' + y2.toFixed(1) + ' ';
      var a3 = (i + 1) / 16 * Math.PI * 2; path += (32 + Math.cos(a3) * 28).toFixed(1) + ' ' + (32 + Math.sin(a3) * 28).toFixed(1);
    }
    s += '<path d="' + path + 'Z" fill="#e2a85c" stroke="#a8692a" stroke-width="2"/>' +
      '<circle cx="32" cy="32" r="21" fill="#f6d9a0" stroke="#c88c45" stroke-width="1.5"/>' +
      '<circle cx="32" cy="32" r="17" fill="' + shade(T.color, 0.15) + '" opacity=".9"/>' +
      '<g transform="translate(17 17) scale(.47)">' + DRAW[type](T.color) + '</g>' +
      '<path d="M20 22c3-3 7-5 11-5" stroke="#fff" stroke-width="2.5" opacity=".5" fill="none" stroke-linecap="round"/>' +
      '</svg>';
    return s;
  }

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

  function biscuit(form, element, size) {
    size = size || 56;
    var id = 'b' + (++uid);
    var ec = ELEMENT_COLOR[element] || '#7a7f99';
    return '<svg class="ico" width="' + size + '" height="' + size + '" viewBox="0 0 64 64" aria-label="' + (form || '') + ' 비스킷">' +
      '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe082"/><stop offset="1" stop-color="#e0a020"/></linearGradient></defs>' +
      '<path d="M32 4l24 8v18c0 15-10 25-24 31C18 55 8 45 8 30V12z" fill="url(#' + id + ')" stroke="#a46d00" stroke-width="2"/>' +
      '<path d="M32 10l18 6v14c0 11-7 19-18 24-11-5-18-13-18-24V16z" fill="' + ec + '" stroke="' + shade(ec, -0.35) + '" stroke-width="1.5"/>' +
      (FORM_GLYPH[form] || '') +
      '</svg>';
  }

  return { topping: topping, tart: tart, biscuit: biscuit, shade: shade };
})();

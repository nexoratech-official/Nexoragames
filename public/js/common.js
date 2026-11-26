'use strict';

/* ============================================================
   TINY DOM HELPER
   h('div', { class:'x', onclick: fn }, child, 'text')
   ============================================================ */
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === false || v == null) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) {
    if (k == null || k === false) continue;
    el.append(k.nodeType ? k : document.createTextNode(String(k)));
  }
  return el;
}

/* ============================================================
   COLOUR HASH — consistent placeholder hue per game title
   ============================================================ */
function hue(str) {
  let n = 0;
  for (const c of str) n = (n * 31 + c.charCodeAt(0)) % 5;
  return n;
}

/* ============================================================
   COVER ELEMENT — image or colour placeholder with initial
   ============================================================ */
function coverEl(game, cls) {
  if (game.cover) {
    return h('img', {
      class: cls,
      src: game.cover,
      alt: game.title + ' cover',
      loading: 'lazy',
      decoding: 'async'
    });
  }
  return h('div', {
    class: cls + ' ph ph-' + hue(game.title),
    'aria-hidden': 'true'
  }, game.title.charAt(0).toUpperCase());
}

/* ============================================================
   PLATFORM LABEL
   ============================================================ */
const platformLabel = p =>
  p === 'android' ? 'Android' :
  p === 'web'     ? 'Web'     : 'PC';

/* ============================================================
   STAR RATING ELEMENT
   ============================================================ */
function starsEl(r) {
  const val = Number(r) || 0;
  return h('span', {
    class: 'rating',
    'aria-label': `Rated ${val.toFixed(1)} out of 5`
  },
    h('span', { 'aria-hidden': 'true' }, '★'),
    ' ' + val.toFixed(1)
  );
}

/* ============================================================
   NUMBER FORMAT — compact (1200 → 1.2K)
   ============================================================ */
function fmtNum(n) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000)     return (n / 1_000).toFixed(1) + 'K';
  return String(n);
}

/* ============================================================
   ANIMATED COUNTER
   ============================================================ */
function animateCount(el, target, duration = 1200) {
  if (!el || target === 0) { if (el) el.textContent = '0'; return; }
  const start = performance.now();
  function step(now) {
    const p = Math.min((now - start) / duration, 1);
    const ease = 1 - Math.pow(1 - p, 3);
    el.textContent = fmtNum(Math.round(ease * target));
    if (p < 1) requestAnimationFrame(step);
    else el.textContent = fmtNum(target);
  }
  requestAnimationFrame(step);
}

/* ============================================================
   INLINE SVG LOGO
   Matches the Nexora Games brand: N lettermark + orbit ring
   + gamepad + NEXORA GAMES text + tagline
   ============================================================ */
const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44" class="logo-svg" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="lg1" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#00e5ff"/>
      <stop offset="50%" stop-color="#8b5cf6"/>
      <stop offset="100%" stop-color="#ff2d78"/>
    </linearGradient>
    <linearGradient id="lg2" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#00e5ff"/>
      <stop offset="100%" stop-color="#ff2d78"/>
    </linearGradient>
    <linearGradient id="lg3" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#c8d8ff"/>
      <stop offset="100%" stop-color="#8fa8e8"/>
    </linearGradient>
    <filter id="gf" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="1.5" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>

  <!-- Background rounded square -->
  <rect width="44" height="44" rx="10" fill="#0d0b1e"/>
  <rect width="44" height="44" rx="10" fill="none" stroke="url(#lg1)" stroke-width="1.2" opacity="0.6"/>

  <!-- Orbit ring back -->
  <ellipse cx="22" cy="19" rx="14" ry="5" fill="none"
    stroke="url(#lg2)" stroke-width="1.5" stroke-dasharray="40 8"
    opacity="0.4" transform="rotate(-25 22 19)"/>

  <!-- N letterform -->
  <g filter="url(#gf)">
    <polygon points="10,30 10,10 14,10 22,24 22,10 26,10 26,30 22,30 14,16 14,30"
      fill="url(#lg1)"/>
  </g>

  <!-- Play triangle -->
  <polygon points="17,16 17,24 24,20" fill="white" opacity="0.9"/>

  <!-- Orbit ring front -->
  <ellipse cx="22" cy="19" rx="14" ry="5" fill="none"
    stroke="url(#lg2)" stroke-width="1.5" stroke-dasharray="12 36"
    transform="rotate(-25 22 19)"/>

  <!-- Orbit glow dot -->
  <circle cx="34" cy="16" r="1.8" fill="#00e5ff" opacity="0.9"/>

  <!-- Gamepad (small, bottom) -->
  <g transform="translate(11,27)">
    <rect x="0" y="0" width="22" height="9" rx="4.5"
      fill="url(#lg3)" opacity="0.9"/>
    <!-- D-pad -->
    <rect x="3" y="3" width="4" height="1.5" rx="0.5" fill="#3a5aaa"/>
    <rect x="4.2" y="1.8" width="1.5" height="4" rx="0.5" fill="#3a5aaa"/>
    <!-- Buttons -->
    <circle cx="17" cy="2.5" r="1.2" fill="#8b5cf6"/>
    <circle cx="19.5" cy="4.5" r="1.2" fill="#00e5ff"/>
    <circle cx="17" cy="6.5" r="1.2" fill="#00ff87"/>
    <!-- Sticks -->
    <circle cx="8.5" cy="6.5" r="1.8" fill="#2a3a7a" stroke="#4a6acc" stroke-width="0.5"/>
    <circle cx="13.5" cy="6.5" r="1.8" fill="#2a3a7a" stroke="#4a6acc" stroke-width="0.5"/>
    <!-- Glow -->
    <ellipse cx="11" cy="11" rx="9" ry="1.5" fill="#00e5ff" opacity="0.2"/>
  </g>
</svg>`;

/* ============================================================
   INJECT LOGOS
   Call after DOM is ready. Finds all elements with id
   site-logo, foot-logo and injects the brand mark + wordmark.
   ============================================================ */
function injectLogos() {
  const logoEls = document.querySelectorAll('#site-logo, #foot-logo, .logo');

  logoEls.forEach(el => {
    // Skip if already populated
    if (el.children.length > 0) return;

    el.innerHTML = LOGO_SVG + `
      <span class="logo-text">
        <span class="logo-name">NEXORA<span style="background:linear-gradient(135deg,#c026d3,#ff2d78);-webkit-background-clip:text;background-clip:text;color:transparent"> GAMES</span></span>
        <span class="logo-tagline">Play · Explore · Enjoy</span>
      </span>`;
  });
}

/* Run on DOM ready */
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', injectLogos);
} else {
  injectLogos();
}

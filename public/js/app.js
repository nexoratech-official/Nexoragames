'use strict';

/* ============================================================
   STATE
   ============================================================ */
const state = { platform: '', genre: '', q: '', sort: 'newest' };

/* DOM refs */
const grid    = document.getElementById('grid');
const dlg     = document.getElementById('detail');
const listTitle = document.getElementById('library-title');

/* ============================================================
   API HELPER
   ============================================================ */
async function api(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('Request failed');
  return r.json();
}

/* ============================================================
   PARTICLE CANVAS
   ============================================================ */
(function initParticles() {
  const canvas = document.getElementById('particles-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  const COLORS = ['#00e5ff', '#8b5cf6', '#ff2d78', '#7c3aed', '#00ff87'];
  let W, H, particles;

  function resize() {
    W = canvas.width  = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }

  function createParticles() {
    const count = Math.min(80, Math.floor((W * H) / 18000));
    particles = Array.from({ length: count }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: Math.random() * 1.8 + 0.4,
      vx: (Math.random() - 0.5) * 0.35,
      vy: (Math.random() - 0.5) * 0.35,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      alpha: Math.random() * 0.5 + 0.15
    }));
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);

    // Draw connecting lines
    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        const dx = particles[i].x - particles[j].x;
        const dy = particles[i].y - particles[j].y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 130) {
          ctx.beginPath();
          ctx.moveTo(particles[i].x, particles[i].y);
          ctx.lineTo(particles[j].x, particles[j].y);
          ctx.strokeStyle = `rgba(139,92,246,${0.12 * (1 - dist / 130)})`;
          ctx.lineWidth = 0.6;
          ctx.stroke();
        }
      }
    }

    // Draw particles
    particles.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      if (p.x < 0) p.x = W;
      if (p.x > W) p.x = 0;
      if (p.y < 0) p.y = H;
      if (p.y > H) p.y = 0;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = p.alpha;
      ctx.fill();
      ctx.globalAlpha = 1;
    });

    requestAnimationFrame(draw);
  }

  resize();
  createParticles();
  draw();

  window.addEventListener('resize', () => { resize(); createParticles(); });
})();

/* ============================================================
   NAV SCROLL EFFECT
   ============================================================ */
(function initNavScroll() {
  const nav = document.getElementById('top-nav');
  if (!nav) return;
  const onScroll = () => nav.classList.toggle('scrolled', window.scrollY > 40);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
})();

/* ============================================================
   SKELETON LOADERS
   ============================================================ */
function renderSkeletons(count = 6) {
  grid.replaceChildren();
  for (let i = 0; i < count; i++) {
    grid.append(h('div', { class: 'skeleton-card', 'aria-hidden': 'true' },
      h('div', { class: 'skeleton-cover shimmer' }),
      h('div', { class: 'skeleton-body' },
        h('div', { class: 'skeleton-line skeleton-genre shimmer' }),
        h('div', { class: 'skeleton-line skeleton-title shimmer' }),
        h('div', { class: 'skeleton-line shimmer', style: 'width:55%' })
      )
    ));
  }
}

/* ============================================================
   CARD BUILDER
   ============================================================ */
function buildCard(g) {
  const platClass = 'badge-' + g.platform;
  const platLabel = platformLabel(g.platform);

  return h('article', { class: 'card', role: 'listitem' },
    h('button', {
      class: 'card-hit',
      onclick: () => openDetail(g),
      'aria-label': `View details for ${g.title}`
    },
      h('div', { class: 'card-cover-wrap' },
        coverEl(g, 'card-cover'),
        h('div', { class: 'card-platform-badge ' + platClass }, platLabel),
        h('div', { class: 'card-cover-overlay' },
          h('span', { class: 'card-play-btn' },
            h('svg', { html: '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="5,3 19,12 5,21"/></svg>' }),
            'View Details'
          )
        )
      ),
      h('div', { class: 'card-body' },
        h('div', { class: 'card-genre' }, g.genre || 'Game'),
        h('h3', null, g.title),
        h('div', { class: 'card-footer' },
          starsEl(g.rating),
          g.size
            ? h('span', { class: 'card-size' }, g.size)
            : h('span', { class: 'card-downloads' },
                h('span', { 'aria-hidden': 'true' }, '↓ '),
                fmtNum(g.downloads || 0)
              )
        )
      )
    )
  );
}

/* ============================================================
   RENDER GRID
   ============================================================ */
function renderGrid(list) {
  grid.replaceChildren();

  const countEl = document.getElementById('count');
  if (countEl) {
    countEl.textContent = list.length
      ? `${list.length} ${list.length === 1 ? 'game' : 'games'} found`
      : '';
  }

  if (!list.length) {
    grid.append(
      h('div', { class: 'empty' },
        h('div', { class: 'empty-icon', 'aria-hidden': 'true' }, '🎮'),
        h('h3', null, 'No games found'),
        h('p', null, 'Try a different genre, platform, or search term.')
      )
    );
    return;
  }

  list.forEach(g => grid.append(buildCard(g)));
}

/* ============================================================
   SPOTLIGHT (hero featured game)
   ============================================================ */
async function renderSpotlight() {
  const box = document.getElementById('spotlight');
  if (!box) return;

  try {
    const list = await api('/api/games?featured=true&sort=rating');
    if (!list.length) { box.hidden = true; return; }

    const g = list[0];
    box.hidden = false;
    box.replaceChildren(
      coverEl(g, 'spot-cover'),
      h('div', { class: 'spot-body' },
        h('span', { class: 'spot-badge' },
          h('span', { 'aria-hidden': 'true' }, '★'),
          ' Featured'
        ),
        h('h2', null, g.title),
        h('div', { class: 'tags' },
          h('span', { class: 'tag tag-' + g.platform }, platformLabel(g.platform)),
          h('span', { class: 'tag' }, g.genre),
          starsEl(g.rating)
        ),
        h('p', { class: 'spot-desc' }, (g.description || '').slice(0, 100) + (g.description?.length > 100 ? '…' : '')),
        h('div', { style: 'display:flex;gap:.75rem;flex-wrap:wrap' },
          h('button', { class: 'btn btn-primary', onclick: () => openDetail(g) }, 'View Details'),
          g.hasDownload
            ? h('a', {
                class: 'btn btn-outline',
                href: '/download/' + encodeURIComponent(g.id)
              }, '↓ Download')
            : null
        )
      )
    );
  } catch {
    box.hidden = true;
  }
}

/* ============================================================
   LOAD GAMES + UPDATE STATS
   ============================================================ */
async function load() {
  renderSkeletons();

  const p = new URLSearchParams();
  if (state.platform) p.set('platform', state.platform);
  if (state.genre)    p.set('genre', state.genre);
  if (state.q)        p.set('q', state.q);
  p.set('sort', state.sort);

  try {
    const list = await api('/api/games?' + p);
    renderGrid(list);
  } catch {
    grid.replaceChildren(
      h('div', { class: 'empty' },
        h('div', { class: 'empty-icon', 'aria-hidden': 'true' }, '⚠️'),
        h('h3', null, 'Could not load games'),
        h('p', null, 'Check your connection and reload the page.')
      )
    );
  }
}

/* ============================================================
   UPDATE STATS (hero + stats bar)
   ============================================================ */
async function updateStats() {
  try {
    const all = await api('/api/games');
    const totalGames     = all.length;
    const totalDownloads = all.reduce((s, g) => s + (g.downloads || 0), 0);

    // Hero stats
    const hGames = document.getElementById('stat-games');
    const hDl    = document.getElementById('stat-downloads');
    if (hGames) animateCount(hGames, totalGames);
    if (hDl)    animateCount(hDl, totalDownloads);

    // Stats bar
    const sbGames = document.getElementById('sbar-games');
    const sbDl    = document.getElementById('sbar-downloads');
    const sbGenres = document.getElementById('sbar-genres');
    if (sbGames)  animateCount(sbGames, totalGames);
    if (sbDl)     animateCount(sbDl, totalDownloads);

    if (sbGenres) {
      const genres = [...new Set(all.map(g => g.genre))].length;
      animateCount(sbGenres, genres);
    }
  } catch { /* silently ignore */ }
}

/* ============================================================
   GENRE CHIPS
   ============================================================ */
async function buildGenreChips() {
  const container = document.getElementById('genre-chips');
  if (!container) return;

  try {
    const genres = await api('/api/genres');
    genres.forEach(g => {
      const btn = h('button', {
        class: 'chip',
        'data-genre': g,
        onclick: () => setGenre(g)
      }, g);
      container.append(btn);
    });
  } catch { /* ignore */ }
}

function setGenre(genre) {
  state.genre = genre;
  document.querySelectorAll('.genre-chips .chip').forEach(c => {
    c.classList.toggle('active', c.dataset.genre === genre);
  });
  load();
}

/* ============================================================
   PLATFORM FILTER
   ============================================================ */
function setPlatform(p, scroll) {
  state.platform = p;
  document.querySelectorAll('.nav-btn').forEach(b =>
    b.classList.toggle('is-on', b.dataset.platform === p)
  );
  if (listTitle) {
    listTitle.textContent =
      p === 'pc'      ? 'PC Games' :
      p === 'android' ? 'Android APKs' :
                        'All Games';
  }
  load();
  if (scroll) {
    document.getElementById('browse')?.scrollIntoView({ behavior: 'smooth' });
  }
}

/* ============================================================
   DETAIL MODAL
   ============================================================ */
function openDetail(g) {
  const dlBtn = g.hasDownload
    ? h('a', {
        class: 'btn btn-primary',
        href: '/download/' + encodeURIComponent(g.id),
        style: 'flex:1'
      },
        h('svg', { html: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3v14M5 17l7 7 7-7"/><path d="M3 21h18"/></svg>' }),
        `Download for ${platformLabel(g.platform)}`
      )
    : h('button', { class: 'btn btn-ghost', disabled: true, style: 'flex:1' },
        'Download not available yet'
      );

  const facts = [
    ['Platform',  platformLabel(g.platform)],
    ['Genre',     g.genre || '—'],
    ['Version',   g.version  || 'Not listed'],
    ['Size',      g.size     || 'Not listed'],
    ['File type', g.fileType || 'Not listed'],
    ['Downloads', fmtNum(g.downloads || 0)]
  ];

  dlg.replaceChildren(
    /* Close button */
    h('button', { class: 'close', onclick: () => dlg.close(), 'aria-label': 'Close dialog' }, '✕'),

    /* Cover */
    coverEl(g, 'detail-cover'),

    /* Body */
    h('div', { class: 'detail-body' },
      h('div', { class: 'tags' },
        h('span', { class: 'tag tag-' + g.platform }, platformLabel(g.platform)),
        h('span', { class: 'tag' }, g.genre),
        g.featured ? h('span', { class: 'tag', style: 'color:#ffd60a;border-color:rgba(255,214,10,.4)' }, '★ Featured') : null
      ),
      h('h2', null, g.title),
      starsEl(g.rating),
      h('p', { class: 'detail-desc' }, g.description || 'No description available.'),

      /* Facts grid */
      h('dl', { class: 'facts' },
        ...facts.map(([k, v]) =>
          h('div', null, h('dt', null, k), h('dd', null, v))
        )
      ),

      /* Actions */
      h('div', { style: 'display:flex;gap:.75rem;flex-wrap:wrap' },
        dlBtn,
        h('button', {
          class: 'btn btn-ghost',
          onclick: () => dlg.close(),
          style: 'flex-shrink:0'
        }, 'Close')
      )
    )
  );

  dlg.showModal();
}

/* Close on backdrop click */
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });

/* Close on Escape is native — also re-enable scroll */
dlg.addEventListener('close', () => { document.body.style.overflow = ''; });
dlg.addEventListener('open',  () => { document.body.style.overflow = 'hidden'; }, true);

/* ============================================================
   EVENT LISTENERS
   ============================================================ */

/* Nav platform buttons */
document.querySelectorAll('.nav-btn').forEach(b =>
  b.addEventListener('click', () => setPlatform(b.dataset.platform, true))
);

/* Hero CTA buttons */
document.getElementById('goPc')?.addEventListener('click', () => setPlatform('pc', true));
document.getElementById('goAndroid')?.addEventListener('click', () => setPlatform('android', true));

/* Sort select */
document.getElementById('sort')?.addEventListener('change', e => {
  state.sort = e.target.value;
  load();
});

/* Search with debounce */
let searchTimer;
document.getElementById('q')?.addEventListener('input', e => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.q = e.target.value.trim();
    load();
  }, 280);
});

/* ============================================================
   INIT
   ============================================================ */
(async function init() {
  /* Fire parallel requests */
  await Promise.allSettled([
    renderSpotlight(),
    buildGenreChips(),
    updateStats(),
    load()
  ]);
})();

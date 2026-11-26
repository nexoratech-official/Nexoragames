'use strict';
const app = document.getElementById('app');
const HEAD = { 'X-Requested-With': 'nexora' };

async function call(method, url, body) {
  const opts = { method, headers: { ...HEAD }, credentials: 'same-origin' };
  if (body instanceof FormData) opts.body = body;
  else if (body) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
  const r = await fetch(url, opts);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(data.error || 'Request failed.'); e.status = r.status; throw e; }
  return data;
}

/* ---------- login ---------- */
function showLogin(note) {
  const msg = h('p', { class: 'msg', role: 'alert' }, note || '');
  const user = h('input', { id: 'u', type: 'text', autocomplete: 'username', required: true });
  const pass = h('input', { id: 'p', type: 'password', autocomplete: 'current-password', required: true });
  const form = h('form', { class: 'login', onsubmit: async e => {
    e.preventDefault(); msg.textContent = '';
    try {
      await call('POST', '/api/admin/login', { username: user.value, password: pass.value });
      showDashboard();
    } catch (err) { msg.textContent = err.message; pass.value = ''; }
  } },
    h('h1', null, 'Admin sign in'),
    h('div', { class: 'field' }, h('label', { for: 'u' }, 'Username'), user),
    h('div', { class: 'field' }, h('label', { for: 'p' }, 'Password'), pass),
    msg,
    h('button', { class: 'btn btn-primary', type: 'submit' }, 'Sign in'));
  app.replaceChildren(form);
  user.focus();
}

/* ---------- dashboard ---------- */
async function showDashboard() {
  let games;
  try { games = await call('GET', '/api/admin/games'); }
  catch (err) { if (err.status === 401) return showLogin(); throw err; }

  const tbody = h('tbody');
  games.forEach(g => tbody.append(h('tr', null,
    h('td', null, coverEl(g, 'thumb')),
    h('td', null, h('strong', null, g.title), h('div', { class: 'hint' }, (g.genre || '') + (g.version ? ' · v' + g.version : ''))),
    h('td', null, platformLabel(g.platform)),
    h('td', null, g.fileType ? `${g.fileType}${g.size ? ' · ' + g.size : ''}` : h('span', { class: 'hint' }, 'No file')),
    h('td', null, String(g.downloads)),
    h('td', null, h('div', { class: 'row-actions' },
      h('button', { class: 'btn btn-ghost btn-sm', onclick: () => openForm(g) }, 'Edit'),
      h('button', { class: 'btn btn-danger btn-sm', onclick: () => remove(g) }, 'Delete'))))));

  const table = games.length
    ? h('div', { class: 'table-wrap' }, h('table', null,
        h('thead', null, h('tr', null, ['Cover', 'Game', 'Platform', 'Package', 'Downloads', 'Actions'].map(t => h('th', null, t)))), tbody))
    : h('div', { class: 'empty' }, h('h3', null, 'No games yet'), h('p', null, 'Choose Add game to publish your first one.'));

  app.replaceChildren(h('div', { class: 'admin-wrap' },
    h('div', { class: 'admin-head' },
      h('h1', null, 'Game library'),
      h('div', { class: 'row-actions' },
        h('a', { class: 'btn btn-ghost btn-sm', href: '/' }, 'View site'),
        h('button', { class: 'btn btn-primary btn-sm', onclick: () => openForm(null) }, 'Add game'),
        h('button', { class: 'btn btn-ghost btn-sm', onclick: async () => { await call('POST', '/api/admin/logout'); showLogin(); } }, 'Sign out'))),
    table));
}

async function remove(g) {
  if (!confirm(`Delete "${g.title}" and its uploaded files? This cannot be undone.`)) return;
  try { await call('DELETE', '/api/admin/games/' + encodeURIComponent(g.id)); showDashboard(); }
  catch (err) { alert(err.message); }
}

/* ---------- add / edit form ---------- */
function openForm(g) {
  const editing = Boolean(g);
  const msg = h('p', { class: 'msg', role: 'alert' });
  const bar = h('i'); const barWrap = h('div', { class: 'progress', hidden: true }, bar);
  const f = {
    title: h('input', { id: 'f-title', type: 'text', maxlength: 80, required: true, value: g?.title || '' }),
    platform: h('select', { id: 'f-platform' },
      h('option', { value: 'pc' }, 'PC (EXE, MSI, ZIP)'), h('option', { value: 'android' }, 'Android (APK)')),
    genre: h('input', { id: 'f-genre', type: 'text', maxlength: 30, value: g?.genre || '' }),
    version: h('input', { id: 'f-version', type: 'text', maxlength: 20, value: g?.version || '' }),
    rating: h('input', { id: 'f-rating', type: 'number', min: 0, max: 5, step: 0.1, value: g ? g.rating : 4 }),
    description: h('textarea', { id: 'f-desc', maxlength: 1000 }, g?.description || ''),
    cover: h('input', { id: 'f-cover', type: 'file', accept: '.jpg,.jpeg,.png,.webp' }),
    pkg: h('input', { id: 'f-pkg', type: 'file', accept: '.apk,.exe,.msi,.zip' }),
    url: h('input', { id: 'f-url', type: 'url', placeholder: 'https://', value: g?.externalUrl || '' }),
    featured: h('input', { id: 'f-feat', type: 'checkbox', checked: g?.featured || false }),
    rmCover: h('input', { id: 'f-rmc', type: 'checkbox' }),
    rmPkg: h('input', { id: 'f-rmp', type: 'checkbox' })
  };
  f.platform.value = g?.platform || 'pc';
  const field = (label, el, id, hint) => h('div', { class: 'field' }, h('label', { for: id }, label), el, hint ? h('span', { class: 'hint' }, hint) : null);

  const dlg = h('dialog', { class: 'form-dlg' });
  const submit = h('button', { class: 'btn btn-primary', type: 'submit' }, editing ? 'Save changes' : 'Add game');
  const form = h('form', { onsubmit: e => {
    e.preventDefault(); msg.textContent = ''; msg.className = 'msg';
    const fd = new FormData();
    fd.append('title', f.title.value); fd.append('platform', f.platform.value);
    fd.append('genre', f.genre.value); fd.append('version', f.version.value);
    fd.append('rating', f.rating.value); fd.append('description', f.description.value);
    fd.append('externalUrl', f.url.value); fd.append('featured', f.featured.checked);
    fd.append('removeCover', f.rmCover.checked); fd.append('removePackage', f.rmPkg.checked);
    if (f.cover.files[0]) fd.append('cover', f.cover.files[0]);
    if (f.pkg.files[0]) fd.append('package', f.pkg.files[0]);

    /* XHR so large uploads can show progress */
    const xhr = new XMLHttpRequest();
    xhr.open(editing ? 'PUT' : 'POST', editing ? '/api/admin/games/' + encodeURIComponent(g.id) : '/api/admin/games');
    xhr.setRequestHeader('X-Requested-With', 'nexora');
    xhr.upload.onprogress = ev => { if (ev.lengthComputable) { barWrap.hidden = false; bar.style.width = (ev.loaded / ev.total * 100) + '%'; } };
    xhr.onload = () => {
      submit.disabled = false;
      let data = {}; try { data = JSON.parse(xhr.responseText); } catch {}
      if (xhr.status >= 200 && xhr.status < 300) { dlg.close(); dlg.remove(); showDashboard(); }
      else if (xhr.status === 401) { dlg.close(); dlg.remove(); showLogin('Your session expired. Sign in again.'); }
      else msg.textContent = data.error || 'Upload failed.';
    };
    xhr.onerror = () => { submit.disabled = false; msg.textContent = 'Network error. Check your connection and try again.'; };
    submit.disabled = true;
    xhr.send(fd);
  } },
    h('h2', null, editing ? 'Edit game' : 'Add game'),
    field('Title', f.title, 'f-title'),
    h('div', { class: 'two' }, field('Platform', f.platform, 'f-platform'), field('Genre', f.genre, 'f-genre')),
    h('div', { class: 'two' }, field('Version', f.version, 'f-version'), field('Rating (0 to 5)', f.rating, 'f-rating')),
    field('Description', f.description, 'f-desc'),
    field('Cover image', f.cover, 'f-cover', editing && g.cover ? 'Choose a file to replace the current cover. JPG, PNG or WEBP.' : 'JPG, PNG or WEBP.'),
    editing && g.cover ? h('label', { class: 'check' }, f.rmCover, 'Remove current cover') : null,
    field('Game package', f.pkg, 'f-pkg', editing && g.fileName ? `Current file: ${g.fileName}. Choose a file to replace it.` : 'APK, EXE, MSI or ZIP.'),
    editing && g.fileName ? h('label', { class: 'check' }, f.rmPkg, 'Remove current package') : null,
    field('External download link (optional)', f.url, 'f-url', 'Used when no package is uploaded.'),
    h('label', { class: 'check' }, f.featured, 'Show as featured on the homepage'),
    barWrap, msg,
    h('div', { class: 'form-actions' },
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { dlg.close(); dlg.remove(); } }, 'Cancel'),
      submit));
  dlg.append(form);
  document.body.append(dlg);
  dlg.showModal();
  f.title.focus();
}

/* ---------- start ---------- */
call('GET', '/api/admin/me').then(showDashboard).catch(() => showLogin());

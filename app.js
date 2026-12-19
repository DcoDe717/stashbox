'use strict';

const STORAGE_KEY = 'stashbox.bookmarks.v1';
const STATUSES = ['unread', 'reading', 'done'];
const STATUS_LABELS = { unread: 'Unread', reading: 'Reading', done: 'Done' };
const NEXT_STATUS = { unread: 'reading', reading: 'done', done: 'unread' };

const state = {
  q: '',
  items: [],
  filter: { status: '', favorite: false, tag: '' },
  editingId: null,
};

const $ = (selector) => document.querySelector(selector);

// Small DOM builder. Text is always set via textContent, so saved content can't inject HTML.
function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) {
    if (child === undefined || child === null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function toast(message, isError = false) {
  const el = $('#toast');
  el.textContent = message;
  el.className = `toast show${isError ? ' error' : ''}`;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 3000);
}

// ---------- storage ----------

function loadItems() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.items));
  } catch {
    toast('Could not save to browser storage. It may be full.', true);
  }
  render();
}

// ---------- helpers ----------

function newId() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeUrl(input) {
  let value = String(input || '').trim();
  if (!value) throw new Error('A link is required');
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) value = `https://${value}`;

  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('That is not a valid link');
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Only http and https links can be saved');
  }
  return url.toString();
}

function parseTags(input) {
  const list = Array.isArray(input) ? input : String(input || '').split(',');
  const tags = list
    .map((t) =>
      String(t)
        .trim()
        .toLowerCase()
        .replace(/\s+/g, '-')
        .replace(/[^\p{L}\p{N}_-]/gu, '')
    )
    .filter(Boolean);
  return [...new Set(tags)].slice(0, 20);
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

const findByUrl = (url) => state.items.find((b) => b.url === url);

function matchesFilter(b) {
  const f = state.filter;
  if (f.status && b.status !== f.status) return false;
  if (f.favorite && !b.favorite) return false;
  if (f.tag && !b.tags.includes(f.tag)) return false;
  return true;
}

function matchesSearch(b, query) {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return true;
  const haystack = [b.title, b.url, b.notes, b.tags.join(' ')].join(' ').toLowerCase();
  return terms.every((term) => haystack.includes(term));
}

function setFilter(patch) {
  state.filter = { status: '', favorite: false, tag: '', ...patch };
  render();
}

// ---------- actions ----------

function addBookmark({ url, title = '', notes = '', tags = '' }) {
  const normalized = normalizeUrl(url);
  if (findByUrl(normalized)) throw new Error('This link is already saved');

  const now = new Date().toISOString();
  state.items.push({
    id: newId(),
    url: normalized,
    title: String(title).trim().slice(0, 300),
    notes: String(notes).trim().slice(0, 2000),
    tags: parseTags(tags),
    status: 'unread',
    favorite: false,
    createdAt: now,
    updatedAt: now,
  });
  persist();
}

function updateBookmark(id, patch) {
  const item = state.items.find((b) => b.id === id);
  if (!item) return;
  Object.assign(item, patch, { updatedAt: new Date().toISOString() });
  persist();
}

function deleteBookmark(item) {
  if (!confirm(`Delete "${item.title || item.url}"?`)) return;
  state.items = state.items.filter((b) => b.id !== item.id);
  toast('Deleted');
  persist();
}

function openEditor(id) {
  const item = state.items.find((b) => b.id === id);
  if (!item) return;

  state.editingId = id;
  const form = $('#edit-form');
  form.elements.title.value = item.title;
  form.elements.url.value = item.url;
  form.elements.tags.value = item.tags.join(', ');
  form.elements.notes.value = item.notes;
  form.elements.status.value = item.status;
  form.elements.favorite.checked = item.favorite;
  $('#editor').showModal();
}

// ---------- rendering ----------

function visibleItems() {
  return [...state.items]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .filter((b) => matchesFilter(b) && matchesSearch(b, state.q));
}

function render() {
  renderSidebar();

  const items = visibleItems();
  $('#count').textContent = `${items.length} item${items.length === 1 ? '' : 's'}`;

  const list = $('#list');
  if (!items.length) {
    const message = state.q
      ? 'No matches.'
      : state.items.length
        ? 'Nothing in this view.'
        : 'Nothing saved yet. Paste a link above to get started.';
    list.replaceChildren(h('div', { class: 'empty', text: message }));
    return;
  }
  list.replaceChildren(...items.map(card));
}

function navButton(label, count, active, onclick) {
  return h(
    'button',
    { class: `nav-btn${active ? ' active' : ''}`, onclick },
    h('span', { text: label }),
    h('span', { class: 'count', text: String(count) })
  );
}

function renderSidebar() {
  const f = state.filter;
  const countWhere = (fn) => state.items.filter(fn).length;

  const statusItems = [
    ['All', state.items.length, !f.status && !f.favorite && !f.tag, () => setFilter({})],
    ['Unread', countWhere((b) => b.status === 'unread'), f.status === 'unread', () => setFilter({ status: 'unread' })],
    ['Reading', countWhere((b) => b.status === 'reading'), f.status === 'reading', () => setFilter({ status: 'reading' })],
    ['Done', countWhere((b) => b.status === 'done'), f.status === 'done', () => setFilter({ status: 'done' })],
    ['Favorites', countWhere((b) => b.favorite), f.favorite, () => setFilter({ favorite: true })],
  ];
  $('#status-nav').replaceChildren(
    ...statusItems.map(([label, n, active, onclick]) => navButton(label, n, active, onclick))
  );

  const tagCounts = new Map();
  for (const b of state.items) {
    for (const t of b.tags) tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
  }
  const tagButtons = [...tagCounts]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([tag, n]) =>
      navButton(`#${tag}`, n, f.tag === tag, () => setFilter({ tag: f.tag === tag ? '' : tag }))
    );

  $('#tag-nav').replaceChildren(
    ...(tagButtons.length ? tagButtons : [h('p', { class: 'muted', text: 'No tags yet' })])
  );
}

function card(b) {
  const next = NEXT_STATUS[b.status];

  return h(
    'article',
    { class: 'card' },
    h(
      'div',
      { class: 'card-top' },
      h('span', { class: `badge badge-${b.status}`, text: STATUS_LABELS[b.status] }),
      h(
        'button',
        {
          class: `icon-btn fav${b.favorite ? ' on' : ''}`,
          title: b.favorite ? 'Remove from favorites' : 'Add to favorites',
          'aria-label': 'Toggle favorite',
          onclick: () => updateBookmark(b.id, { favorite: !b.favorite }),
        },
        b.favorite ? '★' : '☆'
      )
    ),
    h(
      'h3',
      { class: 'card-title' },
      h('a', { href: b.url, target: '_blank', rel: 'noopener noreferrer', text: b.title || b.url })
    ),
    h('p', { class: 'card-meta', text: hostOf(b.url) }),
    Boolean(b.notes) && h('p', { class: 'card-desc', text: b.notes }),
    b.tags.length > 0 &&
      h('div', { class: 'tags' }, b.tags.map((t) => h('span', { class: 'tag', text: `#${t}` }))),
    h(
      'div',
      { class: 'card-actions' },
      h('button', {
        class: 'btn btn-primary',
        onclick: () => updateBookmark(b.id, { status: next }),
        text: `Mark ${next}`,
      }),
      h('button', { class: 'btn', onclick: () => openEditor(b.id), text: 'Edit' }),
      h('button', {
        class: 'btn btn-ghost btn-danger',
        onclick: () => deleteBookmark(b),
        text: 'Delete',
      })
    )
  );
}

// ---------- import & export ----------

function exportBookmarks() {
  const payload = JSON.stringify(
    { app: 'stashbox', version: 1, exportedAt: new Date().toISOString(), bookmarks: state.items },
    null,
    2
  );
  const url = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
  const link = h('a', {
    href: url,
    download: `stashbox-${new Date().toISOString().slice(0, 10)}.json`,
  });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function importBookmarks(file) {
  try {
    const data = JSON.parse(await file.text());
    const list = Array.isArray(data) ? data : data.bookmarks;
    if (!Array.isArray(list)) throw new Error('This file does not contain bookmarks');

    const now = new Date().toISOString();
    let added = 0;
    let skipped = 0;

    for (const entry of list) {
      try {
        const url = normalizeUrl(entry.url);
        if (findByUrl(url)) {
          skipped++;
          continue;
        }
        state.items.push({
          id: newId(),
          url,
          title: String(entry.title || '').slice(0, 300),
          notes: String(entry.notes || '').slice(0, 2000),
          tags: parseTags(entry.tags || []),
          status: STATUSES.includes(entry.status) ? entry.status : 'unread',
          favorite: entry.favorite === true,
          createdAt: typeof entry.createdAt === 'string' ? entry.createdAt : now,
          updatedAt: now,
        });
        added++;
      } catch {
        skipped++;
      }
    }

    persist();
    toast(`Imported ${added}, skipped ${skipped}`);
  } catch (err) {
    toast(err.message || 'Import failed', true);
  }
}

// ---------- events ----------

$('#add-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const urlInput = $('#add-url');
  const titleInput = $('#add-title');
  const tagsInput = $('#add-tags');

  try {
    addBookmark({ url: urlInput.value, title: titleInput.value, tags: tagsInput.value });
    urlInput.value = '';
    titleInput.value = '';
    tagsInput.value = '';
    toast('Saved');
  } catch (err) {
    toast(err.message, true);
  }
});

$('#edit-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const f = event.currentTarget.elements;
  updateBookmark(state.editingId, {
    title: f.title.value.trim().slice(0, 300),
    tags: parseTags(f.tags.value),
    notes: f.notes.value.trim().slice(0, 2000),
    status: STATUSES.includes(f.status.value) ? f.status.value : 'unread',
    favorite: f.favorite.checked,
  });
  state.editingId = null;
  $('#editor').close();
  toast('Changes saved');
});

$('#cancel-edit').addEventListener('click', () => {
  state.editingId = null;
  $('#editor').close();
});

$('#search').addEventListener('input', (event) => {
  state.q = event.target.value.trim();
  render();
});

$('#export-btn').addEventListener('click', exportBookmarks);

$('#import-file').addEventListener('change', (event) => {
  const file = event.target.files[0];
  event.target.value = '';
  if (file) importBookmarks(file);
});

document.addEventListener('keydown', (event) => {
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  const dialogOpen = Boolean(document.querySelector('dialog[open]'));
  if (event.key === '/' && !typing && !dialogOpen) {
    event.preventDefault();
    $('#search').focus();
  }
});

state.items = loadItems();
render();

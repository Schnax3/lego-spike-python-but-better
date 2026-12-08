import { Hub } from './hub.js';
import { Editor } from './editor.js';
import { Projects } from './projects.js';
import { API } from './api.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

const hub = new Hub();
let busy = false;
let running = false;
let runningSlot = 0;

// ---------- Konsole ----------
function log(text, type = 'out') {
  const box = $('console');
  const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 30;
  if (type === 'out') box.append(document.createTextNode(text));
  else {
    if (box.textContent && !box.textContent.endsWith('\n')) box.append('\n');
    box.append(el('span', { className: type, textContent: text + '\n' }));
  }
  while (box.childNodes.length > 2000) box.firstChild.remove();
  if (atBottom) box.scrollTop = box.scrollHeight;
}

// ---------- Projekte & Editor ----------
let storageWarned = false;
const projects = new Projects(() => {
  if (storageWarned) return;
  storageWarned = true;
  queueMicrotask(() => log('Speichern im Browser nicht möglich. Lade dein Programm als Datei herunter.', 'error'));
});

const editor = new Editor({
  input: $('code'), output: $('highlight'), gutter: $('gutter'), popup: $('autocomplete'),
  onChange: (code) => projects.update({ code }),
});

function renderProjects() {
  $('projects').replaceChildren(...projects.list.map((p) => {
    const open = el('button', { className: 'project', textContent: p.name, title: p.name });
    open.addEventListener('click', () => { projects.select(p.id); showProject(); });
    const remove = el('button', { className: 'remove', textContent: '×', title: 'Löschen' });
    remove.setAttribute('aria-label', `${p.name} löschen`);
    remove.addEventListener('click', () => {
      if (!confirm(`"${p.name}" wirklich löschen?`)) return;
      projects.remove(p.id);
      showProject();
    });
    return el('li', { className: p.id === projects.active.id ? 'active' : '' }, open, remove);
  }));
}

function showProject() {
  const p = projects.active;
  $('name').value = p.name;
  $('slot').value = p.slot;
  editor.value = p.code;
  renderProjects();
}

for (let i = 0; i < 20; i++) $('slot').append(el('option', { value: i, textContent: `Slot ${i}` }));
$('slot').addEventListener('change', () => projects.update({ slot: Number($('slot').value) }));
$('name').addEventListener('change', () => {
  projects.update({ name: $('name').value.trim() || 'Ohne Namen' });
  showProject();
});
$('new').addEventListener('click', () => {
  projects.create(`Programm ${projects.list.length + 1}`);
  showProject();
});
$('open').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', async () => {
  const file = $('file').files[0];
  if (!file) return;
  const code = (await file.text()).replace(/\r\n?/g, '\n');
  projects.create(file.name.replace(/\.py$/i, ''), code);
  $('file').value = '';
  showProject();
});
$('download').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([editor.value], { type: 'text/x-python' }));
  const name = projects.active.name.replace(/[\\/:*?"<>|]/g, '_');
  el('a', { href: url, download: `${name}.py` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

// ---------- Referenz ----------
$('reference').replaceChildren(...Object.entries(API).map(([module, { import: importLine, items }]) =>
  el('details', {},
    el('summary', { textContent: module }),
    ...items.map(([call, help]) => {
      const snippet = `${module}.${call}`;
      const button = el('button', { className: 'snippet', title: 'Einfügen' },
        el('code', { textContent: snippet }), el('small', { textContent: help }));
      button.addEventListener('click', () => {
        const imports = [importLine];
        if (snippet.includes('port.') && module !== 'port') imports.push('from hub import port');
        editor.insertSnippet(snippet, imports);
      });
      return button;
    }))));

// ---------- Hub ----------
function updateButtons() {
  const on = hub.connected;
  $('connect').textContent = on ? 'Trennen' : 'Hub verbinden';
  $('connect').disabled = busy || !Hub.supported;
  $('run').disabled = $('upload').disabled = !on || busy;
  $('stop').disabled = !on || busy || !running;
  $('status').textContent = on ? hub.name || 'Verbunden' : 'Nicht verbunden';
  document.body.classList.toggle('connected', on);
  document.body.classList.toggle('running', running);
}

async function action(task) {
  if (busy) return;
  busy = true;
  updateButtons();
  try {
    await task();
  } catch (err) {
    // Auswahlfenster einfach geschlossen: kein Fehler
    if (err.name !== 'NotFoundError') log(err.message, 'error');
  } finally {
    busy = false;
    $('progress').hidden = true;
    updateButtons();
  }
}

async function transfer(slot) {
  if (!editor.value.trim()) throw new Error('Das Programm ist leer');
  if (running) await hub.stop(runningSlot);
  running = false;
  $('progress').hidden = false;
  $('progress').value = 0;
  await hub.upload(editor.value, slot, (f) => ($('progress').value = f));
  log(`Programm in Slot ${slot} übertragen`, 'info');
}

$('connect').addEventListener('click', () => action(async () => {
  if (hub.connected) return hub.disconnect();
  await hub.connect();
  log(`Verbunden mit ${hub.name} (Firmware ${hub.info.firmware})`, 'info');
}));
$('upload').addEventListener('click', () => action(() => transfer(projects.active.slot)));
$('run').addEventListener('click', () => action(async () => {
  const { slot } = projects.active;
  await transfer(slot);
  runningSlot = slot;
  await hub.start(slot);
}));
$('stop').addEventListener('click', () => action(() => hub.stop(runningSlot)));
$('clear').addEventListener('click', () => ($('console').textContent = ''));

hub.addEventListener('console', (e) => log(e.detail));
hub.addEventListener('program', (e) => {
  running = e.detail;
  log(running ? 'Programm gestartet' : 'Programm beendet', 'info');
  updateButtons();
});
hub.addEventListener('disconnect', () => {
  running = false;
  log('Hub getrennt', 'info');
  renderDevices([]);
  updateButtons();
});

document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey)) return;
  if (e.key === 'Enter') { e.preventDefault(); $('run').click(); }
  else if (e.key === '.') { e.preventDefault(); $('stop').click(); }
  else if (e.key.toLowerCase() === 's') { e.preventDefault(); $('download').click(); }
});

// ---------- Live-Werte ----------
const PORTS = 'ABCDEF';
const COLORS = {
  0: ['Schwarz', '#111'], 1: ['Magenta', '#e0218a'], 2: ['Lila', '#7b3fbf'], 3: ['Blau', '#1f6feb'],
  4: ['Azur', '#4cc3ff'], 5: ['Türkis', '#20c7b5'], 6: ['Grün', '#2ea043'], 7: ['Gelb', '#f2cc0c'],
  8: ['Orange', '#f08000'], 9: ['Rot', '#d1242f'], 10: ['Weiß', '#fff'],
};
const MOTORS = { 0x30: 'Mittlerer Motor', 0x31: 'Großer Motor', 0x41: 'Kleiner Motor' };

function describe(d) {
  switch (d.kind) {
    case 'motor': return [MOTORS[d.deviceType] ?? 'Motor', `${d.position}°`, `Position ${d.absolute}°, Tempo ${d.speed}`];
    case 'force': return ['Kraftsensor', `${d.value}`, d.pressed ? 'gedrückt' : 'nicht gedrückt'];
    case 'color': return ['Farbsensor', COLORS[d.color]?.[0] ?? 'keine Farbe', `RGB ${d.r} ${d.g} ${d.b}`, COLORS[d.color]?.[1]];
    case 'distance': return ['Abstandssensor', d.mm < 0 ? '–' : `${d.mm} mm`, d.mm < 0 ? 'nichts erkannt' : 'Abstand'];
    case 'colormatrix': return ['3×3-Farbmatrix', 'verbunden', ''];
  }
}

const portCards = [...PORTS].map((letter) => {
  const parts = {
    name: el('small'), value: el('strong'), extra: el('small'), swatch: el('i', { hidden: true }),
  };
  parts.card = el('div', { className: 'port' }, el('b', { textContent: letter }),
    el('div', {}, parts.name, el('div', {}, parts.swatch, parts.value), parts.extra));
  $('ports').append(parts.card);
  return parts;
});
const pixels = Array.from({ length: 25 }, () => $('matrix').appendChild(el('span')));

function renderDevices(devices) {
  const byKind = (kind) => devices.find((d) => d.kind === kind);
  portCards.forEach((parts, port) => {
    const d = devices.find((x) => x.port === port);
    const [name, value, extra, color] = d ? describe(d) : ['frei', '', ''];
    parts.card.classList.toggle('empty', !d);
    parts.name.textContent = name;
    parts.value.textContent = value;
    parts.extra.textContent = extra;
    parts.swatch.hidden = !color;
    parts.swatch.style.background = color ?? '';
  });
  const battery = byKind('battery');
  $('battery').textContent = battery ? `Akku ${battery.level} %` : '';
  const imu = byKind('imu');
  // Der Hub liefert Zehntelgrad: durch 10 teilen und in Grad anzeigen.
  const deg = (tenths) => `${(tenths / 10).toFixed(1)}°`;
  $('imu').textContent = imu ? `Yaw ${deg(imu.yaw)} · Pitch ${deg(imu.pitch)} · Roll ${deg(imu.roll)}` : '';
  const matrix = byKind('matrix');
  pixels.forEach((p, i) => (p.style.opacity = 0.08 + 0.92 * Math.min(100, matrix?.pixels[i] ?? 0) / 100));
}
hub.addEventListener('devices', (e) => renderDevices(e.detail));

showProject();
renderDevices([]);
updateButtons();
if (!Hub.supported) {
  log('Dieser Browser kann kein Web Bluetooth. Nimm Chrome oder Edge (über https oder localhost). Editieren und Speichern geht trotzdem.', 'error');
}

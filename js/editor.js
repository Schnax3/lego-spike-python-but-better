// Kleiner Python-Editor ohne Abhängigkeiten: Textfeld über eingefärbtem Code.
import { API } from './api.js';

const TOKEN = /(#[^\n]*)|("""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|\b(False|None|True|and|as|assert|async|await|break|class|continue|def|del|elif|else|except|finally|for|from|global|if|import|in|is|lambda|nonlocal|not|or|pass|raise|return|try|while|with|yield)\b|\b(0x[\da-fA-F]+|\d+(?:\.\d+)?)\b|\b([A-Za-z_]\w*)(?=\s*\()/g;
const CLASSES = ['comment', 'string', 'keyword', 'number', 'call'];
const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export function highlight(code) {
  let out = '';
  let last = 0;
  for (const m of code.matchAll(TOKEN)) {
    const group = m.slice(1).findIndex((g) => g !== undefined);
    out += escape(code.slice(last, m.index)) + `<span class="tok-${CLASSES[group]}">${escape(m[0])}</span>`;
    last = m.index + m[0].length;
  }
  return out + escape(code.slice(last));
}

/** Prüft auch Sammelimporte wie "from hub import port, sound". */
export function hasImport(code, line) {
  const [, from, name] = line.match(/^(?:from (\w+) )?import (\w+)$/);
  return code.split('\n').some((l) => {
    const m = l.match(/^(?:from (\w+) )?import ([\w ,]+?)\s*(?:#.*)?$/);
    return !!m && m[1] === from && m[2].split(',').some((n) => n.trim() === name);
  });
}

export class Editor {
  constructor({ input, output, gutter, popup, onChange }) {
    Object.assign(this, { input, output, gutter, popup, onChange });
    this.matches = [];
    this.selected = 0;
    input.addEventListener('input', () => {
      this.render();
      this.complete();
      onChange(this.value);
    });
    input.addEventListener('scroll', () => this.syncScroll());
    input.addEventListener('keydown', (e) => this.key(e));
    input.addEventListener('blur', () => this.hidePopup());
    input.addEventListener('click', () => this.hidePopup());
  }

  get value() {
    return this.input.value;
  }

  set value(code) {
    this.input.value = code;
    this.input.scrollTop = this.input.scrollLeft = 0;
    this.hidePopup();
    this.render();
  }

  render() {
    this.output.innerHTML = highlight(this.value) + '\n ';
    const lines = this.value.split('\n').length;
    this.gutter.textContent = Array.from({ length: lines }, (_, i) => i + 1).join('\n') + '\n ';
    this.syncScroll();
  }

  syncScroll() {
    const { scrollTop, scrollLeft } = this.input;
    this.output.style.transform = `translate(${-scrollLeft}px, ${-scrollTop}px)`;
    this.gutter.style.transform = `translateY(${-scrollTop}px)`;
  }

  /** Fügt Text so ein, dass Rückgängig weiterhin funktioniert. */
  insert(text) {
    this.input.focus();
    if (!document.execCommand('insertText', false, text)) {
      this.input.setRangeText(text, this.input.selectionStart, this.input.selectionEnd, 'end');
      this.input.dispatchEvent(new Event('input'));
    }
  }

  /** Fügt Code aus der Referenz ein und ergänzt fehlende Imports am Anfang. */
  insertSnippet(snippet, imports) {
    this.insert(snippet);
    let cursor = this.input.selectionStart;
    for (const line of imports) {
      if (hasImport(this.value, line)) continue;
      this.input.setSelectionRange(0, 0);
      this.insert(line + '\n');
      cursor += line.length + 1;
      this.input.setSelectionRange(cursor, cursor);
    }
    this.hidePopup();
  }

  key(e) {
    const el = this.input;
    if (this.matches.length) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const step = e.key === 'ArrowDown' ? 1 : -1;
        this.selected = (this.selected + step + this.matches.length) % this.matches.length;
        return this.showPopup();
      }
      if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey || e.key === 'Tab') {
        e.preventDefault();
        return this.accept(this.selected);
      }
      if (e.key === 'Escape' || e.key.startsWith('Arrow')) return this.hidePopup();
    }
    const lineStart = el.value.lastIndexOf('\n', el.selectionStart - 1) + 1;
    if (e.key === 'Tab') {
      e.preventDefault();
      const multi = el.value.slice(el.selectionStart, el.selectionEnd).includes('\n');
      if (multi || e.shiftKey) this.editLines((line) =>
        e.shiftKey ? line.replace(/^ {1,4}/, '') : '    ' + line);
      else this.insert(' '.repeat(4 - ((el.selectionStart - lineStart) % 4)));
    } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      const before = el.value.slice(lineStart, el.selectionStart);
      let indent = before.match(/^ */)[0];
      if (/:\s*(#.*)?$/.test(before)) indent += '    ';
      this.insert('\n' + indent);
    } else if (e.key === '/' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      let remove;
      this.editLines((line, i, all) => {
        remove ??= all.filter((l) => l.trim()).every((l) => /^\s*#/.test(l));
        if (!line.trim()) return line;
        return remove ? line.replace(/^(\s*)# ?/, '$1') : line.replace(/^(\s*)/, '$1# ');
      });
    }
  }

  editLines(change) {
    const el = this.input;
    const start = el.value.lastIndexOf('\n', el.selectionStart - 1) + 1;
    const last = Math.max(el.selectionStart, el.selectionEnd - 1);
    let end = el.value.indexOf('\n', last);
    if (end === -1) end = el.value.length;
    const text = el.value.slice(start, end).split('\n').map(change).join('\n');
    el.setSelectionRange(start, end);
    if (text) this.insert(text);
    el.setSelectionRange(start, start + text.length);
  }

  complete() {
    const before = this.value.slice(0, this.input.selectionStart);
    const m = before.match(/(?:^|[^.\w])(\w+)\.(\w*)$/);
    const module = m && Object.hasOwn(API, m[1]) ? API[m[1]] : null;
    if (!module) return this.hidePopup();
    this.prefix = m[2];
    this.matches = module.items.filter(([call]) => call.startsWith(m[2]) && call !== m[2]);
    this.selected = 0;
    this.showPopup();
  }

  showPopup() {
    if (!this.matches.length) return this.hidePopup();
    this.popup.replaceChildren(...this.matches.map(([call, help], i) => {
      const li = document.createElement('li');
      li.className = i === this.selected ? 'active' : '';
      li.innerHTML = `<code>${escape(call)}</code><small>${escape(help)}</small>`;
      li.addEventListener('mousedown', (e) => {
        e.preventDefault();
        this.accept(i);
      });
      return li;
    }));
    this.popup.hidden = false;
    // Position unter dem Cursor (Monospace-Schrift)
    const lines = this.value.slice(0, this.input.selectionStart).split('\n');
    const style = getComputedStyle(this.input);
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = `${style.fontSize} ${style.fontFamily}`;
    const x = parseFloat(style.paddingLeft) + ctx.measureText(lines.at(-1)).width - this.input.scrollLeft;
    const y = parseFloat(style.paddingTop) + lines.length * parseFloat(style.lineHeight) - this.input.scrollTop;
    const box = this.input.parentElement;
    this.popup.style.left = `${Math.max(0, Math.min(x, box.clientWidth - this.popup.offsetWidth - 8))}px`;
    const above = y + this.popup.offsetHeight > box.clientHeight;
    this.popup.style.top = `${above ? Math.max(0, y - this.popup.offsetHeight - parseFloat(style.lineHeight)) : y}px`;
    this.popup.children[this.selected].scrollIntoView({ block: 'nearest' });
  }

  accept(i) {
    const [call] = this.matches[i];
    const at = this.input.selectionStart;
    this.input.setSelectionRange(at - this.prefix.length, at);
    this.insert(call);
    this.hidePopup();
  }

  hidePopup() {
    this.matches = [];
    this.popup.hidden = true;
  }
}

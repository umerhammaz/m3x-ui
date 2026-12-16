/**
 * M3X UI Behavioral, Regression, CLI Hardening & Build Gate Suite
 *
 * Covers:
 *   1. Core Runtime Guarantees (src/core/m3x.js, theme.js, spring.js)
 *   2. Component Regressions & M3 Expressive Specs (shapes, loading-indicator, table, forms, overlays, navigation)
 *   3. CSS & Docs Static Regression Invariants
 *   4. CLI Hardening & Remote Registry SHA-256 Integrity (cli/m3x.mjs)
 *   5. CDN Externalized Core, Payload Minification, Node Fallback & AI Docs Purity Gates
 *   6. Architecture, Performance & Conciseness Budgets
 *   7. M3E × Apple HIG & Liquid Glass Gates
 */

import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  acquireScrollLock,
  createRovingTabindex,
  createScope,
  createTypeahead,
  deleteInstance,
  destroyAll,
  el,
  escapeStack,
  getInstance,
  initAll,
  isDisabledElement,
  isRtl,
  prefersReducedMotion,
  registerComponent,
  releaseScrollLock,
  setInstance,
  waitForAnimations,
} from '../src/core/m3x.js';
import { animateSpring, M3_SPRINGS, rubberBand } from '../src/core/spring.js';
import { applySeedColor, contrastRatio, generateThemeFromSeed, initTheme, M3_COLOR_ROLES, setMaterial, setTheme } from '../src/core/theme.js';

import { createButtonGroup } from '../src/components/button-group/button-group.js';
import { createCheckbox } from '../src/components/checkbox/checkbox.js';
import { createShapeSvg, M3_SHAPE_NAMES, M3_SHAPES } from '../src/components/expressive-shapes/expressive-shapes.js';
import { createFabMenu } from '../src/components/fab-menu/fab-menu.js';
import { createLoadingIndicator, SHAPE_NAMES, STATIC_SOFT_BURST_PATH } from '../src/components/loading-indicator/loading-indicator.js';
import { createMenu } from '../src/components/menu/menu.js';
import { createNavigationBar } from '../src/components/navigation-bar/navigation-bar.js';
import { createPopover } from '../src/components/popover/popover.js';
import { createSearchBar } from '../src/components/search-bar/search-bar.js';
import { createSelect } from '../src/components/select/select.js';
import { createSwitch } from '../src/components/switch/switch.js';
import { createTable } from '../src/components/table/table.js';
import { createTabs } from '../src/components/tabs/tabs.js';
import { createThemeController } from '../src/components/theme-controller/theme-controller.js';

import { buildCdn } from '../scripts/build-cdn.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');
const SRC_DIR = resolve(REPO_ROOT, 'src');
const DOCS_SITE_DIR = resolve(REPO_ROOT, 'docs', 'site');
const DIST_DIR = resolve(REPO_ROOT, 'dist');
const CDN_DIR = resolve(REPO_ROOT, 'cdn');
const REGISTRY_DIR = resolve(REPO_ROOT, 'registry');
const CLI_PATH = resolve(REPO_ROOT, 'cli', 'm3x.mjs');

// ===========================================================================
// Lightweight Isolated DOM Harness (Zero External Dependencies)
// ===========================================================================

function splitTopLevelCommas(str) {
  const parts = [];
  let depthParen = 0;
  let depthBracket = 0;
  let quote = null;
  let start = 0;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (quote) {
      if (ch === '\\') { i += 1; continue; }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; continue; }
    if (ch === '(') depthParen += 1;
    else if (ch === ')') depthParen = Math.max(0, depthParen - 1);
    else if (ch === '[') depthBracket += 1;
    else if (ch === ']') depthBracket = Math.max(0, depthBracket - 1);
    else if (ch === ',' && depthParen === 0 && depthBracket === 0) {
      parts.push(str.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(str.slice(start).trim());
  return parts.filter(Boolean);
}

function splitSelectorTokens(selector) {
  const tokens = [];
  let buf = '';
  let depthParen = 0;
  let depthBracket = 0;
  let quote = null;
  for (let i = 0; i < selector.length; i += 1) {
    const ch = selector[i];
    if (quote) {
      buf += ch;
      if (ch === '\\' && i + 1 < selector.length) { buf += selector[++i]; continue; }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; buf += ch; continue; }
    if (ch === '(') depthParen += 1;
    else if (ch === ')') depthParen = Math.max(0, depthParen - 1);
    else if (ch === '[') depthBracket += 1;
    else if (ch === ']') depthBracket = Math.max(0, depthBracket - 1);

    if (depthParen === 0 && depthBracket === 0) {
      if (ch === '>') {
        if (buf.trim()) tokens.push(buf.trim());
        tokens.push('>');
        buf = '';
        continue;
      }
      if (/\s/.test(ch)) {
        if (buf.trim()) {
          tokens.push(buf.trim());
          buf = '';
        }
        if (tokens[tokens.length - 1] !== '>' && tokens[tokens.length - 1] !== ' ') {
          tokens.push(' ');
        }
        continue;
      }
    }
    buf += ch;
  }
  if (buf.trim()) tokens.push(buf.trim());
  while (tokens[tokens.length - 1] === ' ') tokens.pop();
  return tokens;
}

function parseSimpleCompound(compound, scopeNode = null) {
  let pos = 0;
  const len = compound.length;
  let tag = null;
  const ids = [];
  const classes = [];
  const attrs = [];
  const pseudos = [];

  if (pos < len && /[a-zA-Z*]/.test(compound[pos])) {
    let end = pos + 1;
    while (end < len && /[a-zA-Z0-9_-]/.test(compound[end])) end += 1;
    tag = compound.slice(pos, end).toLowerCase();
    pos = end;
  }

  while (pos < len) {
    const ch = compound[pos];
    if (ch === '#') {
      let end = pos + 1;
      while (end < len && /[a-zA-Z0-9_-]/.test(compound[end])) end += 1;
      ids.push(compound.slice(pos + 1, end));
      pos = end;
    } else if (ch === '.') {
      let end = pos + 1;
      while (end < len && /[a-zA-Z0-9_-]/.test(compound[end])) end += 1;
      classes.push(compound.slice(pos + 1, end));
      pos = end;
    } else if (ch === '[') {
      let end = pos + 1;
      let q = null;
      while (end < len) {
        if (q) {
          if (compound[end] === '\\') { end += 2; continue; }
          if (compound[end] === q) q = null;
        } else if (compound[end] === '"' || compound[end] === "'") {
          q = compound[end];
        } else if (compound[end] === ']') {
          break;
        }
        end += 1;
      }
      const rawAttr = compound.slice(pos + 1, end).trim();
      const opMatch = /^([a-zA-Z0-9_:-]+)\s*(\^=|\$=|\*=|=)?\s*(?:["']([^"']*)["']|([^\s"']+))?$/.exec(rawAttr);
      if (opMatch) {
        attrs.push({ name: opMatch[1].toLowerCase(), op: opMatch[2] || null, val: opMatch[3] ?? opMatch[4] ?? null });
      }
      pos = end + 1;
    } else if (ch === ':') {
      let end = pos + 1;
      while (end < len && /[a-zA-Z0-9_-]/.test(compound[end])) end += 1;
      const pname = compound.slice(pos + 1, end).toLowerCase();
      let arg = null;
      if (compound[end] === '(') {
        let depth = 1;
        let scan = end + 1;
        let q = null;
        while (scan < len && depth > 0) {
          if (q) {
            if (compound[scan] === '\\') { scan += 2; continue; }
            if (compound[scan] === q) q = null;
          } else if (compound[scan] === '"' || compound[scan] === "'") {
            q = compound[scan];
          } else if (compound[scan] === '(') depth += 1;
          else if (compound[scan] === ')') depth -= 1;
          scan += 1;
        }
        arg = compound.slice(end + 1, scan - 1).trim();
        end = scan;
      }
      pseudos.push({ name: pname, arg, scopeNode });
      pos = end;
    } else {
      pos += 1;
    }
  }

  return { tag, ids, classes, attrs, pseudos };
}

function matchCompound(node, compound, scopeNode = null) {
  if (!node || node.nodeType !== 1) return false;
  const spec = parseSimpleCompound(compound, scopeNode);
  if (spec.tag && spec.tag !== '*' && node.tagName.toLowerCase() !== spec.tag) return false;
  for (const id of spec.ids) {
    if (node.id !== id) return false;
  }
  for (const cls of spec.classes) {
    if (!node.classList.contains(cls)) return false;
  }
  for (const attr of spec.attrs) {
    if (!node.hasAttribute(attr.name)) return false;
    if (attr.op) {
      const actual = node.getAttribute(attr.name) ?? '';
      if (attr.op === '=' && actual !== attr.val) return false;
      if (attr.op === '^=' && !actual.startsWith(attr.val)) return false;
      if (attr.op === '$=' && !actual.endsWith(attr.val)) return false;
      if (attr.op === '*=' && !actual.includes(attr.val)) return false;
    }
  }
  for (const pseudo of spec.pseudos) {
    if (pseudo.name === 'scope') {
      if (node !== pseudo.scopeNode) return false;
    } else if (pseudo.name === 'disabled') {
      if (!node.disabled) return false;
    } else if (pseudo.name === 'enabled') {
      if (node.disabled) return false;
    } else if (pseudo.name === 'checked') {
      if (!node.checked) return false;
    } else if (pseudo.name === 'indeterminate') {
      if (!node.indeterminate) return false;
    } else if (pseudo.name === 'not') {
      if (matchSelectorList(node, pseudo.arg, scopeNode)) return false;
    } else if (pseudo.name === 'is' || pseudo.name === 'where') {
      if (!matchSelectorList(node, pseudo.arg, scopeNode)) return false;
    } else {
      return false;
    }
  }
  return true;
}

function matchSingleSelector(node, selector, scopeNode = null) {
  const tokens = splitSelectorTokens(selector);
  if (tokens.length === 0) return false;

  function matchAt(el, tokIdx) {
    const compound = tokens[tokIdx];
    if (!matchCompound(el, compound, scopeNode)) return false;
    if (tokIdx === 0) return true;
    const combinator = tokens[tokIdx - 1];
    if (combinator === '>') {
      return Boolean(el.parentElement && matchAt(el.parentElement, tokIdx - 2));
    }
    let parent = el.parentElement;
    while (parent) {
      if (matchAt(parent, tokIdx - 2)) return true;
      parent = parent.parentElement;
    }
    return false;
  }

  return matchAt(node, tokens.length - 1);
}

function matchSelectorList(node, selectorList, scopeNode = null) {
  for (const part of splitTopLevelCommas(selectorList)) {
    if (matchSingleSelector(node, part, scopeNode)) return true;
  }
  return false;
}

class FakeEvent {
  constructor(type, init = {}) {
    this.type = type;
    this.bubbles = Boolean(init.bubbles);
    this.cancelable = Boolean(init.cancelable);
    this.defaultPrevented = false;
    this._stopped = false;
    this._immediateStopped = false;
    this.target = null;
    this.currentTarget = null;
    for (const [k, v] of Object.entries(init)) {
      if (k !== 'bubbles' && k !== 'cancelable') {
        this[k] = v;
      }
    }
  }
  preventDefault() {
    if (this.cancelable) this.defaultPrevented = true;
  }
  stopPropagation() {
    this._stopped = true;
  }
  stopImmediatePropagation() {
    this._stopped = true;
    this._immediateStopped = true;
  }
}

class FakeCustomEvent extends FakeEvent {
  constructor(type, init = {}) {
    super(type, init);
    this.detail = init.detail ?? null;
  }
}

function createEventTargetMixin(target) {
  const listeners = new Map();

  target.addEventListener = (type, fn, options = false) => {
    if (typeof fn !== 'function') return;
    const opts = typeof options === 'boolean' ? { capture: options } : options || {};
    if (opts.signal?.aborted) return;

    let list = listeners.get(type);
    if (!list) {
      list = [];
      listeners.set(type, list);
    }
    const capture = Boolean(opts.capture);
    const exists = list.some((entry) => entry.fn === fn && entry.capture === capture);
    if (exists) return;

    const entry = { fn, capture, once: Boolean(opts.once), remove: null };
    entry.remove = () => {
      const idx = list.indexOf(entry);
      if (idx !== -1) list.splice(idx, 1);
    };
    list.push(entry);

    if (opts.signal && typeof opts.signal.addEventListener === 'function') {
      opts.signal.addEventListener('abort', entry.remove, { once: true });
    }
  };

  target.removeEventListener = (type, fn, options = false) => {
    const list = listeners.get(type);
    if (!list) return;
    const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
    const idx = list.findIndex((entry) => entry.fn === fn && entry.capture === capture);
    if (idx !== -1) list.splice(idx, 1);
  };

  target._getListeners = (type, capture) => {
    const list = listeners.get(type);
    if (!list) return [];
    return list.filter((entry) => entry.capture === capture);
  };

  target.dispatchEvent = (event) => {
    event.target = target;
    const path = [];
    let cur = target;
    while (cur) {
      path.push(cur);
      cur = cur.parentNode || (cur.nodeType === 1 ? cur.ownerDocument : null);
      if (cur && cur.nodeType !== 1 && cur.nodeType !== 9) break;
    }

    // Capture phase (root -> target)
    for (let i = path.length - 1; i >= 0; i -= 1) {
      const node = path[i];
      if (!node._getListeners) continue;
      for (const entry of node._getListeners(event.type, true)) {
        if (entry.once) entry.remove();
        event.currentTarget = node;
        entry.fn.call(node, event);
        if (event._immediateStopped) break;
      }
      if (event._stopped) return !event.defaultPrevented;
    }

    // Target + Bubble phase
    const maxIdx = event.bubbles ? path.length : 1;
    for (let i = 0; i < maxIdx; i += 1) {
      const node = path[i];
      if (!node._getListeners) continue;
      for (const entry of node._getListeners(event.type, false)) {
        if (entry.once) entry.remove();
        event.currentTarget = node;
        entry.fn.call(node, event);
        if (event._immediateStopped) break;
      }
      if (event._stopped) break;
    }

    return !event.defaultPrevented;
  };
}

class FakeNode {
  constructor(nodeType) {
    this.nodeType = nodeType;
    this.parentNode = null;
    this.childNodes = [];
    this.ownerDocument = null;
  }
  get parentElement() {
    return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null;
  }
  get firstChild() {
    return this.childNodes[0] || null;
  }
  get isConnected() {
    if (!this.ownerDocument) return false;
    let cur = this;
    while (cur) {
      if (cur === this.ownerDocument || cur === this.ownerDocument.documentElement) return true;
      cur = cur.parentNode;
    }
    return false;
  }
  appendChild(child) {
    if (!child) return child;
    if (child.parentNode) {
      const prevIdx = child.parentNode.childNodes.indexOf(child);
      if (prevIdx !== -1) child.parentNode.childNodes.splice(prevIdx, 1);
    }
    child.parentNode = this;
    child.ownerDocument = this.ownerDocument || (this.nodeType === 9 ? this : null);
    this.childNodes.push(child);
    return child;
  }
  append(...nodes) {
    for (const n of nodes) {
      if (typeof n === 'string') {
        this.appendChild(this.ownerDocument.createTextNode(n));
      } else if (n) {
        this.appendChild(n);
      }
    }
  }
  prepend(...nodes) {
    for (let i = nodes.length - 1; i >= 0; i -= 1) {
      const n = typeof nodes[i] === 'string' ? this.ownerDocument.createTextNode(nodes[i]) : nodes[i];
      if (!n) continue;
      if (n.parentNode) {
        const prevIdx = n.parentNode.childNodes.indexOf(n);
        if (prevIdx !== -1) n.parentNode.childNodes.splice(prevIdx, 1);
      }
      n.parentNode = this;
      n.ownerDocument = this.ownerDocument || (this.nodeType === 9 ? this : null);
      this.childNodes.unshift(n);
    }
  }
  remove() {
    if (!this.parentNode) return;
    const idx = this.parentNode.childNodes.indexOf(this);
    if (idx !== -1) this.parentNode.childNodes.splice(idx, 1);
    this.parentNode = null;
  }
  replaceChildren(...nodes) {
    for (const c of [...this.childNodes]) c.parentNode = null;
    this.childNodes = [];
    this.append(...nodes);
  }
  contains(other) {
    let cur = other;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentNode;
    }
    return false;
  }
  get textContent() {
    return this.childNodes.map((c) => c.textContent).join('');
  }
  set textContent(val) {
    for (const c of [...this.childNodes]) c.parentNode = null;
    this.childNodes = [];
    if (val != null && val !== '') {
      this.appendChild(this.ownerDocument.createTextNode(String(val)));
    }
  }
}

class FakeText extends FakeNode {
  constructor(text, ownerDocument) {
    super(3);
    this._text = String(text ?? '');
    this.ownerDocument = ownerDocument;
  }
  get textContent() {
    return this._text;
  }
  set textContent(val) {
    this._text = String(val ?? '');
  }
}

class FakeElement extends FakeNode {
  constructor(tagName, ownerDocument, ns = null) {
    super(1);
    this.tagName = String(tagName).toUpperCase();
    this.namespaceURI = ns;
    this.ownerDocument = ownerDocument;
    this._attrs = new Map();
    this._styleMap = new Map();
    this.checked = false;
    this.indeterminate = false;
    this.value = '';
    this.validity = { valid: true };
    this._rect = { left: 10, top: 10, right: 110, bottom: 50, width: 100, height: 40 };
    this.offsetWidth = 100;
    this.offsetHeight = 40;
    this.offsetLeft = 0;
    this.clientWidth = 100;
    this.clientLeft = 0;
    this.clientTop = 0;
    this.scrollWidth = 100;
    this.scrollLeft = 0;
    this.scrollTop = 0;

    createEventTargetMixin(this);

    this.style = new Proxy(
      {
        setProperty: (k, v) => {
          if (v == null || v === '') this._styleMap.delete(k);
          else this._styleMap.set(k, String(v));
        },
        removeProperty: (k) => {
          const prev = this._styleMap.get(k) ?? '';
          this._styleMap.delete(k);
          return prev;
        },
        getPropertyValue: (k) => this._styleMap.get(k) ?? '',
      },
      {
        get: (target, prop) => (prop in target ? target[prop] : this._styleMap.get(String(prop)) ?? ''),
        set: (_target, prop, val) => {
          if (val == null || val === '') this._styleMap.delete(String(prop));
          else this._styleMap.set(String(prop), String(val));
          return true;
        },
      },
    );

    const toKebab = (s) => String(s).replace(/([A-Z])/g, (m) => `-${m.toLowerCase()}`);
    this.dataset = new Proxy(
      {},
      {
        get: (_t, prop) => {
          const val = this._attrs.get(`data-${toKebab(prop)}`);
          return val === undefined ? undefined : val;
        },
        set: (_t, prop, val) => {
          this.setAttribute(`data-${toKebab(prop)}`, String(val));
          return true;
        },
        deleteProperty: (_t, prop) => {
          this.removeAttribute(`data-${toKebab(prop)}`);
          return true;
        },
      },
    );

    this.classList = {
      add: (...tokens) => {
        const set = new Set((this.getAttribute('class') || '').split(/\s+/).filter(Boolean));
        for (const t of tokens) if (t) set.add(t);
        this.setAttribute('class', Array.from(set).join(' '));
      },
      remove: (...tokens) => {
        const set = new Set((this.getAttribute('class') || '').split(/\s+/).filter(Boolean));
        for (const t of tokens) set.delete(t);
        if (set.size) this.setAttribute('class', Array.from(set).join(' '));
        else this.removeAttribute('class');
      },
      contains: (token) => (this.getAttribute('class') || '').split(/\s+/).includes(token),
      toggle: (token, force) => {
        const has = this.classList.contains(token);
        const want = force === undefined ? !has : Boolean(force);
        if (want) this.classList.add(token);
        else this.classList.remove(token);
        return want;
      },
    };
  }

  get children() {
    return this.childNodes.filter((n) => n.nodeType === 1);
  }
  get firstElementChild() {
    return this.children[0] || null;
  }
  get id() {
    return this._attrs.get('id') || '';
  }
  set id(v) {
    this.setAttribute('id', String(v));
  }
  get className() {
    return this._attrs.get('class') || '';
  }
  set className(v) {
    this.setAttribute('class', String(v));
  }
  get type() {
    return this._attrs.get('type') || (this.tagName === 'BUTTON' ? 'submit' : 'text');
  }
  set type(v) {
    this.setAttribute('type', String(v));
  }
  get name() {
    return this._attrs.get('name') || '';
  }
  set name(v) {
    this.setAttribute('name', String(v));
  }
  get disabled() {
    return this.hasAttribute('disabled');
  }
  set disabled(v) {
    if (v) this.setAttribute('disabled', '');
    else this.removeAttribute('disabled');
  }
  get hidden() {
    return this.hasAttribute('hidden');
  }
  set hidden(v) {
    if (v) this.setAttribute('hidden', '');
    else this.removeAttribute('hidden');
  }
  get form() {
    return this.closest('form');
  }
  get tHead() {
    return this.children.find((c) => c.tagName === 'THEAD') || null;
  }
  get tBodies() {
    return this.children.filter((c) => c.tagName === 'TBODY');
  }
  get rows() {
    return this.children.filter((c) => c.tagName === 'TR');
  }
  get cells() {
    return this.children.filter((c) => c.tagName === 'TD' || c.tagName === 'TH');
  }
  get colSpan() {
    return Number(this.getAttribute('colspan')) || 1;
  }
  get rowSpan() {
    return Number(this.getAttribute('rowspan')) || 1;
  }
  get cellIndex() {
    return this.parentElement ? this.parentElement.cells.indexOf(this) : -1;
  }

  getAttribute(k) {
    const val = this._attrs.get(String(k).toLowerCase());
    return val === undefined ? null : val;
  }
  setAttribute(k, v) {
    const key = String(k).toLowerCase();
    const str = String(v);
    this._attrs.set(key, str);
    if (key === 'value') this.value = str;
  }
  hasAttribute(k) {
    return this._attrs.has(String(k).toLowerCase());
  }
  removeAttribute(k) {
    this._attrs.delete(String(k).toLowerCase());
  }
  matches(selector) {
    return matchSelectorList(this, selector, this);
  }
  closest(selector) {
    let cur = this;
    while (cur && cur.nodeType === 1) {
      if (matchSelectorList(cur, selector, this)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }
  querySelectorAll(selector) {
    const out = [];
    const visit = (node) => {
      for (const child of node.childNodes) {
        if (child.nodeType === 1) {
          if (matchSelectorList(child, selector, this)) out.push(child);
          visit(child);
        }
      }
    };
    visit(this);
    return out;
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
  getBoundingClientRect() {
    return { ...this._rect };
  }
  getClientRects() {
    return [this.getBoundingClientRect()];
  }
  scrollIntoView() {}
  scrollTo({ left } = {}) {
    if (typeof left === 'number') this.scrollLeft = left;
  }
  getAnimations() {
    return [];
  }
  focus() {
    const prev = this.ownerDocument.activeElement;
    if (prev && prev !== this) {
      prev.dispatchEvent(new FakeEvent('blur', { bubbles: false, relatedTarget: this }));
      prev.dispatchEvent(new FakeEvent('focusout', { bubbles: true, relatedTarget: this }));
    }
    this.ownerDocument.activeElement = this;
    this.dispatchEvent(new FakeEvent('focus', { bubbles: false, relatedTarget: prev }));
    this.dispatchEvent(new FakeEvent('focusin', { bubbles: true, relatedTarget: prev }));
  }
  blur() {
    if (this.ownerDocument.activeElement === this) {
      this.ownerDocument.activeElement = this.ownerDocument.body;
    }
    this.dispatchEvent(new FakeEvent('blur', { bubbles: false }));
  }
  click() {
    if (this.disabled) return;
    const isCheckbox = this.tagName === 'INPUT' && this.type === 'checkbox';
    const prevChecked = this.checked;
    if (isCheckbox) this.checked = !prevChecked;
    const ok = this.dispatchEvent(new FakeEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    if (isCheckbox) {
      if (!ok) this.checked = prevChecked;
      else this.dispatchEvent(new FakeEvent('change', { bubbles: true }));
    }
  }
}

class FakeDocument extends FakeNode {
  constructor() {
    super(9);
    this.ownerDocument = this;
    createEventTargetMixin(this);
    this.documentElement = new FakeElement('html', this);
    this.documentElement.clientWidth = 1024;
    this.documentElement.clientHeight = 768;
    this.head = new FakeElement('head', this);
    this.body = new FakeElement('body', this);
    this.documentElement.append(this.head, this.body);
    this.appendChild(this.documentElement);
    this.activeElement = this.body;
    this.defaultView = null;
    this.hidden = false;
  }
  createElement(tag) {
    return new FakeElement(tag, this);
  }
  createElementNS(ns, tag) {
    return new FakeElement(tag, this, ns);
  }
  createTextNode(text) {
    return new FakeText(text, this);
  }
  querySelectorAll(selector) {
    return this.documentElement.querySelectorAll(selector);
  }
  querySelector(selector) {
    return this.documentElement.querySelector(selector);
  }
  getElementById(id) {
    return this.querySelectorAll(`[id="${id}"]`)[0] || null;
  }
}

function withFakeDom(fn, { matchMediaImpl = null, computedStyleImpl = null, innerWidth = 1024, innerHeight = 768 } = {}) {
  const prev = {
    document: globalThis.document,
    window: globalThis.window,
    Node: globalThis.Node,
    Element: globalThis.Element,
    HTMLElement: globalThis.HTMLElement,
    Event: globalThis.Event,
    CustomEvent: globalThis.CustomEvent,
    getComputedStyle: globalThis.getComputedStyle,
  };

  const doc = new FakeDocument();
  const fakeWindow = {
    document: doc,
    innerWidth,
    innerHeight,
    scrollX: 0,
    scrollY: 0,
    matchMedia:
      matchMediaImpl ||
      ((query) => ({
        media: query,
        matches: false,
        addEventListener() {},
        removeEventListener() {},
      })),
    getComputedStyle:
      computedStyleImpl ||
      ((node) => ({
        display: node?.style?.display || (node?.hasAttribute?.('hidden') ? 'none' : 'block'),
        visibility: 'visible',
        direction: node?.closest?.('[dir]')?.getAttribute?.('dir')?.toLowerCase() === 'rtl' ? 'rtl' : 'ltr',
        position: node?.style?.position || 'static',
        scrollbarGutter: '',
        paddingInlineEnd: node?.style?.paddingInlineEnd || '0px',
      })),
    addEventListener() {},
    removeEventListener() {},
  };
  doc.defaultView = fakeWindow;

  globalThis.document = doc;
  globalThis.window = fakeWindow;
  globalThis.Node = FakeNode;
  globalThis.Element = FakeElement;
  globalThis.HTMLElement = FakeElement;
  globalThis.Event = FakeEvent;
  globalThis.CustomEvent = FakeCustomEvent;
  globalThis.getComputedStyle = fakeWindow.getComputedStyle;

  const restore = () => {
    globalThis.document = prev.document;
    globalThis.window = prev.window;
    globalThis.Node = prev.Node;
    globalThis.Element = prev.Element;
    globalThis.HTMLElement = prev.HTMLElement;
    globalThis.Event = prev.Event;
    globalThis.CustomEvent = prev.CustomEvent;
    globalThis.getComputedStyle = prev.getComputedStyle;
  };

  let isAsync = false;
  try {
    const res = fn({ doc, win: fakeWindow, FakeEvent, FakeCustomEvent });
    if (res && typeof res.then === 'function') {
      isAsync = true;
      return res.finally(restore);
    }
    return res;
  } finally {
    if (!isAsync) restore();
  }
}

function runCli(args, cwd) {
  return spawnSync(process.execPath, [CLI_PATH, ...args], {
    cwd,
    encoding: 'utf8',
    windowsHide: true,
  });
}

function runCliAsync(args, cwd) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(process.execPath, [CLI_PATH, ...args], {
      cwd,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', rejectPromise);
    child.on('close', (status) => {
      resolvePromise({ status, stdout, stderr });
    });
  });
}

// ===========================================================================
// 1. Core Runtime Tests (src/core/m3x.js, theme.js, spring.js)
// ===========================================================================
describe('1. Core Runtime Behavior (m3x.js, theme.js, spring.js)', () => {
  test('registerComponent with selector skips unused initializers in initAll(root) and destroyAll(root) cleans up scoped instances', () => {
    withFakeDom(({ doc }) => {
      let unusedCalls = 0;
      let usedCalls = 0;
      let destroyedCount = 0;

      registerComponent(
        '__qa_unused_widget',
        () => {
          unusedCalls += 1;
        },
        '.m3-qa-never-present-xyz',
      );
      registerComponent(
        '__qa_used_widget',
        (root) => {
          usedCalls += 1;
          for (const node of root.querySelectorAll('[data-m3-qa-used]')) {
            if (!getInstance(node, '__qa_used_widget')) {
              setInstance(node, '__qa_used_widget', {
                destroy() {
                  destroyedCount += 1;
                },
              });
            }
          }
        },
        '[data-m3-qa-used]',
      );

      const scopedRoot = doc.createElement('div');
      const insideNode = doc.createElement('div');
      insideNode.setAttribute('data-m3-qa-used', 'true');
      scopedRoot.appendChild(insideNode);

      const outsideRoot = doc.createElement('div');
      const outsideNode = doc.createElement('div');
      outsideNode.setAttribute('data-m3-qa-used', 'true');
      outsideRoot.appendChild(outsideNode);

      doc.body.append(scopedRoot, outsideRoot);

      const resOutside = initAll(outsideRoot);
      const resInside = initAll(scopedRoot);

      expect(resOutside.errors).toEqual([]);
      expect(resInside.errors).toEqual([]);
      expect(unusedCalls).toBe(0);
      expect(usedCalls).toBe(2);
      expect(resInside.initialized).toContain('__qa_used_widget');
      expect(resInside.initialized).not.toContain('__qa_unused_widget');

      // destroyAll(scopedRoot) only destroys instances inside scopedRoot, preserving outsideNode
      const destroyRes = destroyAll(scopedRoot);
      expect(destroyRes.destroyed).toBe(1);
      expect(destroyedCount).toBe(1);
      expect(getInstance(insideNode, '__qa_used_widget')).toBeUndefined();
      expect(getInstance(outsideNode, '__qa_used_widget')).toBeDefined();

      // Clean up outsideRoot
      expect(destroyAll(outsideRoot).destroyed).toBe(1);
      expect(destroyedCount).toBe(2);
    });
  });

  test('createTypeahead supports multi-char prefix matching AND repeated single-letter cycling', () => {
    const items = [
      { textContent: 'Save' },
      { textContent: 'Select' },
      { textContent: 'Share' },
      { textContent: 'Sort' },
      { textContent: 'Apple' },
      { textContent: 'Apricot' },
      { textContent: 'Avocado' },
    ];
    const matched = [];
    const ta = createTypeahead({
      getItems: () => items,
      onMatch: (item, idx) => matched.push([item.textContent, idx]),
      timeoutMs: 500,
    });

    // Repeated single-letter cycling: "s" -> "s" -> "s" -> "s" -> wraps to "Save"
    expect(ta.handleKey('s')).toBe(true);
    expect(ta.handleKey('s')).toBe(true);
    expect(ta.handleKey('s')).toBe(true);
    expect(ta.handleKey('s')).toBe(true);
    expect(ta.handleKey('s')).toBe(true);
    expect(matched.slice(0, 5)).toEqual([
      ['Save', 0],
      ['Select', 1],
      ['Share', 2],
      ['Sort', 3],
      ['Save', 0],
    ]);

    // Multi-character prefix matching: "a", "v" -> "Avocado"
    ta.reset();
    matched.length = 0;
    expect(ta.handleKey('a')).toBe(true);
    expect(ta.handleKey('v')).toBe(true);
    expect(matched).toEqual([
      ['Apple', 4],
      ['Avocado', 6],
    ]);

    // Whitespace / non-single-char keys are ignored
    expect(ta.handleKey(' ')).toBe(false);
    expect(ta.handleKey('Enter')).toBe(false);
    ta.reset();
  });

  test('acquireScrollLock / releaseScrollLock are ref-counted and release() is idempotent', () => {
    withFakeDom(({ doc }) => {
      doc.documentElement.clientWidth = 1009; // 1024 - 1009 = 15px scrollbar gutter
      doc.documentElement.style.overflow = 'auto';
      doc.documentElement.style.paddingInlineEnd = '4px';

      const rel1 = acquireScrollLock(doc);
      expect(doc.documentElement.style.overflow).toBe('hidden');
      expect(doc.documentElement.style.paddingInlineEnd).toBe('19px');

      const rel2 = acquireScrollLock(doc);
      expect(doc.documentElement.style.overflow).toBe('hidden');

      // Calling rel1 twice must only decrement once (still locked by rel2)
      rel1();
      rel1();
      expect(doc.documentElement.style.overflow).toBe('hidden');
      expect(doc.documentElement.style.paddingInlineEnd).toBe('19px');

      // Calling rel2 restores original inline styles
      rel2();
      expect(doc.documentElement.style.overflow).toBe('auto');
      expect(doc.documentElement.style.paddingInlineEnd).toBe('4px');

      // Extra releaseScrollLock on unlocked doc is safe no-op
      releaseScrollLock(doc);
      expect(doc.documentElement.style.overflow).toBe('auto');
    });
  });

  test('escapeStack dispatches LIFO, respects return false / repeat / defaultPrevented, and cleans up', () => {
    withFakeDom(({ doc, FakeEvent }) => {
      const calls = [];
      const h1 = () => calls.push('h1');
      const h2 = () => calls.push('h2');
      const sticky = () => {
        calls.push('sticky');
        return false;
      };

      const rem1 = escapeStack.push(h1);
      escapeStack.push(h2);
      expect(escapeStack.size).toBe(2);

      // Re-pushing h1 moves it to top without duplicating
      escapeStack.push(h1);
      expect(escapeStack.size).toBe(2);

      // Ignored Escape events (repeat, composing, defaultPrevented)
      doc.dispatchEvent(new FakeEvent('keydown', { key: 'Escape', repeat: true }));
      doc.dispatchEvent(new FakeEvent('keydown', { key: 'Escape', isComposing: true }));
      const prevented = new FakeEvent('keydown', { key: 'Escape', cancelable: true });
      prevented.preventDefault();
      doc.dispatchEvent(prevented);
      expect(calls).toEqual([]);

      // LIFO pop: h1 fires first, then h2
      doc.dispatchEvent(new FakeEvent('keydown', { key: 'Escape' }));
      expect(calls).toEqual(['h1']);
      expect(escapeStack.size).toBe(1);

      // Handler returning false remains on stack
      escapeStack.push(sticky);
      doc.dispatchEvent(new FakeEvent('keydown', { key: 'Escape' }));
      expect(calls).toEqual(['h1', 'sticky']);
      expect(escapeStack.size).toBe(2);

      escapeStack.remove(sticky);
      rem1();
      doc.dispatchEvent(new FakeEvent('keydown', { key: 'Escape' }));
      expect(calls).toEqual(['h1', 'sticky', 'h2']);
      expect(escapeStack.size).toBe(0);
    });
  });

  test('isDisabledElement, isRtl, and waitForAnimations handle DOM and animation states accurately', async () => {
    await withFakeDom(async ({ doc }) => {
      const hiddenParent = doc.createElement('div');
      hiddenParent.hidden = true;
      const inertParent = doc.createElement('div');
      inertParent.setAttribute('inert', '');

      const btnNormal = doc.createElement('button');
      const btnDisabled = doc.createElement('button');
      btnDisabled.disabled = true;
      const btnAriaDisabled = doc.createElement('button');
      btnAriaDisabled.setAttribute('aria-disabled', 'true');
      const childInHidden = doc.createElement('button');
      hiddenParent.appendChild(childInHidden);
      const childInInert = doc.createElement('button');
      inertParent.appendChild(childInInert);

      expect(isDisabledElement(null)).toBe(true);
      expect(isDisabledElement(btnNormal)).toBe(false);
      expect(isDisabledElement(btnDisabled)).toBe(true);
      expect(isDisabledElement(btnAriaDisabled)).toBe(true);
      expect(isDisabledElement(childInHidden)).toBe(true);
      expect(isDisabledElement(childInInert)).toBe(true);

      // isRtl via computedStyle & disconnected closest('[dir]') fallback
      const rtlWrapper = doc.createElement('div');
      rtlWrapper.setAttribute('dir', 'RTL');
      const rtlChild = doc.createElement('span');
      rtlWrapper.appendChild(rtlChild);
      expect(isRtl(rtlChild)).toBe(true); // disconnected fallback
      doc.body.appendChild(rtlWrapper);
      expect(isRtl(rtlChild)).toBe(true); // connected getComputedStyle
      expect(isRtl(btnNormal)).toBe(false);

      // waitForAnimations: empty, settling promise, and fallback timeout + subtree flag
      await waitForAnimations(null);
      await waitForAnimations(btnNormal);

      let subtreeOptSeen = null;
      let resolveAnim;
      const animEl = {
        getAnimations(opts) {
          subtreeOptSeen = opts;
          return [
            {
              finished: new Promise((r) => {
                resolveAnim = r;
              }),
            },
          ];
        },
      };
      const pending = waitForAnimations(animEl, 1000, { subtree: true });
      expect(subtreeOptSeen).toEqual({ subtree: true });
      resolveAnim();
      await pending;

      const neverSettling = {
        getAnimations: () => [{ finished: new Promise(() => {}) }],
      };
      const t0 = Date.now();
      await waitForAnimations(neverSettling, 25);
      expect(Date.now() - t0).toBeGreaterThanOrEqual(15);
    });
  });

  test('generateThemeFromSeed guarantees >= 4.5:1 WCAG AA contrast across all 49 roles in light & dark modes', () => {
    expect(generateThemeFromSeed('not-a-hex')).toBeNull();
    expect(generateThemeFromSeed('#123')).toBeNull();

    const seeds = ['#6750A4', '#006874', '#FFFF00', '#111111', '#FF4081', '#808080'];
    const pairedChecks = [
      ['on-primary', 'primary'],
      ['on-primary-container', 'primary-container'],
      ['on-secondary', 'secondary'],
      ['on-secondary-container', 'secondary-container'],
      ['on-tertiary', 'tertiary'],
      ['on-tertiary-container', 'tertiary-container'],
      ['on-error', 'error'],
      ['on-error-container', 'error-container'],
      ['on-surface', 'surface'],
      ['on-surface-variant', 'surface-variant'],
      ['on-background', 'background'],
      ['inverse-on-surface', 'inverse-surface'],
      ['inverse-primary', 'inverse-surface'],
      ['on-primary-fixed', 'primary-fixed'],
      ['on-secondary-fixed', 'secondary-fixed'],
      ['on-tertiary-fixed', 'tertiary-fixed'],
    ];

    for (const seed of seeds) {
      const theme = generateThemeFromSeed(seed);
      expect(theme).not.toBeNull();
      expect(Object.keys(theme.light)).toHaveLength(49);
      expect(Object.keys(theme.dark)).toHaveLength(49);

      for (const role of M3_COLOR_ROLES) {
        expect(theme.light[role]).toMatch(/^#[0-9A-F]{6}$/);
        expect(theme.dark[role]).toMatch(/^#[0-9A-F]{6}$/);
      }

      for (const mode of ['light', 'dark']) {
        for (const [fgRole, bgRole] of pairedChecks) {
          const ratio = contrastRatio(theme[mode][fgRole], theme[mode][bgRole]);
          expect(ratio, `${seed} ${mode} ${fgRole}/${bgRole}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  test('initTheme ref-counts OS prefers-color-scheme listener across multiple controllers and animateSpring settles cleanly', () => {
    const mqlListeners = new Set();
    let systemDark = false;
    const mockMatchMedia = (query) => ({
      media: query,
      get matches() {
        return query.includes('dark') ? systemDark : false;
      },
      addEventListener(type, fn) {
        if (type === 'change') mqlListeners.add(fn);
      },
      removeEventListener(type, fn) {
        if (type === 'change') mqlListeners.delete(fn);
      },
    });

    withFakeDom(
      ({ doc }) => {
        const target1 = doc.documentElement;
        const target2 = doc.createElement('div');
        doc.body.appendChild(target2);

        const c1 = initTheme({ target: target1, storageKey: null });
        const c2 = initTheme({ target: target2, storageKey: null });
        expect(mqlListeners.size).toBe(1);
        expect(target1.getAttribute('data-m3-theme')).toBe('light');
        expect(target2.getAttribute('data-m3-theme')).toBe('light');

        // Destroying controller 1 must NOT kill OS sync on controller 2!
        c1.destroy();
        expect(mqlListeners.size).toBe(1);

        systemDark = true;
        for (const listener of [...mqlListeners]) listener({ matches: true });
        expect(target2.getAttribute('data-m3-theme')).toBe('dark');
        expect(target1.getAttribute('data-m3-theme')).toBe('light');

        // Destroying final controller detaches OS listener cleanly
        c2.destroy();
        expect(mqlListeners.size).toBe(0);

        // animateSpring settles immediately without rAF / under reduced motion
        const updates = [];
        let completed = false;
        animateSpring({
          from: 10,
          to: 50,
          preset: 'expressiveFastSpatial',
          onUpdate: (v) => updates.push(v),
          onComplete: () => {
            completed = true;
          },
        });
        expect(updates).toEqual([50]);
        expect(completed).toBe(true);
        expect(Object.keys(M3_SPRINGS)).toHaveLength(9);
      },
      { matchMediaImpl: mockMatchMedia },
    );
  });
});

// ===========================================================================
// 2. Fixed Component Regressions & M3 Expressive Specs
// ===========================================================================
describe('2. Component Regressions & Material 3 Expressive Specs', () => {
  test('expressive-shapes defines all 35 official shapes (+ hexagon alias) with clean circle SVG paths', () => {
    const expected35 = [
      'circle', 'square', 'slanted', 'arch', 'semicircle', 'oval', 'pill',
      'triangle', 'arrow', 'fan', 'diamond', 'clam-shell', 'pentagon', 'gem',
      'sunny', 'very-sunny', 'cookie-4', 'cookie-6', 'cookie-7', 'cookie-9',
      'cookie-12', 'clover-4', 'clover-8', 'burst', 'soft-burst', 'boom',
      'soft-boom', 'flower', 'puffy', 'puffy-diamond', 'ghostish',
      'pixel-circle', 'pixel-triangle', 'bun', 'heart',
    ];
    expect(M3_SHAPE_NAMES).toHaveLength(35);
    expect([...M3_SHAPE_NAMES]).toEqual(expected35);
    expect(Object.keys(M3_SHAPES)).toHaveLength(36);
    expect(M3_SHAPES.hexagon).toBeDefined();

    for (const key of Object.keys(M3_SHAPES)) {
      const shape = M3_SHAPES[key];
      expect(shape.viewBox).toBe('0 0 100 100');
      expect(shape.path.startsWith('M')).toBe(true);
      expect(shape.path.endsWith('Z')).toBe(true);
      expect(shape.path).not.toContain('49.99');
    }
    expect(M3_SHAPES.circle.path).not.toContain('A');
    expect(M3_SHAPES.circle.path).toContain('C');

    // createShapeSvg renders accessible SVG and blocks unsafe src URIs
    withFakeDom(({ doc }) => {
      const svg = createShapeSvg('cookie-9', { doc, label: 'Cookie Badge', src: 'javascript:alert(1)' });
      expect(svg.getAttribute('role')).toBe('img');
      expect(svg.getAttribute('aria-label')).toBe('Cookie Badge');
      expect(svg.querySelector('image')).toBeNull();
      expect(svg.querySelector('.m3-shape__path')?.getAttribute('d')).toBe(M3_SHAPES['cookie-9'].path);
    });
  });

  test('loading-indicator exports all 7 M3 Expressive shapes with 60-point polar sampling and 9-lobe cookie-9', () => {
    expect(SHAPE_NAMES).toEqual(['soft-burst', 'cookie-9', 'pentagon', 'pill', 'sunny', 'clover-4', 'oval']);
    expect(SHAPE_NAMES).toHaveLength(7);

    const staticCurves = STATIC_SOFT_BURST_PATH.match(/C/g) || [];
    expect(staticCurves).toHaveLength(60);

    const loadingSrc = readFileSync(resolve(SRC_DIR, 'components', 'loading-indicator', 'loading-indicator.js'), 'utf8');
    expect(loadingSrc).toContain('const POINT_COUNT = 60;');
    expect(loadingSrc).toContain('Math.cos(4.5 * theta)');

    withFakeDom(({ doc }) => {
      const host = doc.createElement('div');
      host.className = 'm3-loading m3-loading--paused';
      const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'm3-loading__svg');
      const pathEl = doc.createElementNS('http://www.w3.org/2000/svg', 'path');
      pathEl.setAttribute('class', 'm3-loading__shape');
      svg.appendChild(pathEl);
      host.appendChild(svg);
      doc.body.appendChild(host);

      const inst = createLoadingIndicator(host);
      inst.setShape('cookie-9');
      const d = pathEl.getAttribute('d');
      expect(d.match(/C/g)).toHaveLength(60);

      // Extract the 60 vertex radii around center (24, 24) and confirm 9 local maxima (lobes)
      const segs = Array.from(d.matchAll(/C[^ ]+ [^ ]+ [^ ]+ [^ ]+ ([0-9.]+) ([0-9.]+)/g));
      expect(segs).toHaveLength(60);
      const radii = segs.map((m) => Math.hypot(Number(m[1]) - 24, Number(m[2]) - 24));
      let peaks = 0;
      for (let i = 0; i < radii.length; i += 1) {
        const prev = radii[(i - 1 + radii.length) % radii.length];
        const curr = radii[i];
        const next = radii[(i + 1) % radii.length];
        if (curr > prev && curr >= next) peaks += 1;
      }
      expect(peaks).toBe(9);
      inst.destroy();
    });
  });

  test('table numeric sort rejects composite strings like "+18.4% (2025)" (no 18.42025 hack) and keeps NaN at bottom', () => {
    withFakeDom(({ doc }) => {
      const table = doc.createElement('table');
      table.className = 'm3-table';
      const thead = doc.createElement('thead');
      const hRow = doc.createElement('tr');
      const thVal = doc.createElement('th');
      thVal.setAttribute('data-m3-sort', 'number');
      thVal.textContent = 'Metric';
      hRow.appendChild(thVal);
      thead.appendChild(hRow);

      const tbody = doc.createElement('tbody');
      const rawInputs = ['$1,250.50', '+18.4% (2025)', '42', '-5.5%', 'N/A', '', '+18.4%'];
      for (const text of rawInputs) {
        const tr = doc.createElement('tr');
        const td = doc.createElement('td');
        td.textContent = text;
        tr.appendChild(td);
        tbody.appendChild(tr);
      }

      table.append(thead, tbody);
      doc.body.appendChild(table);

      const ctrl = createTable(table);
      const getOrder = () => Array.from(tbody.rows).map((r) => r.cells[0].textContent);

      // Ascending: numeric values (-5.5%, +18.4%, 42, $1,250.50), then NaN rows at bottom in original order
      ctrl.sort(0, 'ascending');
      expect(getOrder()).toEqual(['-5.5%', '+18.4%', '42', '$1,250.50', '+18.4% (2025)', 'N/A', '']);

      // Descending: highest numeric ($1,250.50, 42, +18.4%, -5.5%), and NaN rows STILL at bottom!
      ctrl.sort(0, 'descending');
      expect(getOrder()).toEqual(['$1,250.50', '42', '+18.4%', '-5.5%', '+18.4% (2025)', 'N/A', '']);

      ctrl.destroy();
    });
  });

  test('switch & checkbox handle toggling, indeterminate parent/child sync, and disabled guards', () => {
    withFakeDom(({ doc, FakeEvent }) => {
      // Switch
      const swRoot = doc.createElement('div');
      swRoot.className = 'm3-switch';
      const swInput = doc.createElement('input');
      swInput.type = 'checkbox';
      swInput.className = 'm3-switch__input';
      swRoot.appendChild(swInput);
      doc.body.appendChild(swRoot);

      const swEvents = [];
      swRoot.addEventListener('m3:change', (e) => swEvents.push(e.detail.checked));
      const sw = createSwitch(swRoot);
      expect(swInput.getAttribute('role')).toBe('switch');
      expect(swInput.getAttribute('aria-checked')).toBe('false');

      sw.toggle();
      expect(sw.checked).toBe(true);
      expect(swInput.getAttribute('aria-checked')).toBe('true');
      expect(swRoot.dataset.checked).toBe('true');
      expect(swEvents).toEqual([true]);

      sw.setDisabled(true);
      sw.toggle();
      expect(sw.checked).toBe(true);
      sw.destroy();

      // Checkbox group parent <-> child indeterminate sync
      const group = doc.createElement('fieldset');
      group.className = 'm3-checkbox-group';

      const makeCb = (isParent = false) => {
        const wrap = doc.createElement('div');
        wrap.className = 'm3-checkbox';
        if (isParent) wrap.setAttribute('data-m3-select-all', '');
        const input = doc.createElement('input');
        input.type = 'checkbox';
        input.className = 'm3-checkbox__input';
        wrap.appendChild(input);
        return { wrap, input };
      };

      const parent = makeCb(true);
      const c1 = makeCb(false);
      const c2 = makeCb(false);
      group.append(parent.wrap, c1.wrap, c2.wrap);
      doc.body.appendChild(group);

      const pCtrl = createCheckbox(parent.wrap);
      const c1Ctrl = createCheckbox(c1.wrap);
      const c2Ctrl = createCheckbox(c2.wrap);

      // Check 1 of 2 children -> parent becomes indeterminate + aria-checked="mixed"
      c1.input.checked = true;
      c1.input.dispatchEvent(new FakeEvent('change', { bubbles: true }));
      expect(pCtrl.indeterminate).toBe(true);
      expect(parent.input.getAttribute('aria-checked')).toBe('mixed');
      expect(parent.wrap.dataset.indeterminate).toBe('true');

      // Check second child -> parent becomes checked & non-indeterminate
      c2Ctrl.toggle();
      expect(pCtrl.checked).toBe(true);
      expect(pCtrl.indeterminate).toBe(false);
      expect(parent.input.hasAttribute('aria-checked')).toBe(false);

      // Toggle parent off -> both children uncheck
      pCtrl.toggle();
      expect(c1Ctrl.checked).toBe(false);
      expect(c2Ctrl.checked).toBe(false);

      pCtrl.destroy();
      c1Ctrl.destroy();
      c2Ctrl.destroy();
    });
  });

  test('button-group, fab-menu, menu, popover, select, tabs, and navigation-bar behave reliably with clean teardown', async () => {
    await withFakeDom(async ({ doc, FakeEvent }) => {
      // 1. Button Group (single-select radiogroup)
      const bg = doc.createElement('div');
      bg.className = 'm3-button-group';
      bg.setAttribute('role', 'radiogroup');
      const b1 = doc.createElement('button');
      b1.className = 'm3-button-group__item';
      b1.setAttribute('role', 'radio');
      b1.setAttribute('aria-checked', 'true');
      b1.dataset.value = 'a';
      const b2 = doc.createElement('button');
      b2.className = 'm3-button-group__item';
      b2.setAttribute('role', 'radio');
      b2.setAttribute('aria-checked', 'false');
      b2.dataset.value = 'b';
      bg.append(b1, b2);
      doc.body.appendChild(bg);

      const bgCtrl = createButtonGroup(bg, { selection: 'single', allowDeselect: false });
      b2.click();
      expect(b1.getAttribute('aria-checked')).toBe('false');
      expect(b2.getAttribute('aria-checked')).toBe('true');
      expect(bgCtrl.getValues()).toEqual(['b']);
      b2.click(); // allowDeselect: false keeps b2 selected
      expect(bgCtrl.getValues()).toEqual(['b']);
      bgCtrl.destroy();

      // 2. FAB Menu (inert closed state, escapeStack dismissal, m3:select)
      const fm = doc.createElement('div');
      fm.className = 'm3-fab-menu m3-fab-menu--contained';
      const fmTrig = doc.createElement('button');
      fmTrig.className = 'm3-fab-menu__trigger';
      const fmList = doc.createElement('div');
      fmList.className = 'm3-fab-menu__items';
      const fmItem = doc.createElement('button');
      fmItem.className = 'm3-fab-menu__item';
      fmItem.dataset.value = 'note';
      fmItem.textContent = 'New Note';
      fmList.appendChild(fmItem);
      fm.append(fmTrig, fmList);
      doc.body.appendChild(fm);

      const fmCtrl = createFabMenu(fm);
      expect(fm.dataset.open).toBe('false');
      expect(fmList.hasAttribute('inert')).toBe(true);
      fmCtrl.open();
      expect(fmCtrl.isOpen()).toBe(true);
      expect(fmList.hasAttribute('inert')).toBe(false);
      expect(fmTrig.getAttribute('aria-expanded')).toBe('true');

      doc.dispatchEvent(new FakeEvent('keydown', { key: 'Escape', cancelable: true }));
      expect(fmCtrl.isOpen()).toBe(false);
      expect(fmList.hasAttribute('inert')).toBe(true);
      expect(escapeStack.size).toBe(0);
      fmCtrl.destroy();

      // 3. Menu (checkbox + radio + escapeStack)
      const menuEl = doc.createElement('div');
      menuEl.className = 'm3-menu';
      const mCb = doc.createElement('button');
      mCb.className = 'm3-menu__item';
      mCb.setAttribute('role', 'menuitemcheckbox');
      mCb.setAttribute('aria-checked', 'false');
      mCb.setAttribute('data-m3-keep-open', '');
      mCb.textContent = 'Grid';
      const mR1 = doc.createElement('button');
      mR1.className = 'm3-menu__item';
      mR1.setAttribute('role', 'menuitemradio');
      mR1.setAttribute('aria-checked', 'true');
      mR1.textContent = 'Compact';
      const mR2 = doc.createElement('button');
      mR2.className = 'm3-menu__item';
      mR2.setAttribute('role', 'menuitemradio');
      mR2.setAttribute('aria-checked', 'false');
      mR2.textContent = 'Comfy';
      menuEl.append(mCb, mR1, mR2);
      doc.body.appendChild(menuEl);

      const menuCtrl = createMenu(menuEl);
      menuCtrl.open();
      expect(menuCtrl.isOpen()).toBe(true);
      mCb.click();
      expect(mCb.getAttribute('aria-checked')).toBe('true');
      expect(menuCtrl.isOpen()).toBe(true); // kept open via data-m3-keep-open
      mR2.click();
      expect(mR1.getAttribute('aria-checked')).toBe('false');
      expect(mR2.getAttribute('aria-checked')).toBe('true');
      await menuCtrl.close({ immediate: true });
      expect(escapeStack.size).toBe(0);
      menuCtrl.destroy();

      // 4. Popover (open/close events + escapeStack)
      const popTrig = doc.createElement('button');
      const popEl = doc.createElement('div');
      popEl.className = 'm3-popover';
      const popClose = doc.createElement('button');
      popClose.setAttribute('data-m3-popover-close', '');
      popEl.appendChild(popClose);
      doc.body.append(popTrig, popEl);

      const popEvents = [];
      popEl.addEventListener('m3x:popover-open', () => popEvents.push('open'));
      popEl.addEventListener('m3x:popover-close', () => popEvents.push('close'));
      const popCtrl = createPopover(popEl);
      popCtrl.open(popTrig);
      expect(popCtrl.isOpen()).toBe(true);
      await popCtrl.close({ immediate: true });
      expect(popCtrl.isOpen()).toBe(false);
      expect(popEvents).toEqual(['open', 'close']);
      expect(escapeStack.size).toBe(0);
      popCtrl.destroy();

      // 5. Select (combobox value sync + hidden input + typeahead)
      const selRoot = doc.createElement('div');
      selRoot.className = 'm3-select';
      selRoot.dataset.name = 'fruit';
      const selTrig = doc.createElement('button');
      selTrig.className = 'm3-select__trigger';
      const selVal = doc.createElement('span');
      selVal.className = 'm3-select__value';
      selTrig.appendChild(selVal);
      const selList = doc.createElement('div');
      selList.className = 'm3-select__listbox';
      const opt1 = doc.createElement('div');
      opt1.className = 'm3-select__option';
      opt1.dataset.value = 'apple';
      opt1.textContent = 'Apple';
      const opt2 = doc.createElement('div');
      opt2.className = 'm3-select__option';
      opt2.dataset.value = 'mango';
      opt2.textContent = 'Mango';
      selList.append(opt1, opt2);
      selRoot.append(selTrig, selList);
      doc.body.appendChild(selRoot);

      const selCtrl = createSelect(selRoot);
      selTrig.dispatchEvent(new FakeEvent('keydown', { key: 'm', bubbles: true, cancelable: true }));
      expect(selCtrl.value).toBe('mango');
      expect(selVal.textContent).toBe('Mango');
      expect(selRoot.querySelector('input[type="hidden"]').value).toBe('mango');
      expect(opt2.getAttribute('aria-selected')).toBe('true');
      selCtrl.destroy();

      // 6. Tabs (panel visibility, hidden="until-found", beforematch, indicator metrics)
      const tabsEl = doc.createElement('div');
      tabsEl.className = 'm3-tabs';
      const tablist = doc.createElement('div');
      tablist.setAttribute('role', 'tablist');
      const tab1 = doc.createElement('button');
      tab1.setAttribute('role', 'tab');
      tab1.setAttribute('aria-controls', 'panel-1');
      tab1.setAttribute('aria-selected', 'true');
      tab1.offsetWidth = 100;
      tab1.offsetLeft = 0;
      const tab2 = doc.createElement('button');
      tab2.setAttribute('role', 'tab');
      tab2.setAttribute('aria-controls', 'panel-2');
      tab2.offsetWidth = 120;
      tab2.offsetLeft = 100;
      tablist.append(tab1, tab2);
      const p1 = doc.createElement('div');
      p1.id = 'panel-1';
      p1.setAttribute('role', 'tabpanel');
      const p2 = doc.createElement('div');
      p2.id = 'panel-2';
      p2.setAttribute('role', 'tabpanel');
      p2.setAttribute('hidden', 'until-found');
      tabsEl.append(tablist, p1, p2);
      doc.body.appendChild(tabsEl);

      const tabsCtrl = createTabs(tabsEl);
      expect(p1.hidden).toBe(false);
      expect(p2.getAttribute('hidden')).toBe('until-found');
      p2.dispatchEvent(new FakeEvent('beforematch', { bubbles: true }));
      expect(tabsCtrl.getActiveIndex()).toBe(1);
      expect(p2.hasAttribute('hidden')).toBe(false);
      expect(p1.hidden).toBe(true);
      tabsCtrl.destroy();

      // 7. Navigation Bar (active state + panel sync + RTL keyboard navigation)
      const shell = doc.createElement('div');
      shell.setAttribute('data-m3-nav-shell', '');
      const nav = doc.createElement('nav');
      nav.className = 'm3-navigation-bar';
      nav.setAttribute('dir', 'rtl');
      const navList = doc.createElement('ul');
      navList.className = 'm3-navigation-bar__list';
      const ni1 = doc.createElement('button');
      ni1.className = 'm3-navigation-bar__item is-active';
      ni1.dataset.value = 'home';
      const ni2 = doc.createElement('button');
      ni2.className = 'm3-navigation-bar__item';
      ni2.dataset.value = 'explore';
      navList.append(ni1, ni2);
      nav.appendChild(navList);
      const np1 = doc.createElement('div');
      np1.setAttribute('data-m3-nav-panel', 'home');
      const np2 = doc.createElement('div');
      np2.setAttribute('data-m3-nav-panel', 'explore');
      shell.append(nav, np1, np2);
      doc.body.appendChild(shell);

      const navCtrl = createNavigationBar(nav);
      expect(np1.hidden).toBe(false);
      expect(np2.hidden).toBe(true);

      // In RTL, ArrowLeft advances forward from item 0 to item 1
      ni1.focus();
      ni1.dispatchEvent(new FakeEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
      expect(doc.activeElement).toBe(ni2);

      navCtrl.setActive('explore');
      expect(ni2.getAttribute('aria-current')).toBe('page');
      expect(ni1.hasAttribute('aria-current')).toBe(false);
      expect(np1.hidden).toBe(true);
      expect(np2.hidden).toBe(false);
      navCtrl.destroy();
    });
  });

  test('CSS and docs/site/ contain none of the fixed Wave 1/Wave 2 regressions', () => {
    const navBarCss = readFileSync(resolve(SRC_DIR, 'components', 'navigation-bar', 'navigation-bar.css'), 'utf8');
    // @container must target child .m3-navigation-bar__list, never self-query .m3-navigation-bar--adaptive alone
    expect(navBarCss).toContain('@container (min-width: 600px)');
    expect(navBarCss).toMatch(/@container\s*\(min-width:\s*600px\)\s*\{\s*\.m3-navigation-bar--adaptive\s+\.m3-navigation-bar__list\b/);
    expect(navBarCss).not.toMatch(/@container[^{]*\{\s*\.m3-navigation-bar--adaptive\s*\{/);

    const appBarCss = readFileSync(resolve(SRC_DIR, 'components', 'app-bar', 'app-bar.css'), 'utf8');
    expect(appBarCss).not.toMatch(/transform-origin:\s*start\s+top/i);
    expect(appBarCss).toContain('transform-origin: left top;');
    expect(appBarCss).toContain('transform-origin: right top;');

    const btnGroupCss = readFileSync(resolve(SRC_DIR, 'components', 'button-group', 'button-group.css'), 'utf8');
    // Round 2: typography-warping scaleX press distortion removed in favor of clean corner-radius morphing
    expect(btnGroupCss).not.toContain('transform: scaleX(0.97)');
    expect(btnGroupCss).not.toContain('transform: scaleX(1.03)');
    expect(btnGroupCss).toContain('border-radius');

    const fabMenuCss = readFileSync(resolve(SRC_DIR, 'components', 'fab-menu', 'fab-menu.css'), 'utf8');
    expect(fabMenuCss).toMatch(/\.m3-fab-menu--contained\s*\{[^}]*position:\s*absolute;[^}]*inset:\s*0;/);
    expect(fabMenuCss).toMatch(/\.m3-fab-menu--contained\s+\.m3-fab-menu__items\s*\{[^}]*inset-block-end:/);

    const chipCss = readFileSync(resolve(SRC_DIR, 'components', 'chip', 'chip.css'), 'utf8');
    expect(chipCss).toContain('.m3-chip:where(:not(:disabled, [aria-disabled="true"], .m3-chip--input, .m3-state-layer)):hover');
    expect(chipCss).not.toMatch(/\.m3-chip(?::[a-z-]+)?\s*\{\s*[^}]*opacity:\s*0\.08/);
    expect(chipCss.match(/--md-sys-state-hover-pct/g)).toHaveLength(2); // 1 for chip fallback, 1 for __remove button

    const checkDocsFiles = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) {
          checkDocsFiles(full);
        } else if (/\.(css|js|html)$/.test(entry.name)) {
          const text = readFileSync(full, 'utf8');
          expect(text, `flex-wrap: balance leaked in ${full}`).not.toMatch(/flex-wrap:\s*balance/i);
          expect(text, `buildSparkSvg leaked in ${full}`).not.toContain('buildSparkSvg');
        }
      }
    };
    checkDocsFiles(DOCS_SITE_DIR);
  });
});

// ===========================================================================
// 3. CLI Hardening & Remote Registry SHA-256 Verification
// ===========================================================================
describe('3. CLI Hardening, Overwrite Guards, Custom Dirs & Remote Registry SHA-256', () => {
  test('supports --dry-run (zero writes), --overwrite protection, --yes, custom output dirs, CRLF diff, and rejects malformed m3x.json', () => {
    const tmpDir = mkdtempSync(join(tmpdir(), 'm3x-cli-hard-'));
    try {
      // 1. --dry-run writes zero files
      const dryInit = runCli(['init', '--dry-run', '--registry', REGISTRY_DIR], tmpDir);
      expect(dryInit.status).toBe(0);
      expect(dryInit.stdout).toContain('[dry-run]');
      expect(dryInit.stdout).toContain('would-create');
      expect(readdirSync(tmpDir)).toEqual([]);

      const dryAdd = runCli(['add', 'button', '--dry-run', '--registry', REGISTRY_DIR], tmpDir);
      expect(dryAdd.status).toBe(0);
      expect(dryAdd.stdout).toContain('would-create');
      expect(readdirSync(tmpDir)).toEqual([]);

      const dryTheme = runCli(['theme', '#006874', '--dry-run'], tmpDir);
      expect(dryTheme.status).toBe(0);
      expect(dryTheme.stdout).toContain('--- Preview ---');
      expect(readdirSync(tmpDir)).toEqual([]);

      // 2. Malformed m3x.json & escaping output dir rejection
      writeFileSync(resolve(tmpDir, 'm3x.json'), '{ invalid json', 'utf8');
      const badJsonRes = runCli(['add', 'button', '--registry', REGISTRY_DIR], tmpDir);
      expect(badJsonRes.status).not.toBe(0);
      expect(badJsonRes.stderr).toContain('Malformed m3x.json');

      writeFileSync(resolve(tmpDir, 'm3x.json'), '[]', 'utf8');
      const nonObjRes = runCli(['list', '--registry', REGISTRY_DIR], tmpDir);
      expect(nonObjRes.status).not.toBe(0);
      expect(nonObjRes.stderr).toContain('Invalid m3x.json');

      writeFileSync(
        resolve(tmpDir, 'm3x.json'),
        JSON.stringify({ name: 'escape', output: { componentsDir: '../../outside' } }),
        'utf8',
      );
      const escapeRes = runCli(['add', 'button', '--registry', REGISTRY_DIR], tmpDir);
      expect(escapeRes.status).not.toBe(0);
      expect(escapeRes.stderr).toContain('escapes project root');

      // 3. Custom output.tokensDir / componentsDir / coreDir
      writeFileSync(
        resolve(tmpDir, 'm3x.json'),
        JSON.stringify({
          name: 'custom-layout',
          output: {
            tokensDir: './custom/tokens',
            coreDir: './custom/core',
            componentsDir: './custom/ui',
          },
        }),
        'utf8',
      );

      const addCustom = runCli(['add', 'button', '--yes', '--registry', REGISTRY_DIR], tmpDir);
      expect(addCustom.status).toBe(0);
      expect(addCustom.stdout).toContain('[yes]');
      const customBtnCss = resolve(tmpDir, 'custom', 'ui', 'button', 'button.css');
      const customColorsCss = resolve(tmpDir, 'custom', 'tokens', 'colors.css');
      expect(existsSync(customBtnCss)).toBe(true);
      expect(existsSync(customColorsCss)).toBe(true);
      expect(existsSync(resolve(tmpDir, 'custom', 'core', 'm3x.js'))).toBe(true);
      expect(existsSync(resolve(tmpDir, 'm3x'))).toBe(false);

      // 4. CRLF line ending normalization in diff
      const origBtnCss = readFileSync(customBtnCss, 'utf8');
      writeFileSync(customBtnCss, origBtnCss.replace(/\r?\n/g, '\r\n'), 'utf8');
      const diffCrlf = runCli(['diff', 'button', '--registry', REGISTRY_DIR], tmpDir);
      expect(diffCrlf.status).toBe(0);
      expect(diffCrlf.stdout).toContain('[UNCHANGED] components/button/button.css');
      expect(diffCrlf.stdout).toContain('All files match registry exactly.');

      // 5. Overwrite protection on add & theme, bypassed by --overwrite / --yes
      const customMarker = '/* custom override kept */';
      writeFileSync(customBtnCss, `${origBtnCss}\n${customMarker}\n`, 'utf8');
      const addSkip = runCli(['add', 'button', '--registry', REGISTRY_DIR], tmpDir);
      expect(addSkip.status).toBe(0);
      expect(addSkip.stdout).toContain('[skipped] components/button/button.css');
      expect(readFileSync(customBtnCss, 'utf8')).toContain(customMarker);

      const addOverwrite = runCli(['add', 'button', '--overwrite', '--registry', REGISTRY_DIR], tmpDir);
      expect(addOverwrite.status).toBe(0);
      expect(addOverwrite.stdout).toContain('[overwritten] components/button/button.css');
      expect(readFileSync(customBtnCss, 'utf8')).toBe(origBtnCss);

      writeFileSync(customColorsCss, '/* customized palette */\n', 'utf8');
      const themeSkip = runCli(['theme', '#006874'], tmpDir);
      expect(themeSkip.status).toBe(0);
      expect(themeSkip.stdout).toContain('[skipped]');
      expect(readFileSync(customColorsCss, 'utf8')).toBe('/* customized palette */\n');

      const themeYes = runCli(['theme', '#006874', '--yes'], tmpDir);
      expect(themeYes.status).toBe(0);
      expect(themeYes.stdout).toContain('[yes]');
      expect(themeYes.stdout).toContain('[overwritten]');
      expect(readFileSync(customColorsCss, 'utf8')).toContain('Seed: #006874');

      // 6. Overwrite protection on init & theme --overwrite
      const initFirst = runCli(['init', '--dir', './init-proj', '--registry', REGISTRY_DIR], tmpDir);
      expect(initFirst.status).toBe(0);
      const initColorsPath = resolve(tmpDir, 'init-proj', 'tokens', 'colors.css');
      const initCfgPath = resolve(tmpDir, 'm3x.json');
      writeFileSync(initColorsPath, '/* hand edited */\n', 'utf8');
      writeFileSync(initCfgPath, '{"name":"keep-me"}\n', 'utf8');

      const initSkip = runCli(['init', '--dir', './init-proj', '--registry', REGISTRY_DIR], tmpDir);
      expect(initSkip.status).toBe(0);
      expect(initSkip.stdout).toContain('skipped');
      expect(readFileSync(initColorsPath, 'utf8')).toBe('/* hand edited */\n');
      expect(readFileSync(initCfgPath, 'utf8')).toContain('keep-me');

      const initOverwrite = runCli(['init', '--dir', './init-proj', '--overwrite', '--registry', REGISTRY_DIR], tmpDir);
      expect(initOverwrite.status).toBe(0);
      expect(initOverwrite.stdout).toContain('overwritten');
      expect(readFileSync(initColorsPath, 'utf8')).toContain('@layer m3.tokens');

      writeFileSync(initColorsPath, '/* hand edited 2 */\n', 'utf8');
      const themeOverwrite = runCli(['theme', '#6750A4', '--dir', './init-proj', '--overwrite'], tmpDir);
      expect(themeOverwrite.status).toBe(0);
      expect(themeOverwrite.stdout).toContain('[overwritten]');
      expect(readFileSync(initColorsPath, 'utf8')).toContain('Seed: #6750A4');
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test('remote HTTP mock --registry verifies SHA-256 (accepts valid, rejects tampered/omitted) and resolves query-strings cleanly', async () => {
    const regIndexRaw = readFileSync(resolve(REGISTRY_DIR, 'registry.json'), 'utf8');
    const tokensRaw = readFileSync(resolve(REGISTRY_DIR, 'items', 'tokens.json'), 'utf8');
    const coreRaw = readFileSync(resolve(REGISTRY_DIR, 'items', 'core.json'), 'utf8');
    const buttonRaw = readFileSync(resolve(REGISTRY_DIR, 'items', 'button.json'), 'utf8');
    const buttonJson = JSON.parse(buttonRaw);

    const tamperedButton = structuredClone(buttonJson);
    tamperedButton.files[0].content += '\n/* tampered payload */\n';

    const omittedShaButton = structuredClone(buttonJson);
    delete omittedShaButton.files[0].sha256;

    const requestedUrls = [];
    const server = createServer((req, res) => {
      requestedUrls.push(req.url);
      const cleanPath = (req.url || '/').split('?')[0];
      res.setHeader('Content-Type', 'application/json; charset=utf-8');

      if (cleanPath.endsWith('/registry.json')) {
        res.end(regIndexRaw);
      } else if (cleanPath === '/valid/items/tokens.json') {
        res.end(tokensRaw);
      } else if (cleanPath === '/valid/items/core.json') {
        res.end(coreRaw);
      } else if (cleanPath === '/valid/items/button.json') {
        res.end(buttonRaw);
      } else if (cleanPath === '/tampered/items/button.json') {
        res.end(JSON.stringify(tamperedButton));
      } else if (cleanPath === '/omitted/items/button.json') {
        res.end(JSON.stringify(omittedShaButton));
      } else {
        res.statusCode = 404;
        res.end('{"error":"not found"}');
      }
    });

    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const port = server.address().port;

    const validDir = mkdtempSync(join(tmpdir(), 'm3x-remote-ok-'));
    const tamperedDir = mkdtempSync(join(tmpdir(), 'm3x-remote-bad-'));
    const omittedDir = mkdtempSync(join(tmpdir(), 'm3x-remote-nosha-'));

    try {
      // 1. Valid SHA-256 + URL with /registry.json?query#hash resolves cleanly
      const listRes = await runCliAsync(
        ['list', '--json', '--registry', `http://127.0.0.1:${port}/valid/registry.json?token=abc#frag`],
        validDir,
      );
      expect(listRes.status).toBe(0);
      expect(JSON.parse(listRes.stdout).total).toBe(43);

      const addOk = await runCliAsync(
        ['add', 'button', '--registry', `http://127.0.0.1:${port}/valid?cache=bust`],
        validDir,
      );
      expect(addOk.status).toBe(0);
      expect(existsSync(resolve(validDir, 'm3x', 'components', 'button', 'button.css'))).toBe(true);
      expect(requestedUrls).toContain('/valid/registry.json');
      expect(requestedUrls).toContain('/valid/items/button.json');

      // 2. Tampered SHA-256 is REJECTED with zero writes
      const addTampered = await runCliAsync(
        ['add', 'button', '--registry', `http://127.0.0.1:${port}/tampered`],
        tamperedDir,
      );
      expect(addTampered.status).not.toBe(0);
      expect(addTampered.stderr).toContain('SHA-256 mismatch');
      expect(readdirSync(tamperedDir)).toEqual([]);

      // 3. Omitted SHA-256 is REJECTED on remote registry with zero writes
      const addOmitted = await runCliAsync(
        ['add', 'button', '--registry', `http://127.0.0.1:${port}/omitted`],
        omittedDir,
      );
      expect(addOmitted.status).not.toBe(0);
      expect(addOmitted.stderr).toContain('missing or invalid SHA-256');
      expect(readdirSync(omittedDir)).toEqual([]);
    } finally {
      await new Promise((r) => server.close(r));
      rmSync(validDir, { recursive: true, force: true });
      rmSync(tamperedDir, { recursive: true, force: true });
      rmSync(omittedDir, { recursive: true, force: true });
    }
  });
});

// ===========================================================================
// 4. CDN Externalized Core, Payload Minification, Node Fallback & AI Docs Purity
// ===========================================================================
describe('4. CDN Externalized Core, Payload Gates, Node Fallback & AI Docs Purity', () => {
  test('cdn/v1/components/dialog.min.js imports ../core/m3x.min.js externally without inlining core', () => {
    const transpiler = new Bun.Transpiler({ loader: 'js' });
    for (const dialogMinPath of [
      resolve(CDN_DIR, 'v1', 'components', 'dialog.min.js'),
      resolve(DIST_DIR, 'cdn', 'v1', 'components', 'dialog.min.js'),
    ]) {
      expect(existsSync(dialogMinPath)).toBe(true);
      const code = readFileSync(dialogMinPath, 'utf8');
      const scan = transpiler.scan(code);

      expect(scan.imports.some((imp) => imp.path === '../core/m3x.min.js')).toBe(true);
      expect(code).not.toContain('data-m3x-announcer');
      expect(code).not.toContain('m3x-custom-seed-style');
    }
  });

  test('workspace dist/ exists cleanly and meets CSS/JS minification, payload, and lazy-split gates', () => {
    expect(existsSync(DIST_DIR)).toBe(true);

    const m3xAllCssPath = resolve(DIST_DIR, 'css', 'm3x-all.css');
    const docsCssPath = resolve(DIST_DIR, 'css', 'docs.css');
    const rawDocsCssPath = resolve(DOCS_SITE_DIR, 'css', 'docs.css');
    const appJsPath = resolve(DIST_DIR, 'js', 'app.js');

    expect(existsSync(m3xAllCssPath)).toBe(true);
    expect(existsSync(docsCssPath)).toBe(true);
    expect(existsSync(appJsPath)).toBe(true);

    const m3xAllCss = readFileSync(m3xAllCssPath, 'utf8');
    const docsCss = readFileSync(docsCssPath, 'utf8');
    const rawDocsCss = readFileSync(rawDocsCssPath, 'utf8');
    const appJs = readFileSync(appJsPath, 'utf8');

    expect(m3xAllCss.startsWith('@layer m3.tokens,m3.base;')).toBe(true);
    expect(m3xAllCss).not.toMatch(/(?:^|[;{}])@\s+[a-z-]/i);
    expect(docsCss).not.toMatch(/(?:^|[;{}])@\s+[a-z-]/i);

    const cdnMinCssPath = resolve(REPO_ROOT, 'cdn', 'v1', 'm3x.min.css');
    expect(existsSync(cdnMinCssPath)).toBe(true);
    const cdnMinCss = readFileSync(cdnMinCssPath, 'utf8');
    expect(cdnMinCss).not.toMatch(/(?:^|[;{}])@\s+[a-z-]/i);

    expect(Buffer.byteLength(m3xAllCss, 'utf8')).toBeLessThan(374_000);
    expect(Bun.gzipSync(Buffer.from(m3xAllCss, 'utf8')).byteLength).toBeLessThanOrEqual(52_600);
    expect(Buffer.byteLength(docsCss, 'utf8')).toBeLessThan(Buffer.byteLength(rawDocsCss, 'utf8'));
    expect(docsCss).not.toContain('\n  ');
    expect(Buffer.byteLength(appJs, 'utf8')).toBeLessThan(40000);

    // Round 2 split CSS/JS budgets & singleton verification
    const m3xCoreCss = readFileSync(resolve(DIST_DIR, 'css', 'm3x-core.css'), 'utf8');
    const m3xRestCss = readFileSync(resolve(DIST_DIR, 'css', 'm3x-rest.css'), 'utf8');
    const m3xShellJs = readFileSync(resolve(DIST_DIR, 'js', 'm3x-shell.js'), 'utf8');
    const m3xExtendedJs = readFileSync(resolve(DIST_DIR, 'js', 'm3x-extended.js'), 'utf8');
    const distIndexHtml = readFileSync(resolve(DIST_DIR, 'index.html'), 'utf8');

    expect(m3xCoreCss.startsWith('@layer m3.tokens,m3.base;')).toBe(true);
    expect(m3xCoreCss).not.toMatch(/(?:^|[;{}])@\s+[a-z-]/i);
    expect(m3xRestCss).not.toMatch(/(?:^|[;{}])@\s+[a-z-]/i);
    expect(m3xRestCss).not.toContain('--md-sys-color-primary:');
    expect(Buffer.byteLength(m3xCoreCss, 'utf8')).toBeLessThan(180000);
    expect(Bun.gzipSync(Buffer.from(m3xCoreCss, 'utf8')).byteLength).toBeLessThanOrEqual(27_000);
    expect(Buffer.byteLength(m3xShellJs, 'utf8')).toBeLessThan(130000);
    expect(Buffer.byteLength(m3xShellJs, 'utf8') + Buffer.byteLength(appJs, 'utf8')).toBeLessThan(170000);

    // dist/index.html preload & zero inline handler checks
    expect(distIndexHtml).toMatch(/rel="stylesheet"\s+href="\.\/css\/m3x-core\.css\?v=[0-9a-f]{8}"/);
    expect(distIndexHtml).toMatch(/id="m3x-rest-css-preload"[^>]*rel="preload"[^>]*as="style"[^>]*href="\.\/css\/m3x-rest\.css\?v=[0-9a-f]{8}"/);
    expect(distIndexHtml).toMatch(/rel="modulepreload"\s+href="\.\/js\/m3x-shell\.js\?v=[0-9a-f]{8}"/);
    expect(distIndexHtml).toMatch(/rel="modulepreload"\s+href="\.\/js\/icons\.js\?v=[0-9a-f]{8}"/);
    expect(distIndexHtml).not.toMatch(/\son[a-z]+\s*=/i);

    const transpiler = new Bun.Transpiler({ loader: 'js' });
    const scan = transpiler.scan(appJs);
    expect(scan.imports.length).toBeGreaterThan(0);

    for (const imp of scan.imports) {
      expect(imp.path).toMatch(/\?v=[0-9a-f]{8}$/);
    }

    const staticImports = scan.imports.filter((imp) => imp.kind === 'import-statement').map((imp) => imp.path);
    expect(staticImports.some((p) => p.includes('token-studio.js'))).toBe(false);
    expect(staticImports.some((p) => p.includes('view-cdn.js'))).toBe(false);
    expect(staticImports.some((p) => p.includes('code-viewer.js'))).toBe(false);
    expect(staticImports.some((p) => p.includes('m3x-extended.js'))).toBe(false);

    // Every lazy module in app.js MUST be a hash-stamped dynamic import (prevents immutable stale-cache lock!)
    const dynamicImports = scan.imports.filter((imp) => imp.kind === 'dynamic-import').map((imp) => imp.path);
    for (const lazyName of ['m3x-extended.js', 'preview.js', 'code-viewer.js', 'view-guides.js', 'view-cdn.js', 'token-studio.js']) {
      expect(dynamicImports.some((p) => new RegExp(`^\\./${lazyName.replace('.', '\\.')}\\?v=[0-9a-f]{8}$`).test(p))).toBe(true);
    }

    // dist/examples/cdn-demo/index.html MUST stamp ?v=<hash> on v1 CDN CSS & JS entry tags
    const distCdnDemoHtml = readFileSync(resolve(DIST_DIR, 'examples', 'cdn-demo', 'index.html'), 'utf8');
    expect(distCdnDemoHtml).toMatch(/href="\.\.\/\.\.\/cdn\/v1\/m3x\.min\.css\?v=[0-9a-f]{8}"/);
    expect(distCdnDemoHtml).toMatch(/src="\.\.\/\.\.\/cdn\/v1\/m3x\.min\.js\?v=[0-9a-f]{8}"/);

    // m3x-extended.js MUST import core externally from ./m3x-shell.js (single singleton)
    const extScan = transpiler.scan(m3xExtendedJs);
    expect(extScan.imports.length).toBeGreaterThan(0);
    expect(extScan.imports.every((imp) => /^\.\/m3x-shell\.js\?v=[0-9a-f]{8}$/.test(imp.path))).toBe(true);
    expect(m3xExtendedJs).not.toContain('data-m3x-announcer');
    expect(m3xExtendedJs).not.toContain('m3x-custom-seed-style');
  });

  test('Round 2 visual, font, icon, and rAF-guard invariants hold across source and docs', async () => {
    // Zero phantom .m3-button--sm classes in docs/site/ or examples/
    const checkNoPhantomBtnSm = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === 'm3x') continue;
          checkNoPhantomBtnSm(full);
        } else if (/\.(html|css|js)$/.test(entry.name)) {
          expect(readFileSync(full, 'utf8'), `phantom m3-button--sm in ${full}`).not.toContain('m3-button--sm');
        }
      }
    };
    checkNoPhantomBtnSm(DOCS_SITE_DIR);
    checkNoPhantomBtnSm(resolve(REPO_ROOT, 'examples'));

    // 'Segoe UI Variable' must precede 'Segoe UI Variable Display' in typography.css and docs.css
    for (const cssPath of [
      resolve(SRC_DIR, 'tokens', 'typography.css'),
      resolve(DOCS_SITE_DIR, 'css', 'docs.css'),
    ]) {
      const css = readFileSync(cssPath, 'utf8');
      const baseIdx = css.indexOf("'Segoe UI Variable'");
      const displayIdx = css.indexOf("'Segoe UI Variable Display'");
      expect(baseIdx).toBeGreaterThan(-1);
      expect(displayIdx).toBeGreaterThan(baseIdx);
    }

    // createIconSvg('chevronRight', { size: 16 }) sets explicit width="16" height="16"
    const iconsMod = await import('../docs/site/js/icons.js');
    const fakeDoc = new FakeDocument();
    fakeDoc.createElementNS = (_ns, tag) => new FakeElement(tag, fakeDoc);
    const chevron = iconsMod.createIconSvg('chevronRight', { size: 16, doc: fakeDoc });
    expect(chevron.getAttribute('width')).toBe('16');
    expect(chevron.getAttribute('height')).toBe('16');

    // createLoadingIndicator on missing SVG/path must NOT schedule requestAnimationFrame
    const prevRaf = globalThis.requestAnimationFrame;
    const prevCaf = globalThis.cancelAnimationFrame;
    let rafCalls = 0;
    globalThis.requestAnimationFrame = () => {
      rafCalls += 1;
      return rafCalls;
    };
    globalThis.cancelAnimationFrame = () => {};
    try {
      const loadingMod = await import('../src/components/loading-indicator/loading-indicator.js');
      const brokenRoot = new FakeElement('div', fakeDoc);
      brokenRoot.className = 'm3-loading';
      const inst = loadingMod.createLoadingIndicator(brokenRoot);
      expect(rafCalls).toBe(0);
      inst?.destroy?.();
    } finally {
      globalThis.requestAnimationFrame = prevRaf;
      globalThis.cancelAnimationFrame = prevCaf;
    }
  });

  test('buildCdn({ engine: "node" }) emits valid minified JS bundles scannable by Bun.Transpiler', async () => {
    const tmpCdnDir = mkdtempSync(join(tmpdir(), 'm3x-cdn-node-'));
    const transpiler = new Bun.Transpiler({ loader: 'js' });

    try {
      const res = await buildCdn({ rootDir: REPO_ROOT, outDir: tmpCdnDir, engine: 'node' });
      expect(res.engine).toBe('node');

      const targets = [
        resolve(tmpCdnDir, 'v1', 'm3x.min.js'),
        resolve(tmpCdnDir, 'v1', 'm3x.esm.min.js'),
        resolve(tmpCdnDir, 'v1', 'core', 'm3x.min.js'),
        resolve(tmpCdnDir, 'v1', 'components', 'dialog.min.js'),
      ];

      for (const filePath of targets) {
        expect(existsSync(filePath)).toBe(true);
        const code = readFileSync(filePath, 'utf8');
        expect(code.trim().length).toBeGreaterThan(0);
        expect(() => transpiler.scan(code)).not.toThrow();
      }

      const dialogScan = transpiler.scan(readFileSync(targets[3], 'utf8'));
      expect(dialogScan.imports.some((imp) => imp.path === '../core/m3x.min.js')).toBe(true);
    } finally {
      rmSync(tmpCdnDir, { recursive: true, force: true });
    }
  });

  test('AI docs manifest.json (docs/site/ai/manifest.json & dist/ai/manifest.json) has zero leaked internal attrs or demo classes', () => {
    const leakedInternalAttrs = [
      'data-m3-animating',
      'data-m3-closing',
      'data-m3-orig-name',
      'data-m3-breadcrumbs-status',
    ];
    const leakedDemoClassPatterns = [
      /\.m3-grid-bp-[a-z0-9_-]*/i,
      /\.m3-grid-cell-demo[a-z0-9_-]*/i,
      /\.m3-ripple-demo[a-z0-9_-]*/i,
      /\.m3-focus-ring-group\b/i,
      /\.m3-shape-gallery\b/i,
      /\.m3-app-bar-viewport[a-z0-9_-]*/i,
      /\.m3-badge-row\b/i,
    ];

    const manifestPaths = [
      resolve(DOCS_SITE_DIR, 'ai', 'manifest.json'),
      resolve(DIST_DIR, 'ai', 'manifest.json'),
    ];

    for (const mPath of manifestPaths) {
      expect(existsSync(mPath)).toBe(true);
      const raw = readFileSync(mPath, 'utf8');
      const parsed = JSON.parse(raw);
      expect(parsed.components).toHaveLength(43);

      for (const attr of leakedInternalAttrs) {
        expect(raw, `${attr} leaked in ${mPath}`).not.toContain(attr);
      }
      for (const re of leakedDemoClassPatterns) {
        expect(raw, `${re} leaked in ${mPath}`).not.toMatch(re);
      }

      for (const comp of parsed.components) {
        const allAttrs = [...(comp.dataAttributes?.m3 || []), ...(comp.dataAttributes?.other || [])];
        for (const attr of leakedInternalAttrs) {
          expect(allAttrs).not.toContain(attr);
        }
        const allClasses = comp.classes?.all || [];
        for (const cls of allClasses) {
          for (const re of leakedDemoClassPatterns) {
            expect(cls).not.toMatch(re);
          }
        }
      }
    }
  });
});

// ===========================================================================
// 5. Architecture, Performance & Conciseness Budgets
// ===========================================================================
describe('5. Architecture, Performance & Conciseness Budgets', () => {
  test('enforces tightened source, dist & example byte budgets and single extended core import', () => {
    const byteSize = (relPath) => Buffer.byteLength(readFileSync(resolve(REPO_ROOT, relPath)));

    expect(byteSize('src/core/m3x.js')).toBeLessThan(50_000);
    expect(byteSize('src/core/theme.js')).toBeLessThan(29_000);
    expect(byteSize('src/core/spring.js')).toBeLessThan(7_200);

    expect(byteSize('dist/css/docs.css')).toBeLessThan(24_000);
    expect(byteSize('dist/css/m3x-core.css')).toBeLessThan(180_000);
    expect(byteSize('dist/css/m3x-all.css')).toBeLessThan(374_000);

    const coreBuf = readFileSync(resolve(REPO_ROOT, 'dist/css/m3x-core.css'));
    const allBuf = readFileSync(resolve(REPO_ROOT, 'dist/css/m3x-all.css'));
    expect(Bun.gzipSync(coreBuf).byteLength).toBeLessThanOrEqual(27_000);
    expect(Bun.gzipSync(allBuf).byteLength).toBeLessThanOrEqual(52_600);

    const materialsMinPath = resolve(CDN_DIR, 'v1', 'tokens', 'materials.min.css');
    expect(existsSync(materialsMinPath)).toBe(true);
    const materialsMinBuf = readFileSync(materialsMinPath);
    expect(materialsMinBuf.byteLength).toBeLessThanOrEqual(7_850);
    expect(Bun.gzipSync(materialsMinBuf).byteLength).toBeLessThanOrEqual(2_120);

    const tokensMinBuf = readFileSync(resolve(CDN_DIR, 'v1', 'tokens', 'tokens.min.css'));
    expect(tokensMinBuf.byteLength).toBeLessThanOrEqual(72_000);
    expect(Bun.gzipSync(tokensMinBuf).byteLength).toBeLessThanOrEqual(10_500);

    const m3xMinJsBuf = readFileSync(resolve(CDN_DIR, 'v1', 'm3x.min.js'));
    expect(m3xMinJsBuf.byteLength).toBeLessThanOrEqual(252_000);
    expect(Bun.gzipSync(m3xMinJsBuf).byteLength).toBeLessThanOrEqual(80_000);

    const cdnManifest = JSON.parse(readFileSync(resolve(CDN_DIR, 'manifest.json'), 'utf8'));
    const materialsManifestEntry = cdnManifest.tokens?.['materials.min.css'];
    expect(materialsManifestEntry).toBeDefined();
    expect(materialsManifestEntry.integrity).toMatch(/^sha384-/);
    const expectedSri = `sha384-${createHash('sha384').update(materialsMinBuf).digest('base64')}`;
    expect(materialsManifestEntry.integrity).toBe(expectedSri);

    const shellBytes = byteSize('dist/js/m3x-shell.js');
    const appBytes = byteSize('dist/js/app.js');
    expect(shellBytes).toBeLessThan(121_000);
    expect(shellBytes + appBytes).toBeLessThan(154_000);

    expect(byteSize('examples/cdn-demo/index.html')).toBeLessThan(28_000);

    const transpiler = new Bun.Transpiler({ loader: 'js' });
    const extScan = transpiler.scan(readFileSync(resolve(DIST_DIR, 'js', 'm3x-extended.js'), 'utf8'));
    const shellImports = extScan.imports.filter(
      (imp) => imp.kind === 'import-statement' && /^\.\/m3x-shell\.js(?:\?v=[0-9a-f]{8})?$/.test(imp.path),
    );
    expect(shellImports.length).toBeLessThanOrEqual(1);
    expect(extScan.imports.length).toBe(shellImports.length);
  });

  test('enforces zero unapproved layout-property CSS transitions across src/components/*/*.css', () => {
    const LAYOUT_PROPS = new Set([
      'all',
      'width', 'height', 'inline-size', 'block-size',
      'min-width', 'min-height', 'max-width', 'max-height',
      'min-inline-size', 'min-block-size', 'max-inline-size', 'max-block-size',
      'top', 'left', 'right', 'bottom', 'inset',
      'inset-inline', 'inset-inline-start', 'inset-inline-end',
      'inset-block', 'inset-block-start', 'inset-block-end',
      'margin', 'margin-top', 'margin-bottom', 'margin-left', 'margin-right',
      'margin-inline', 'margin-inline-start', 'margin-inline-end',
      'margin-block', 'margin-block-start', 'margin-block-end',
      'padding', 'padding-top', 'padding-bottom', 'padding-left', 'padding-right',
      'padding-inline', 'padding-inline-start', 'padding-inline-end',
      'padding-block', 'padding-block-start', 'padding-block-end',
      'grid-template-columns', 'grid-template-rows',
      'gap', 'column-gap', 'row-gap', 'flex-basis', 'font-size', 'border-width',
    ]);

    const ALLOWLIST = new Map([
      ['accordion.css', new Set(['block-size'])],
      ['chip.css', new Set(['inline-size', 'margin-inline-end'])],
      ['fab.css', new Set(['grid-template-columns'])],
      ['slider.css', new Set(['inset-inline-start'])],
    ]);

    const violations = [];
    const componentsDir = resolve(SRC_DIR, 'components');
    for (const compEntry of readdirSync(componentsDir, { withFileTypes: true })) {
      if (!compEntry.isDirectory()) continue;
      const compDir = join(componentsDir, compEntry.name);
      for (const fileName of readdirSync(compDir)) {
        if (!fileName.endsWith('.css')) continue;
        const stripped = readFileSync(join(compDir, fileName), 'utf8').replace(/\/\*[\s\S]*?\*\//g, (m) =>
          m.replace(/[^\n]/g, ' '),
        );
        const declRe = /\b(?:transition|transition-property)\s*:\s*([^;{}]+);/gi;
        let match;
        while ((match = declRe.exec(stripped)) !== null) {
          const line = stripped.slice(0, match.index).split('\n').length;
          const allowed = ALLOWLIST.get(fileName);
          for (const part of splitTopLevelCommas(match[1])) {
            const prop = part.trim().split(/\s+/)[0]?.toLowerCase();
            if (prop && LAYOUT_PROPS.has(prop) && !allowed?.has(prop)) {
              violations.push(`${fileName}:${line} (${prop})`);
            }
          }
        }
      }
    }

    expect(violations).toEqual([]);
  });

  test('enforces anti-duplication helpers and docs/site/js/m3x-all.js core export parity', () => {
    const preassignHits = [];
    const popoverCheckHits = [];
    const componentsDir = resolve(SRC_DIR, 'components');

    const scanJs = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) {
          scanJs(full);
        } else if (entry.name.endsWith('.js')) {
          const text = readFileSync(full, 'utf8');
          if (text.includes('function preassignPlacement')) preassignHits.push(full);
          if (/Object\.hasOwn\(\s*HTMLElement\.prototype\s*,\s*['"]popover['"]\s*\)/.test(text)) {
            popoverCheckHits.push(full);
          }
        }
      }
    };
    scanJs(componentsDir);

    expect(preassignHits).toEqual([]);
    expect(popoverCheckHits).toEqual([]);

    const transpiler = new Bun.Transpiler({ loader: 'js' });
    const docsAllExports = new Set(
      transpiler.scan(readFileSync(resolve(DOCS_SITE_DIR, 'js', 'm3x-all.js'), 'utf8')).exports,
    );
    const missing = [];
    for (const file of ['m3x.js', 'spring.js', 'theme.js']) {
      const { exports } = transpiler.scan(readFileSync(resolve(SRC_DIR, 'core', file), 'utf8'));
      for (const sym of exports) {
        if (!docsAllExports.has(sym)) missing.push(`${file}:${sym}`);
      }
    }
    expect(missing).toEqual([]);
  });

  test('enforces zero-reflow canTransitionDisplay probe and single querySelectorAll per roving keypress', () => {
    const m3xSource = readFileSync(resolve(SRC_DIR, 'core', 'm3x.js'), 'utf8');
    const probeMatch = /export function canTransitionDisplay\(\)\s*\{[\s\S]*?\n\}/.exec(m3xSource);
    expect(probeMatch).not.toBeNull();
    expect(probeMatch[0]).toContain('position:fixed');
    expect(probeMatch[0]).toContain('contain:strict');

    withFakeDom(({ doc }) => {
      const container = doc.createElement('div');
      const items = [0, 1, 2].map((i) => {
        const btn = doc.createElement('button');
        btn.className = 'roving-item';
        btn.textContent = `Item ${i}`;
        container.appendChild(btn);
        return btn;
      });
      doc.body.appendChild(container);

      let queryCalls = 0;
      const origQsa = container.querySelectorAll.bind(container);
      container.querySelectorAll = (sel) => {
        queryCalls += 1;
        return origQsa(sel);
      };

      const roving = createRovingTabindex(container, '.roving-item', { orientation: 'horizontal' });
      items[0].focus();
      queryCalls = 0;

      items[0].dispatchEvent(new FakeEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
      expect(queryCalls).toBeLessThanOrEqual(1);
      expect(items[1].getAttribute('tabindex')).toBe('0');
      expect(doc.activeElement).toBe(items[1]);

      queryCalls = 0;
      items[1].dispatchEvent(new FakeEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
      expect(queryCalls).toBeLessThanOrEqual(1);
      expect(items[0].getAttribute('tabindex')).toBe('0');
      expect(doc.activeElement).toBe(items[0]);

      roving.destroy();
    });
  });

  test('enforces [hidden] base rule, wrapping-pill shape, anti-slop tag removal, and docs-views.css stamping', () => {
    const tokensIndexCss = readFileSync(resolve(SRC_DIR, 'tokens', 'index.css'), 'utf8');
    expect(tokensIndexCss).toContain('[hidden]:not([hidden="until-found"])');

    const themeCtrlCss = readFileSync(resolve(SRC_DIR, 'components', 'theme-controller', 'theme-controller.css'), 'utf8');
    const groupBlocks = themeCtrlCss.match(/\.m3-theme-controller__group\s*\{[^}]*\}/g) || [];
    expect(groupBlocks.length).toBeGreaterThan(0);
    for (const block of groupBlocks) {
      expect(block).not.toContain('border-radius: var(--md-sys-shape-corner-full)');
    }

    const codeViewerJs = readFileSync(resolve(DOCS_SITE_DIR, 'js', 'code-viewer.js'), 'utf8');
    expect(codeViewerJs).not.toMatch(/tag:\s*['"]CDN['"]/);

    expect(existsSync(resolve(DIST_DIR, 'css', 'docs-views.css'))).toBe(true);
    const distAppJs = readFileSync(resolve(DIST_DIR, 'js', 'app.js'), 'utf8');
    expect(distAppJs).toContain('./css/docs-views.css?v=');
  });

  test('enforces zero idle backdrop-filter, cached prefersReducedMotion, 1-frame theme switch, closed search-bar listeners, and bundler consolidation', () => {
    const buildCdnSrc = readFileSync(resolve(REPO_ROOT, 'scripts', 'build-cdn.mjs'), 'utf8');
    const buildRegSrc = readFileSync(resolve(REPO_ROOT, 'scripts', 'build-registry.mjs'), 'utf8');
    expect(buildCdnSrc).toContain('./lib/css-bundle.mjs');
    expect(buildRegSrc).toContain('./lib/css-bundle.mjs');

    const stripNestedBlocks = (body) => {
      let out = '';
      let depth = 0;
      for (let i = 0; i < body.length; i += 1) {
        const ch = body[i];
        if (ch === '{') depth += 1;
        else if (ch === '}') depth = Math.max(0, depth - 1);
        else if (depth === 0) out += ch;
      }
      return out;
    };

    const extractRules = (css) => {
      const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
      const rules = [];
      const stack = [];
      let start = 0;
      for (let i = 0; i < clean.length; i += 1) {
        const ch = clean[i];
        if (ch === '{') {
          const header = clean.slice(start, i).split(';').pop().trim().replace(/\s+/g, ' ');
          stack.push({ header, bodyStart: i + 1, isAt: header.startsWith('@') });
          start = i + 1;
        } else if (ch === '}') {
          const frame = stack.pop();
          if (frame && !frame.isAt) {
            rules.push({ sel: frame.header, body: stripNestedBlocks(clean.slice(frame.bodyStart, i)) });
          }
          start = i + 1;
        }
      }
      return rules;
    };

    const CLOSED_DISPLAY_NONE_OVERLAYS = new Set([
      '.m3-breadcrumbs__overflow',
      '.m3-popover',
      '.m3-search-bar__view',
      '.m3-select__listbox',
      '.m3-snackbar',
      '.m3-split-button__menu',
      '.m3-tooltip',
    ]);

    const idleBlurHits = [];
    for (const entry of readdirSync(resolve(SRC_DIR, 'components'), { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const cssFile = resolve(SRC_DIR, 'components', entry.name, `${entry.name}.css`);
      if (!existsSync(cssFile)) continue;
      for (const rule of extractRules(readFileSync(cssFile, 'utf8'))) {
        if (CLOSED_DISPLAY_NONE_OVERLAYS.has(rule.sel)) continue;
        const hasHidden = /(?:^|[;\s{])opacity\s*:\s*0(?:\.0+)?\s*(?:;|$)|visibility\s*:\s*hidden\b/i.test(rule.body);
        const hasActiveBlur = /backdrop-filter\s*:\s*(?!none\b)[^;{}]+/i.test(rule.body);
        if (hasHidden && hasActiveBlur && !/data-open="true"/.test(rule.sel)) {
          idleBlurHits.push(`${entry.name}: ${rule.sel}`);
        }
      }
    }
    expect(idleBlurHits).toEqual([]);

    withFakeDom(({ doc, win }) => {
      let mmCalls = 0;
      win.matchMedia = () => { mmCalls += 1; return { matches: false }; };
      for (let i = 0; i < 10; i += 1) expect(prefersReducedMotion()).toBe(false);
      expect(mmCalls).toBe(1);
      win.matchMedia = () => ({ matches: true });
      expect(prefersReducedMotion()).toBe(true);

      let setCalls = 0;
      win.localStorage = { getItem: () => null, setItem: () => { setCalls += 1; }, removeItem: () => {} };
      const origSetAttr = doc.documentElement.setAttribute.bind(doc.documentElement);
      let sawSwitching = false;
      doc.documentElement.setAttribute = (k, v) => {
        if (String(k).toLowerCase() === 'data-m3-switching') sawSwitching = true;
        origSetAttr(k, v);
      };
      setTheme('dark', doc.documentElement);
      expect(sawSwitching).toBe(true);
      setCalls = 0;
      applySeedColor('#006874', doc.documentElement, { persist: false });
      expect(setCalls).toBe(0);

      let docPointerAdds = 0;
      const origDocAdd = doc.addEventListener.bind(doc);
      doc.addEventListener = (type, fn, opts) => {
        if (String(type).startsWith('pointer')) docPointerAdds += 1;
        return origDocAdd(type, fn, opts);
      };
      const sb = new FakeElement('div', doc);
      sb.className = 'm3-search-bar';
      const sbInput = new FakeElement('input', doc);
      sbInput.className = 'm3-search-bar__input';
      sb.appendChild(sbInput);
      doc.body.appendChild(sb);
      const ctrl = createSearchBar(sb);
      expect(docPointerAdds).toBe(0);
      ctrl?.destroy();
    });
  });
});

// ===========================================================================
// 6. M3E × Apple HIG & Liquid Glass Gates
// ===========================================================================
describe('6. M3E × Apple HIG & Liquid Glass Gates', () => {
  function stripCssCommentsPreserveLines(css) {
    return css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  }

  function extractCssRules(css) {
    const clean = stripCssCommentsPreserveLines(css);
    const rules = [];
    const stack = [];
    let tokenStart = 0;

    for (let i = 0; i < clean.length; i += 1) {
      const ch = clean[i];
      if (ch === '{') {
        const header = clean.slice(tokenStart, i).trim().replace(/\s+/g, ' ');
        stack.push({ header, bodyStart: i + 1, isAtRule: header.startsWith('@') });
        tokenStart = i + 1;
      } else if (ch === '}') {
        const frame = stack.pop();
        if (frame && !frame.isAtRule) {
          rules.push({
            selector: frame.header,
            body: clean.slice(frame.bodyStart, i),
          });
        }
        tokenStart = i + 1;
      }
    }
    return rules;
  }

  function collectCssFiles(dir, out = []) {
    if (!existsSync(dir)) return out;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) collectCssFiles(full, out);
      else if (entry.name.endsWith('.css')) out.push(full);
    }
    return out;
  }

  test('enforces zero glass/backdrop-filter on content-layer components and starter-app content surfaces', () => {
    const contentComponents = [
      'card',
      'list',
      'table',
      'accordion',
      'text-field',
      'banner',
      'divider',
      'badge',
      'avatar',
      'checkbox',
      'radio',
      'layout-grid',
      'progress-indicator',
      'loading-indicator',
      'expressive-shapes',
    ];

    const violations = [];
    let scannedFiles = 0;
    for (const comp of contentComponents) {
      const compDir = resolve(SRC_DIR, 'components', comp);
      expect(existsSync(compDir), `Missing component dir: ${compDir}`).toBe(true);
      const cssFiles = collectCssFiles(compDir);
      expect(cssFiles.length, `No CSS files found for ${comp}`).toBeGreaterThan(0);
      for (const filePath of cssFiles) {
        scannedFiles += 1;
        const clean = stripCssCommentsPreserveLines(readFileSync(filePath, 'utf8'));
        if (/(?:-webkit-)?backdrop-filter\s*:/i.test(clean)) {
          violations.push(filePath);
        }
      }
    }
    expect(scannedFiles).toBeGreaterThanOrEqual(contentComponents.length);
    expect(violations).toEqual([]);

    const starterCssPath = resolve(REPO_ROOT, 'examples', 'starter-app', 'app.css');
    const starterHtmlPath = resolve(REPO_ROOT, 'examples', 'starter-app', 'index.html');
    const starterCssRules = extractCssRules(readFileSync(starterCssPath, 'utf8'));
    const starterHtml = readFileSync(starterHtmlPath, 'utf8');

    const contentSelectors = [
      '.field-summary-card',
      '#entry-list',
      '#insights-ledger-list',
      '#discipline-breakdown',
      '#field-shape-gallery',
    ];

    for (const sel of contentSelectors) {
      for (const rule of starterCssRules) {
        if (rule.selector.includes(sel)) {
          expect(rule.body, `backdrop-filter on ${sel} in starter-app/app.css`).not.toMatch(/(?:-webkit-)?backdrop-filter/i);
        }
      }
      const name = sel.slice(1);
      const tagRe = sel.startsWith('.')
        ? new RegExp(`<[^>]*\\bclass="[^"]*\\b${name}\\b[^"]*"[^>]*>`, 'gi')
        : new RegExp(`<[^>]*\\bid="${name}"[^>]*>`, 'gi');
      const tags = starterHtml.match(tagRe) || [];
      expect(tags.length, `Expected ${sel} in starter-app/index.html`).toBeGreaterThan(0);
      for (const tag of tags) {
        expect(tag, `m3-glass class on ${sel}`).not.toMatch(/\bm3-glass(?:--[a-z0-9-]+)?\b/i);
        expect(tag, `data-m3-glass attr on ${sel}`).not.toMatch(/\bdata-m3-glass\b/i);
        expect(tag, `inline backdrop-filter on ${sel}`).not.toMatch(/backdrop-filter/i);
      }
    }

    expect(stripCssCommentsPreserveLines(readFileSync(starterCssPath, 'utf8'))).not.toMatch(/(?:-webkit-)?backdrop-filter/i);
    expect(starterHtml).not.toMatch(/\bm3-glass(?:--[a-z0-9-]+)?\b/i);
  });

  test('enforces optical, compositor, prefix-parity, fallback, and scrim anti-pattern lints across src/**/*.css', () => {
    const cssFiles = collectCssFiles(SRC_DIR);
    expect(cssFiles.length).toBeGreaterThan(40);

    const violations = [];
    let blurTokenCount = 0;
    let backdropDeclCount = 0;

    for (const filePath of cssFiles) {
      const clean = stripCssCommentsPreserveLines(readFileSync(filePath, 'utf8'));
      const rel = filePath.slice(REPO_ROOT.length + 1);

      // Every --md-sys-material-blur-* token must be <= 18px
      for (const m of clean.matchAll(/(--md-sys-material-blur-[a-z0-9-]+)\s*:\s*([^;{}]+)/gi)) {
        blurTokenCount += 1;
        const pxMatch = /^(\d+(?:\.\d+)?)px$/i.exec(m[2].trim());
        if (!pxMatch || Number.parseFloat(pxMatch[1]) > 18) {
          violations.push(`${rel}: invalid/excessive blur token ${m[1]}=${m[2].trim()}`);
        }
      }

      // Inspect every backdrop-filter / -webkit-backdrop-filter declaration
      for (const m of clean.matchAll(/(?:-webkit-)?backdrop-filter\s*:([^;{}]+)/gi)) {
        const line = clean.slice(0, m.index).split('\n').length;
        const val = m[1];
        if (/url\s*\(/i.test(val)) {
          violations.push(`${rel}:${line}: SVG url() inside backdrop-filter`);
        }
        for (const bm of val.matchAll(/blur\(\s*(\d+(?:\.\d+)?)px\s*\)/gi)) {
          if (Number.parseFloat(bm[1]) > 18) {
            violations.push(`${rel}:${line}: backdrop-filter blur(${bm[1]}px) > 18px`);
          }
        }
      }

      // Zero will-change / transition on backdrop-filter
      if (/will-change\s*:[^;{}]*backdrop-filter/i.test(clean)) {
        violations.push(`${rel}: will-change includes backdrop-filter`);
      }
      if (/transition(?:-property)?\s*:[^;{}]*backdrop-filter/i.test(clean)) {
        violations.push(`${rel}: transition includes backdrop-filter`);
      }

      // File-level & rule-block parity between backdrop-filter and -webkit-backdrop-filter
      const stdMatches = clean.match(/(?<!-webkit-)backdrop-filter\s*:/gi) || [];
      const webkitMatches = clean.match(/-webkit-backdrop-filter\s*:/gi) || [];
      backdropDeclCount += stdMatches.length;
      if (stdMatches.length !== webkitMatches.length) {
        violations.push(`${rel}: backdrop-filter parity mismatch (${stdMatches.length} vs ${webkitMatches.length} -webkit-)`);
      }
      for (const rule of extractCssRules(clean)) {
        const rStd = (rule.body.match(/(?<!-webkit-)backdrop-filter\s*:/gi) || []).length;
        const rWebkit = (rule.body.match(/-webkit-backdrop-filter\s*:/gi) || []).length;
        if (rStd !== rWebkit) {
          violations.push(`${rel}: rule "${rule.selector}" parity mismatch (${rStd} vs ${rWebkit} -webkit-)`);
        }
      }
    }

    expect(blurTokenCount).toBeGreaterThanOrEqual(3);
    expect(backdropDeclCount).toBeGreaterThan(0);
    expect(violations).toEqual([]);

    // src/tokens/materials.css structural guardrails & fallbacks
    const materialsCss = readFileSync(resolve(SRC_DIR, 'tokens', 'materials.css'), 'utf8');
    const materialRules = extractCssRules(materialsCss);
    const glassRules = materialRules.filter((r) => /\.m3-glass\b/.test(r.selector));
    expect(glassRules.length).toBeGreaterThan(0);
    for (const rule of glassRules) {
      expect(rule.body, `contain: paint/strict inside ${rule.selector}`).not.toMatch(/contain\s*:[^;{}]*\b(?:paint|strict)\b/i);
    }
    expect(materialsCss).toMatch(/contain\s*:\s*layout\s+style\s*;/);

    // Zero-nested-glass guardrail + :popover-open / :modal escape
    expect(materialsCss).toMatch(/:where\(\.m3-glass[^)]*\)\s+:where\(\.m3-glass[^)]*\):where\(:not\(:popover-open,\s*:modal\)\)/);
    expect(materialsCss).toMatch(/:where\(:popover-open,\s*:modal\)\s*\{[^}]*--_nf:\s*initial;/);

    // All 4+1 (+ forced-colors) fallbacks present
    expect(materialsCss).toContain('[data-m3-material="solid"]');
    expect(materialsCss).toContain('[data-m3-reduced-transparency="true"]');
    expect(materialsCss).toContain('@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))');
    expect(materialsCss).toContain('@media (prefers-reduced-transparency: reduce)');
    expect(materialsCss).toContain('@media (prefers-contrast: more)');
    expect(materialsCss).toContain('@media (forced-colors: active)');

    // Scrims must never carry backdrop-filter
    for (const [comp, relFile, scrimSel] of [
      ['sheet', 'src/components/sheet/sheet.css', '.m3-sheet__scrim'],
      ['fab-menu', 'src/components/fab-menu/fab-menu.css', '.m3-fab-menu__scrim'],
    ]) {
      const scrimRules = extractCssRules(readFileSync(resolve(REPO_ROOT, relFile), 'utf8')).filter((r) =>
        r.selector.includes(scrimSel),
      );
      expect(scrimRules.length, `Expected ${scrimSel} rule in ${comp}`).toBeGreaterThan(0);
      for (const rule of scrimRules) {
        expect(rule.body, `backdrop-filter on ${scrimSel}`).not.toMatch(/(?:-webkit-)?backdrop-filter/i);
      }
    }
  });

  test('verifies setMaterial() lifecycle, rubberBand() math invariants, and theme-controller material sync', () => {
    // 1. spring.js rubberBand() analytical guarantees
    expect(Object.is(rubberBand(0, 100), 0)).toBe(true);
    expect(rubberBand(Number.NaN, 100)).toBe(0);
    expect(rubberBand(Number.POSITIVE_INFINITY, 100)).toBe(0);
    expect(rubberBand(Number.NEGATIVE_INFINITY, 100)).toBe(0);
    expect(rubberBand(50, 0)).toBe(0);
    expect(rubberBand(50, -10)).toBe(0);
    expect(rubberBand(50, Number.NaN)).toBe(0);
    expect(rubberBand(50, 100, 0)).toBe(rubberBand(50, 100, 0.55));
    expect(rubberBand(50, 100, Number.NaN)).toBe(rubberBand(50, 100, 0.55));

    let prev = 0;
    for (const x of [1, 12.5, 50, 200, 1000, 1e6, 1e12]) {
      const pos = rubberBand(x, 120);
      const neg = rubberBand(-x, 120);
      expect(neg).toBe(-pos);
      expect(pos).toBeGreaterThan(prev);
      expect(Math.abs(pos)).toBeLessThan(120);
      prev = pos;
    }

    // 2. theme.js setMaterial() + theme-controller.js sync
    const prevMO = globalThis.MutationObserver;
    const observers = new Set();

    class SyncMutationObserver {
      constructor(cb) {
        this.cb = cb;
        this.target = null;
        this.filter = null;
      }
      observe(target, opts = {}) {
        this.target = target;
        this.filter = opts.attributeFilter ? new Set(opts.attributeFilter) : null;
        observers.add(this);
      }
      disconnect() {
        observers.delete(this);
      }
      takeRecords() {
        return [];
      }
    }

    globalThis.MutationObserver = SyncMutationObserver;
    try {
      withFakeDom(({ doc, win, FakeEvent }) => {
        doc.createElementNS = (_ns, tag) => new FakeElement(tag, doc);

        const storageData = new Map();
        win.localStorage = {
          getItem: (k) => (storageData.has(k) ? storageData.get(k) : null),
          setItem: (k, v) => { storageData.set(k, String(v)); },
          removeItem: (k) => { storageData.delete(k); },
        };

        const root = doc.documentElement;
        const origSetAttribute = root.setAttribute.bind(root);
        root.setAttribute = (k, v) => {
          const key = String(k).toLowerCase();
          const prevVal = root.getAttribute(key);
          origSetAttribute(k, v);
          if (prevVal !== String(v)) {
            for (const obs of observers) {
              if (obs.target === root && (!obs.filter || obs.filter.has(key))) {
                obs.cb([{ type: 'attributes', attributeName: key, target: root }]);
              }
            }
          }
        };

        const themeEvents = [];
        root.addEventListener('m3:theme-change', (ev) => {
          themeEvents.push({ bubbles: ev.bubbles, detail: ev.detail });
        });

        const api = initTheme({ target: root, storageKey: 'm3x-theme-prefs' });
        expect(api.getState().material).toBe('glass');
        expect(root.getAttribute('data-m3-material')).toBe('glass');

        // setMaterial('solid')
        expect(setMaterial('solid', root)).toBe('solid');
        expect(root.getAttribute('data-m3-material')).toBe('solid');
        expect(api.getState().material).toBe('solid');
        expect(JSON.parse(storageData.get('m3x-theme-prefs')).material).toBe('solid');
        expect(themeEvents).toHaveLength(1);
        expect(themeEvents[0].bubbles).toBe(true);
        expect(themeEvents[0].detail.material).toBe('solid');

        // setMaterial('glass')
        expect(setMaterial('glass', root)).toBe('glass');
        expect(root.getAttribute('data-m3-material')).toBe('glass');
        expect(api.getState().material).toBe('glass');
        expect(JSON.parse(storageData.get('m3x-theme-prefs')).material).toBe('glass');
        expect(themeEvents).toHaveLength(2);
        expect(themeEvents[1].detail.material).toBe('glass');

        // Reject invalid global material values
        for (const bad of ['matte', 'clear', '', null, undefined]) {
          expect(setMaterial(bad, root)).toBeNull();
        }
        expect(themeEvents).toHaveLength(2);
        expect(root.getAttribute('data-m3-material')).toBe('glass');
        expect(api.getState().material).toBe('glass');
        expect(JSON.parse(storageData.get('m3x-theme-prefs')).material).toBe('glass');

        // theme-controller renders data-m3-set-material buttons and syncs aria-pressed
        const host = doc.createElement('div');
        host.className = 'm3-theme-controller';
        doc.body.appendChild(host);
        const ctrl = createThemeController(host, { target: root, storageKey: 'm3x-theme-prefs' });

        const glassBtn = host.querySelector('[data-m3-set-material="glass"]');
        const solidBtn = host.querySelector('[data-m3-set-material="solid"]');
        expect(glassBtn).not.toBeNull();
        expect(solidBtn).not.toBeNull();
        expect(glassBtn.getAttribute('aria-pressed')).toBe('true');
        expect(solidBtn.getAttribute('aria-pressed')).toBe('false');

        // External setMaterial() syncs aria-pressed via MutationObserver
        setMaterial('solid', root);
        expect(glassBtn.getAttribute('aria-pressed')).toBe('false');
        expect(solidBtn.getAttribute('aria-pressed')).toBe('true');

        setMaterial('glass', root);
        expect(glassBtn.getAttribute('aria-pressed')).toBe('true');
        expect(solidBtn.getAttribute('aria-pressed')).toBe('false');

        // User click on solid button updates state and emits controller change event
        const ctrlEvents = [];
        host.addEventListener('m3-theme-controller:change', (ev) => ctrlEvents.push(ev.detail));
        solidBtn.dispatchEvent(new FakeEvent('click', { bubbles: true, cancelable: true }));
        expect(root.getAttribute('data-m3-material')).toBe('solid');
        expect(solidBtn.getAttribute('aria-pressed')).toBe('true');
        expect(glassBtn.getAttribute('aria-pressed')).toBe('false');
        expect(ctrlEvents).toHaveLength(1);
        expect(ctrlEvents[0].kind).toBe('material');
        expect(ctrlEvents[0].value).toBe('solid');

        // Fresh initTheme() restores persisted 'solid'
        const freshRoot = doc.createElement('html');
        const freshApi = initTheme({ target: freshRoot, storageKey: 'm3x-theme-prefs' });
        expect(freshApi.getState().material).toBe('solid');
        expect(freshRoot.getAttribute('data-m3-material')).toBe('solid');

        freshApi.destroy();
        ctrl.destroy();
        api.destroy();
      });
    } finally {
      globalThis.MutationObserver = prevMO;
      observers.clear();
    }
  });

  test('verifies AI manifests document material tokens, htmlAttributes.material, and zero inline handlers', () => {
    const manifestPaths = [
      resolve(DOCS_SITE_DIR, 'ai', 'manifest.json'),
      resolve(DIST_DIR, 'ai', 'manifest.json'),
    ];

    for (const mPath of manifestPaths) {
      expect(existsSync(mPath)).toBe(true);
      const raw = readFileSync(mPath, 'utf8');
      const parsed = JSON.parse(raw);

      expect(Array.isArray(parsed.tokens?.materials)).toBe(true);
      expect(parsed.tokens.materials).toContain('--md-sys-material-blur-md');
      expect(parsed.tokens.materials).toContain('--md-sys-material-chrome-bg');
      expect(parsed.globalApi?.htmlAttributes?.material).toEqual(['glass', 'solid']);

      expect(raw).not.toMatch(/onclick=/i);
      expect(raw).not.toMatch(/onload=/i);
      expect(raw).not.toMatch(/onerror=/i);
    }
  });
});

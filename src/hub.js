/**
 * AndroidHub: device selection, snapshots, locators/actions, quick jumps, scrcpy sessions.
 * All model-facing tools and panel routes share this one hub.
 */
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolveAdbPath, listDevices, runAdb, adbShell, adbExec, spawnCollect, readDeviceFacts, shQuote, toBase64 } from './adb.js';
import {
  buildSnapshot, formatSnapshot, selectElements, resolveElement, refindElement, elementAtPoint,
  formatElement, formatReference, parseForeground,
} from './snapshot.js';
import { findShortcut, buildIntentCommand, parseAmStart, SHORTCUTS, KEY_SHORTCUTS } from './shortcuts.js';
import { ScrcpySession } from './scrcpy.js';
import { collectLogs } from './logs.js';
import { runDevAction } from './devops.js';
import { runWirelessAction } from './wireless.js';
import { ConfigStore, DATA_DIR } from './config.js';
import { join } from 'node:path';
import { PerfMonitor } from './perfmon.js';
import { UserTouchWatcher } from './touchwatch.js';
import { DeviceQueue } from './queue.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Error carrying a control code (CTRL_STOPPED / CTRL_PAUSE_TIMEOUT / CTRL_ABORTED / CTRL_PAUSED). */
function controlError(code, message) {
  const e = new Error(message);
  e.code = code;
  e.control = true;
  return e;
}

const clampNum = (v, min, max, fallback) => { const n = Number(v); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback; };

/** Validate [[x, y], ...] physical-pixel points. */
function normalizePointsList(raw, label = 'points', minPoints = 1) {
  if (!Array.isArray(raw) || raw.length < minPoints) throw new Error(label + ' must be an array of at least ' + minPoints + ' [x, y] point(s) in physical pixels');
  if (raw.length > 80) throw new Error(label + ' supports at most 80 points');
  const out = [];
  for (let i = 0; i < raw.length; i++) {
    const p = raw[i];
    const x = Array.isArray(p) ? Number(p[0]) : (p && typeof p === 'object' ? Number(p.x) : NaN);
    const y = Array.isArray(p) ? Number(p[1]) : (p && typeof p === 'object' ? Number(p.y) : NaN);
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error(label + '[' + i + '] must be [x, y] in physical pixels');
    out.push([x, y]);
  }
  return out;
}

const KEYCODES = {
  back: 4, home: 3, recents: 187, app_switch: 187, enter: 66, delete: 67, del: 67, tab: 61, escape: 111, esc: 111,
  power: 26, volume_up: 24, volume_down: 25, menu: 82, search: 84, move_end: 123, move_home: 122,
  notifications: 83, notification: 83, wakeup: 224, sleep: 223, camera: 27, dpad_up: 19, dpad_down: 20,
  dpad_left: 21, dpad_right: 22, dpad_center: 23, space: 62,
};

export function normalizeKey(name) {
  if (typeof name === 'number' && Number.isInteger(name)) return name;
  const raw = String(name || '').trim();
  if (/^KEYCODE_/i.test(raw)) return raw.toUpperCase();
  if (/^\d+$/.test(raw)) return Number(raw);
  const code = KEYCODES[raw.toLowerCase()];
  if (code !== undefined) return code;
  throw new Error('unknown key "' + raw + '"; use back/home/recents/enter/delete/tab/escape/power/volume_up/volume_down or KEYCODE_*');
}

export class AndroidHub {
  constructor(options = {}) {
    this.store = options.store || new ConfigStore({ log: options.log });
    this.config = this.store.get();
    this.log = options.log || (() => {});
    this.bin = resolveAdbPath(this.config.adbPath || options.adbPath);
    this.factsCache = new Map();
    this.snaps = new Map();
    this.sessions = new Map();
    this.starting = new Map();
    this.lastSerial = undefined;
    this.skillsUrl = undefined;
    // picks: persistent short references to picked components (android:p1)
    this.picks = new Map();
    this.pickBySlot = new Map();
    this.pickSeq = 0;
    this.picksFile = options.picksFile || join(DATA_DIR, 'picks.json');
    this.saveTimer = null;
    this.loadPicks();
    // control gate / event bus
    this.control = new Map();
    this.listeners = new Set();
    this.eventSeq = 0;
    this.instanceId = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
    this.deviceQueue = new DeviceQueue({ instanceId: this.instanceId, log: this.log, onChange: (serial) => this.emitQueue(serial) });
    this.cursors = new Map();
    this.refreshPending = new Set();
    this.dumping = new Map();
    this.keepers = new Map();
    this.warmTimers = new Map();
    this.touchWatchers = new Map();
    this.perf = new PerfMonitor(this);
    this.offConfig = this.store.subscribe((next) => this.onConfigChange(next));
  }

  // ---------- per-device operation queue (FIFO across sessions and processes) ----------

  /** Serializable per-device queue shared by every hub instance in every session/process. */
  serialized(serial, label, fn, signal, meta = {}) {
    return this.deviceQueue.run(serial, label, fn, signal, meta);
  }

  queueInfo(serial) {
    return this.deviceQueue.info(serial);
  }

  emitQueue(serial) {
    try { this.emitControl(serial); } catch {}
  }
  // ---------- settings ----------

  onConfigChange(next) {
    const prev = this.config;
    this.config = next;
    this.bin = resolveAdbPath(next.adbPath || '');
    const a = prev.mirror; const b = next.mirror;
    if (a.maxSize !== b.maxSize || a.maxFps !== b.maxFps || a.bitRate !== b.bitRate) {
      for (const serial of [...this.sessions.keys()]) this.stopMirror(serial);
    }
    if (prev.control.autoPauseOnTouch !== next.control.autoPauseOnTouch) {
      for (const serial of [...this.touchWatchers.keys()]) this.syncTouchWatcher(serial);
    }
    this.emit({ type: 'config', config: next });
  }

  updateConfig(patch) { return this.store.update(patch); }

  // ---------- event bus ----------

  emit(event) {
    const evt = { ...event, seq: ++this.eventSeq, ts: Date.now() };
    for (const sub of this.listeners) {
      try { sub.fn(evt); } catch {}
    }
  }

  hasViewer(serial, animateOnly = false) {
    for (const sub of this.listeners) {
      if (animateOnly && sub.animate !== true) continue;
      if (sub.serial === serial || sub.serial === '*') return true;
    }
    return false;
  }

  hasMotionViewer(serial) {
    return this.config.motion.enabled && this.hasViewer(serial, true);
  }

  /** Register an SSE viewer; returns an unsubscribe function. */
  addViewer(serial, fn, opts = {}) {
    const sub = { serial, fn, animate: opts.animate === true };
    this.listeners.add(sub);
    this.startKeeper(serial);
    this.syncTouchWatcher(serial);
    if (!this.snaps.get(serial)) this.backgroundRefresh(serial);
    return () => {
      this.listeners.delete(sub);
      this.syncTouchWatcher(serial);
      if (!this.hasViewer(serial)) this.stopKeeper(serial);
    };
  }

  /** While a panel is watching, keep the UI snapshot quietly fresh so picks and element lists are instant. */
  startKeeper(serial) {
    if (this.keepers.has(serial)) return;
    const timer = setInterval(() => {
      if (!this.hasViewer(serial)) return;
      const c = this.controlFor(serial);
      if (c.busy > 0 || this.refreshPending.has(serial)) return;
      const snap = this.snaps.get(serial);
      if (!snap || snap.stale || Date.now() - snap.at > 4500) this.backgroundRefresh(serial);
    }, 6000);
    if (typeof timer.unref === 'function') timer.unref();
    this.keepers.set(serial, timer);
  }

  stopKeeper(serial) {
    const t = this.keepers.get(serial);
    if (t) { clearInterval(t); this.keepers.delete(serial); }
  }

  /** Debounced silent refresh after the screen changed outside an AI batch (manual touch, app switch...). */
  scheduleWarmRefresh(serial) {
    if (this.refreshPending.has(serial)) return;
    const existing = this.warmTimers.get(serial);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      this.warmTimers.delete(serial);
      const c = this.controlFor(serial);
      if (c.busy > 0 || this.refreshPending.has(serial) || !this.hasViewer(serial)) return;
      const snap = this.snaps.get(serial);
      if (snap && !snap.stale && Date.now() - snap.at <= 4500) return;
      this.backgroundRefresh(serial);
    }, 450);
    if (typeof timer.unref === 'function') timer.unref();
    this.warmTimers.set(serial, timer);
  }

  syncTouchWatcher(serial) {
    const wanted = this.hasViewer(serial, false) && this.config.control.autoPauseOnTouch;
    const existing = this.touchWatchers.get(serial);
    if (wanted && !existing) {
      const watcher = new UserTouchWatcher(this, serial, this.bin);
      this.touchWatchers.set(serial, watcher);
      watcher.start();
    } else if (!wanted && existing) {
      existing.stop();
      this.touchWatchers.delete(serial);
      this.emitControl(serial);
    }
  }

  adbShellRaw(serial, command, timeoutMs = 6000) {
    return adbShell(this.bin, serial, command, { timeoutMs }).catch(() => ({ code: -1, stdout: '', stderr: '' }));
  }

  // ---------- control gate (pause / resume / stop / user takeover) ----------

  controlFor(serial) {
    let c = this.control.get(serial);
    if (!c) {
      c = { paused: false, reason: '', pausedBy: '', busy: 0, stopEpoch: 0, waiters: new Set(), currentStep: '', lastTouch: 0 };
      this.control.set(serial, c);
    }
    return c;
  }

  getControlState(serial) {
    const c = this.controlFor(serial);
    const w = this.touchWatchers.get(serial);
    return {
      serial, paused: c.paused, reason: c.reason, pausedBy: c.pausedBy, busy: c.busy, activeOps: c.busy,
      currentStep: c.currentStep, lastTouch: c.lastTouch, stopEpoch: c.stopEpoch, touchWatch: w ? w.status : 'off',
      hasMotionViewer: this.hasMotionViewer(serial),
      queue: this.queueInfo(serial),
    };
  }

  emitControl(serial) {
    this.emit({ type: 'control', serial, control: this.getControlState(serial) });
  }

  pause(serial, reason = 'user', by = 'panel') {
    const c = this.controlFor(serial);
    if (c.paused) return this.getControlState(serial);
    c.paused = true; c.reason = reason || 'user'; c.pausedBy = by;
    this.emit({ type: 'action', serial, action: { kind: 'pause', reason: c.reason } });
    this.emitControl(serial);
    return this.getControlState(serial);
  }

  resume(serial) {
    const c = this.controlFor(serial);
    const wasPaused = c.paused;
    c.paused = false; c.reason = ''; c.pausedBy = '';
    const waiters = [...c.waiters]; c.waiters.clear();
    for (const w of waiters) { try { w.resolve(); } catch {} }
    if (wasPaused) this.emit({ type: 'action', serial, action: { kind: 'resume' } });
    this.emitControl(serial);
    return this.getControlState(serial);
  }

  stop(serial) {
    const c = this.controlFor(serial);
    c.stopEpoch += 1;
    c.paused = false; c.reason = ''; c.pausedBy = '';
    const waiters = [...c.waiters]; c.waiters.clear();
    for (const w of waiters) { try { w.reject(controlError('CTRL_STOPPED', '用户已停止本次 AI 操作')); } catch {} }
    this.emit({ type: 'action', serial, action: { kind: 'stop' } });
    this.emitControl(serial);
    return this.getControlState(serial);
  }

  /** A human interacted with the phone (physical touch or the panel): pause a running AI operation. */
  noteUserActivity(serial, kind = 'touch') {
    const c = this.controlFor(serial);
    c.lastTouch = Date.now();
    if (kind === 'touch') this.markStale(serial);
    this.emit({ type: 'user-touch', serial, kind, at: c.lastTouch });
    if (this.config.control.autoPauseOnTouch && c.busy > 0 && !c.paused) {
      this.pause(serial, kind === 'touch' ? 'touch' : 'panel', 'auto');
    }
    this.emitControl(serial);
  }

  beginOp(serial, label = '') {
    const c = this.controlFor(serial);
    if (c.paused) {
      const why = c.reason === 'touch' ? '检测到你正在操作手机' : c.reason === 'panel' ? '你在操作投屏面板' : '用户手动暂停';
      throw controlError('CTRL_PAUSED', '设备当前已暂停（' + why + '），AI 未执行任何步骤。请等用户点击“继续”或“停止”后再试。');
    }
    c.busy += 1;
    if (label) c.currentStep = label;
    this.emitControl(serial);
    return { serial, epoch: c.stopEpoch };
  }

  endOp(token) {
    const c = this.controlFor(token.serial);
    c.busy = Math.max(0, c.busy - 1);
    c.currentStep = '';
    this.emitControl(token.serial);
    const snap = this.snaps.get(token.serial);
    if (snap && snap.stale && this.hasViewer(token.serial)) this.scheduleWarmRefresh(token.serial);
  }

  async waitGate(serial, token, signal) {
    const c = this.controlFor(serial);
    if (signal?.aborted) throw controlError('CTRL_ABORTED', 'aborted');
    if (c.stopEpoch !== token.epoch) throw controlError('CTRL_STOPPED', '用户已停止本次 AI 操作');
    if (!c.paused) return;
    const timeoutMs = this.config.control.pauseTimeoutMs;
    await new Promise((resolve, reject) => {
      let settled = false;
      const waiter = {
        resolve: () => {
          if (settled) return;
          if (c.stopEpoch !== token.epoch) { finish(controlError('CTRL_STOPPED', '用户已停止本次 AI 操作')); return; }
          if (c.paused) return; // re-paused before this waiter ran; keep waiting for the next resume
          finish();
        },
        reject: (e) => finish(e),
      };
      const onAbort = () => finish(controlError('CTRL_ABORTED', 'aborted'));
      const timer = setTimeout(() => finish(controlError('CTRL_PAUSE_TIMEOUT', '设备暂停超过 ' + Math.round(timeoutMs / 1000) + ' 秒，已中止 AI 操作')), timeoutMs);
      function finish(err) {
        if (settled) return;
        settled = true;
        c.waiters.delete(waiter);
        clearTimeout(timer);
        try { signal?.removeEventListener('abort', onAbort); } catch {}
        if (err) reject(err); else resolve();
      }
      c.waiters.add(waiter);
      if (signal) signal.addEventListener('abort', onAbort, { once: true });
      if (!c.paused) waiter.resolve();
    });
    if (signal?.aborted) throw controlError('CTRL_ABORTED', 'aborted');
    if (c.stopEpoch !== token.epoch) throw controlError('CTRL_STOPPED', '用户已停止本次 AI 操作');
    if (c.paused) return this.waitGate(serial, token, signal);
  }

  async gateSleep(serial, token, ms, signal) {
    const end = Date.now() + Math.max(0, ms);
    for (;;) {
      await this.waitGate(serial, token, signal);
      if (signal?.aborted) throw controlError('CTRL_ABORTED', 'aborted');
      const left = end - Date.now();
      if (left <= 0) break;
      await sleep(Math.min(120, left));
    }
    await this.waitGate(serial, token, signal);
  }

  /** Run a single guarded operation (e.g. android_open) through the control gate. */
  async withControl(serial, label, fn, signal) {
    const token = this.beginOp(serial, label);
    try {
      await this.waitGate(serial, token, signal);
      return await fn(token);
    } finally {
      this.endOp(token);
    }
  }

  // ---------- motion (virtual cursor) ----------

  async normalizePoint(serial, x, y) {
    const facts = await this.deviceFacts(serial).catch(() => null);
    const w = facts?.naturalWidth || 1080; const h = facts?.naturalHeight || 1920;
    return { x: Math.max(0, Math.min(1, x / w)), y: Math.max(0, Math.min(1, y / h)) };
  }

  motionSpeed() { return Math.max(0.25, Math.min(3, Number(this.config.motion.speed) || 1)); }

  /** Glide the virtual cursor to device pixel (x,y); resolves after the panel's animation duration. */
  async motionCursor(serial, x, y, opts = {}) {
    const p = await this.normalizePoint(serial, x, y);
    const cur = this.cursors.get(serial) || { x: 0.5, y: 0.35 };
    const dist = Math.hypot(p.x - cur.x, p.y - cur.y);
    const base = opts.baseMs ?? Math.min(540, 200 + Math.min(1.4, dist) * 220);
    const durationMs = Math.max(90, Math.round(base / this.motionSpeed()));
    this.cursors.set(serial, p);
    if (this.hasMotionViewer(serial)) {
      this.emit({ type: 'action', serial, action: { kind: 'cursor', x: p.x, y: p.y, durationMs, mode: opts.mode || 'default' } });
      await this.motionDelay(serial, opts.token, durationMs, opts.signal);
    } else if (opts.token) {
      await this.waitGate(serial, opts.token, opts.signal);
    }
    return p;
  }

  async motionDelay(serial, token, ms, signal) {
    const end = Date.now() + ms;
    for (;;) {
      if (signal?.aborted) throw controlError('CTRL_ABORTED', 'aborted');
      const left = end - Date.now();
      if (left <= 0) break;
      await sleep(Math.min(50, left));
    }
    if (token) await this.waitGate(serial, token, signal);
  }

  /** Emit a labeled action cue to the panel and hold the animation briefly. */
  async motionCue(serial, kind, payload, holdMs, opts = {}) {
    if (this.hasMotionViewer(serial)) {
      this.emit({ type: 'action', serial, action: { kind, ...payload } });
      if (holdMs > 0) await this.motionDelay(serial, opts.token, holdMs, opts.signal);
    } else if (opts.token) {
      await this.waitGate(serial, opts.token, opts.signal);
    }
  }

  // ---------- picks: short component references ----------

  /** Load recent picks so reference chips survive plugin reloads and panel restarts. */
  loadPicks() {
    try {
      if (!existsSync(this.picksFile)) return;
      const arr = JSON.parse(readFileSync(this.picksFile, 'utf8'));
      if (Array.isArray(arr)) {
        for (const rec of arr) {
          if (!rec || typeof rec.id !== 'string') continue;
          this.picks.set(rec.id, rec);
          const m = /^p(\d+)$/.exec(rec.id);
          if (m) this.pickSeq = Math.max(this.pickSeq, Number(m[1]));
        }
      }
    } catch {}
  }

  savePicks() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      try {
        mkdirSync(DATA_DIR, { recursive: true });
        const arr = [...this.picks.values()].sort((a, b) => (b.lastAt || 0) - (a.lastAt || 0)).slice(0, 300);
        writeFileSync(this.picksFile, JSON.stringify(arr), 'utf8');
      } catch {}
    }, 120);
    if (typeof this.saveTimer.unref === 'function') this.saveTimer.unref();
  }

  pickLabel(el, max) {
    const limit = max || this.config.reference.labelMax || 18;
    const raw = String(el.text || el.desc || el.label || (el.rid ? el.rid.split('/').pop() : '') || el.role || '组件').replace(/\s+/g, ' ').trim();
    return raw.length > limit ? raw.slice(0, Math.max(1, limit - 1)) + '…' : raw;
  }

  registerPick(serial, el, snap) {
    const key = snap.hash + '::' + el.ref;
    const existingId = this.pickBySlot.get(key);
    if (existingId && this.picks.has(existingId)) {
      const rec = this.picks.get(existingId);
      rec.lastAt = Date.now();
      return rec;
    }
    const id = 'p' + (++this.pickSeq);
    const facts = this.factsCache.get(serial) || {};
    const b = el.bounds || [0, 0, 0, 0];
    const identity = {
      ref: el.ref, role: el.role, label: el.label, text: el.text, desc: el.desc, rid: el.rid, tail: el.tail, cls: el.cls,
      bounds: [b[0], b[1], b[2], b[3]], clickable: el.clickable, longClickable: el.longClickable, enabled: el.enabled,
      focused: el.focused, scrollable: el.scrollable, checkable: el.checkable, checked: el.checked, selected: el.selected, password: el.password,
    };
    const label = this.pickLabel(el);
    const rec = {
      id, token: 'android:' + id, serial, model: facts.model || '', app: snap.app ? { package: snap.app.package, activity: snap.app.activity, component: snap.app.component } : {},
      label, snapHash: snap.hash, createdAt: Date.now(), lastAt: Date.now(), identity,
    };
    rec.modelText = '[安卓组件 ' + rec.token + ' "' + label.replace(/"/g, "'") + '"]';
    rec.clipboardText = rec.token;
    this.picks.set(id, rec);
    this.pickBySlot.set(key, id);
    if (this.picks.size > 300) { const first = this.picks.keys().next().value; this.picks.delete(first); }
    this.savePicks();
    this.emit({ type: 'picks', serial });
    return rec;
  }

  pickSummary(rec) {
    const el = rec.identity || {};
    return {
      id: rec.id, token: rec.token, label: rec.label, modelText: rec.modelText, clipboardText: rec.clipboardText,
      serial: rec.serial, model: rec.model, page: rec.app?.component || '', createdAt: rec.createdAt,
      element: { ref: el.ref, role: el.role, label: el.label, text: el.text, desc: el.desc, rid: el.rid, cls: el.cls, bounds: el.bounds, clickable: el.clickable, enabled: el.enabled },
    };
  }

  getPick(raw) {
    const id = String(raw || '').trim().replace(/^@/, '').replace(/^android:/i, '');
    const rec = this.picks.get(id);
    if (!rec) throw new Error('未知的组件引用 ' + raw + '（可能来自旧会话）；请重新在面板中选取，或先用 android_observe 获取当前控件');
    return rec;
  }

  listPicks({ serial, q = '', limit = 12 } = {}) {
    const needle = String(q || '').toLowerCase();
    const out = [];
    for (const rec of this.picks.values()) {
      if (serial && rec.serial !== serial) continue;
      if (needle && !(rec.label.toLowerCase().includes(needle) || rec.token.toLowerCase().includes(needle) || String(rec.app?.package || '').toLowerCase().includes(needle))) continue;
      out.push(rec);
    }
    out.sort((a, b) => b.lastAt - a.lastAt);
    return out.slice(0, Math.max(1, Math.min(50, limit))).map((r) => this.pickSummary(r));
  }

  async resolvePickLocator(serial, id, signal) {
    const rec = this.getPick(id);
    if (rec.serial !== serial) throw new Error('组件引用 ' + rec.token + ' 属于设备 ' + rec.serial + '，不是当前设备 ' + serial);
    if (!rec.identity.enabled) throw new Error('组件引用 ' + rec.token + ' 是禁用控件: ' + rec.label);
    const fresh = await this.snapshot(serial, { force: true, signal });
    let found;
    if (fresh.hash === rec.snapHash) found = fresh.byRef.get(rec.identity.ref);
    if (!found) found = refindElement(fresh, rec.identity);
    if (!found) throw new Error('组件引用 ' + rec.token + '（' + rec.label + '）在当前屏幕找不到了：页面已变化（当前 ' + (fresh.app?.component || '?') + '）；请重新在面板选取或先 android_observe');
    return { element: found, snapshot: fresh, ref: found.ref, pick: rec, remapped: true };
  }

  pickDetail(rec) {
    const el = rec.identity;
    const clean = (v) => String(v || '').replace(/\s+/g, ' ').replace(/"/g, "'").trim();
    const b = el.bounds || [0, 0, 0, 0];
    const lines = [];
    lines.push('参考 ' + rec.token + ' "' + rec.label + '"');
    lines.push('设备: ' + (rec.model || rec.serial) + ' · 页面: ' + (rec.app?.component || '?'));
    lines.push('类型: ' + (el.cls || el.role) + (el.rid ? ' · id: ' + el.rid : '') + ' · 文本: "' + clean(el.text || el.label) + '"' + (el.desc && el.desc !== el.text ? ' · 描述: "' + clean(el.desc) + '"' : ''));
    lines.push('边界: [' + b.join(',') + '] · 可点: ' + (el.clickable ? '是' : '否') + ' · 可输入: ' + (el.role === 'input' ? '是' : '否') + (el.enabled ? '' : ' · 禁用'));
    lines.push('用法: 直接把 ' + rec.token + ' 当作 ref 传给 android_do 的 tap/text 步骤，例如 {"op":"tap","ref":"' + rec.token + '"}，无需再展开。');
    return lines.join('\n');
  }

  async pickByElement(serial, { ref, snapHash } = {}) {
    const snap = this.snaps.get(serial);
    if (!snap) throw new Error('还没有屏幕控件缓存，请先打开投屏或刷新组件');
    if (snapHash && snap.hash !== snapHash) throw new Error('页面已变化，请刷新控件列表后重试');
    const el = snap.byRef.get(String(ref || ''));
    if (!el) throw new Error('控件 ' + ref + ' 不在当前快照里，请刷新控件列表');
    const rec = this.registerPick(serial, el, snap);
    return { pick: this.pickSummary(rec) };
  }

  /** Fetch a fresh snapshot in the background for picker freshness; emits a snapshot event on success. */
  backgroundRefresh(serial) {
    if (this.refreshPending.has(serial)) return;
    this.refreshPending.add(serial);
    setTimeout(() => {
      this.dumpSnapshot(serial).catch(() => {}).finally(() => this.refreshPending.delete(serial));
    }, 30);
  }

  async devices() {
    const rows = await listDevices(this.bin);
    const online = rows.filter((d) => d.state === 'device');
    const enriched = await Promise.all(rows.map(async (d) => {
      if (d.state !== 'device') return d;
      try {
        const facts = await this.deviceFacts(d.serial);
        return { ...d, model: d.model || facts.model, android: facts.android, sdk: facts.sdk, width: facts.naturalWidth, height: facts.naturalHeight, mirroring: this.sessions.has(d.serial) };
      } catch { return d; }
    }));
    return { devices: enriched, online: online.map((d) => d.serial) };
  }

  async deviceFacts(serial) {
    const cached = this.factsCache.get(serial);
    if (cached && Date.now() - cached.at < 10 * 60_000) return cached;
    const facts = await readDeviceFacts(this.bin, serial);
    const row = { ...facts, at: Date.now() };
    this.factsCache.set(serial, row);
    return row;
  }

  async pickDevice(serial) {
    const { devices } = await this.devices().catch(async () => {
      const rows = await listDevices(this.bin);
      return { devices: rows };
    });
    const online = devices.filter((d) => d.state === 'device');
    if (serial) {
      const row = devices.find((d) => d.serial === serial);
      if (!row) throw new Error('device "' + serial + '" not found; online: ' + (online.map((d) => d.serial).join(', ') || 'none'));
      if (row.state !== 'device') throw new Error('device ' + serial + ' is ' + row.state + ' (accept the USB debugging prompt or reconnect)');
      this.lastSerial = serial;
      return row;
    }
    if (online.length === 0) throw new Error('no online Android device; connect a phone (or use android_device connect/pair for wireless ADB)');
    const preferred = online.find((d) => d.serial === this.lastSerial) || online[0];
    if (online.length > 1 && !this.lastSerial) {
      // explicit choice required only for tools; callers can pass lastSerial through pickDevice(undefined) after a first call
      this.lastSerial = preferred.serial;
    } else if (online.length > 1 && !online.some((d) => d.serial === this.lastSerial)) {
      throw new Error('multiple devices online: ' + online.map((d) => d.serial + (d.model ? ' (' + d.model + ')' : '')).join(', ') + ' — pass device to choose');
    }
    return preferred;
  }

  markStale(serial) {
    const snap = this.snaps.get(serial);
    if (snap) {
      snap.stale = true;
      this.emit({ type: 'snapshot', serial, stale: true, at: Date.now() });
      if (this.hasViewer(serial) && this.controlFor(serial).busy === 0) this.scheduleWarmRefresh(serial);
    }
  }

  async dumpSnapshot(serial, signal) {
    const inflight = this.dumping.get(serial);
    if (inflight) return inflight;
    const work = this._dumpSnapshot(serial, signal).finally(() => {
      if (this.dumping.get(serial) === work) this.dumping.delete(serial);
    });
    this.dumping.set(serial, work);
    return work;
  }

  async _dumpSnapshot(serial, signal) {
    const facts = await this.deviceFacts(serial);
    const cmd = 'F=/data/local/tmp/dsh_super_ui_$$.xml; rm -f $F; uiautomator dump $F >/dev/null 2>&1; echo __DSH_UI__; cat $F 2>/dev/null; rm -f $F; echo; echo __DSH_ACT__; dumpsys activity activities 2>/dev/null | grep -E \'topResumedActivity|mResumedActivity\' | tail -2; echo __DSH_WIN__; dumpsys window 2>/dev/null | grep -E \'mCurrentFocus|mFocusedApp\' | tail -2; echo __DSH_END__';
    for (let attempt = 0; attempt < 4; attempt++) {
      const r = await adbShell(this.bin, serial, cmd, { timeoutMs: 20000, signal });
      const out = r.stdout.replace(/\r/g, '');
      const uiMark = '__DSH_UI__';
      const actMark = '__DSH_ACT__';
      const winMark = '__DSH_WIN__';
      const endMark = '__DSH_END__';
      const uiStart = out.indexOf(uiMark);
      const actStart = out.indexOf(actMark);
      const winStart = out.indexOf(winMark);
      const endStart = out.indexOf(endMark);
      let xml = uiStart >= 0 ? out.slice(uiStart + uiMark.length, actStart >= 0 ? actStart : (winStart >= 0 ? winStart : undefined)) : '';
      xml = xml.trim();
      if (xml.includes('<hierarchy')) {
        const fgText = (actStart >= 0 ? out.slice(actStart + actMark.length, endStart >= 0 ? endStart : undefined) : '');
        const foreground = parseForeground(fgText);
        const snapshot = buildSnapshot({ xml, serial, naturalWidth: facts.naturalWidth, naturalHeight: facts.naturalHeight, foreground, facts });
        this.snaps.set(serial, snapshot);
        this.emit({ type: 'snapshot', serial, stale: false, at: snapshot.at, hash: snapshot.hash, app: snapshot.app, foreground });
        return snapshot;
      }
      if (attempt < 3) await sleep(400);
    }
    throw new Error('uiautomator dump returned no hierarchy (is the screen on and unlocked?)');
  }

  async snapshot(serial, { force = false, maxAgeMs = 0, signal } = {}) {
    const current = this.snaps.get(serial);
    if (!force && current && !current.stale && Date.now() - current.at <= maxAgeMs) return current;
    return this.dumpSnapshot(serial, signal);
  }

  async foreground(serial, signal) {
    const cmd = 'dumpsys activity activities 2>/dev/null | grep -E \'topResumedActivity|mResumedActivity\' | tail -2; dumpsys window 2>/dev/null | grep -E \'mCurrentFocus|mFocusedApp\' | tail -2';
    const r = await adbShell(this.bin, serial, cmd, { timeoutMs: 8000, signal });
    return parseForeground(r.stdout);
  }

  async resolveLocator(serial, locator, signal) {
    const current = this.snaps.get(serial);
    if (locator.ref !== undefined && locator.ref !== null && locator.ref !== '') {
      const pickMatch = /^@?(?:android:)?(p\d+)$/i.exec(String(locator.ref).trim());
      if (pickMatch && this.picks.has(pickMatch[1])) return this.resolvePickLocator(serial, pickMatch[1], signal);
      const ref = String(locator.ref).replace(/^@/, '');
      if (current) {
        const el = current.byRef.get(ref);
        if (el && el.enabled) return { element: el, snapshot: current, ref, remapped: false };
        if (el) throw new Error(ref + ' is disabled: ' + formatElement(el));
        throw new Error((current.stale ? 'ref ' + ref + ' belongs to an expired snapshot' : 'unknown ref ' + ref) + '; call android_observe');
      }
      throw new Error('ref ' + ref + ' belongs to an expired snapshot; call android_observe');
    }
    // Fast path: resolve text/id from the last snapshot even when it is marked stale.
    // Inside a batch this avoids a ~2.5s uiautomator dump per step; a fresh dump is only
    // forced when the cached snapshot has no unique match (or none exists yet).
    if (current) {
      try {
        const el = resolveElement(current, locator);
        if (!el.enabled) throw new Error(el.ref + ' is disabled: ' + formatElement(el));
        return { element: el, snapshot: current, ref: el.ref };
      } catch (e) {
        if (!current.stale) throw new Error(String(e && e.message || e));
      }
    }
    const fresh = await this.snapshot(serial, { force: true, signal });
    try {
      const el = resolveElement(fresh, locator);
      if (!el.enabled) throw new Error(el.ref + ' is disabled: ' + formatElement(el));
      return { element: el, snapshot: fresh, ref: el.ref };
    } catch (e) {
      throw new Error(String(e && e.message || e));
    }
  }
  async tap(serial, target, signal, opts = {}) {
    let x; let y; let el; let ref;
    if (Number.isFinite(target.x) && Number.isFinite(target.y)) {
      x = Math.round(target.x); y = Math.round(target.y);
    } else {
      const resolved = await this.resolveLocator(serial, target, signal);
      el = resolved.element; ref = resolved.ref;
      if (!el.enabled) throw new Error(ref + ' is disabled');
      x = Math.round((el.bounds[0] + el.bounds[2]) / 2);
      y = Math.round((el.bounds[1] + el.bounds[3]) / 2);
    }
    const tapMode = el && (el.role === 'input' || /EditText|AutoCompleteTextView/i.test(el.cls || '')) ? 'text' : 'default';
    if (opts.motion) await this.motionCursor(serial, x, y, { token: opts.token, signal, mode: tapMode });
    const r = await adbShell(this.bin, serial, 'input tap ' + x + ' ' + y, { timeoutMs: 8000, signal });
    if (r.code !== 0) throw new Error('input tap failed: ' + (r.stderr || r.stdout || '').trim().slice(0, 200));
    this.markStale(serial);
    if (opts.motion) {
      const p = await this.normalizePoint(serial, x, y);
      await this.motionCue(serial, 'click', { ...p, label: el ? String(el.label || '').slice(0, 24) : '' }, 0, {});
    }
    return { x, y, element: el, ref };
  }


  /** Resolve x+y or ref/text/id to a physical-pixel point. */
  async resolvePoint(serial, target = {}, signal) {
    if (Number.isFinite(Number(target.x)) && Number.isFinite(Number(target.y)) && target.x !== undefined && target.y !== undefined) {
      return { x: Math.round(Number(target.x)), y: Math.round(Number(target.y)) };
    }
    const loc = {};
    if (target.ref !== undefined && target.ref !== null && target.ref !== '') loc.ref = target.ref;
    else if (target.text !== undefined) loc.text = target.text;
    else if (target.id !== undefined) loc.id = target.id;
    else throw new Error('target needs x+y or ref/text/id');
    const resolved = await this.resolveLocator(serial, loc, signal);
    const el = resolved.element;
    if (!el.enabled) throw new Error(resolved.ref + ' is disabled');
    return { x: Math.round((el.bounds[0] + el.bounds[2]) / 2), y: Math.round((el.bounds[1] + el.bounds[3]) / 2), element: el, ref: resolved.ref };
  }

  async resolveEndPoint(serial, raw = {}, signal) {
    if (raw.x2 !== undefined && raw.y2 !== undefined && Number.isFinite(Number(raw.x2)) && Number.isFinite(Number(raw.y2))) {
      return { x: Math.round(Number(raw.x2)), y: Math.round(Number(raw.y2)) };
    }
    const loc = {};
    if (raw.toRef !== undefined && raw.toRef !== null && raw.toRef !== '') loc.ref = raw.toRef;
    else if (raw.toText !== undefined) loc.text = raw.toText;
    else if (raw.toId !== undefined) loc.id = raw.toId;
    if (loc.ref === undefined && loc.text === undefined && loc.id === undefined) throw new Error('end point needs x2+y2, or toRef / toText / toId');
    return this.resolvePoint(serial, loc, signal);
  }

  async gestureSession(serial, signal) {
    let session = this.sessions.get(serial);
    if (!session || !session.running) session = await this.mirror(serial, signal);
    return session;
  }

  /** Convert physical-pixel points to the scrcpy stream coordinate space. */
  async toStreamPoints(serial, session, points) {
    const facts = await this.deviceFacts(serial);
    const dw = facts.naturalWidth || 1080; const dh = facts.naturalHeight || 1920;
    const meta = session.meta || {};
    const sw = meta.streamWidth || this.sessions.get(serial)?.meta?.streamWidth || 488;
    const sh = meta.streamHeight || this.sessions.get(serial)?.meta?.streamHeight || 1080;
    return points.map(([x, y]) => [
      Math.max(0, Math.min(sw - 1, Math.round(Number(x) * sw / dw))),
      Math.max(0, Math.min(sh - 1, Math.round(Number(y) * sh / dh))),
    ]);
  }

  /** Long press via a zero-distance swipe (works without starting a mirror session). */
  async longPress(serial, target = {}, opts = {}, signal, motionOpts = {}) {
    const p = await this.resolvePoint(serial, target, signal);
    const durationMs = Math.round(clampNum(opts.durationMs ?? opts.holdMs, 200, 5000, 650));
    const label = p.element ? String(p.element.label || '').slice(0, 24) : '';
    if (motionOpts.motion) {
      const norm = await this.normalizePoint(serial, p.x, p.y);
      await this.motionCursor(serial, p.x, p.y, { token: motionOpts.token, signal, baseMs: 160 });
      if (this.hasMotionViewer(serial)) {
        this.emit({ type: 'action', serial, action: { kind: 'longpress', x: norm.x, y: norm.y, durationMs, label } });
        await this.waitGate(serial, motionOpts.token, signal);
      }
    }
    const r = await adbShell(this.bin, serial, 'input swipe ' + p.x + ' ' + p.y + ' ' + p.x + ' ' + p.y + ' ' + durationMs, { timeoutMs: 15000, signal });
    if (r.code !== 0) throw new Error('long press failed: ' + (r.stderr || r.stdout || '').trim().slice(0, 200));
    this.markStale(serial);
    if (motionOpts.motion) {
      const norm = await this.normalizePoint(serial, p.x, p.y);
      await this.motionCue(serial, 'click', { ...norm, label }, 0, {});
    }
    return { x: p.x, y: p.y, durationMs, element: p.element, ref: p.ref };
  }

  async doubleTap(serial, target = {}, opts = {}, signal, motionOpts = {}) {
    const p = await this.resolvePoint(serial, target, signal);
    const intervalMs = Math.round(clampNum(opts.intervalMs, 40, 800, 120));
    if (motionOpts.motion) await this.motionCursor(serial, p.x, p.y, { token: motionOpts.token, signal, baseMs: 140 });
    for (let i = 0; i < 2; i++) {
      const r = await adbShell(this.bin, serial, 'input tap ' + p.x + ' ' + p.y, { timeoutMs: 8000, signal });
      if (r.code !== 0) throw new Error('input tap failed: ' + (r.stderr || r.stdout || '').trim().slice(0, 200));
      if (i === 0) await sleep(intervalMs);
    }
    this.markStale(serial);
    if (motionOpts.motion) {
      const norm = await this.normalizePoint(serial, p.x, p.y);
      const label = p.element ? String(p.element.label || '').slice(0, 24) : '';
      await this.motionCue(serial, 'click', { ...norm, label }, 0, {});
      await sleep(intervalMs);
      await this.motionCue(serial, 'click', { ...norm, label }, 0, {});
    }
    return { x: p.x, y: p.y, intervalMs, element: p.element, ref: p.ref };
  }

  /** Press-and-hold at the start point, drag to the end point, release (drag & drop). */
  async drag(serial, raw = {}, signal, motionOpts = {}) {
    const start = await this.resolvePoint(serial, { ref: raw.ref, text: raw.text, id: raw.id, x: raw.x, y: raw.y }, signal);
    const end = await this.resolveEndPoint(serial, raw, signal);
    const holdMs = Math.round(clampNum(raw.holdMs, 0, 4000, 500));
    const durationMs = Math.round(clampNum(raw.durationMs, 60, 4000, 450));
    const session = await this.gestureSession(serial, signal);
    const line = await this.toStreamPoints(serial, session, [[start.x, start.y], [end.x, end.y]]);
    if (motionOpts.motion) {
      const a = await this.motionCursor(serial, start.x, start.y, { token: motionOpts.token, signal, baseMs: 160 });
      if (this.hasMotionViewer(serial)) {
        const b = await this.normalizePoint(serial, end.x, end.y);
        this.emit({ type: 'action', serial, action: { kind: 'swipe', x1: a.x, y1: a.y, x2: b.x, y2: b.y, durationMs: holdMs + durationMs, direction: 'drag' } });
        await this.waitGate(serial, motionOpts.token, signal);
      }
      this.cursors.set(serial, await this.normalizePoint(serial, end.x, end.y));
    }
    await session.injectGesture([{ points: line }], { holdMs, durationMs });
    session.touchViewer();
    await sleep(40);
    this.markStale(serial);
    return { x1: start.x, y1: start.y, x2: end.x, y2: end.y, holdMs, durationMs, element: start.element, ref: start.ref };
  }

  async pathGesture(serial, raw = {}, signal, motionOpts = {}) {
    const pts = normalizePointsList(raw.points, 'path.points', 2);
    const durationMs = Math.round(clampNum(raw.durationMs, 30, 4500, 350));
    const holdMs = Math.round(clampNum(raw.holdMs, 0, 4500, 0));
    return this.runPathGesture(serial, [pts], { durationMs, holdMs }, signal, motionOpts);
  }

  async multiGesture(serial, raw = {}, signal, motionOpts = {}) {
    if (!Array.isArray(raw.paths) || raw.paths.length === 0) throw new Error('gesture needs paths: [[[x, y], ...], ...] (1-5 fingers)');
    if (raw.paths.length > 5) throw new Error('gesture supports at most 5 fingers');
    const paths = raw.paths.map((p, i) => normalizePointsList(p, 'paths[' + i + ']', 1));
    const durationMs = Math.round(clampNum(raw.durationMs, 0, 4500, 350));
    const holdMs = Math.round(clampNum(raw.holdMs, 0, 4500, 0));
    return this.runPathGesture(serial, paths, { durationMs, holdMs }, signal, motionOpts);
  }

  async runPathGesture(serial, paths, opts, signal, motionOpts = {}) {
    const session = await this.gestureSession(serial, signal);
    const streamPaths = [];
    for (const p of paths) streamPaths.push({ points: await this.toStreamPoints(serial, session, p) });
    const first = paths[0][0]; const last = paths[0][paths[0].length - 1];
    if (motionOpts.motion) {
      await this.motionCursor(serial, first[0], first[1], { token: motionOpts.token, signal, baseMs: 160 });
      if (this.hasMotionViewer(serial)) {
        const normPaths = [];
        for (const p of paths) { const arr = []; for (const q of p) { const n = await this.normalizePoint(serial, q[0], q[1]); arr.push([n.x, n.y]); } normPaths.push(arr); }
        this.emit({ type: 'action', serial, action: { kind: 'gesture', paths: normPaths, durationMs: opts.durationMs + opts.holdMs, fingers: paths.length } });
        await this.waitGate(serial, motionOpts.token, signal);
      }
      this.cursors.set(serial, await this.normalizePoint(serial, last[0], last[1]));
    }
    await session.injectGesture(streamPaths, { durationMs: opts.durationMs, holdMs: opts.holdMs });
    session.touchViewer();
    await sleep(40);
    this.markStale(serial);
    return { fingers: paths.length, points: paths.reduce((n, p) => n + p.length, 0), durationMs: opts.durationMs, holdMs: opts.holdMs };
  }

  /** Simultaneous multi-finger taps at one point. */
  async multiTap(serial, raw = {}, signal, motionOpts = {}) {
    const n = Math.round(clampNum(raw.fingers, 2, 5, 2));
    const holdMs = Math.round(clampNum(raw.holdMs, 20, 2000, 70));
    const p = await this.resolvePoint(serial, raw, signal);
    const session = await this.gestureSession(serial, signal);
    const sp = (await this.toStreamPoints(serial, session, [[p.x, p.y]]))[0];
    if (motionOpts.motion) await this.motionCursor(serial, p.x, p.y, { token: motionOpts.token, signal, baseMs: 140 });
    await session.injectGesture(Array.from({ length: n }, () => ({ points: [sp] })), { holdMs, durationMs: 0 });
    session.touchViewer();
    await sleep(40);
    this.markStale(serial);
    if (motionOpts.motion) {
      const norm = await this.normalizePoint(serial, p.x, p.y);
      await this.motionCue(serial, 'click', { ...norm, label: n + ' fingers' }, 0, {});
    }
    return { x: p.x, y: p.y, fingers: n, holdMs, element: p.element, ref: p.ref };
  }

  /** Parallel multi-finger swipe (e.g. 3-finger swipe for screenshots). */
  async multiSwipe(serial, raw = {}, signal, motionOpts = {}) {
    const fingers = Math.round(clampNum(raw.fingers, 2, 5, 2));
    let x1; let y1; let x2; let y2;
    if (raw.x1 !== undefined && raw.y1 !== undefined && raw.x2 !== undefined && raw.y2 !== undefined && Number.isFinite(Number(raw.x1)) && Number.isFinite(Number(raw.y1)) && Number.isFinite(Number(raw.x2)) && Number.isFinite(Number(raw.y2))) {
      x1 = Math.round(Number(raw.x1)); y1 = Math.round(Number(raw.y1)); x2 = Math.round(Number(raw.x2)); y2 = Math.round(Number(raw.y2));
    } else {
      const snap = await this.snapshot(serial, { force: true, signal });
      const w = snap.display.width || 1080; const h = snap.display.height || 1920;
      const dir = String(raw.direction || 'down').toLowerCase();
      const amount = clampNum(raw.amount, 0.1, 0.9, 0.45);
      const dx = Math.round(w * amount); const dy = Math.round(h * amount);
      const cx = Math.round(w / 2); const cy = Math.round(h / 2);
      if (dir === 'down') { x1 = cx; y1 = cy + Math.round(dy / 2); x2 = cx; y2 = cy - Math.round(dy / 2); }
      else if (dir === 'up') { x1 = cx; y1 = cy - Math.round(dy / 2); x2 = cx; y2 = cy + Math.round(dy / 2); }
      else if (dir === 'right') { x1 = cx + Math.round(dx / 2); y1 = cy; x2 = cx - Math.round(dx / 2); y2 = cy; }
      else if (dir === 'left') { x1 = cx - Math.round(dx / 2); y1 = cy; x2 = cx + Math.round(dx / 2); y2 = cy; }
      else throw new Error('multiSwipe direction must be up/down/left/right');
    }
    const dx = x2 - x1; const dy = y2 - y1; const len = Math.hypot(dx, dy);
    if (len < 1) throw new Error('multiSwipe needs a non-zero distance between start and end');
    const facts = await this.deviceFacts(serial);
    const w = facts.naturalWidth || 1080; const h = facts.naturalHeight || 1920;
    const spread = Number.isFinite(Number(raw.spread)) ? Math.max(0, Number(raw.spread)) : Math.min(w, h) * 0.16;
    const gap = spread / (fingers - 1);
    const pxn = -dy / len; const pyn = dx / len;
    const clampX = (v) => Math.max(0, Math.min(w - 1, v)); const clampY = (v) => Math.max(0, Math.min(h - 1, v));
    const paths = [];
    for (let i = 0; i < fingers; i++) {
      const off = (i - (fingers - 1) / 2) * gap;
      paths.push([[clampX(x1 + pxn * off), clampY(y1 + pyn * off)], [clampX(x2 + pxn * off), clampY(y2 + pyn * off)]]);
    }
    const durationMs = Math.round(clampNum(raw.durationMs, 30, 3000, 320));
    const holdMs = Math.round(clampNum(raw.holdMs, 0, 2000, 0));
    const session = await this.gestureSession(serial, signal);
    const streamPaths = [];
    for (const p of paths) streamPaths.push({ points: await this.toStreamPoints(serial, session, p) });
    if (motionOpts.motion) {
      const a = await this.motionCursor(serial, x1, y1, { token: motionOpts.token, signal, baseMs: 170 });
      if (this.hasMotionViewer(serial)) {
        const b = await this.normalizePoint(serial, x2, y2);
        this.emit({ type: 'action', serial, action: { kind: 'swipe', x1: a.x, y1: a.y, x2: b.x, y2: b.y, durationMs, direction: String(raw.direction || ''), fingers } });
        await this.waitGate(serial, motionOpts.token, signal);
      }
      this.cursors.set(serial, await this.normalizePoint(serial, x2, y2));
    }
    await session.injectGesture(streamPaths, { durationMs, holdMs });
    session.touchViewer();
    await sleep(40);
    this.markStale(serial);
    return { x1, y1, x2, y2, fingers, durationMs };
  }

  /** Two-finger rotation gesture around a center; positive angle = clockwise. */
  async rotate(serial, raw = {}, signal, motionOpts = {}) {
    const angle = Number(raw.angle ?? raw.degrees ?? 90);
    if (!Number.isFinite(angle) || Math.abs(angle) < 1) throw new Error('rotate needs a non-zero angle in degrees (positive = clockwise)');
    const signed = clampNum(angle, -720, 720, 90);
    const facts = await this.deviceFacts(serial);
    const dw = facts.naturalWidth || 1080; const dh = facts.naturalHeight || 1920;
    const cx = Math.round(clampNum(raw.x, 0, dw - 1, dw / 2));
    const cy = Math.round(clampNum(raw.y, 0, dh - 1, dh / 2));
    const radius = Math.round(clampNum(raw.radius, 20, Math.min(dw, dh) * 0.45, Math.min(dw, dh) * 0.18));
    const durationMs = Math.round(clampNum(raw.durationMs, 80, 4500, 500));
    const holdMs = Math.round(clampNum(raw.holdMs, 0, 2000, 60));
    const rad = signed * Math.PI / 180;
    const segs = 16;
    const finger = (startAngle) => { const pts = []; for (let i = 0; i <= segs; i++) { const a = startAngle + rad * (i / segs); pts.push([Math.max(0, Math.min(dw - 1, Math.round(cx + Math.cos(a) * radius))), Math.max(0, Math.min(dh - 1, Math.round(cy + Math.sin(a) * radius)))]); } return pts; };
    const paths = [finger(Math.PI), finger(0)];
    const session = await this.gestureSession(serial, signal);
    const streamPaths = [];
    for (const p of paths) streamPaths.push({ points: await this.toStreamPoints(serial, session, p) });
    if (motionOpts.motion) {
      await this.motionCursor(serial, cx, cy, { token: motionOpts.token, signal, baseMs: 180, mode: 'zoom' });
      if (this.hasMotionViewer(serial)) {
        this.emit({ type: 'action', serial, action: { kind: 'rotate', angle: signed, durationMs } });
        await this.waitGate(serial, motionOpts.token, signal);
      }
    }
    await session.injectGesture(streamPaths, { durationMs, holdMs });
    session.touchViewer();
    await sleep(40);
    this.markStale(serial);
    return { x: cx, y: cy, angle: signed, radius, durationMs };
  }

  async key(serial, name, signal, opts = {}) {
    const code = normalizeKey(name);
    if (opts.motion) await this.motionCue(serial, 'key', { key: String(name) }, Math.round(130 / this.motionSpeed()), { token: opts.token, signal });
    const r = await adbShell(this.bin, serial, 'input keyevent ' + code, { timeoutMs: 8000, signal });
    if (r.code !== 0) throw new Error('input keyevent failed: ' + (r.stderr || r.stdout || '').trim().slice(0, 200));
    this.markStale(serial);
    return { key: String(name), code };
  }

  async typeText(serial, { ref, text, enter = false, replace = false }, signal, opts = {}) {
    if (typeof text !== 'string') throw new Error('text is required');
    if (/[\r\n\t]/.test(text)) throw new Error('text must not contain newline/tab; use the enter flag or a key step');
    if (ref) {
      const resolved = await this.resolveLocator(serial, { ref }, signal);
      const el = resolved.element;
      const x = Math.round((el.bounds[0] + el.bounds[2]) / 2);
      const y = Math.round((el.bounds[1] + el.bounds[3]) / 2);
      if (opts.motion) await this.motionCursor(serial, x, y, { token: opts.token, signal, mode: 'text' });
      await adbShell(this.bin, serial, 'input tap ' + x + ' ' + y, { timeoutMs: 8000, signal });
      await sleep(160);
      if (replace) {
        const len = Math.min(120, (el.text || '').length + 4 + (el.focus ? 0 : 0));
        if (len > 0) {
          const codes = new Array(len).fill('67').join(' ');
          await adbShell(this.bin, serial, 'input keyevent 123 ' + codes, { timeoutMs: 12000, signal });
        }
      }
    } else if (replace) {
      const snap = this.snaps.get(serial);
      let len = 0;
      if (snap) {
        const focused = snap.candidates.find((e) => e.focused) || snap.candidates.find((e) => e.role === 'input' && e.text !== '');
        if (focused) len = Math.min(120, focused.text.length + 4);
      }
      const codes = new Array(len || 20).fill('67').join(' ');
      await adbShell(this.bin, serial, 'input keyevent 123 ' + codes, { timeoutMs: 12000, signal });
    }
    if (text !== '') {
      if (opts.motion) await this.motionCue(serial, 'type', { text: text.slice(0, 28), count: text.length }, Math.round(160 / this.motionSpeed()), { token: opts.token, signal });
      const ascii = /^[\x20-\x7e]+$/.test(text);
      if (ascii) {
        const r = await adbShell(this.bin, serial, 'input text ' + shQuote(text.replace(/ /g, '%s')), { timeoutMs: 15000, signal });
        if (r.code !== 0) throw new Error('input text failed: ' + (r.stderr || r.stdout || '').trim().slice(0, 200));
      } else {
        const session = this.sessions.get(serial);
        if (session && session.running) {
          session.injectText(text);
          await sleep(250);
        } else {
          const ime = await adbShell(this.bin, serial, 'settings get secure default_input_method', { timeoutMs: 6000, signal });
          if (/adbkeyboard/i.test(ime.stdout)) {
            const r = await adbShell(this.bin, serial, 'am broadcast -a ADB_INPUT_B64 --es msg ' + toBase64(text), { timeoutMs: 10000, signal });
            if (r.code !== 0) throw new Error('ADBKeyboard broadcast failed');
          } else {
            throw new Error('non-ASCII text needs the mirror session running (clipboard paste) or ADBKeyboard installed and selected as the current IME; ASCII can use input text');
          }
        }
      }
    }
    if (enter) await adbShell(this.bin, serial, 'input keyevent 66', { timeoutMs: 8000, signal });
    this.markStale(serial);
    return { typed: text.length, enter, replace };
  }

  async swipe(serial, p, signal, opts = {}) {
    let x1; let y1; let x2; let y2;
    if (Number.isFinite(p.x1) && Number.isFinite(p.y1) && Number.isFinite(p.x2) && Number.isFinite(p.y2)) {
      x1 = Math.round(p.x1); y1 = Math.round(p.y1); x2 = Math.round(p.x2); y2 = Math.round(p.y2);
    } else {
      const snap = await this.snapshot(serial, { force: true, signal });
      const w = snap.display.width || 1080;
      const h = snap.display.height || 1920;
      const dir = String(p.direction || 'down').toLowerCase();
      const amount = Math.min(0.9, Math.max(0.1, p.amount ?? 0.45));
      const dx = Math.round(w * amount); const dy = Math.round(h * amount);
      const cx = Math.round(w / 2); const cy = Math.round(h / 2);
      if (dir === 'down') { x1 = cx; y1 = cy + Math.round(dy / 2); x2 = cx; y2 = cy - Math.round(dy / 2); }
      else if (dir === 'up') { x1 = cx; y1 = cy - Math.round(dy / 2); x2 = cx; y2 = cy + Math.round(dy / 2); }
      else if (dir === 'right') { x1 = cx + Math.round(dx / 2); y1 = cy; x2 = cx - Math.round(dx / 2); y2 = cy; }
      else if (dir === 'left') { x1 = cx - Math.round(dx / 2); y1 = cy; x2 = cx + Math.round(dx / 2); y2 = cy; }
      else throw new Error('swipe direction must be up/down/left/right (named by the content that should come into view)');
    }
    const ms = Math.max(50, Math.min(5000, Math.round(p.durationMs ?? 260)));
    if (opts.motion) {
      const a = await this.motionCursor(serial, x1, y1, { token: opts.token, signal, baseMs: 170 });
      const b = await this.normalizePoint(serial, x2, y2);
      if (this.hasMotionViewer(serial)) {
        this.emit({ type: 'action', serial, action: { kind: opts.scroll ? 'scroll' : 'swipe', x1: a.x, y1: a.y, x2: b.x, y2: b.y, durationMs: ms, direction: String(p.direction || '') } });
        await this.waitGate(serial, opts.token, signal);
      }
      this.cursors.set(serial, b);
    }
    const r = await adbShell(this.bin, serial, 'input swipe ' + x1 + ' ' + y1 + ' ' + x2 + ' ' + y2 + ' ' + ms, { timeoutMs: 12000, signal });
    if (r.code !== 0) throw new Error('input swipe failed: ' + (r.stderr || r.stdout || '').trim().slice(0, 200));
    this.markStale(serial);
    return { x1, y1, x2, y2, durationMs: ms };
  }

  /** Two-finger pinch/zoom. `in` spreads the fingers (zoom in), `out` pinches them together. Uses the scrcpy control channel (starts a mirror session if needed). */
  async pinch(serial, p = {}, signal, opts = {}) {
    const direction = String(p.direction || p.zoom || 'in').toLowerCase() === 'out' ? 'out' : 'in';
    const facts = await this.deviceFacts(serial);
    const dw = facts.naturalWidth || 1080; const dh = facts.naturalHeight || 1920;
    let x = Number.isFinite(Number(p.x)) ? Number(p.x) : Math.round(dw / 2);
    let y = Number.isFinite(Number(p.y)) ? Number(p.y) : Math.round(dh / 2);
    x = Math.max(0, Math.min(dw - 1, x)); y = Math.max(0, Math.min(dh - 1, y));
    let session = this.sessions.get(serial);
    if (!session || !session.running) session = await this.mirror(serial, signal);
    const meta = session.meta || {};
    const sw = meta.streamWidth || this.sessions.get(serial)?.meta?.streamWidth || 488;
    const sh = meta.streamHeight || this.sessions.get(serial)?.meta?.streamHeight || 1080;
    let cx = x * sw / dw; let cy = y * sh / dh;
    const minR = Math.min(cx, sw - cx, cy, sh - cy);
    if (minR < sw * 0.09) { cx = sw / 2; cy = sh / 2; } // keep the gesture inside the screen
    const cap = Math.max(14, Math.min(cx - 4, sw - 4 - cx, cy - 4, sh - 4 - cy));
    const near = Math.max(10, Math.min(cap, Math.min(sw, sh) * 0.055));
    const far = Math.max(near + 6, Math.min(cap, Math.min(sw, sh) * 0.19));
    const startR = direction === 'in' ? near : far;
    const endR = direction === 'in' ? far : near;
    const durationMs = Math.max(120, Math.min(1500, Math.round(Number(p.durationMs) || 360)));
    const norm = await this.normalizePoint(serial, x, y);
    if (opts.motion) {
      await this.motionCursor(serial, x, y, { token: opts.token, signal, baseMs: 200, mode: 'zoom' });
      if (this.hasMotionViewer(serial)) {
        this.emit({ type: 'action', serial, action: { kind: 'pinch', x: norm.x, y: norm.y, direction: direction, durationMs: durationMs } });
        await this.motionDelay(serial, opts.token, 80, signal);
      }
    }
    await session.injectPinch(cx, cy, startR, endR, durationMs);
    session.touchViewer();
    await sleep(60);
    this.markStale(serial);
    return { x: Math.round(x), y: Math.round(y), direction: direction, durationMs: durationMs };
  }

  async open(serial, options, signal, opts = {}) {
    const before = await this.foreground(serial, signal);
    if (options.target) {
      const keyShortcut = KEY_SHORTCUTS.find((s) => s.id === String(options.target).toLowerCase());
      if (keyShortcut) {
        await this.key(serial, keyShortcut.keyevent, signal);
        await sleep(450);
        const fg = await this.foreground(serial, signal);
        return { ok: true, kind: 'keyevent', summary: 'pressed ' + keyShortcut.label, foreground: fg, before };
      }
    }
    let command;
    let expectedPackage;
    let summary;
    if (options.target && options.target !== '') {
      const shortcut = findShortcut(options.target);
      if (!shortcut) throw new Error('unknown target "' + options.target + '"; targets: ' + SHORTCUTS.map((s) => s.id).join(', ') + ', home, recents');
      if (shortcut.needsPackage && !options.package) throw new Error('target ' + shortcut.id + ' requires package (e.g. package="com.example.app")');
      command = buildIntentCommand(shortcut, options);
      if (shortcut.action === 'android.settings.APPLICATION_DETAILS_SETTINGS' && options.package) expectedPackage = options.package;
      summary = shortcut.label + (shortcut.needsPackage ? ' → ' + options.package : '');
    } else if (options.url) {
      if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(options.url)) throw new Error('url must be a URI such as https://... or app-scheme://...');
      command = 'am start -W -a android.intent.action.VIEW -d ' + shQuote(options.url);
      summary = 'deep link ' + options.url;
    } else if (options.activity) {
      let component = String(options.activity);
      if (!component.includes('/')) {
        if (!options.package) throw new Error('activity needs a full "pkg/.Activity" component or a package');
        component = options.package + '/' + component;
      }
      command = 'am start -W -n ' + shQuote(component);
      expectedPackage = component.split('/')[0];
      summary = 'activity ' + component;
    } else if (options.action) {
      command = buildIntentCommand(null, options);
      summary = 'action ' + options.action;
    } else if (options.package) {
      expectedPackage = options.package;
      command = 'monkey -p ' + shQuote(options.package) + ' -c android.intent.category.LAUNCHER 1';
      summary = 'launch ' + options.package;
    } else {
      throw new Error('android_open needs one of target, url, activity (+package), action, or package');
    }
    if (opts.motion) await this.motionCue(serial, 'open', { label: summary.slice(0, 48) }, Math.round(220 / this.motionSpeed()), { token: opts.token, signal });
    const r = await adbShell(this.bin, serial, command, { timeoutMs: 15000, signal });
    const out = (r.stdout || '') + '\n' + (r.stderr || '');
    if (r.code !== 0) throw new Error('open failed: ' + out.trim().slice(0, 300));
    if (command.startsWith('am start')) {
      const parsed = parseAmStart(r.stdout);
      if (parsed.error || parsed.status === 'Error' || /Exception|Error:/.test(r.stdout)) {
        throw new Error('open failed: ' + (parsed.error || r.stdout.trim()).slice(0, 300));
      }
    } else if (/No activities found|monkey aborted|Error/i.test(r.stdout + r.stderr)) {
      throw new Error('launch failed: ' + (r.stdout + r.stderr).trim().slice(0, 300));
    }
    this.markStale(serial);
    const waitMs = Math.min(8000, Math.max(0, options.waitMs ?? 2500));
    const deadline = Date.now() + waitMs;
    let fg = before;
    for (;;) {
      fg = await this.foreground(serial, signal);
      if (expectedPackage) { if (fg.package === expectedPackage) break; }
      else if (fg.package && (fg.package !== before.package || fg.activity !== before.activity)) break;
      if (Date.now() >= deadline) break;
      await sleep(200);
    }
    return { ok: true, summary, foreground: fg, before };
  }

  presentText(snapshot, options) {
    const presented = formatSnapshot(snapshot, options);
    return presented;
  }

  async observe(serial, options = {}, signal) {
    const snap = await this.snapshot(serial, { force: true, signal });
    const presented = formatSnapshot(snap, options);
    return { snapshot: snap, text: presented.text, shown: presented.shown, omitted: presented.omitted };
  }

  /** Loop reading fresh snapshots until the text/id condition holds or times out. */
  async waitFor(serial, condition, { timeoutMs = this.config.defaultTimeoutMs, signal, gate } = {}) {
    const deadline = Date.now() + Math.max(0, timeoutMs);
    const started = Date.now();
    const textNeedle = condition.text !== undefined ? String(condition.text).toLowerCase() : undefined;
    const idNeedle = condition.id !== undefined ? String(condition.id).toLowerCase().replace(/^.*:id\//, '') : undefined;
    let lastSnapshot;
    let firstSnapshotPoll = true;
    for (;;) {
      if (gate) await this.waitGate(serial, gate, signal);
      if (condition.app || condition.activity) {
        const fg = await this.foreground(serial, signal);
        const appOk = condition.app && fg.package === condition.app;
        const actOk = condition.activity && (fg.activity === condition.activity || fg.component === condition.activity || fg.activity.endsWith('.' + condition.activity));
        const present = Boolean(appOk || actOk);
        if (present !== Boolean(condition.gone)) return { matched: true, waitedMs: Date.now() - started, snapshot: lastSnapshot, foreground: fg };
        if (Date.now() >= deadline) return { matched: false, waitedMs: Date.now() - started, snapshot: lastSnapshot, foreground: fg };
        if (gate) await this.gateSleep(serial, gate, 200, signal); else await sleep(200);
        continue;
      }
      if (firstSnapshotPoll) { firstSnapshotPoll = false; await sleep(120); if (signal?.aborted) throw controlError('CTRL_ABORTED', 'aborted'); }
      const snap = await this.snapshot(serial, { force: true, signal });
      lastSnapshot = snap;
      let present;
      if (textNeedle !== undefined) present = snap.texts.some((t) => t.includes(textNeedle));
      else if (idNeedle !== undefined) present = snap.candidates.some((e) => e.tail.toLowerCase().includes(idNeedle));
      else throw new Error('waitFor needs text, id, app, or activity');
      if (Boolean(condition.gone) ? !present : present) return { matched: true, waitedMs: Date.now() - started, snapshot: snap };
      if (Date.now() >= deadline) return { matched: false, waitedMs: Date.now() - started, snapshot: snap };
      if (gate) await this.gateSleep(serial, gate, 120, signal); else await sleep(120);
    }
  }

  describeStep(raw, op) {
    const clip = (v, n) => { const s = String(v ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
    if (op === 'tap') return '点击 ' + clip(raw.text || raw.id || raw.ref || (raw.x !== undefined ? raw.x + ',' + raw.y : '目标'), 24);
    if (op === 'longpress') return '长按 ' + clip(raw.text || raw.id || raw.ref || (raw.x !== undefined ? raw.x + ',' + raw.y : '目标'), 22) + (raw.durationMs ? ' ' + raw.durationMs + 'ms' : '');
    if (op === 'doubletap') return '双击 ' + clip(raw.text || raw.id || raw.ref || (raw.x !== undefined ? raw.x + ',' + raw.y : '目标'), 22);
    if (op === 'drag') return '拖拽 ' + clip(raw.ref || raw.text || raw.id || (raw.x !== undefined ? raw.x + ',' + raw.y : '目标'), 18) + ' → ' + clip(raw.toRef || raw.toText || raw.toId || (raw.x2 !== undefined ? raw.x2 + ',' + raw.y2 : '终点'), 18);
    if (op === 'path') return '路径手势 ' + (Array.isArray(raw.points) ? raw.points.length : 0) + ' 点';
    if (op === 'gesture') return '多指手势 ' + (Array.isArray(raw.paths) ? raw.paths.length : 0) + ' 指';
    if (op === 'rotate') return '旋转 ' + (raw.angle ?? raw.degrees ?? 90) + '°';
    if (op === 'multitap') return (raw.fingers || 2) + ' 指点击';
    if (op === 'multiswipe') return (raw.fingers || 2) + ' 指滑动 ' + (raw.direction || '手势');
    if (op === 'fling') return '快滑 ' + (raw.direction || '手势');
    if (op === 'text' || op === 'type') return '输入 "' + clip(raw.text ?? raw.value ?? '', 18) + '"';
    if (op === 'key') return '按键 ' + clip(raw.key ?? raw.name ?? '', 18);
    if (op === 'swipe' || op === 'scroll') return '滑动 ' + (raw.direction || '手势');
    if (op === 'pinch' || op === 'zoom') return (String(raw.zoom || raw.direction || 'in').toLowerCase() === 'out' ? '缩小 ' : '放大 ') + '视图';
    if (op === 'wait' || op === 'waitfor') return '等待 ' + clip(raw.text ?? raw.id ?? raw.app ?? raw.activity ?? '', 22);
    if (op === 'assert') return '断言 ' + clip(raw.text ?? raw.id ?? raw.app ?? raw.activity ?? '', 22);
    if (op === 'open') return '打开 ' + clip(raw.target || raw.package || raw.activity || raw.url || raw.action || '', 24);
    if (op === 'sleep') return '等待 ' + (raw.ms ?? raw.timeoutMs ?? 500) + 'ms';
    return op;
  }

  async runSteps(serial, steps, options = {}) {
    const signal = options.signal;
    const started = Date.now();
    const total = steps.length;
    const token = this.beginOp(serial, '批量操作');
    const beforeHash = this.snaps.get(serial)?.hash;
    const reports = [];
    let failed = false;
    let lastSnapshot;
    let interrupted = null;
    const motion = { motion: true, token, signal };
    if (this.hasMotionViewer(serial)) this.emit({ type: 'action', serial, action: { kind: 'batch', phase: 'start', total } });
    try {
      for (let i = 0; i < total; i++) {
        const raw = steps[i] && typeof steps[i] === 'object' ? steps[i] : {};
        const rawOp = String(raw.op || raw.type || '').toLowerCase();
        const op = ({
          long_press: 'longpress', longclick: 'longpress', long_click: 'longpress',
          double_tap: 'doubletap', doubleclick: 'doubletap',
          multi_swipe: 'multiswipe', multiswipe: 'multiswipe', multi_tap: 'multitap', multitap: 'multitap',
          type: 'text', zoom: 'pinch', waitfor: 'wait',
        })[rawOp] || rawOp;
        const t0 = Date.now();
        let note = '';
        const label = this.describeStep(raw, op);
        try {
          await this.waitGate(serial, token, signal);
          this.controlFor(serial).currentStep = (i + 1) + '/' + total + ' ' + label;
          this.emitControl(serial);
          if (this.hasMotionViewer(serial)) this.emit({ type: 'action', serial, action: { kind: 'step', phase: 'start', n: i + 1, total, op, label } });
          if (signal?.aborted) throw controlError('CTRL_ABORTED', 'aborted');
          if (op === 'tap') {
            const r = await this.tap(serial, { ref: raw.ref, text: raw.text, id: raw.id, x: raw.x, y: raw.y }, signal, motion);
            note = r.element ? 'ref ' + r.ref + ' "' + (r.element.label || '').slice(0, 40) + '" @' + r.x + ',' + r.y : '@' + r.x + ',' + r.y;
          } else if (op === 'longpress') {
            const r = await this.longPress(serial, { ref: raw.ref, text: raw.text, id: raw.id, x: raw.x, y: raw.y }, { durationMs: raw.durationMs ?? raw.holdMs }, signal, motion);
            note = '@' + r.x + ',' + r.y + ' ' + r.durationMs + 'ms' + (r.ref ? ' ref ' + r.ref : '');
          } else if (op === 'doubletap') {
            const r = await this.doubleTap(serial, { ref: raw.ref, text: raw.text, id: raw.id, x: raw.x, y: raw.y }, { intervalMs: raw.intervalMs }, signal, motion);
            note = '@' + r.x + ',' + r.y + ' gap ' + r.intervalMs + 'ms' + (r.ref ? ' ref ' + r.ref : '');
          } else if (op === 'text' || op === 'type') {
            const r = await this.typeText(serial, { ref: raw.ref, text: raw.text ?? raw.value ?? '', enter: raw.enter === true, replace: raw.replace === true }, signal, motion);
            note = (raw.ref ? 'ref ' + raw.ref + ' ' : '') + r.typed + ' chars' + (raw.enter ? ' +Enter' : '');
          } else if (op === 'key') {
            const r = await this.key(serial, raw.key ?? raw.name, signal, motion);
            note = String(r.key);
          } else if (op === 'swipe' || op === 'scroll') {
            if (Number(raw.fingers) >= 2) {
              const r = await this.multiSwipe(serial, raw, signal, motion);
              note = r.fingers + ' fingers ' + r.x1 + ',' + r.y1 + ' → ' + r.x2 + ',' + r.y2;
            } else {
              const r = await this.swipe(serial, raw, signal, Object.assign({}, motion, { scroll: op === 'scroll' }));
              note = r.x1 + ',' + r.y1 + ' → ' + r.x2 + ',' + r.y2;
            }
          } else if (op === 'fling') {
            const r = await this.swipe(serial, Object.assign({}, raw, { durationMs: raw.durationMs ?? 90 }), signal, motion);
            note = 'fling ' + r.x1 + ',' + r.y1 + ' → ' + r.x2 + ',' + r.y2 + ' ' + r.durationMs + 'ms';
          } else if (op === 'pinch' || op === 'zoom') {
            const dirRaw = String(raw.zoom || raw.direction || 'in').toLowerCase();
            const direction = /out|close|缩小|捏合/.test(dirRaw) ? 'out' : 'in';
            const r = await this.pinch(serial, { direction: direction, x: raw.x, y: raw.y, durationMs: raw.durationMs }, signal, motion);
            note = (direction === 'in' ? 'zoom in' : 'zoom out') + ' @' + r.x + ',' + r.y + ' ' + r.durationMs + 'ms';
          } else if (op === 'drag') {
            const r = await this.drag(serial, raw, signal, motion);
            note = r.x1 + ',' + r.y1 + ' → ' + r.x2 + ',' + r.y2 + ' hold ' + r.holdMs + 'ms move ' + r.durationMs + 'ms';
          } else if (op === 'path') {
            const r = await this.pathGesture(serial, raw, signal, motion);
            note = r.points + ' points ' + r.durationMs + 'ms';
          } else if (op === 'gesture') {
            const r = await this.multiGesture(serial, raw, signal, motion);
            note = r.fingers + ' fingers · ' + r.points + ' points ' + r.durationMs + 'ms';
          } else if (op === 'rotate') {
            const r = await this.rotate(serial, raw, signal, motion);
            note = r.angle + '° @' + r.x + ',' + r.y + ' r=' + r.radius + ' ' + r.durationMs + 'ms';
          } else if (op === 'multitap') {
            const r = await this.multiTap(serial, raw, signal, motion);
            note = r.fingers + ' fingers @' + r.x + ',' + r.y + ' ' + r.holdMs + 'ms';
          } else if (op === 'multiswipe') {
            const r = await this.multiSwipe(serial, raw, signal, motion);
            note = r.fingers + ' fingers ' + r.x1 + ',' + r.y1 + ' → ' + r.x2 + ',' + r.y2 + ' ' + r.durationMs + 'ms';
          } else if (op === 'open') {
            const r = await this.open(serial, { target: raw.target, package: raw.package, activity: raw.activity, url: raw.url, action: raw.action, data: raw.data, waitMs: raw.waitMs }, signal, motion);
            note = r.summary + ' → ' + (r.foreground.component || '?');
          } else if (op === 'sleep') {
            const ms = Math.max(0, Math.min(10000, Math.round(raw.ms ?? raw.timeoutMs ?? 500)));
            await this.gateSleep(serial, token, ms, signal);
            note = ms + 'ms';
          } else if (op === 'wait' || op === 'waitfor' || op === 'assert') {
            const timeoutMs = raw.timeoutMs ?? (op === 'assert' ? 2500 : this.config.defaultTimeoutMs);
            const r = await this.waitFor(serial, { text: raw.text, id: raw.id, app: raw.app, activity: raw.activity, gone: raw.gone === true }, { timeoutMs, signal, gate: token });
            if (r.snapshot) lastSnapshot = r.snapshot;
            const what = raw.text !== undefined ? 'text "' + raw.text + '"' : raw.id !== undefined ? 'id ' + raw.id : raw.app !== undefined ? 'app ' + raw.app : 'activity ' + raw.activity;
            if (!r.matched) throw new Error((op === 'assert' ? 'assertion failed: ' : 'wait timed out: ') + (raw.gone ? 'still present: ' : 'not found: ') + what + ' after ' + Math.round(r.waitedMs) + 'ms');
            note = (raw.gone ? 'gone ' : '') + what;
          } else {
            throw new Error('unknown op "' + op + '" (use tap, longpress, doubletap, text, key, swipe, scroll, fling, drag, path, pinch, rotate, multitap, multiswipe, gesture, wait, assert, open, sleep)');
          }
          reports.push({ n: i + 1, op, ok: true, ms: Date.now() - t0, note });
          if (this.hasMotionViewer(serial)) this.emit({ type: 'action', serial, action: { kind: 'step', phase: 'end', n: i + 1, total, op, ok: true, ms: Date.now() - t0 } });
        } catch (e) {
          const ctrl = e && e.control === true;
          const message = String(e && e.message || e).slice(0, 900);
          reports.push({ n: i + 1, op, ok: false, ms: Date.now() - t0, note: message });
          if (this.hasMotionViewer(serial)) this.emit({ type: 'action', serial, action: { kind: 'step', phase: 'end', n: i + 1, total, op, ok: false, error: message.slice(0, 140) } });
          const cur = this.snaps.get(serial);
          if (cur && !cur.stale) lastSnapshot = cur;
          failed = true;
          if (ctrl) { interrupted = { code: e.code, message }; break; }
          if (options.stopOnError !== false) break;
        }
      }
      const elapsedMs = Date.now() - started;
      let snapshot = lastSnapshot;
      if (options.observe !== false) {
        if (lastSnapshot && !lastSnapshot.stale) snapshot = lastSnapshot;
        else {
          try { snapshot = await this.snapshot(serial, { force: true, signal }); }
          catch (e) { if (interrupted) snapshot = lastSnapshot; else throw e; }
        }
      } else if (snapshot && Date.now() - snapshot.at > 1500) snapshot = undefined;
      const screenChanged = snapshot === undefined ? false : (beforeHash === undefined ? true : snapshot.hash !== beforeHash);
      const c = this.controlFor(serial);
      return { ok: !failed, completed: reports.filter((r) => r.ok).length, total, elapsedMs, steps: reports, snapshot, screenChanged, interrupted, paused: c.paused, pausedReason: c.paused ? c.reason : '' };
    } finally {
      if (this.hasMotionViewer(serial)) this.emit({ type: 'action', serial, action: { kind: 'batch', phase: 'end', completed: reports.filter((r) => r.ok).length, total } });
      this.endOp(token);
    }
  }

  async inspectAt(serial, { x, y, streamWidth, streamHeight, refresh = false }, signal) {
    let snap = this.snaps.get(serial);
    let fast = false;
    // Only a fresh snapshot may answer a pick: a stale or old snapshot could hit a control that is no
    // longer on screen. A recent fresh snapshot makes picks instant; otherwise wait for one dump
    // (concurrent dumps share one uiautomator run, so a prefetch in flight is joined, not repeated).
    if (!snap || refresh) snap = await this.snapshot(serial, { force: true, signal });
    else if (snap.stale || Date.now() - snap.at > 9000) snap = await this.snapshot(serial, { force: true, signal });
    else fast = true;
    const sw = Number(streamWidth) || (this.sessions.get(serial)?.meta?.streamWidth) || snap.display.width;
    const sh = Number(streamHeight) || (this.sessions.get(serial)?.meta?.streamHeight) || snap.display.height;
    const hit = (s) => {
      const px = Math.max(0, Math.min(s.display.width - 1, x * s.display.width / sw));
      const py = Math.max(0, Math.min(s.display.height - 1, y * s.display.height / sh));
      return { px, py, el: elementAtPoint(s, px, py) };
    };
    const { px, py, el } = hit(snap);
    if (!el) return { ok: false, error: '该位置没有识别到控件，请点画面里有文字/图标/可点击的区域', px: Math.round(px), py: Math.round(py), fast };
    const facts = await this.deviceFacts(serial);
    const rec = this.registerPick(serial, el, snap);
    return { ok: true, element: el, pick: this.pickSummary(rec), px: Math.round(px), py: Math.round(py), snapshot: snap, fast, reference: formatReference(el, { serial, app: snap.app, device: facts }) };
  }

  async elements(serial, options = {}, signal) {
    const force = options.refresh === true;
    let snap = this.snaps.get(serial);
    let cached = false;
    if (!force && snap) {
      cached = true;
      if (snap.stale || Date.now() - snap.at > 2500) this.backgroundRefresh(serial);
    } else {
      snap = await this.snapshot(serial, { force: true, signal });
    }
    const presented = formatSnapshot(snap, { full: options.full === true, filter: options.filter || '', limit: options.limit ?? 60 });
    return { snapshot: snap, presented, lines: presented.lines, shown: presented.shown, cached };
  }

  /** Ensure one scrcpy session per device; concurrent callers share the start promise. */
  async mirror(serial, signal) {
    const existing = this.sessions.get(serial);
    if (existing && existing.running) { existing.touchViewer(); return existing; }
    const pending = this.starting.get(serial);
    if (pending) return pending;
    const work = (async () => {
      const session = new ScrcpySession(this.bin, serial, { maxSize: this.config.mirror.maxSize, maxFps: this.config.mirror.maxFps, bitRate: this.config.mirror.bitRate }, this.log);
      session.onDead((reason) => {
        if (this.sessions.get(serial) === session) this.sessions.delete(serial);
        this.log('mirror ' + serial + ' died: ' + reason);
      });
      try {
        await session.start(signal);
        this.sessions.set(serial, session);
        return session;
      } catch (e) {
        session.stop();
        throw e;
      } finally {
        this.starting.delete(serial);
      }
    })();
    this.starting.set(serial, work);
    return work;
  }

  stopMirror(serial) {
    const session = this.sessions.get(serial);
    if (session) { session.stop(); this.sessions.delete(serial); this.emit({ type: 'mirror', serial, running: false }); }
  }

  logs(serial, args, signal) { return collectLogs(this, serial, args, signal); }
  dev(serial, args, signal) { return runDevAction(this, serial, args, signal); }
  wireless(args, signal) { return runWirelessAction(this, args, signal); }

  dispose() {
    try { this.offConfig && this.offConfig(); } catch {}
    for (const t of this.keepers.values()) { try { clearInterval(t); } catch {} }
    this.keepers.clear();
    for (const t of this.warmTimers.values()) { try { clearTimeout(t); } catch {} }
    this.warmTimers.clear();
    for (const w of this.touchWatchers.values()) { try { w.stop(); } catch {} }
    this.touchWatchers.clear();
    try { this.perf.dispose(); } catch {}
    for (const session of this.sessions.values()) { try { session.stop(); } catch {} }
    this.sessions.clear();
    this.starting.clear();
    this.snaps.clear();
    this.dumping.clear();
    this.listeners.clear();
  }
}

/** Persistent user settings for the Android assistant (config.json under ~/.dsh/dsh-super-android). */
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const DATA_DIR = join(homedir(), '.dsh', 'dsh-super-android');
export const CONFIG_FILE = join(DATA_DIR, 'config.json');
export const RECORDS_DIR = join(DATA_DIR, 'records');

export const DEFAULT_CONFIG = {
  adbPath: '',
  defaultTimeoutMs: 6000,
  mirror: { maxSize: 1080, maxFps: 30, bitRate: 6_000_000 },
  motion: { enabled: true, speed: 1, cursor: true, ripples: true },
  control: { autoPauseOnTouch: true, pauseTimeoutMs: 180_000 },
  reference: { mode: 'chip', labelMax: 18 },
  perf: { intervalMs: 1000, maxSamples: 3600, memEvery: 2 },
  logs: { lines: 120, autoRefreshMs: 2500 },
};

const clone = (v) => JSON.parse(JSON.stringify(v));
const num = (v, fallback, min, max) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const int = (v, fallback, min, max) => Math.round(num(v, fallback, min, max));
const bool = (v, fallback) => (typeof v === 'boolean' ? v : fallback);

/** Normalize arbitrary settings input onto defaults (or an existing base) with clamped ranges. */
export function normalizeConfig(input, base = DEFAULT_CONFIG) {
  const raw = input && typeof input === 'object' ? input : {};
  const b = base && typeof base === 'object' ? base : DEFAULT_CONFIG;
  const sec = (name) => (raw[name] && typeof raw[name] === 'object' ? raw[name] : {});
  const bs = (name) => (b[name] && typeof b[name] === 'object' ? b[name] : DEFAULT_CONFIG[name]);
  const m = sec('mirror'); const bm = bs('mirror');
  const mo = sec('motion'); const bmo = bs('motion');
  const c = sec('control'); const bc = bs('control');
  const rf = sec('reference'); const brf = bs('reference');
  const pf = sec('perf'); const bpf = bs('perf');
  const lg = sec('logs'); const blg = bs('logs');
  const maxSizeAllowed = [0, 480, 720, 1080, 1440, 2160];
  const rawMax = num(m.maxSize, bm.maxSize, 0, 2160);
  return {
    adbPath: typeof raw.adbPath === 'string' ? raw.adbPath.trim().slice(0, 400) : (typeof b.adbPath === 'string' ? b.adbPath : ''),
    defaultTimeoutMs: int(raw.defaultTimeoutMs, b.defaultTimeoutMs, 1000, 60000),
    mirror: {
      maxSize: maxSizeAllowed.includes(Math.round(rawMax)) ? Math.round(rawMax) : bm.maxSize,
      maxFps: int(m.maxFps, bm.maxFps, 15, 120),
      bitRate: int(m.bitRate, bm.bitRate, 1_000_000, 24_000_000),
    },
    motion: {
      enabled: bool(mo.enabled, bmo.enabled),
      speed: num(mo.speed, bmo.speed, 0.25, 3),
      cursor: bool(mo.cursor, bmo.cursor),
      ripples: bool(mo.ripples, bmo.ripples),
    },
    control: {
      autoPauseOnTouch: bool(c.autoPauseOnTouch, bc.autoPauseOnTouch),
      pauseTimeoutMs: int(c.pauseTimeoutMs, bc.pauseTimeoutMs, 15_000, 600_000),
    },
    reference: {
      mode: rf.mode === 'text' ? 'text' : (rf.mode === 'chip' ? 'chip' : brf.mode),
      labelMax: int(rf.labelMax, brf.labelMax, 6, 40),
    },
    perf: {
      intervalMs: int(pf.intervalMs, bpf.intervalMs, 500, 10_000),
      maxSamples: int(pf.maxSamples, bpf.maxSamples, 60, 7200),
      memEvery: int(pf.memEvery, bpf.memEvery, 1, 10),
    },
    logs: {
      lines: int(lg.lines, blg.lines, 20, 200),
      autoRefreshMs: int(lg.autoRefreshMs, blg.autoRefreshMs, 1000, 10_000),
    },
  };
}

/** Deep-merge a partial patch into a full config, then normalize. */
export function mergeConfig(base, patch) {
  const merged = clone(base);
  const p = patch && typeof patch === 'object' ? patch : {};
  for (const key of Object.keys(p)) {
    const val = p[key];
    if (val && typeof val === 'object' && !Array.isArray(val) && merged[key] && typeof merged[key] === 'object') {
      merged[key] = { ...merged[key], ...val };
    } else {
      merged[key] = val;
    }
  }
  return normalizeConfig(merged, base);
}

export class ConfigStore {
  constructor(options = {}) {
    this.log = options.log || (() => {});
    this.file = options.file || CONFIG_FILE;
    this.value = normalizeConfig({});
    this.listeners = new Set();
    this.load();
  }

  load() {
    try {
      if (!existsSync(this.file)) return;
      const parsed = JSON.parse(readFileSync(this.file, 'utf8'));
      this.value = normalizeConfig(parsed, DEFAULT_CONFIG);
    } catch (e) {
      this.log('config load failed, using defaults: ' + String(e && e.message || e));
    }
  }

  get() { return this.value; }

  /** Merge a partial patch, persist, and notify subscribers. Returns the normalized full config. */
  update(patch) {
    const next = mergeConfig(this.value, patch);
    this.value = next;
    try {
      mkdirSync(join(this.file, '..'), { recursive: true });
      const tmp = this.file + '.tmp-' + process.pid;
      writeFileSync(tmp, JSON.stringify(next, null, 2) + '\n', 'utf8');
      renameSync(tmp, this.file);
    } catch (e) {
      this.log('config save failed: ' + String(e && e.message || e));
    }
    for (const fn of this.listeners) { try { fn(next); } catch {} }
    return next;
  }

  reset() {
    const next = normalizeConfig({});
    return this.update(next);
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}

export function ensureDataDir() {
  mkdirSync(DATA_DIR, { recursive: true });
  mkdirSync(RECORDS_DIR, { recursive: true });
}
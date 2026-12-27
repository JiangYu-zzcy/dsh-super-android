/**
 * Per-app performance recorder: samples CPU (process + busiest threads), GPU busy
 * ratio, frame stats from gfxinfo (FPS, jank, percentiles, GPU percentiles),
 * memory (PSS breakdown, RSS), thermals and battery. Records are stored as
 * meta.json + samples.jsonl under ~/.dsh/dsh-super-android/records/<id>.
 */
import { mkdirSync, writeFileSync, readFileSync, appendFileSync, existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { adbShell, shQuote } from './adb.js';
import { RECORDS_DIR } from './config.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const HZ = 100; // Linux USER_HZ on Android
const APP_RE = /^[A-Za-z0-9_.]+$/;

// ---------- pure parsers (unit-tested) ----------

export function parseProcStat(text) {
  const line = String(text || '').split(/\r?\n/).find((l) => l.trim() !== '');
  if (!line) return null;
  const lp = line.indexOf('(');
  const rp = line.lastIndexOf(')');
  if (lp < 0 || rp < lp) return null;
  const name = line.slice(lp + 1, rp);
  const rest = line.slice(rp + 1).trim().split(/\s+/);
  const utime = Number(rest[11]);
  const stime = Number(rest[12]);
  if (!Number.isFinite(utime) || !Number.isFinite(stime)) return null;
  return { name, utime, stime };
}

export function parseThreadStats(text) {
  const map = new Map();
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = /^(\d+)\s+\(/.exec(line);
    if (!m) continue;
    const stat = parseProcStat(line);
    if (!stat) continue;
    map.set(Number(m[1]), { name: stat.name, ticks: stat.utime + stat.stime });
  }
  return map;
}

export function parseProcStatus(text) {
  const out = { rssKB: null, vmSizeKB: null, threads: null };
  const rss = /VmRSS:\s*(\d+)\s*kB/.exec(String(text || ''));
  const size = /VmSize:\s*(\d+)\s*kB/.exec(String(text || ''));
  const threads = /Threads:\s*(\d+)/.exec(String(text || ''));
  if (rss) out.rssKB = Number(rss[1]);
  if (size) out.vmSizeKB = Number(size[1]);
  if (threads) out.threads = Number(threads[1]);
  return out;
}

export function parseThreadCount(text) {
  const m = /Threads:\s*(\d+)/.exec(String(text || ''));
  return m ? Number(m[1]) : null;
}

export function parseGfxInfo(text) {
  const out = {
    totalFrames: null, jankyFrames: null, jankCumPct: null,
    frameP50: null, frameP90: null, frameP95: null, frameP99: null,
    gpuP50: null, gpuP90: null, gpuP95: null, gpuP99: null,
  };
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    let m = /^Total frames rendered:\s*(\d+)/.exec(line);
    if (m) { out.totalFrames = Number(m[1]); continue; }
    m = /^Janky frames:\s*(\d+)\s*\(([\d.]+)%\)/.exec(line);
    if (m) { out.jankyFrames = Number(m[1]); out.jankCumPct = Number(m[2]); continue; }
    m = /^(\d+)(?:st|nd|rd|th) percentile:\s*(\d+)ms/.exec(line);
    if (m) { if (m[1] === '50') out.frameP50 = Number(m[2]); else if (m[1] === '90') out.frameP90 = Number(m[2]); else if (m[1] === '95') out.frameP95 = Number(m[2]); else if (m[1] === '99') out.frameP99 = Number(m[2]); continue; }
    m = /^(\d+)(?:st|nd|rd|th) gpu percentile:\s*(\d+)ms/.exec(line);
    if (m) { if (m[1] === '50') out.gpuP50 = Number(m[2]); else if (m[1] === '90') out.gpuP90 = Number(m[2]); else if (m[1] === '95') out.gpuP95 = Number(m[2]); else if (m[1] === '99') out.gpuP99 = Number(m[2]); continue; }
  }
  return out;
}

export function parseMemInfo(text) {
  const s = String(text || '');
  const grab = (re) => { const m = re.exec(s); return m ? Number(m[1]) : null; };
  let totalPssKB = grab(/TOTAL PSS:\s*(\d+)/);
  let totalRssKB = grab(/TOTAL RSS:\s*(\d+)/);
  // MIUI / some OEM layouts: the PSS/RSS totals only appear in the table row.
  const table = /^\s*TOTAL\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)/m.exec(s);
  if (totalPssKB === null && table) totalPssKB = Number(table[1]);
  if (totalRssKB === null && table) totalRssKB = Number(table[5]);
  return {
    totalPssKB,
    totalRssKB,
    javaHeapKB: grab(/^\s*Java Heap:\s*(\d+)/m),
    nativeHeapKB: grab(/^\s*Native Heap:\s*(\d+)/m),
    graphicsKB: grab(/^\s*Graphics:\s*(\d+)/m),
    codeKB: grab(/^\s*Code:\s*(\d+)/m),
    stackKB: grab(/^\s*Stack:\s*(\d+)/m),
    unknownKB: grab(/^\s*Unknown:\s*(\d+)/m),
  };
}

export function parseGpuBusy(text) {
  const m = /(\d+)\s+(\d+)/.exec(String(text || ''));
  if (!m) return null;
  return { busy: Number(m[1]), idle: Number(m[2]) };
}

export function parseThermal(thermText, batteryText) {
  const out = { cpuTemp: null, batteryTemp: null, battery: null, thermalStatus: null };
  for (const raw of String(thermText || '').split(/\r?\n/)) {
    const m = /Temperature\{mValue=([\d.]+),\s*mType=(-?\d+),\s*mName=([^,]+),\s*mStatus=(\d+)\}/.exec(raw);
    if (m) {
      const name = m[3];
      const value = Number(m[1]);
      if (/^cpu/i.test(name)) out.cpuTemp = out.cpuTemp === null ? value : Math.max(out.cpuTemp, value);
      else if (/battery/i.test(name) && out.batteryTemp === null) out.batteryTemp = value;
    }
    const ts = /Thermal Status:\s*(-?\d+)/.exec(raw);
    if (ts) out.thermalStatus = Number(ts[1]);
  }
  const bt = /temperature:\s*(-?[\d.]+)/.exec(String(batteryText || ''));
  if (bt) out.batteryTemp = Number(bt[1]) / 10;
  const lv = /level:\s*(\d+)/.exec(String(batteryText || ''));
  if (lv) out.battery = Number(lv[1]);
  return out;
}

export function parseForegroundLine(text) {
  const s = String(text || '');
  const m = /(?:topResumedActivity|mResumedActivity)[^\n]*?\s([A-Za-z][A-Za-z0-9_.]*)\/([A-Za-z0-9_.$]+)/.exec(s);
  if (!m) return null;
  return { package: m[1], activity: m[2] };
}

export function splitSections(text) {
  const out = {};
  let current = null;
  const buf = [];
  const flush = () => { if (current !== null) out[current] = buf.join('\n'); buf.length = 0; };
  for (const line of String(text || '').replace(/\r/g, '').split('\n')) {
    const m = /^__(P|STAT|STATUS|GPU|BATT|FG|END)__(.*)$/.exec(line);
    if (m) { flush(); current = m[1]; if (m[2]) buf.push(m[2]); continue; }
    if (current !== null) buf.push(line);
  }
  flush();
  return out;
}

export function summarizeSamples(samples) {
  const nums = (key) => samples.map((s) => s[key]).filter((v) => typeof v === 'number' && Number.isFinite(v));
  const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);
  const max = (arr) => (arr.length ? Math.max(...arr) : null);
  const min = (arr) => (arr.length ? Math.min(...arr) : null);
  const r1 = (v) => (v === null || v === undefined ? null : Math.round(v * 10) / 10);
  const fps = nums('fps');
  const jank = nums('jankPct');
  const cpu = nums('cpuPct');
  const gpu = nums('gpuPct');
  const pss = nums('pssKB');
  const rss = nums('rssKB');
  const cpuTemp = nums('cpuTemp');
  const frameP90 = nums('frameP90');
  const frameP99 = nums('frameP99');
  return {
    sampleCount: samples.length,
    avgFps: r1(avg(fps)), minFps: r1(min(fps)),
    avgJankPct: r1(avg(jank)),
    avgFrameP90: r1(avg(frameP90)), avgFrameP99: r1(avg(frameP99)),
    avgCpuPct: r1(avg(cpu)), peakCpuPct: r1(max(cpu)),
    avgGpuPct: r1(avg(gpu)), peakGpuPct: r1(max(gpu)),
    avgPssKB: avg(pss) === null ? null : Math.round(avg(pss)),
    peakPssKB: max(pss), peakRssKB: max(rss),
    peakCpuTemp: r1(max(cpuTemp)),
    lastBattery: samples.length ? samples[samples.length - 1].battery : null,
  };
}

export function formatPerfReport(meta, samples) {
  const sum = meta.summary || summarizeSamples(samples);
  const lines = [];
  lines.push('性能记录 ' + meta.id + ' · ' + meta.app + ' · ' + (sum.sampleCount || samples.length) + ' 样本 · ' + Math.round((meta.durationMs || 0) / 1000) + 's');
  const f = (v, unit = '') => (v === null || v === undefined ? '—' : String(v) + unit);
  lines.push('FPS: 平均 ' + f(sum.avgFps) + ' / 最低 ' + f(sum.minFps) + ' | 帧耗时 p90 ' + f(sum.avgFrameP90, 'ms') + ' p99 ' + f(sum.avgFrameP99, 'ms') + ' | Jank ' + f(sum.avgJankPct, '%'));
  lines.push('CPU: 平均 ' + f(sum.avgCpuPct, '%') + ' / 峰值 ' + f(sum.peakCpuPct, '%') + '（单核百分比）| GPU: 平均 ' + f(sum.avgGpuPct, '%') + ' / 峰值 ' + f(sum.peakGpuPct, '%'));
  lines.push('内存: PSS 峰值 ' + (sum.peakPssKB ? Math.round(sum.peakPssKB / 1024) + ' MB' : '—') + ' / 平均 ' + (sum.avgPssKB ? Math.round(sum.avgPssKB / 1024) + ' MB' : '—') + ' · RSS 峰值 ' + (sum.peakRssKB ? Math.round(sum.peakRssKB / 1024) + ' MB' : '—'));
  lines.push('温度: CPU 峰值 ' + f(sum.peakCpuTemp, '°C') + ' · 电量 ' + f(sum.lastBattery, '%'));
  const last = [...samples].reverse().find((s) => Array.isArray(s.threadsTop) && s.threadsTop.length > 0);
  if (last) lines.push('最忙线程: ' + last.threadsTop.map((t) => t.name + ' ' + t.pct + '%').join(' · '));
  lines.push('完整时间线: ' + (meta.file || join(RECORDS_DIR, meta.id, 'meta.json')));
  return lines.join('\n');
}

function sanitizeId(id) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9_.-]+$/.test(id)) throw new Error('invalid record id');
  return id;
}

function stamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return '' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
}

const baseCmd = (app) => {
  const q = shQuote(app);
  return 'P=$(pidof ' + q + ' | cut -d\' \' -f1); echo "__P__$P"; echo __STAT__; cat /proc/$P/stat 2>/dev/null; echo __STATUS__; grep -E \'VmRSS|VmSize|Threads\' /proc/$P/status 2>/dev/null; echo __GPU__; cat /sys/class/kgsl/kgsl-3d0/gpubusy 2>/dev/null; echo __BATT__; dumpsys battery | grep -E \'level|temperature\'; echo __FG__; dumpsys activity activities 2>/dev/null | grep -E \'topResumedActivity|mResumedActivity\' | tail -1; echo __END__';
};
const gfxCmd = (app) => 'dumpsys gfxinfo ' + shQuote(app) + ' | grep -E \'Total frames rendered|Janky frames:|percentile\'';
const thermCmd = () => 'dumpsys thermalservice | grep -E \'Temperature\\{|Thermal Status\' | head -20';
const memCmd = (app) => 'dumpsys meminfo ' + shQuote(app) + ' | grep -E \'TOTAL PSS|TOTAL RSS|Java Heap|Native Heap|Graphics:|Unknown:|Code:|Stack:\'';
const threadsCmd = (app) => 'P=$(pidof ' + shQuote(app) + ' | cut -d\' \' -f1); for t in /proc/$P/task/*; do cat $t/stat 2>/dev/null; done';

export class PerfMonitor {
  constructor(hub) {
    this.hub = hub;
    this.active = new Map(); // serial -> session
    this.appsCache = new Map();
    this.lastRecordBySerial = new Map();
  }

  async shell(serial, cmd, ms = 13000) {
    const r = await adbShell(this.hub.bin, serial, cmd, { timeoutMs: ms });
    return r.stdout || '';
  }

  async pidOf(serial, app) {
    const out = await this.shell(serial, 'pidof ' + shQuote(app), 5000);
    const pid = out.trim().split(/\s+/)[0];
    return /^\d+$/.test(pid || '') ? pid : null;
  }

  async listApps(serial, signal) {
    const cached = this.appsCache.get(serial);
    let apps;
    if (cached && Date.now() - cached.at < 60_000) apps = cached.apps;
    else {
      const pm = await this.shell(serial, 'pm list packages -3', 9000);
      apps = pm.split(/\r?\n/).map((l) => l.trim().replace(/^package:/, '')).filter((p) => APP_RE.test(p)).sort();
      this.appsCache.set(serial, { at: Date.now(), apps });
    }
    const fg = await this.hub.foreground(serial, signal).catch(() => null);
    return { apps, foreground: fg };
  }

  state(serial) {
    const s = this.active.get(serial);
    if (!s) return { recording: false };
    return {
      recording: true, id: s.id, serial, app: s.app, startedAt: s.startedAt, intervalMs: s.intervalMs,
      elapsedMs: Date.now() - s.startedAt, sampleCount: s.sampleCount, lastSample: s.lastSample || null,
      errors: s.errors.slice(-2), dir: s.dir,
    };
  }

  /** Live state plus recent samples of the active recording (chart continuity across tab switches). */
  live(serial, limit = 180) {
    const s = this.active.get(serial);
    const n = Math.max(1, Math.min(720, Math.round(Number(limit) || 180)));
    return { state: this.state(serial), samples: s ? s.samples.slice(-n) : [] };
  }

  async start(serial, { app, intervalMs, launch = true, label } = {}) {
    if (typeof app !== 'string' || !APP_RE.test(app.trim())) throw new Error('app must be a package name like com.example.app');
    app = app.trim();
    if (this.active.has(serial)) throw new Error('该设备已有进行中的性能记录（' + this.active.get(serial).id + '），请先停止');
    const cfg = this.hub.config.perf;
    const interval = Math.max(500, Math.min(10000, Math.round(Number(intervalMs) || cfg.intervalMs)));
    let pid = await this.pidOf(serial, app);
    if (!pid) {
      if (launch === false) throw new Error('应用 ' + app + ' 当前未运行，请先打开它或允许自动启动');
      await this.shell(serial, 'monkey -p ' + shQuote(app) + ' -c android.intent.category.LAUNCHER 1', 8000);
      const deadline = Date.now() + 5000;
      while (!pid && Date.now() < deadline) { await sleep(280); pid = await this.pidOf(serial, app); }
      if (!pid) throw new Error('已尝试启动 ' + app + '，但仍未获取到进程（是否已安装？）');
    }
    mkdirSync(RECORDS_DIR, { recursive: true });
    let id = stamp() + '-' + (app.split('.').pop() || 'app').replace(/[^A-Za-z0-9]/g, '').slice(0, 16);
    for (let n = 2; existsSync(join(RECORDS_DIR, id)); n++) id = stamp() + '-' + (app.split('.').pop() || 'app') + '-' + n;
    const dir = join(RECORDS_DIR, id);
    mkdirSync(dir, { recursive: true });
    const facts = await this.hub.deviceFacts(serial).catch(() => ({}));
    let refreshCap = 120;
    try {
      const disp = await this.shell(serial, "dumpsys display | grep -o 'renderFrameRate [0-9.]*' | head -1", 5000);
      const mm = /renderFrameRate ([0-9.]+)/.exec(disp);
      if (mm) refreshCap = Math.max(30, Math.min(240, Math.round(Number(mm[1]))));
    } catch {}
    const meta = {
      id, app, label: typeof label === 'string' && label.trim() ? label.trim().slice(0, 40) : app,
      serial, model: facts.model || '', startedAt: Date.now(), endedAt: null, durationMs: 0,
      intervalMs: interval, sampleCount: 0, summary: null, dir, refreshCap,
      file: join(dir, 'meta.json'), host: process.platform,
    };
    writeFileSync(join(dir, 'meta.json'), JSON.stringify(meta, null, 2), 'utf8');
    writeFileSync(join(dir, 'samples.jsonl'), '', 'utf8');
    const s = {
      id, serial, app, startedAt: Date.now(), intervalMs: interval, memEvery: cfg.memEvery, maxSamples: cfg.maxSamples,
      refreshCap,
      samples: [], sampleCount: 0, prev: null, prevThreads: null, prevThreadAt: 0, lastMem: null, lastThreadsInfo: null,
      lastSample: null, tickN: 0, running: true, loop: null, wake: null, meta, dir, errors: [],
    };
    this.active.set(serial, s);
    this.hub.emit({ type: 'perf', serial, state: this.state(serial) });
    s.loop = this.loop(s);
    return { id, meta, state: this.state(serial) };
  }

  async loop(s) {
    while (s.running) {
      const t0 = Date.now();
      try { await this.tick(s); } catch (e) {
        s.errors.push(String(e && e.message || e).slice(0, 200));
        if (s.errors.length > 5) s.errors.shift();
      }
      const wait = Math.max(40, s.intervalMs - (Date.now() - t0));
      if (!s.running) break;
      await new Promise((resolve) => {
        let done = false;
        const fin = () => { if (done) return; done = true; clearTimeout(timer); s.wake = null; resolve(); };
        const timer = setTimeout(fin, wait);
        s.wake = fin;
      });
    }
  }

  async tick(s) {
    if (!s.running) return;
    s.tickN += 1;
    const tSample = Date.now();
    const needHeavy = s.tickN === 1 || ((s.tickN - 1) % s.memEvery === 0);
    const serial = s.serial;
    const app = s.app;
    const [baseOut, gfxOut, thermOut, memOut, threadsOut] = await Promise.all([
      this.shell(serial, baseCmd(app)),
      this.shell(serial, gfxCmd(app)),
      this.shell(serial, thermCmd()),
      needHeavy ? this.shell(serial, memCmd(app), 15000) : Promise.resolve(null),
      needHeavy ? this.shell(serial, threadsCmd(app), 10000) : Promise.resolve(null),
    ]);
    const now = Date.now();
    const dt = s.prev ? (tSample - s.prev.at) / 1000 : 0;
    const sec = splitSections(baseOut);
    const pid = (sec.P || '').trim() || null;
    const running = Boolean(pid);
    const stat = running ? parseProcStat(sec.STAT) : null;
    const status = running ? parseProcStatus(sec.STATUS) : { rssKB: null, vmSizeKB: null, threads: null };
    const gpu = parseGpuBusy(sec.GPU);
    const gpuPctNow = gpu && (gpu.busy + gpu.idle) > 0 ? Math.round((gpu.busy / (gpu.busy + gpu.idle)) * 1000) / 10 : null;
    const thermal = parseThermal(thermOut, sec.BATT);
    const fg = parseForegroundLine(sec.FG);
    const gfx = parseGfxInfo(gfxOut);
    if (needHeavy) {
      if (memOut) {
        const mem = parseMemInfo(memOut);
        if (mem.totalPssKB !== null || mem.javaHeapKB !== null) s.lastMem = mem;
      }
      if (threadsOut) s.lastThreadsInfo = { at: tSample, map: parseThreadStats(threadsOut) };
    }
    const sample = {
      t: tSample, dtMs: s.prev ? Math.round(tSample - s.prev.at) : null, running, pid,
      fps: null, jankPct: null, jankCumPct: gfx.jankCumPct,
      frameP50: gfx.frameP50, frameP90: gfx.frameP90, frameP95: gfx.frameP95, frameP99: gfx.frameP99,
      gpuP50: gfx.gpuP50, gpuP90: gfx.gpuP90, gpuP95: gfx.gpuP95, gpuP99: gfx.gpuP99,
      cpuPct: null, gpuPct: gpuPctNow === null ? null : Math.max(0, Math.min(100, gpuPctNow)),
      pssKB: null, rssKB: status.rssKB, javaHeapKB: null, nativeHeapKB: null, graphicsKB: null, codeKB: null, stackKB: null,
      threads: status.threads, threadsTop: [], cpuTemp: thermal.cpuTemp, batteryTemp: thermal.batteryTemp,
      battery: thermal.battery, thermalStatus: thermal.thermalStatus,
      foreground: Boolean(fg && fg.package === app), foregroundApp: fg ? fg.package : null,
    };
    const mem = s.lastMem;
    if (mem) {
      sample.pssKB = mem.totalPssKB; sample.javaHeapKB = mem.javaHeapKB; sample.nativeHeapKB = mem.nativeHeapKB;
      sample.graphicsKB = mem.graphicsKB; sample.codeKB = mem.codeKB; sample.stackKB = mem.stackKB;
    }
    const prev = s.prev;
    if (running && stat) {
      if (prev && prev.pid === pid && dt > 0.05) {
        const dTicks = Math.max(0, (stat.utime + stat.stime) - prev.ticks);
        sample.cpuPct = Math.round((dTicks / HZ / dt) * 100 * 10) / 10;
        if (prev.gfx && gfx.totalFrames !== null && prev.gfx.totalFrames !== null) {
          const dFrames = gfx.totalFrames - prev.gfx.totalFrames;
          const dJanky = (gfx.jankyFrames !== null && prev.gfx.jankyFrames !== null) ? gfx.jankyFrames - prev.gfx.jankyFrames : null;
          if (dFrames >= 0 && gfx.totalFrames >= prev.gfx.totalFrames) {
            sample.fps = Math.round(Math.min(s.refreshCap || 120, dFrames / dt) * 10) / 10;
            if (dFrames > 0 && dJanky !== null) sample.jankPct = Math.round((Math.max(0, dJanky) / dFrames) * 1000) / 10;
          }
        }
      }
      // busiest threads over the window since the previous thread sampling
      if (s.lastThreadsInfo && s.lastThreadsInfo.map) {
        const tNow = s.lastThreadsInfo.at;
        const curMap = s.lastThreadsInfo.map;
        if (s.prevThreads && s.prevThreadAt > 0 && tNow > s.prevThreadAt) {
          const tdt = (tNow - s.prevThreadAt) / 1000;
          const rows = [];
          for (const [tid, cur] of curMap) {
            const old = s.prevThreads.get(tid);
            if (!old) continue;
            const ticks = cur.ticks - old.ticks;
            if (ticks > 0) rows.push({ name: (cur.name || ('t' + tid)).slice(0, 18), pct: Math.round((ticks / HZ / tdt) * 100 * 10) / 10 });
          }
          rows.sort((a, b) => b.pct - a.pct);
          sample.threadsTop = rows.slice(0, 3);
          s.prevThreads = curMap; s.prevThreadAt = tNow; s.lastThreadsInfo.map = null;
        } else if (!s.prevThreads) {
          s.prevThreads = curMap; s.prevThreadAt = tNow; s.lastThreadsInfo.map = null;
        }
      } else if (s.prevThreads && !needHeavy) {
        // reuse previous top-thread list between heavy ticks
        const lastSample = s.lastSample;
        if (lastSample && Array.isArray(lastSample.threadsTop)) sample.threadsTop = lastSample.threadsTop;
      }
    }
    s.prev = running && stat && gpu
      ? { at: tSample, pid, ticks: stat.utime + stat.stime, gpu: gpu, gfx: gfx.totalFrames !== null ? gfx : null }
      : (running && stat ? { at: tSample, pid, ticks: stat.utime + stat.stime, gpu: null, gfx: gfx.totalFrames !== null ? gfx : null } : null);
    if (!running) { s.prev = null; s.prevThreads = null; }
    s.lastSample = sample;
    s.sampleCount += 1;
    s.samples.push(sample);
    if (s.samples.length > s.maxSamples) s.samples.shift();
    try { appendFileSync(join(s.dir, 'samples.jsonl'), JSON.stringify(sample) + '\n', 'utf8'); } catch {}
    this.hub.emit({ type: 'perf-sample', serial, id: s.id, sample });
  }

  async stop(serial, { id } = {}) {
    const s = this.active.get(serial);
    if (!s) throw new Error('该设备没有进行中的性能记录');
    if (id && id !== s.id) throw new Error('进行中的记录是 ' + s.id + '，不是 ' + id);
    s.running = false;
    try { s.wake && s.wake(); } catch {}
    if (s.loop) await Promise.race([s.loop.catch(() => {}), sleep(4000)]);
    const endedAt = Date.now();
    const meta = { ...s.meta, endedAt, durationMs: endedAt - s.startedAt, sampleCount: s.sampleCount, summary: summarizeSamples(s.samples) };
    try { writeFileSync(join(s.dir, 'meta.json'), JSON.stringify(meta, null, 2), 'utf8'); } catch {}
    this.active.delete(serial);
    this.lastRecordBySerial.set(serial, s.id);
    this.hub.emit({ type: 'perf', serial, state: this.state(serial), stoppedId: s.id });
    return { id: s.id, meta, samples: s.samples, summary: meta.summary };
  }

  listRecords(filter = {}) {
    const out = [];
    if (!existsSync(RECORDS_DIR)) return out;
    for (const name of readdirSync(RECORDS_DIR)) {
      if (!/^[A-Za-z0-9_.-]+$/.test(name)) continue;
      const dir = join(RECORDS_DIR, name);
      let meta;
      try { meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8')); } catch { continue; }
      if (filter.serial && meta.serial && meta.serial !== filter.serial) continue;
      meta.active = false;
      for (const [ser, s] of this.active) if (s.id === name) { meta.active = true; meta.serial = ser; }
      meta.hasSamples = existsSync(join(dir, 'samples.jsonl'));
      out.push(meta);
    }
    out.sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
    return out.slice(0, 60);
  }

  getRecord(id) {
    sanitizeId(id);
    const dir = join(RECORDS_DIR, id);
    const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'));
    const samples = [];
    try {
      for (const line of readFileSync(join(dir, 'samples.jsonl'), 'utf8').split(/\r?\n/)) {
        if (!line.trim()) continue;
        try { samples.push(JSON.parse(line)); } catch {}
      }
    } catch {}
    let stacks = [];
    try {
      const sfile = join(dir, 'stacks.json');
      if (existsSync(sfile)) stacks = JSON.parse(readFileSync(sfile, 'utf8'));
    } catch {}
    return { meta: { ...meta, summary: meta.summary || summarizeSamples(samples), sampleCount: samples.length, active: [...this.active.values()].some((s) => s.id === id) }, samples, stacks };
  }

  deleteRecord(id) {
    sanitizeId(id);
    for (const s of this.active.values()) if (s.id === id) throw new Error('记录正在采集，请先停止再删除');
    const dir = join(RECORDS_DIR, id);
    if (!existsSync(dir)) throw new Error('记录不存在: ' + id);
    rmSync(dir, { recursive: true, force: true });
    return { id };
  }

  /** Attempt to capture native thread stacks (works where debuggerd permits; usually root/debuggable only). */
  async stackSnapshot(serial, { app, id } = {}) {
    if (typeof app !== 'string' || !APP_RE.test(app.trim())) throw new Error('app must be a package name');
    app = app.trim();
    const pid = await this.pidOf(serial, app);
    if (!pid) throw new Error('应用 ' + app + ' 当前未运行');
    // Meanwhile collect thread CPU counters as a fallback view.
    const threadsOut = await this.shell(serial, threadsCmd(app), 9000).catch(() => '');
    const map = parseThreadStats(threadsOut);
    const top = [...map.entries()].map(([tid, t]) => ({ tid, name: t.name, cpuTicks: t.ticks })).sort((a, b) => b.cpuTicks - a.cpuTicks).slice(0, 8);
    let raw = '';
    let code = 0;
    try {
      const r = await adbShell(this.hub.bin, serial, 'debuggerd -b ' + pid + ' 2>&1', { timeoutMs: 10000 });
      raw = (r.stdout || '') + '\n' + (r.stderr || '');
      code = r.code;
    } catch (e) { raw = String(e && e.message || e); }
    const text = raw.replace(/\r/g, '').trim();
    const denied = /root is required|Permission denied|Operation not permitted|not allowed/i.test(text);
    const looksLikeStack = /backtrace:|#00\s+pc\s+|Cmdline:/i.test(text);
    const snapshot = {
      at: Date.now(), app, pid,
      ok: looksLikeStack && !denied,
      tool: 'debuggerd -b ' + pid,
      message: denied ? '该设备不允许 shell 抓取原生调用栈（debuggerd: root is required）。需要 root 或可调试应用；已记录线程 CPU 排行作为替代。' : (looksLikeStack ? '已抓取原生线程调用栈' : '未获取到调用栈'),
      threadsCpu: top,
      stack: looksLikeStack ? text.slice(0, 60000) : '',
    };
    const rid = id || this.lastRecordBySerial.get(serial);
    if (rid) {
      try {
        sanitizeId(rid);
        const dir = join(RECORDS_DIR, rid);
        const file = join(dir, 'stacks.json');
        let list = [];
        if (existsSync(file)) { try { list = JSON.parse(readFileSync(file, 'utf8')); } catch {} }
        list.push({ ...snapshot });
        writeFileSync(file, JSON.stringify(list, null, 2), 'utf8');
        snapshot.savedTo = join(dir, 'stacks.json');
      } catch {}
    }
    return snapshot;
  }

  revealDir() {
    mkdirSync(RECORDS_DIR, { recursive: true });
    try {
      if (process.platform === 'win32') spawn('explorer.exe', [RECORDS_DIR], { detached: true, stdio: 'ignore' }).unref();
      else if (process.platform === 'darwin') spawn('open', [RECORDS_DIR], { detached: true, stdio: 'ignore' }).unref();
      else spawn('xdg-open', [RECORDS_DIR], { detached: true, stdio: 'ignore' }).unref();
      return { opened: true, dir: RECORDS_DIR };
    } catch (e) { return { opened: false, dir: RECORDS_DIR, error: String(e && e.message || e) }; }
  }

  dispose() {
    for (const s of this.active.values()) {
      s.running = false;
      try { s.wake && s.wake(); } catch {}
    }
    this.active.clear();
  }
}

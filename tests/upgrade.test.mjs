import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { normalizeConfig, mergeConfig, ConfigStore, DEFAULT_CONFIG } from '../src/config.js';
import { parseProcStat, parseThreadStats, parseProcStatus, parseGfxInfo, parseMemInfo, parseGpuBusy, parseThermal, parseForegroundLine, splitSections, summarizeSamples, formatPerfReport } from '../src/perfmon.js';
import { parseEventDevices, pickTouchDevice, isTouchActivityLine } from '../src/touchwatch.js';
import { AndroidHub } from '../src/hub.js';

test('config normalization clamps values and merges partial patches', () => {
  const bad = normalizeConfig({ mirror: { maxSize: 999, maxFps: 500, bitRate: 1 }, motion: { speed: 99 }, reference: { mode: 'weird' }, perf: { intervalMs: 10, memEvery: 99 }, logs: { lines: 5000 }, control: { pauseTimeoutMs: 1 } });
  assert.equal(bad.mirror.maxSize, DEFAULT_CONFIG.mirror.maxSize);
  assert.equal(bad.mirror.maxFps, 120);
  assert.equal(bad.mirror.bitRate, 1_000_000);
  assert.equal(bad.motion.speed, 3);
  assert.equal(bad.reference.mode, 'chip');
  assert.equal(bad.perf.intervalMs, 500);
  assert.equal(bad.perf.memEvery, 10);
  assert.equal(bad.logs.lines, 200);
  assert.equal(bad.control.pauseTimeoutMs, 15000);
  const good = normalizeConfig({ mirror: { maxSize: 720, maxFps: 60, bitRate: 8000000 }, reference: { mode: 'text', labelMax: 24 } });
  assert.deepEqual(good.mirror, { maxSize: 720, maxFps: 60, bitRate: 8000000 });
  assert.equal(good.reference.mode, 'text');
  assert.equal(good.reference.labelMax, 24);
  const merged = mergeConfig(DEFAULT_CONFIG, { motion: { enabled: false } });
  assert.equal(merged.motion.enabled, false);
  assert.equal(merged.motion.speed, 1);
  assert.equal(merged.mirror.maxSize, 1080);
});

test('config store persists, reloads and notifies', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsa-config-'));
  const file = path.join(dir, 'config.json');
  const store = new ConfigStore({ file });
  let seen = null;
  const off = store.subscribe((v) => { seen = v; });
  const next = store.update({ control: { autoPauseOnTouch: false }, logs: { lines: 60 } });
  assert.equal(next.control.autoPauseOnTouch, false);
  assert.equal(next.logs.lines, 60);
  assert.ok(seen && seen.logs.lines === 60);
  off();
  assert.ok(fs.existsSync(file));
  const store2 = new ConfigStore({ file });
  assert.equal(store2.get().control.autoPauseOnTouch, false);
  assert.equal(store2.get().logs.lines, 60);
  const reset = store2.reset();
  assert.equal(reset.control.autoPauseOnTouch, true);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('parses /proc stat, threads, status', () => {
  const stat = '4753 (ck.jihui.qatest) S 2102 2102 0 0 -1 1077936448 13467218 0 19115 0 45906 8341 0 0 10 -10 43 0 88266534';
  const p = parseProcStat(stat);
  assert.equal(p.name, 'ck.jihui.qatest');
  assert.equal(p.utime, 45906);
  assert.equal(p.stime, 8341);
  const threads = '4753 (main) S 1 1 0 0 -1 0 0 0 0 0 100 20 0 0 20 0 43 0 1\n4762 (RenderThread) S 1 1 0 0 -1 0 0 0 0 0 200 35 0 0 20 0 43 0 2\n';
  const map = parseThreadStats(threads);
  assert.equal(map.size, 2);
  assert.deepEqual(map.get(4762), { name: 'RenderThread', ticks: 235 });
  const st = parseProcStatus('VmSize:\t16262664 kB\nVmRSS:\t  229900 kB\nThreads:\t43\n');
  assert.deepEqual(st, { rssKB: 229900, vmSizeKB: 16262664, threads: 43 });
});

test('parses gfxinfo percentiles, jank, GPU percentiles', () => {
  const text = [
    'Total frames rendered: 1723',
    'Janky frames: 21 (1.22%)',
    'Janky frames (legacy): 1500 (80.00%)',
    '50th percentile: 5ms',
    '90th percentile: 9ms',
    '95th percentile: 16ms',
    '99th percentile: 42ms',
    '50th gpu percentile: 2ms',
    '90th gpu percentile: 6ms',
    '95th gpu percentile: 7ms',
    '99th gpu percentile: 16ms',
  ].join('\n');
  const g = parseGfxInfo(text);
  assert.equal(g.totalFrames, 1723);
  assert.equal(g.jankyFrames, 21);
  assert.equal(g.jankCumPct, 1.22);
  assert.equal(g.frameP50, 5);
  assert.equal(g.frameP90, 9);
  assert.equal(g.frameP99, 42);
  assert.equal(g.gpuP50, 2);
  assert.equal(g.gpuP99, 16);
});

test('parses meminfo in AOSP and MIUI layouts', () => {
  const aosp = ['App Summary', ' Java Heap: 17156', ' Native Heap: 42568', ' TOTAL PSS: 148530 KB', ' TOTAL RSS: 278032 KB'].join('\n');
  const a = parseMemInfo(aosp);
  assert.equal(a.totalPssKB, 148530);
  assert.equal(a.totalRssKB, 278032);
  assert.equal(a.javaHeapKB, 17156);
  assert.equal(a.nativeHeapKB, 42568);
  const miui = [
    '  Native Heap    43022    42568      280     2167    43824    65716    45049    15886',
    '  Dalvik Heap    13380    10684       48       16    17536    23665    11833    11832',
    '        Stack     1381     1376        4      312     1384',
    '        TOTAL   148530    72592    57644     3016   278032    89381    56882    27718',
    ' App Summary',
    '           Java Heap:    17156                          41280',
    '         Native Heap:    42568                          43824',
    '                Code:    56880                         175060',
    '               Stack:     1376                           1384',
    '            Graphics:     6936                           6940',
  ].join('\n');
  const m = parseMemInfo(miui);
  assert.equal(m.totalPssKB, 148530);
  assert.equal(m.totalRssKB, 278032);
  assert.equal(m.javaHeapKB, 17156);
  assert.equal(m.nativeHeapKB, 42568);
  assert.equal(m.codeKB, 56880);
  assert.equal(m.stackKB, 1376);
  assert.equal(m.graphicsKB, 6936);
});

test('parses GPU counters, thermals, battery and foreground lines', () => {
  assert.deepEqual(parseGpuBusy(' 454595 1008763\n'), { busy: 454595, idle: 1008763 });
  const therm = parseThermal([
    'Thermal Status: 1',
    'Temperature{mValue=39.5, mType=2, mName=battery, mStatus=0}',
    'Temperature{mValue=65.3, mType=0, mName=CPU0, mStatus=0}',
    'Temperature{mValue=89.6, mType=0, mName=CPU4, mStatus=0}',
  ].join('\n'), ' level: 45\n temperature: 302\n');
  assert.equal(therm.cpuTemp, 89.6);
  assert.equal(therm.batteryTemp, 30.2);
  assert.equal(therm.battery, 45);
  assert.equal(therm.thermalStatus, 1);
  const fg = parseForegroundLine('      topResumedActivity=ActivityRecord{123130017 u0 com.miui.home/.launcher.Launcher t4142}');
  assert.deepEqual(fg, { package: 'com.miui.home', activity: '.launcher.Launcher' });
});

test('splitSections and markdown-free perf report summary', () => {
  const sec = splitSections('__P__42\n__STAT__\n123 (app) S 1 2\n__STATUS__\nVmRSS:\t10 kB\n__GPU__\n 5 10\n__BATT__\n level: 50\n__FG__\ntopResumedActivity=ActivityRecord{1 u0 com.x/.A t1}\n__END__\n');
  assert.equal(sec.P.trim(), '42');
  assert.match(sec.STAT, /\(app\)/);
  assert.equal(sec.GPU.trim(), '5 10');
  const samples = [
    { fps: 60, jankPct: 0, frameP90: 10, frameP99: 20, cpuPct: 10, gpuPct: 20, pssKB: 100000, rssKB: 120000, cpuTemp: 50, battery: 80, threadsTop: [{ name: 'main', pct: 5 }] },
    { fps: 40, jankPct: 5, frameP90: 16, frameP99: 40, cpuPct: 30, gpuPct: 50, pssKB: 120000, rssKB: 150000, cpuTemp: 60, battery: 79, threadsTop: [{ name: 'RenderThread', pct: 12 }] },
  ];
  const sum = summarizeSamples(samples);
  assert.equal(sum.avgFps, 50);
  assert.equal(sum.minFps, 40);
  assert.equal(sum.avgJankPct, 2.5);
  assert.equal(sum.peakCpuPct, 30);
  assert.equal(sum.peakPssKB, 120000);
  assert.equal(sum.peakCpuTemp, 60);
  const report = formatPerfReport({ id: 'rec1', app: 'com.x', durationMs: 2000, summary: sum, file: '/tmp/meta.json' }, samples);
  assert.match(report, /性能记录 rec1 · com\.x/);
  assert.match(report, /FPS: 平均 50/);
  assert.match(report, /RenderThread 12%/);
});

test('touch watcher helpers pick the physical touchscreen and detect finger activity', () => {
  const text = [
    'add device 3: /dev/input/event7',
    '  name:     "goodix_ts"',
    'add device 10: /dev/input/event0',
    '  name:     "uinput-goodix"',
    'add device 1: /dev/input/event9',
    '  name:     "kalama-mtp-snd-card Button Jack"',
  ].join('\n');
  const devices = parseEventDevices(text);
  assert.equal(devices.length, 3);
  assert.equal(devices[0].path, '/dev/input/event7');
  assert.equal(pickTouchDevice(devices).path, '/dev/input/event7');
  assert.equal(isTouchActivityLine('[  123.456] /dev/input/event7: EV_KEY       BTN_TOUCH            DOWN'), true);
  assert.equal(isTouchActivityLine('[  123.456] /dev/input/event7: EV_ABS       ABS_MT_TRACKING_ID   0000000e'), true);
  assert.equal(isTouchActivityLine('[  123.456] /dev/input/event7: EV_ABS       ABS_MT_TRACKING_ID   ffffffff'), false);
  assert.equal(isTouchActivityLine('[  123.456] /dev/input/event7: EV_SYN       SYN_REPORT           00000000'), false);
});

test('pick labels are clipped and keep the short model token shape', () => {
  const hub = Object.create(AndroidHub.prototype);
  hub.config = { reference: { labelMax: 18 } };
  const label = hub.pickLabel({ text: '邀请好友领会员天数 · 每日签到与邀请进度', role: 'text' });
  assert.equal(label.length, 18);
  assert.ok(label.endsWith('…'));
  assert.equal(hub.pickLabel({ desc: ' 关闭 ', role: 'view' }), '关闭');
  assert.equal(hub.pickLabel({ role: 'view', rid: 'com.app:id/close_btn' }), 'close_btn');
  assert.equal(hub.pickLabel({ role: 'input' }), 'input');
});

test('formatReference remains available for legacy detail output', async () => {
  const { formatReference } = await import('../src/snapshot.js');
  const out = formatReference({ ref: 'e5', role: 'text', label: '活动中心', text: '活动中心', desc: '', rid: '', cls: 'android.widget.TextView', bounds: [1, 2, 3, 4] }, { serial: 'S', app: { component: 'com.x/.A' }, device: { model: 'M' } });
  assert.match(out, /ref=e5/);
  assert.match(out, /文本="活动中心"/);
});

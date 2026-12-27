/**
 * 真机基准：原始 uiautomator XML vs 紧凑快照、完整引用 vs 短芯片、冷/热拾取延迟、批量 vs 逐条调用。
 * 运行：node scripts/bench.mjs
 * 需要已连接真机（当前前台会切到 com.dsh.testbench 演示测试台，结束后恢复首页）。
 * token 口径：DSH 内置 @deepseek-ai/dsh-token-meter 的固定估算（4 字符 ≈ 1 token，文本块 +4 结构开销）。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AndroidHub } from '../src/hub.js';
import { ConfigStore } from '../src/config.js';
import { resolveAdbPath, adbShell, adbExec } from '../src/adb.js';
import { formatSnapshot, formatReference } from '../src/snapshot.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const outFile = process.env.BENCH_OUT || path.join(repoRoot, 'docs', 'benchmarks.json');
const tmpCfg = path.join(os.tmpdir(), 'dsa-bench-cfg-' + Date.now() + '.json');
const tmpPicks = path.join(os.tmpdir(), 'dsa-bench-picks-' + Date.now() + '.json');
const hub = new AndroidHub({ store: new ConfigStore({ file: tmpCfg }), picksFile: tmpPicks, log: () => {} });
const row = await hub.pickDevice();
const serial = row.serial;
const adb = resolveAdbPath();
const appPkg = 'com.dsh.testbench';

// DSH token-meter 固定估算：ceil(chars / 4) + 4（一个文本块的结构开销）
const tokens = (text) => Math.ceil(String(text).length / 4) + 4;
const median = (nums) => { const a = [...nums].sort((x, y) => x - y); return a[Math.floor(a.length / 2)]; };
const round1 = (v) => Math.round(v * 10) / 10;

async function resetApp() {
  await adbShell(adb, serial, 'input keyevent KEYCODE_WAKEUP >/dev/null 2>&1; wm dismiss-keyguard >/dev/null 2>&1; true');
  await adbShell(adb, serial, 'am force-stop ' + appPkg);
  await sleep(350);
  await adbShell(adb, serial, 'am start -W -n ' + appPkg + '/.MainActivity >/dev/null 2>&1');
  await sleep(1600);
}
async function rawXml() {
  await adbShell(adb, serial, 'uiautomator dump /sdcard/dsh_bench_ui.xml >/dev/null 2>&1', { timeoutMs: 20000 });
  const r = await adbExec(adb, serial, ['exec-out', 'cat', '/sdcard/dsh_bench_ui.xml'], { timeoutMs: 20000 });
  return String(r.stdout || '').trim();
}
async function measureObserve(label) {
  const xml = await rawXml();
  const obs = await hub.observe(serial, { full: false, filter: '' });
  const toolText = 'device: ' + serial + (row.model ? ' (' + row.model + ')' : '') + '\n' + obs.text;
  return {
    label,
    rawXmlChars: xml.length, rawXmlBytes: Buffer.byteLength(xml, 'utf8'), rawXmlTokens: tokens(xml),
    compactChars: toolText.length, compactTokens: tokens(toolText),
    compactShownLines: (obs.text.match(/^e\d+/gm) || []).length,
    compactText: toolText,
  };
}

const results = { generatedAt: new Date().toISOString(), device: { serial, model: row.model, android: row.android || undefined }, tokenEstimator: 'DSH @deepseek-ai/dsh-token-meter heuristic: ceil(chars/4)+4 per text block', conditions: 'Windows, 无线 ADB，面板同时打开；每组取实际运行值/中位数' };

// 1) 观察上下文体积：3 个真实界面
await resetApp();
const screens = [];
const home = await measureObserve('DSH 测试台首页');
screens.push(home);
await adbShell(adb, serial, 'input swipe 720 2300 720 1100 350');
await sleep(800);
screens.push(await measureObserve('DSH 测试台·列表滚动后'));
await adbShell(adb, serial, 'am start -W -a android.settings.SETTINGS >/dev/null 2>&1');
await sleep(1200);
screens.push(await measureObserve('系统设置首页'));
results.observe = screens.map(({ compactText, ...rest }) => rest);

// 2) 引用：完整参考文本 vs 短芯片
await resetApp();
const obsHome = await hub.observe(serial, { full: false, filter: '' });
const snap = obsHome.snapshot;
const targetEl = snap.candidates.find((e) => /新建工单|点我/.test((e.label || e.text || ''))) || snap.candidates.find((e) => e.label || e.text);
const facts = await hub.deviceFacts(serial);
const fullRef = formatReference(targetEl, { serial, app: snap.app, device: facts });
const rec = hub.registerPick(serial, targetEl, snap);
results.reference = {
  elementLabel: targetEl.label || targetEl.text || '',
  fullRefChars: fullRef.length, fullRefTokens: tokens(fullRef),
  shortChip: rec.modelText, shortChipChars: rec.modelText.length, shortChipTokens: tokens(rec.modelText),
  clipboardToken: rec.clipboardText,
};

// 3) 拾取延迟：冷（无缓存 uiautomator dump）vs 热（新鲜缓存直接命中）
const cx = Math.round((targetEl.bounds[0] + targetEl.bounds[2]) / 2);
const cy = Math.round((targetEl.bounds[1] + targetEl.bounds[3]) / 2);
const sw = 488, sh = 1080;
const sx = cx / snap.display.width * sw, sy = cy / snap.display.height * sh;
const cold = [];
for (let i = 0; i < 3; i++) {
  hub.snaps.delete(serial);
  const t0 = Date.now();
  const r = await hub.inspectAt(serial, { x: sx, y: sy, streamWidth: sw, streamHeight: sh });
  cold.push({ ms: Date.now() - t0, fast: Boolean(r.fast), ok: Boolean(r.ok) });
}
await hub.snapshot(serial, { force: true });
const warm = [];
for (let i = 0; i < 5; i++) {
  const t0 = Date.now();
  const r = await hub.inspectAt(serial, { x: sx, y: sy, streamWidth: sw, streamHeight: sh });
  warm.push({ ms: Math.max(0, Date.now() - t0), fast: Boolean(r.fast), ok: Boolean(r.ok) });
}
results.pickLatency = {
  coldMs: cold.map((x) => x.ms), coldMedianMs: median(cold.map((x) => x.ms)), coldFast: cold.map((x) => x.fast),
  warmMs: warm.map((x) => x.ms), warmMedianMs: median(warm.map((x) => x.ms)), warmFast: warm.map((x) => x.fast),
};

// 4) 同一 8 步流程：逐条调用 vs 一次批量（均默认 observe:true，每次调用都返回屏幕快照）
const newUi = /新建工单/.test(obsHome.text || '');
const steps = newUi ? [
  { op: 'tap', text: '新建工单' },
  { op: 'sleep', ms: 80 },
  { op: 'scroll', direction: 'down', amount: 0.25, durationMs: 250 },
  { op: 'sleep', ms: 80 },
  { op: 'scroll', direction: 'up', amount: 0.25, durationMs: 250 },
  { op: 'sleep', ms: 80 },
  { op: 'scroll', direction: 'down', amount: 0.25, durationMs: 250 },
  { op: 'sleep', ms: 80 },
] : [
  { op: 'tap', text: '点我 +1' },
  { op: 'sleep', ms: 80 },
  { op: 'tap', text: '点我 +1' },
  { op: 'sleep', ms: 80 },
  { op: 'scroll', direction: 'down', amount: 0.25, durationMs: 250 },
  { op: 'sleep', ms: 80 },
  { op: 'scroll', direction: 'up', amount: 0.25, durationMs: 250 },
  { op: 'sleep', ms: 80 },
];
function snapshotTokensOf(res) {
  if (!res || !res.snapshot) return 0;
  const t = formatSnapshot(res.snapshot, {}).text;
  return tokens(t);
}
let serialMs = 0; let serResults = [];
for (let attempt = 0; attempt < 3; attempt++) {
  try {
    await resetApp();
    serResults = [];
    const ts = Date.now();
    for (const step of steps) serResults.push(await hub.runSteps(serial, [step], { observe: true }));
    serialMs = Date.now() - ts;
    break;
  } catch (err) { if (attempt === 2) throw err; console.error('serial flow retry:', String(err && err.message || err).slice(0, 120)); await sleep(600); }
}
const serialSnapTokens = serResults.reduce((sum, r) => sum + snapshotTokensOf(r), 0);
const serialOk = serResults.every((r) => r.ok);

let batchRes = null; let batchMs = 0;
for (let attempt = 0; attempt < 3; attempt++) {
  try {
    await resetApp();
    const tb = Date.now();
    batchRes = await hub.runSteps(serial, steps, { observe: true });
    batchMs = Date.now() - tb;
    break;
  } catch (err) { if (attempt === 2) throw err; console.error('batch flow retry:', String(err && err.message || err).slice(0, 120)); await sleep(600); }
}
const batchSnapTokens = snapshotTokensOf(batchRes);
results.batch = {
  steps: steps.length,
  serial: { calls: steps.length, elapsedMs: serialMs, snapshotsReturned: serResults.filter((r) => r.snapshot).length, snapshotTextTokens: serialSnapTokens, allOk: serialOk, perCallMs: serResults.map((r) => r.elapsedMs) },
  batch: { calls: 1, elapsedMs: batchMs, snapshotsReturned: batchRes.snapshot ? 1 : 0, snapshotTextTokens: batchSnapTokens, ok: batchRes.ok, completed: batchRes.completed, total: batchRes.total, perStepMs: batchRes.steps.map((s) => s.ms) },
};

await resetApp();
try { await adbShell(adb, serial, 'rm -f /sdcard/dsh_bench_ui.xml'); } catch {}
hub.dispose();
try { fs.unlinkSync(tmpCfg); fs.unlinkSync(tmpPicks); } catch {}
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(results, null, 2));

console.log('=== observe ===');
for (const s of results.observe) console.log(s.label, 'rawXML', s.rawXmlChars + 'ch/' + s.rawXmlTokens + 'tok', 'compact', s.compactChars + 'ch/' + s.compactTokens + 'tok', 'lines', s.compactShownLines);
console.log('=== reference ==='); console.log(JSON.stringify(results.reference));
console.log('=== pick latency ==='); console.log(JSON.stringify(results.pickLatency));
console.log('=== batch ==='); console.log(JSON.stringify(results.batch));
console.log('saved', outFile);
process.exit(0);

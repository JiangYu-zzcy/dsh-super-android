/** Developer operations: shell, install, Gradle build+run, force-stop, clear, meminfo, gfxinfo performance. */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { adbExec, adbShell, spawnCollect, shQuote } from './adb.js';

const pluginRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const ADB_KEYBOARD_APK = join(pluginRoot, 'assets', 'ADBKeyboard.apk');

function clip(text, maxChars = 8000, maxLines = 120) {
  const lines = String(text || '').replace(/\r/g, '').split('\n');
  let out = lines.slice(-maxLines).join('\n');
  if (out.length > maxChars) out = out.slice(-maxChars);
  return out;
}

function requireApp(args) {
  if (!args.app || !/^[A-Za-z0-9_.]+$/.test(args.app)) throw new Error('app is required (package name, e.g. com.example.app)');
  return args.app;
}

async function runGradle(projectPath, task, signal, log) {
  const root = resolve(projectPath);
  if (!existsSync(root)) throw new Error('projectPath not found: ' + root);
  const isWin = process.platform === 'win32';
  const wrapper = join(root, isWin ? 'gradlew.bat' : 'gradlew');
  let bin; let prefix; let cwd = root;
  if (existsSync(wrapper)) {
    if (isWin) { bin = process.env.ComSpec || 'cmd.exe'; prefix = ['/d', '/s', '/c', '"' + wrapper + '" ' + task]; }
    else { bin = wrapper; prefix = [task]; }
  } else {
    // climb to a Gradle root that has a wrapper when invoked from a module directory
    bin = isWin ? 'gradle.bat' : 'gradle';
    prefix = [task];
  }
  log('gradle: ' + bin + ' ' + prefix.join(' '));
  const r = await spawnCollect(bin, prefix, { cwd, timeoutMs: 15 * 60_000, signal, shell: false });
  return r;
}

function findApks(dir, depth, out) {
  if (depth < 0) return;
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    if (e.name === '.gradle' || e.name === 'intermediates' || e.name === 'tmp') continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) findApks(p, depth - 1, out);
    else if (e.name.endsWith('.apk')) {
      try { out.push({ path: p, mtime: statSync(p).mtimeMs }); } catch {}
    }
  }
}

async function installKeyboard(hub, serial, args = {}, signal) {
  if (!existsSync(ADB_KEYBOARD_APK)) throw new Error('ADBKeyboard.apk asset is missing');
  const r = await adbExec(hub.bin, serial, ['install', '-r', ADB_KEYBOARD_APK], { timeoutMs: 120_000, signal });
  if (!/Success/i.test(r.stdout + r.stderr)) throw new Error('ADBKeyboard install failed: ' + (r.stdout + r.stderr).trim().slice(0, 300));
  let text = 'ADBKeyboard 已安装。';
  if (args.switchIme === true) {
    const r1 = await adbShell(hub.bin, serial, 'ime enable com.android.adbkeyboard/.AdbIME', { timeoutMs: 8000, signal });
    const r2 = await adbShell(hub.bin, serial, 'ime set com.android.adbkeyboard/.AdbIME', { timeoutMs: 8000, signal });
    text += (r1.code === 0 && r2.code === 0) ? ' 已切换为当前输入法。' : ' 切换输入法失败：' + (r1.stderr + r2.stderr).trim().slice(0, 160);
  } else {
    text += ' 在系统「语言与输入法 → 输入法」里启用并选择 ADBKeyboard 后，非 ASCII 文本即可经 ADBKeyboard 输入；或在面板里切换到投屏（走剪贴板粘贴）。';
  }
  return { text };
}

/** @returns {Promise<{text: string}>} */
export async function runDevAction(hub, serial, args = {}, signal) {
  const action = String(args.action || '').toLowerCase();
  if (action === 'shell') {
    if (!args.command || String(args.command).trim() === '') throw new Error('command is required for action=shell');
    const r = await adbShell(hub.bin, serial, String(args.command), { timeoutMs: 30000, signal });
    hub.markStale(serial);
    const out = (r.stdout || '') + (r.stderr ? '\n[stderr] ' + r.stderr : '');
    return { text: 'adb shell (exit ' + r.code + '):\n' + clip(out.trim() || '(no output)') };
  }
  if (action === 'install') {
    if (!args.apkPath) throw new Error('apkPath is required');
    const apk = resolve(String(args.apkPath));
    if (!existsSync(apk)) throw new Error('apk not found: ' + apk);
    const r = await adbExec(hub.bin, serial, ['install', '-r', apk], { timeoutMs: 180_000, signal });
    const out = (r.stdout + r.stderr).trim();
    if (!/Success/i.test(out)) throw new Error('install failed: ' + out.slice(-400));
    return { text: '已安装 ' + apk };
  }
  if (action === 'install-keyboard' || action === 'keyboard') return installKeyboard(hub, serial, args, signal);
  if (action === 'stop') {
    const app = requireApp(args);
    const r = await adbShell(hub.bin, serial, 'am force-stop ' + shQuote(app), { timeoutMs: 8000, signal });
    if (r.code !== 0) throw new Error('force-stop failed: ' + (r.stderr || r.stdout).trim().slice(0, 200));
    hub.markStale(serial);
    return { text: '已强制停止 ' + app };
  }
  if (action === 'clear') {
    const app = requireApp(args);
    const r = await adbShell(hub.bin, serial, 'pm clear ' + shQuote(app), { timeoutMs: 10000, signal });
    hub.markStale(serial);
    if (!/Success/i.test(r.stdout)) throw new Error('pm clear failed: ' + (r.stdout + r.stderr).trim().slice(0, 200));
    return { text: '已清除 ' + app + ' 的应用数据（不可恢复）' };
  }
  if (action === 'meminfo') {
    const app = requireApp(args);
    const r = await adbShell(hub.bin, serial, 'dumpsys meminfo ' + shQuote(app), { timeoutMs: 12000, signal });
    if (r.code !== 0 || !r.stdout.trim()) throw new Error((r.stderr || r.stdout || 'no output').trim().slice(0, 200));
    const lines = r.stdout.replace(/\r/g, '').split('\n');
    const pick = lines.filter((l) => /^\s*(TOTAL PSS|TOTAL RSS|Java Heap|Native Heap|Graphics|Unknown|Code|Stack|System)\b/.test(l)).slice(0, 9).map((l) => l.trim());
    const total = /TOTAL PSS:\s*(\d+)/.exec(r.stdout);
    return { text: (args.app || 'app') + '\n' + (pick.join('\n') || clip(r.stdout, 2000, 30)) + (total ? '' : '') };
  }
  if (action === 'perf') {
    const app = requireApp(args);
    const gfx = await adbShell(hub.bin, serial, 'dumpsys gfxinfo ' + shQuote(app), { timeoutMs: 12000, signal });
    const text = gfx.stdout.replace(/\r/g, '');
    const totalFrames = /Total frames rendered:\s*(\d+)/.exec(text)?.[1];
    const janky = /Janky frames:\s*(\d+)\s*\(([^)]+)\)/.exec(text);
    const p50 = /50th percentile:\s*(\d+)ms/.exec(text)?.[1];
    const p90 = /90th percentile:\s*(\d+)ms/.exec(text)?.[1];
    const p95 = /95th percentile:\s*(\d+)ms/.exec(text)?.[1];
    const p99 = /99th percentile:\s*(\d+)ms/.exec(text)?.[1];
    const slow = /Number Missed Vsync:\s*(\d+)/.exec(text)?.[1];
    const slow2 = /Number Slow UI thread:\s*(\d+)/.exec(text)?.[1];
    const mem = await adbShell(hub.bin, serial, 'dumpsys meminfo ' + shQuote(app), { timeoutMs: 12000, signal });
    const pss = /TOTAL PSS:\s*(\d+)/.exec(mem.stdout)?.[1];
    if (args.reset === true) await adbShell(hub.bin, serial, 'dumpsys gfxinfo ' + shQuote(app) + ' reset', { timeoutMs: 8000, signal });
    const lines = [];
    if (totalFrames !== undefined) {
      lines.push('帧统计: total=' + totalFrames + (janky ? ' janky=' + janky[1] + ' (' + janky[2] + ')' : '') + (p50 ? ' p50=' + p50 + 'ms' : '') + (p90 ? ' p90=' + p90 + 'ms' : '') + (p95 ? ' p95=' + p95 + 'ms' : '') + (p99 ? ' p99=' + p99 + 'ms' : '') + (slow ? ' missedVsync=' + slow : '') + (slow2 ? ' slowUI=' + slow2 : ''));
    } else {
      lines.push('帧统计: 暂无（该应用还没渲染帧，或系统不支持 gfxinfo；先在界面上操作几下再测）');
    }
    lines.push(pss ? '内存: TOTAL PSS=' + pss + ' KB' : '内存: 未取到（应用可能未运行）');
    return { text: '性能 ' + app + '\n' + lines.join('\n') };
  }
  if (action === 'build') {
    if (!args.projectPath) throw new Error('projectPath is required for action=build');
    const variant = String(args.variant || 'debug').replace(/[^A-Za-z]/g, '');
    const module = args.module ? ':' + String(args.module).replace(/^:/, '') : '';
    const task = (module || ':') + 'assemble' + variant.charAt(0).toUpperCase() + variant.slice(1);
    const r = await runGradle(args.projectPath, task, signal, hub.log);
    const tail = (r.stdout + '\n' + r.stderr).replace(/\r/g, '').split('\n').filter((l) => l.trim() !== '').slice(-14).join('\n');
    if (r.code !== 0) throw new Error('gradle ' + task + ' failed (exit ' + r.code + '):\n' + clip(tail, 2500, 14));
    const roots = [join(resolve(args.projectPath), 'build'), join(resolve(args.projectPath), 'app', 'build')];
    if (args.module) roots.unshift(join(resolve(args.projectPath), String(args.module).replace(/^:/, ''), 'build'));
    const apks = [];
    for (const root of roots) findApks(root, 6, apks);
    if (apks.length === 0) throw new Error('build succeeded but no APK found under build/outputs');
    apks.sort((a, b) => b.mtime - a.mtime);
    const apkPath = apks[0].path;
    let applicationId;
    try {
      const meta = JSON.parse(readFileSync(join(dirname(apkPath), 'output-metadata.json'), 'utf8'));
      applicationId = meta.applicationId || meta.elements?.[0]?.applicationId;
    } catch {}
    const inst = await adbExec(hub.bin, serial, ['install', '-r', apkPath], { timeoutMs: 180_000, signal });
    if (!/Success/i.test(inst.stdout + inst.stderr)) throw new Error('APK built but install failed: ' + (inst.stdout + inst.stderr).trim().slice(-300));
    let launched = '';
    if (args.launch !== false && applicationId) {
      await adbShell(hub.bin, serial, 'monkey -p ' + shQuote(applicationId) + ' -c android.intent.category.LAUNCHER 1', { timeoutMs: 10000, signal });
      launched = '，已启动 ' + applicationId;
    }
    hub.markStale(serial);
    return { text: 'Gradle ' + task + ' 成功，已安装 ' + apkPath + launched + '\n' + clip(tail, 1200, 8), apkPath, applicationId };
  }
  throw new Error('unknown action "' + action + '"; use shell|install|install-keyboard|stop|clear|meminfo|perf|build');
}


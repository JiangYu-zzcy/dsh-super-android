/** logcat collection: bounded snapshots, crash buffer, or a short live capture. */
import { adbExec, adbShell, spawnCollect, shQuote } from './adb.js';

const RANK = { V: 0, D: 1, I: 2, W: 3, E: 4, F: 5 };

function clipLine(line, max = 260) {
  const s = String(line).replace(/\r$/, '');
  return s.length > max ? s.slice(0, max) + '…' : s;
}

export async function collectLogs(hub, serial, args = {}, signal) {
  const wanted = Math.max(1, Math.min(200, Math.floor(args.lines ?? 60)));
  const level = String(args.level || 'V').toUpperCase();
  const minRank = RANK[level] ?? 0;
  const crash = args.crash === true;
  const durationSec = Math.max(0, Math.min(30, Number(args.durationSec) || 0));
  let regex;
  if (args.filter) {
    try { regex = new RegExp(String(args.filter), 'i'); }
    catch (e) { throw new Error('invalid filter regex: ' + String(e && e.message || e)); }
  }
  let pid;
  if (args.app) {
    const app = String(args.app).trim();
    if (!/^[A-Za-z0-9_.]+$/.test(app)) throw new Error('app must be a package name like com.example.app');
    const p = await adbShell(hub.bin, serial, 'pidof ' + shQuote(app), { timeoutMs: 6000, signal });
    const first = p.stdout.trim().split(/\s+/)[0];
    if (!first || !/^\d+$/.test(first)) {
      return { text: '应用 ' + app + ' 当前未运行（pidof 为空），没有按进程过滤的日志。可去掉 app 或先启动应用。', count: 0 };
    }
    pid = first;
  }
  const argsBase = ['-s', serial, 'logcat', '-v', 'threadtime'];
  let raw = '';
  if (durationSec > 0) {
    argsBase.push('-T', '1');
    if (crash) argsBase.push('-b', 'crash');
    if (pid) argsBase.push('--pid', pid);
    const r = await spawnCollect(hub.bin, argsBase, { timeoutMs: durationSec * 1000 + 800, signal });
    raw = r.stdout;
  } else {
    argsBase.push('-d');
    if (crash) argsBase.push('-b', 'crash');
    if (pid) argsBase.push('--pid', pid);
    else if (args.buffer && ['main', 'system', 'crash', 'events', 'radio', 'all'].includes(args.buffer)) argsBase.push('-b', String(args.buffer));
    const tail = Math.min(2000, wanted * 8 + 80);
    argsBase.push('-t', String(tail));
    const r = await adbExec(hub.bin, serial, argsBase, { timeoutMs: 12000, signal });
    if (r.code !== 0 && (r.stdout || '').trim() === '') throw new Error('logcat failed: ' + (r.stderr || r.stdout || '').trim().slice(0, 200));
    raw = r.stdout;
  }
  const all = raw.replace(/\r/g, '').split('\n').filter((l) => l.trim() !== '');
  const kept = [];
  let scanned = 0;
  for (const line of all) {
    scanned++;
    const m = /^\d\d-\d\d\s+\d\d:\d\d:\d\d\.\d+\s+([VDIWEF])\/([^()\s]+)\(\s*\d+\):\s?(.*)$/.exec(line);
    if (m) {
      const rank = RANK[m[1]] ?? 0;
      if (!crash && rank < minRank) continue;
      if (regex && !regex.test(line)) continue;
      kept.push(clipLine(line));
    } else if (!regex || regex.test(line)) {
      kept.push(clipLine(line));
    }
  }
  const shown = kept.slice(-wanted);
  const mode = durationSec > 0 ? 'live ' + durationSec + 's' : (crash ? 'crash buffer' : 'snapshot');
  const head = 'logcat ' + mode + (args.app ? ' app=' + args.app + (pid ? ' pid=' + pid : '') : '') + (level !== 'V' ? ' level>=' + level : '') + (args.filter ? ' /' + args.filter + '/' : '') + ' — ' + shown.length + ' lines' + (kept.length > shown.length ? ' (last ' + shown.length + ' of ' + kept.length + ')' : '');
  return { text: head + '\n' + (shown.length ? shown.join('\n') : '(no matching lines)'), count: shown.length, pid, scanned };
}


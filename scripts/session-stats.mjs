/** 汇总一个 DSH 会话目录（session.v4.jsonl.zstd）的模型调用、token 用量与工具调用次数。 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

export function decodeSessionFile(file) {
  const b = fs.readFileSync(file);
  const magic = Buffer.from([0x28, 0xb5, 0x2f, 0xfd]);
  let offs = []; let i = 0;
  while ((i = b.indexOf(magic, i)) >= 0) { offs.push(i); i += 4; }
  let out = '';
  for (const o of offs) { try { out += zlib.zstdDecompressSync(b.slice(o)).toString('utf8'); } catch (e) {} }
  const raw = [];
  for (const l of out.split('\n')) { if (!l.trim()) continue; try { raw.push(JSON.parse(l)); } catch (e) {} }
  // 多帧扫描会产生重叠事件，按 seq 去重（同一 seq 只保留最后一次）
  const bySeq = new Map(); let anon = 0;
  for (const ev of raw) { const k = (typeof ev.seq === 'number') ? ev.seq : ('anon-' + (anon)); if (typeof ev.seq !== 'number') anon++; bySeq.set(k, ev); }
  return [...bySeq.values()].sort((a, b) => (a.seq ?? -1) - (b.seq ?? -1));
}

export function summarizeSession(events) {
  const total = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, totalTokens: 0 };
  const tools = {};
  let modelCalls = 0; let toolCalls = 0; let turns = 0; let steps = 0;
  const texts = [];
  let firstTime = Infinity, lastTime = 0;
  for (const ev of events) {
    if (typeof ev.time === 'number') { firstTime = Math.min(firstTime, ev.time); lastTime = Math.max(lastTime, ev.time); }
    if (ev.type === 'turn/start') turns++;
    if (ev.type === 'step/start') steps++;
    if (ev.type === 'assistant/message') {
      modelCalls++;
      const u = ev.data && ev.data.usage;
      if (u) for (const k of Object.keys(total)) if (typeof u[k] === 'number') total[k] += u[k];
      const content = (ev.data && ev.data.message && ev.data.message.content) || [];
      for (const c of content) {
        if (c.type === 'tool-call') { toolCalls++; const n = c.name || '?'; tools[n] = (tools[n] || 0) + 1; }
        else if (c.type === 'text') texts.push(c.text || '');
      }
    }
  }
  const lastText = texts.length ? texts[texts.length - 1] : '';
  return { modelCalls, toolCalls, tools, turns, steps, total, elapsedMs: Number.isFinite(firstTime) ? lastTime - firstTime : 0, firstAt: Number.isFinite(firstTime) ? firstTime : 0, lastAt: lastTime, finalText: lastText };
}

export function findSessionDir(id) {
  const sessionsRoot = path.join(os.homedir(), '.dsh', 'sessions');
  for (const ws of fs.readdirSync(sessionsRoot)) {
    const dir = path.join(sessionsRoot, ws);
    if (!fs.statSync(dir).isDirectory()) continue;
    for (const cand of [id, 'session-' + id]) {
      const p = path.join(dir, cand); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) return p;
    }
  }
  throw new Error('session not found: ' + id);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const idOrDir = process.argv[2];
  if (!idOrDir) { console.error('usage: node scripts/session-stats.mjs <session-id|dir> [out.json]'); process.exit(2); }
  const dir = fs.existsSync(path.join(idOrDir, 'session.v4.jsonl.zstd')) ? idOrDir : findSessionDir(idOrDir);
  const events = decodeSessionFile(path.join(dir, 'session.v4.jsonl.zstd'));
  const summary = summarizeSession(events);
  summary.sessionId = path.basename(dir).replace(/^session-/, '');
  summary.dir = dir;
  if (process.argv[3]) fs.writeFileSync(process.argv[3], JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
}

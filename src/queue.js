/**
 * Cross-session / cross-process FIFO queue per Android device.
 *
 * Every tool operation writes a ticket file into ~/.dsh/dsh-super-android/queues/<device>/.
 * Tickets are named by acquisition timestamp + pid + random suffix; only the lexicographically
 * smallest ticket may run. Running/waiting owners heartbeat their ticket mtime every 1.5s, and
 * tickets whose heartbeat stops for >8s are removed as stale.
 */
import { mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { DATA_DIR } from './config.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const HEARTBEAT_MS = 1500;
const STALE_MS = 8000;
const POLL_MS = 70;

function deviceDir(root, serial) {
  const safe = String(serial || 'unknown').replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 48);
  const hash = createHash('sha1').update(String(serial || 'unknown')).digest('hex').slice(0, 8);
  return join(root, safe + '-' + hash);
}

function readTickets(dir) {
  let names = [];
  try { names = readdirSync(dir).filter((n) => n.endsWith('.json')); } catch { return []; }
  const now = Date.now();
  const out = [];
  for (const name of names.sort()) {
    const file = join(dir, name);
    try {
      const st = statSync(file);
      if (now - st.mtimeMs > STALE_MS) { try { unlinkSync(file); } catch {} continue; }
      let data = {};
      try { data = JSON.parse(readFileSync(file, 'utf8')); } catch {}
      out.push({ name, file, mtimeMs: st.mtimeMs, data });
    } catch {}
  }
  return out;
}

export class DeviceQueue {
  constructor(options = {}) {
    this.root = options.root || join(DATA_DIR, 'queues');
    this.instanceId = options.instanceId || ('inst-' + process.pid);
    this.onChange = typeof options.onChange === 'function' ? options.onChange : () => {};
    this.log = options.log || (() => {});
  }

  dirFor(serial) { return deviceDir(this.root, serial); }

  /** Synchronous snapshot used by status/control/device-list output. */
  info(serial) {
    const tickets = readTickets(this.dirFor(serial));
    if (tickets.length === 0) return { active: null, waiting: 0, queued: [] };
    const head = tickets[0];
    const startedAt = Number(head.data.startedAt) || head.mtimeMs;
    return {
      active: { label: head.data.label || '操作', owner: head.data.owner || '', elapsedMs: Math.max(0, Date.now() - startedAt), pid: head.data.pid },
      waiting: Math.max(0, tickets.length - 1),
      queued: tickets.slice(1).map((t) => ({ label: t.data.label || '操作', owner: t.data.owner || '', waitedMs: Math.max(0, Date.now() - (Number(t.data.enqueuedAt) || t.mtimeMs)), pid: t.data.pid })),
    };
  }

  /** Serial numbers that currently have queue activity. */
  busySerials() {
    let dirs = [];
    try { dirs = readdirSync(this.root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch { return []; }
    const out = [];
    for (const d of dirs) {
      try {
        const files = readdirSync(join(this.root, d)).filter((n) => n.endsWith('.json'));
        if (files.length === 0) continue;
        let data = {};
        try { data = JSON.parse(readFileSync(join(this.root, d, files.sort()[0]), 'utf8')); } catch {}
        if (data.serial) out.push(data.serial);
      } catch {}
    }
    return out;
  }

  async run(serial, label, fn, signal, meta = {}) {
    const dir = this.dirFor(serial);
    mkdirSync(dir, { recursive: true });
    if (signal?.aborted) throw new Error('操作已取消（排队前）');
    const enqueuedAt = Date.now();
    const ticketName = String(enqueuedAt).padStart(16, '0') + '-' + String(process.pid) + '-' + randomBytes(4).toString('hex') + '.json';
    const ticketFile = join(dir, ticketName);
    const ticket = { serial, label: label || '操作', owner: meta.owner || '', pid: process.pid, instanceId: this.instanceId, enqueuedAt, startedAt: 0 };
    writeFileSync(ticketFile, JSON.stringify(ticket), 'utf8');
    const heartbeat = setInterval(() => { try { const n = Date.now(); utimesSync(ticketFile, n, n); } catch {} }, HEARTBEAT_MS);
    if (typeof heartbeat.unref === 'function') heartbeat.unref();
    let finished = false;
    const cleanup = () => {
      if (finished) return;
      finished = true;
      clearInterval(heartbeat);
      try { unlinkSync(ticketFile); } catch {}
      try { this.onChange(serial); } catch {}
    };
    let onAbort;
    try {
      let ahead = 0;
      for (;;) {
        if (signal?.aborted) throw new Error('排队等待时已取消（' + ticket.label + '）');
        const tickets = readTickets(dir);
        const mineIndex = tickets.findIndex((t) => t.name === ticketName);
        if (mineIndex === 0) break;
        if (mineIndex > 0) ahead = mineIndex;
        else { try { const n = Date.now(); utimesSync(ticketFile, n, n); } catch {} }
        await new Promise((resolve, reject) => {
          const timer = setTimeout(resolve, POLL_MS);
          onAbort = () => { clearTimeout(timer); reject(new Error('排队等待时已取消（' + ticket.label + '）')); };
          if (signal) signal.addEventListener('abort', onAbort, { once: true });
        }).finally(() => { if (signal && onAbort) { try { signal.removeEventListener('abort', onAbort); } catch {} } });
      }
      ticket.startedAt = Date.now();
      try { writeFileSync(ticketFile, JSON.stringify(ticket), 'utf8'); } catch {}
      try { this.onChange(serial); } catch {}
      const value = await fn();
      return { value, waitedMs: ticket.startedAt - enqueuedAt, ahead };
    } finally {
      cleanup();
    }
  }
}

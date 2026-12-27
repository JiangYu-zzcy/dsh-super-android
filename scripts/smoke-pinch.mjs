
import { AndroidHub } from '../src/hub.js';
import { ConfigStore } from '../src/config.js';
import os from 'node:os'; import path from 'node:path'; import fs from 'node:fs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = path.join(os.tmpdir(), 'dsa-pinch-' + Date.now() + '.json');
const hub = new AndroidHub({ store: new ConfigStore({ file: tmp }), picksFile: path.join(os.tmpdir(), 'dsa-pinch-picks-' + Date.now() + '.json') });
const row = await hub.pickDevice(); const serial = row.serial;
const ev = [];
const off = hub.addViewer(serial, (e) => ev.push(e), { animate: true });
// pinch on the current settings screen (does not change the list; zoom in is a no-op there)
const t0 = Date.now();
const r = await hub.pinch(serial, { direction: 'in', durationMs: 300 }, undefined, { motion: true });
console.log('pinch ok', JSON.stringify(r), 'took', Date.now() - t0, 'ms');
const kinds = ev.filter(e => e.type === 'action').map(e => e.action.kind + (e.action.mode ? ':' + e.action.mode : ''));
console.log('action events:', kinds.join(' | '));
console.log('has cursor mode zoom:', ev.some(e => e.type === 'action' && e.action.kind === 'cursor' && e.action.mode === 'zoom'), 'pinch event:', ev.some(e => e.type === 'action' && e.action.kind === 'pinch' && e.action.direction === 'in'));
await sleep(500);
off(); hub.stopMirror(serial); hub.dispose();
try { fs.unlinkSync(tmp); } catch {}
process.exit(0);

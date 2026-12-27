
import { AndroidHub } from '../src/hub.js';
import { ConfigStore } from '../src/config.js';
import os from 'node:os'; import path from 'node:path'; import fs from 'node:fs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmpCfg = path.join(os.tmpdir(), 'dsa-keeper-cfg-' + Date.now() + '.json');
const hub = new AndroidHub({ store: new ConfigStore({ file: tmpCfg }) });
const row = await hub.pickDevice();
const serial = row.serial;
const events = [];
const off = hub.addViewer(serial, (e) => events.push(e), { animate: true });
console.log('keeper started', hub.keepers.has(serial), 'touchWatcher', hub.getControlState(serial).touchWatch, 'hasMotionViewer', hub.hasMotionViewer(serial));
// initial silent prefetch expected
let t0 = Date.now();
for (let i = 0; i < 40 && !hub.snaps.get(serial); i++) await sleep(150);
const s1 = hub.snaps.get(serial);
console.log('initial silent snapshot after', Date.now() - t0, 'ms', Boolean(s1), s1 && s1.candidates.length, 'stale', s1 && s1.stale);
// fast inspect using the silently warmed snapshot
const cand = s1.candidates.find(e => e.label || e.clickable) || s1.candidates[0];
const cx = (cand.bounds[0] + cand.bounds[2]) / 2, cy = (cand.bounds[1] + cand.bounds[3]) / 2;
t0 = Date.now();
const ins = await hub.inspectAt(serial, { x: cx * 488 / s1.display.width, y: cy * 1080 / s1.display.height, streamWidth: 488, streamHeight: 1080 });
console.log('inspect fast:', ins.fast, 'took', Date.now() - t0, 'ms, pick', ins.pick && ins.pick.token, ins.pick && ins.pick.label);
// manual interaction marks stale -> warm refresh should restore freshness silently
const at1 = hub.snaps.get(serial).at;
hub.markStale(serial);
console.log('after markStale: stale', hub.snaps.get(serial).stale, 'events stale', events.filter(e => e.type === 'snapshot' && e.stale === true).length);
for (let i = 0; i < 40; i++) { await sleep(200); const s = hub.snaps.get(serial); if (!s.stale && s.at !== at1) break; }
const s2 = hub.snaps.get(serial);
console.log('silent warm refresh restored fresh:', !s2.stale, 'new snapshot at moved', s2.at !== at1, 'fresh events', events.filter(e => e.type === 'snapshot' && e.stale === false).length);
// keeper periodic refresh after ~4.5s freshness threshold: wait up to 9s
const at2 = s2.at;
for (let i = 0; i < 55; i++) { await sleep(200); const s = hub.snaps.get(serial); if (!s.stale && s.at !== at2) break; }
console.log('keeper periodic refresh:', hub.snaps.get(serial).at !== at2, 'in', Date.now() - (t0 + 0), 'ms-ish; keepers=', hub.keepers.size);
// viewer count 0 stops keeper
off();
await sleep(200);
console.log('after unsubscribe keeper stopped:', !hub.keepers.has(serial));
// motion viewer logic with a controlled fake viewer
const events2 = [];
const off2 = hub.addViewer(serial, (e) => events2.push(e), { animate: true });
hub.pause(serial, 'user');
let paused = '';
try { await hub.runSteps(serial, [{ op: 'sleep', ms: 10 }], { observe: false }); } catch (e) { paused = e.code; }
console.log('paused run rejected:', paused, 'control', JSON.stringify({ p: hub.getControlState(serial).paused }));
hub.resume(serial);
const tRun = Date.now();
const r = await hub.runSteps(serial, [{ op: 'sleep', ms: 300 }, { op: 'sleep', ms: 200 }], { observe: false });
console.log('sleep batch ok:', r.ok, 'completed', r.completed, 'elapsed', Date.now() - tRun, 'events:', [...new Set(events2.map(e => e.type + ':' + (e.action && e.action.kind || '')))].join(' | '));
off2();
hub.dispose();
try { fs.unlinkSync(tmpCfg); } catch {}
process.exit(0);

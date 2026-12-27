
import { AndroidHub } from '../src/hub.js';
import { ConfigStore } from '../src/config.js';
import { formatSnapshot } from '../src/snapshot.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmpCfg = path.join(os.tmpdir(), 'dsa-test-config-' + Date.now() + '.json');
const store = new ConfigStore({ file: tmpCfg });
const hub = new AndroidHub({ store, log: (m) => console.log('[hub]', m) });
const row = await hub.pickDevice();
const serial = row.serial;
console.log('device', row.model, serial);
const events = [];
const off = hub.addViewer(serial, (e) => events.push(e), { animate: true });
await sleep(600);
console.log('control after viewer', JSON.stringify(hub.getControlState(serial)));
// open settings with motion through withControl
let t0 = Date.now();
await hub.withControl(serial, '快捷跳转', (token) => hub.open(serial, { target: 'settings' }, undefined, { motion: true, token }), undefined);
console.log('open settings took', Date.now() - t0);
await sleep(500);
const obs = await hub.observe(serial);
console.log('observe text len', obs.text.length, 'app', obs.snapshot.app.component);
const disp = obs.snapshot.display;
const cand = obs.snapshot.candidates.find((e) => (e.text || '').includes('搜索系统设置项')) || obs.snapshot.candidates.find((e) => e.label);
const sw = 488, sh = 1080;
t0 = Date.now();
const ins = await hub.inspectAt(serial, { x: (cand.bounds[0] + cand.bounds[2]) / 2 * sw / disp.width, y: (cand.bounds[1] + cand.bounds[3]) / 2 * sh / disp.height, streamWidth: sw, streamHeight: sh });
console.log('inspect took', Date.now() - t0, 'ms fast', ins.fast, 'pick', ins.pick && ins.pick.token, ins.pick && ins.pick.modelText, 'label', ins.pick && ins.pick.label);
const resolved = await hub.resolveLocator(serial, { ref: ins.pick.token });
console.log('pick resolved -> ref', resolved.element.ref, 'label', resolved.element.label, 'remapped', resolved.remapped);
console.log('pick detail:\n' + hub.pickDetail(resolved.pick));
// pause / resume during a batch
const batchP = hub.runSteps(serial, [
  { op: 'tap', ref: ins.pick.token },
  { op: 'sleep', ms: 600 },
  { op: 'sleep', ms: 500 },
  { op: 'key', key: 'home' },
  { op: 'sleep', ms: 300 },
], { observe: true });
await sleep(350);
hub.noteUserActivity(serial, 'touch');
await sleep(700);
const c1 = hub.getControlState(serial);
console.log('after user touch: paused', c1.paused, 'reason', c1.reason, 'by', c1.pausedBy, 'busy', c1.busy, 'step', c1.currentStep);
await sleep(500);
console.log('still paused, batch settled?', (await Promise.race([batchP.then(() => 'settled'), sleep(50).then(() => 'pending')])));
const tResume = Date.now();
const cres = hub.resume(serial);
console.log('resume dispatched', cres.paused);
const batch = await batchP;
console.log('batch after resume:', JSON.stringify({ ok: batch.ok, completed: batch.completed, total: batch.total, elapsedMs: batch.elapsedMs, interrupted: batch.interrupted, paused: batch.paused }));
console.log('steps:', batch.steps.map((s) => s.n + ':' + s.ok + ':' + s.note.slice(0, 40)).join(' | '));
// stop interrupt
const batch2P = hub.runSteps(serial, [ { op: 'sleep', ms: 2500 }, { op: 'sleep', ms: 500 }, { op: 'key', key: 'home' } ], { observe: false });
await sleep(400);
hub.stop(serial);
const b2 = await batch2P;
console.log('stop batch:', JSON.stringify({ ok: b2.ok, completed: b2.completed, interrupted: b2.interrupted, elapsedMs: b2.elapsedMs }));
// new batch while paused rejects
hub.pause(serial, 'user', 'panel');
let rejected = '';
try { await hub.runSteps(serial, [{ op: 'sleep', ms: 10 }], { observe: false }); } catch (e) { rejected = e.code + ' ' + e.message.slice(0, 60); }
console.log('paused new call:', rejected);
hub.resume(serial);
// perf recording
await hub.open(serial, { target: 'settings' }).catch(() => {});
const started = await hub.perf.start(serial, { app: 'com.android.settings', intervalMs: 1000 });
console.log('perf started', started.id, started.meta.intervalMs);
await sleep(4500);
const stopped = await hub.perf.stop(serial, { id: started.id });
console.log('perf summary:', JSON.stringify(stopped.summary));
const s0 = stopped.samples[Math.max(1, stopped.samples.length - 2)];
console.log('sample keys:', s0 && Object.keys(s0).join(','));
console.log('sample:', JSON.stringify({ fps: s0.fps, jank: s0.jankPct, cpu: s0.cpuPct, gpu: s0.gpuPct, pss: s0.pssKB, rss: s0.rssKB, frameP90: s0.frameP90, gpuP50: s0.gpuP50, temp: s0.cpuTemp, battTemp: s0.batteryTemp, threads: s0.threads, top: s0.threadsTop }));
console.log('samples', stopped.samples.map((s) => ({ t: s.t - stopped.meta.startedAt, fps: s.fps, cpu: s.cpuPct, gpu: s.gpuPct, pss: s.pssKB, running: s.running })));
const st = await hub.perf.stackSnapshot(serial, { app: 'com.android.settings', id: started.id });
console.log('stack:', st.ok, st.message, 'topThreads', st.threadsCpu.slice(0, 3).map((t) => t.name + ':' + t.cpuTicks).join(','));
// pick listing + ref tool surrogate
console.log('picks recent', hub.listPicks({ serial, limit: 5 }).map((p) => p.token + ' ' + p.label));
// motion events summary
const acts = events.filter((e) => e.type === 'action').map((e) => e.action.kind);
console.log('action events:', acts.length, [...new Set(acts)].join(','), 'sequence tail:', acts.slice(-8).join(','));
await hub.key(serial, 'home').catch(() => {});
await sleep(300);
off();
hub.dispose();
try { fs.unlinkSync(tmpCfg); } catch {}
process.exit(0);

/** HTTP routes for the Android assistant panel: devices, mirror stream, control/events, picks, config, perf records, logs, wireless. */
import { isIP } from 'node:net';
import { normalizeKey } from './hub.js';
import { CONFIG_FILE, normalizeConfig, RECORDS_DIR } from './config.js';

export const ROUTE_PREFIX = '/_dsh/dsh-super-android';
const MAX_BODY = 1024 * 1024;

function isLoopback(remote) {
  if (remote == null || remote === '') return true; // Desktop IPC bridge / test sockets
  if (remote === '::1') return true;
  const m = /^::ffff:(\d+)\.(\d+)\.(\d+)\.(\d+)$/i.exec(remote);
  if (m) return Number(m[1]) === 127;
  if (isIP(remote) === 4) return remote.startsWith('127.');
  return false;
}

function sendJson(res, status, body) {
  if (res.headersSent) { try { res.end(); } catch {} return; }
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}
const ok = (res, body) => sendJson(res, 200, { ok: true, ...body });
const fail = (res, status, message) => sendJson(res, status, { ok: false, error: { message } });

function readJson(req) {
  return new Promise((resolve) => {
    const chunks = [];
    let size = 0;
    let done = false;
    req.on('data', (d) => {
      if (done) return;
      size += d.length;
      if (size > MAX_BODY) { done = true; req.pause(); resolve(null); return; }
      chunks.push(d);
    });
    req.on('end', () => {
      if (done) return;
      done = true;
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        if (text.trim() === '') { resolve({}); return; }
        const parsed = JSON.parse(text);
        resolve(parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null);
      } catch { resolve(null); }
    });
    req.on('error', () => resolve(null));
  });
}

function writeFrame(res, type, pts, payload) {
  const head = Buffer.alloc(16);
  head.writeUInt32BE(type, 0);
  head.writeBigUInt64BE(BigInt(Math.max(0, Math.trunc(pts || 0))), 4);
  head.writeUInt32BE(payload.length, 12);
  res.write(head);
  if (payload.length > 0) res.write(payload);
}

function snapshotInfo(hub, serial) {
  const snap = hub.snaps.get(serial);
  if (!snap) return null;
  return { at: snap.at, hash: snap.hash, app: snap.app, stale: Boolean(snap.stale), display: snap.display, candidates: snap.candidates.length };
}

export function mountRoutes(webServer, hub) {
  const activeCleanups = new Set();
  const unregister = webServer.register({
    kind: 'prefix',
    path: ROUTE_PREFIX,
    handler: async (req, res) => {
      try {
        if (!isLoopback(req.socket?.remoteAddress)) { fail(res, 403, '只允许本机访问'); return; }
        const url = new URL(req.url ?? '/', 'http://127.0.0.1');
        const sub = url.pathname.slice(ROUTE_PREFIX.length) || '/';
        const method = (req.method ?? 'GET').toUpperCase();
        if (method === 'POST') {
          const origin = req.headers.origin;
          const host = req.headers.host;
          if (typeof origin === 'string' && typeof host === 'string' && host !== '') {
            try { if (new URL(origin).host.toLowerCase() !== host.toLowerCase()) { fail(res, 403, '跨源请求被拒绝'); return; } }
            catch { fail(res, 403, '非法 Origin'); return; }
          }
          if (req.headers['sec-fetch-site'] === 'cross-site') { fail(res, 403, '跨站请求被拒绝'); return; }
        }
        let body = {};
        if (method === 'POST') {
          body = await readJson(req);
          if (body == null) { fail(res, 413, '请求体过大或不是合法 JSON 对象'); return; }
        }
        const q = (name) => url.searchParams.get(name) ?? undefined;
        const serial = body.serial ?? q('serial');

        if (sub === '/devices' && method === 'GET') {
          const devices = await hub.devices();
          ok(res, { ...devices, lastSerial: hub.lastSerial, control: serial ? hub.getControlState(serial) : undefined });
          return;
        }

        // ----- live event stream (SSE): control state, action animation cues, snapshot/perf notifications -----
        if (sub === '/events' && method === 'GET') {
          if (!serial) { fail(res, 400, '缺少 serial'); return; }
          res.writeHead(200, {
            'content-type': 'text/event-stream; charset=utf-8',
            'cache-control': 'no-store, no-transform',
            'x-accel-buffering': 'no',
            'connection': 'keep-alive',
          });
          if (typeof res.flushHeaders === 'function') res.flushHeaders();
          try { res.socket?.setNoDelay?.(true); } catch {}
          let closed = false;
          const send = (evt) => {
            if (closed) return;
            try { res.write('data: ' + JSON.stringify(evt) + '\n\n'); } catch { cleanup(); }
          };
          const off = hub.addViewer(serial, (evt) => {
            if (evt.serial && evt.serial !== serial) return;
            if (evt.type === 'snapshot' || evt.type === 'control' || evt.type === 'action' || evt.type === 'perf' || evt.type === 'perf-sample' || evt.type === 'user-touch' || evt.type === 'picks' || evt.type === 'mirror' || evt.type === 'config') send(evt);
          }, { animate: q('animate') === '1' });
          // A data ping (not an SSE comment) lets the client watchdog detect a dead or half-open connection.
          const heartbeat = setInterval(() => { send({ type: 'ping', ts: Date.now() }); }, 5000);
          function cleanup() {
            if (closed) return;
            closed = true;
            activeCleanups.delete(cleanup);
            clearInterval(heartbeat);
            try { off(); } catch {}
            try { res.end(); } catch {}
          }
          activeCleanups.add(cleanup);
          req.on('close', cleanup);
          req.on('error', cleanup);
          res.on('error', cleanup);
          res.on('close', cleanup);
          send({ type: 'hello', serial, hubId: hub.instanceId, control: hub.getControlState(serial), snapshot: snapshotInfo(hub, serial), config: hub.config, ts: Date.now() });
          return;
        }

        // ----- control gate: pause / resume / stop -----
        if (sub === '/control' && method === 'GET') {
          if (!serial) { fail(res, 400, '缺少 serial'); return; }
          ok(res, { control: hub.getControlState(serial) });
          return;
        }
        if (sub === '/control' && method === 'POST') {
          if (!serial) { fail(res, 400, '缺少 serial'); return; }
          const action = String(body.action || '');
          await hub.pickDevice(serial);
          let control;
          if (action === 'pause') control = hub.pause(serial, body.reason === 'user' ? 'user' : String(body.reason || 'user'), 'panel');
          else if (action === 'resume') control = hub.resume(serial);
          else if (action === 'stop') control = hub.stop(serial);
          else { fail(res, 400, 'action 必须是 pause / resume / stop'); return; }
          ok(res, { control });
          return;
        }

        // ----- settings -----
        if (sub === '/config' && method === 'GET') {
          ok(res, { config: hub.config, defaults: normalizeConfig({}), path: CONFIG_FILE });
          return;
        }
        if (sub === '/config' && method === 'POST') {
          const patch = body.config && typeof body.config === 'object' ? body.config : body;
          const cleaned = { ...patch };
          delete cleaned.serial;
          const config = hub.updateConfig(cleaned);
          ok(res, { config, defaults: normalizeConfig({}), path: CONFIG_FILE });
          return;
        }
        if (sub === '/config/reset' && method === 'POST') {
          const config = hub.store.reset();
          ok(res, { config, defaults: normalizeConfig({}), path: CONFIG_FILE });
          return;
        }

        // ----- mirror stream -----
        if (sub === '/stream' && method === 'GET') {
          if (!serial) { fail(res, 400, '缺少 serial'); return; }
          const row = await hub.pickDevice(serial);
          let session;
          try {
            session = await hub.mirror(row.serial);
          } catch (e) {
            sendJson(res, 502, { ok: false, error: { message: String(e && e.message || e) } });
            return;
          }
          res.writeHead(200, {
            'content-type': 'application/x-dsh-super-android-stream',
            'cache-control': 'no-store, no-transform',
            'x-accel-buffering': 'no',
            'connection': 'keep-alive',
          });
          if (typeof res.flushHeaders === 'function') res.flushHeaders();
          try { res.socket?.setNoDelay?.(true); } catch {}
          let closed = false;
          const writeMeta = (meta) => { if (!closed) writeFrame(res, 0, 0, Buffer.from(JSON.stringify(meta), 'utf8')); };
          const sendFrame = (frame) => {
            if (closed) return;
            session.touchViewer();
            if (res.writableLength > 3_500_000 && frame.key !== true) return; // drop deltas under backpressure; the next IDR recovers
            writeFrame(res, 1, frame.pts, frame.data);
          };
          writeMeta(session.meta);
          for (const f of session.replayGop()) sendFrame(f);
          const offFrame = session.onFrame(sendFrame);
          const offMeta = session.onMeta(writeMeta);
          const cleanup = () => {
            if (closed) return;
            closed = true;
            activeCleanups.delete(cleanup);
            clearInterval(heartbeat);
            clearInterval(viewer);
            offFrame();
            offMeta();
            offDead();
            try { res.end(); } catch {}
          };
          activeCleanups.add(cleanup);
          const offDead = session.onDead((reason) => {
            if (closed) return;
            try { writeFrame(res, 3, 0, Buffer.from(String(reason), 'utf8')); } catch {}
            cleanup();
          });
          const heartbeat = setInterval(() => {
            if (closed) return;
            if (res.writableLength < 32_000) { try { writeFrame(res, 2, 0, Buffer.alloc(0)); } catch { cleanup(); } }
          }, 1000);
          const viewer = setInterval(() => session.touchViewer(), 5000);
          session.touchViewer();
          req.on('close', cleanup);
          req.on('error', cleanup);
          res.on('error', cleanup);
          res.on('close', cleanup);
          return;
        }
        if (sub === '/mirror' && method === 'POST') {
          const row = await hub.pickDevice(serial);
          const session = await hub.mirror(row.serial, undefined);
          ok(res, { meta: session.meta, device: row });
          return;
        }
        if (sub === '/mirror/stop' && method === 'POST') {
          if (!serial) { fail(res, 400, '缺少 serial'); return; }
          hub.stopMirror(serial);
          ok(res, {});
          return;
        }

        // ----- manual interaction (user always wins; pauses a running AI operation) -----
        if (sub === '/touch' && method === 'POST') {
          if (!serial) { fail(res, 400, '缺少 serial'); return; }
          const session = hub.sessions.get(serial);
          if (!session || !session.running) { fail(res, 409, '投屏未启动，请重新连接设备'); return; }
          const x = Number(body.x); const y = Number(body.y);
          if (!Number.isFinite(x) || !Number.isFinite(y)) { fail(res, 400, 'x/y 必须是数字'); return; }
          const p = String(body.p || 'tap');
          hub.noteUserActivity(serial, 'panel');
          if (p === 'tap') session.tapStream(x, y);
          else if (p === 'down') session.injectTouch(x, y, 0);
          else if (p === 'move') session.injectTouch(x, y, 2);
          else if (p === 'up') session.injectTouch(x, y, 1);
          else if (p === 'scroll') session.scroll(x, y, Number(body.dx) || 0, Number(body.dy) || 0);
          else { fail(res, 400, 'p 必须是 tap/down/move/up/scroll'); return; }
          session.touchViewer();
          hub.markStale(serial);
          ok(res, {});
          return;
        }
        if (sub === '/key' && method === 'POST') {
          if (!serial) { fail(res, 400, '缺少 serial'); return; }
          let code;
          try { code = normalizeKey(body.key); } catch (e) { fail(res, 400, String(e && e.message || e)); return; }
          hub.noteUserActivity(serial, 'panel');
          const session = hub.sessions.get(serial);
          if (session && session.running && typeof code === 'number') session.tapKey(code);
          else await hub.key(serial, body.key);
          hub.markStale(serial);
          ok(res, {});
          return;
        }
        if (sub === '/text' && method === 'POST') {
          if (!serial) { fail(res, 400, '缺少 serial'); return; }
          const text = typeof body.text === 'string' ? body.text : '';
          if (text === '') { fail(res, 400, 'text 不能为空'); return; }
          hub.noteUserActivity(serial, 'panel');
          const session = hub.sessions.get(serial);
          if (session && session.running) {
            session.injectText(text);
            hub.markStale(serial);
          } else {
            await hub.typeText(serial, { text });
          }
          ok(res, {});
          return;
        }
        if (sub === '/open' && method === 'POST') {
          const row = await hub.pickDevice(serial);
          hub.noteUserActivity(row.serial, 'panel');
          const r = await hub.open(row.serial, { target: body.target, package: body.package, activity: body.activity, url: body.url, action: body.action, data: body.data, waitMs: body.waitMs });
          ok(res, { summary: r.summary, foreground: r.foreground });
          return;
        }

        // ----- picker: cached, instant inspect + short pick ids -----
        if (sub === '/inspect' && method === 'POST') {
          const row = await hub.pickDevice(serial);
          const r = await hub.inspectAt(row.serial, { x: Number(body.x) || 0, y: Number(body.y) || 0, streamWidth: Number(body.streamWidth) || 0, streamHeight: Number(body.streamHeight) || 0, refresh: body.refresh === true });
          if (!r.ok) { ok(res, { found: false, error: r.error, px: r.px, py: r.py, fast: r.fast === true }); return; }
          const el = r.element;
          ok(res, {
            found: true, reference: r.reference, px: r.px, py: r.py, pick: r.pick, fast: r.fast === true,
            element: { ref: el.ref, role: el.role, label: el.label, text: el.text, desc: el.desc, rid: el.rid, cls: el.cls, bounds: el.bounds },
            app: r.snapshot.app, hash: r.snapshot.hash,
          });
          return;
        }
        if (sub === '/elements' && method === 'GET') {
          const row = await hub.pickDevice(serial);
          const resEls = await hub.elements(row.serial, { refresh: q('refresh') === '1', full: q('full') === '1', filter: q('filter') || '', limit: q('limit') ? Number(q('limit')) : 60 });
          const snap = resEls.snapshot;
          ok(res, {
            app: snap.app, display: snap.display, rotation: snap.rotation, hash: snap.hash, stale: Boolean(snap.stale), cached: resEls.cached === true, at: snap.at,
            elements: resEls.shown.map((el) => ({ ref: el.ref, role: el.role, label: el.label, text: el.text, desc: el.desc, rid: el.rid, cls: el.cls, bounds: el.bounds, clickable: el.clickable, enabled: el.enabled })),
            omitted: resEls.presented.omitted, total: snap.candidates.length,
          });
          return;
        }
        if (sub === '/pick' && method === 'POST') {
          const row = await hub.pickDevice(serial);
          const out = await hub.pickByElement(row.serial, { ref: body.ref, snapHash: body.snapHash });
          ok(res, out);
          return;
        }
        if (sub === '/picks' && method === 'GET') {
          const picks = hub.listPicks({ serial, q: q('q') || '', limit: q('limit') ? Number(q('limit')) : 12 });
          ok(res, { picks });
          return;
        }
        if (sub === '/pick' && method === 'GET') {
          const rec = hub.getPick(q('id'));
          ok(res, { pick: hub.pickSummary(rec), detail: hub.pickDetail(rec), modelText: rec.modelText });
          return;
        }

        // ----- logs -----
        if (sub === '/logs' && method === 'GET') {
          const row = await hub.pickDevice(serial);
          const out = await hub.logs(row.serial, { app: q('app'), level: q('level'), filter: q('filter'), lines: q('lines') ? Number(q('lines')) : (hub.config.logs.lines || 120), crash: q('crash') === '1', durationSec: q('duration') ? Number(q('duration')) : 0 });
          ok(res, { text: out.text });
          return;
        }

        // ----- legacy one-shot perf snapshot + new per-app records -----
        if (sub === '/perf' && method === 'GET') {
          const row = await hub.pickDevice(serial);
          let app = q('app');
          if (!app) { const fg = await hub.foreground(row.serial); app = fg.package; }
          if (!app) { fail(res, 400, '无法确定前台应用，请指定 app'); return; }
          const out = await hub.dev(row.serial, { action: 'perf', app });
          ok(res, { text: out.text, app });
          return;
        }
        if (sub === '/apps' && method === 'GET') {
          const row = await hub.pickDevice(serial);
          const out = await hub.perf.listApps(row.serial);
          ok(res, { ...out });
          return;
        }
        if (sub === '/perf/monitor' && method === 'GET') {
          if (!serial) { fail(res, 400, '缺少 serial'); return; }
          ok(res, { state: hub.perf.state(serial) });
          return;
        }
        if (sub === '/perf/live' && method === 'GET') {
          if (!serial) { fail(res, 400, '缺少 serial'); return; }
          ok(res, hub.perf.live(serial, q('limit') ? Number(q('limit')) : 180));
          return;
        }
        if (sub === '/perf/start' && method === 'POST') {
          const row = await hub.pickDevice(serial);
          const out = await hub.perf.start(row.serial, { app: body.app, intervalMs: body.intervalMs, launch: body.launch !== false });
          ok(res, out);
          return;
        }
        if (sub === '/perf/stop' && method === 'POST') {
          const row = await hub.pickDevice(serial);
          const out = await hub.perf.stop(row.serial, { id: body.id });
          ok(res, out);
          return;
        }
        if (sub === '/perf/records' && method === 'GET') {
          const records = hub.perf.listRecords({ serial });
          ok(res, { records, dir: RECORDS_DIR });
          return;
        }
        if (sub === '/perf/record' && method === 'GET') {
          const rec = hub.perf.getRecord(q('id'));
          ok(res, rec);
          return;
        }
        if (sub === '/perf/record/delete' && method === 'POST') {
          const out = hub.perf.deleteRecord(body.id);
          ok(res, out);
          return;
        }
        if (sub === '/perf/reveal' && method === 'POST') {
          ok(res, hub.perf.revealDir());
          return;
        }
        if (sub === '/perf/stack' && method === 'POST') {
          const row = await hub.pickDevice(serial);
          const out = await hub.perf.stackSnapshot(row.serial, { app: body.app, id: body.id });
          ok(res, { stack: out });
          return;
        }

        // ----- wireless -----
        if (sub === '/wireless' && method === 'GET') {
          const out = await hub.wireless({ action: 'list' });
          ok(res, { text: out.text, devices: out.devices, services: out.services });
          return;
        }
        if (sub === '/wireless/pair' && method === 'POST') {
          const out = await hub.wireless({ action: 'pair', host: body.host, port: body.port, code: body.code, autoConnect: body.autoConnect !== false });
          ok(res, { text: out.text });
          return;
        }
        if (sub === '/wireless/connect' && method === 'POST') {
          const out = await hub.wireless({ action: 'connect', address: body.address, host: body.host, port: body.port });
          ok(res, { text: out.text });
          return;
        }
        if (sub === '/wireless/disconnect' && method === 'POST') {
          const out = await hub.wireless({ action: 'disconnect', address: body.address, device: body.device });
          ok(res, { text: out.text });
          return;
        }
        if (sub === '/keyboard/install' && method === 'POST') {
          const row = await hub.pickDevice(serial);
          const out = await hub.dev(row.serial, { action: 'install-keyboard', switchIme: body.switchIme === true });
          ok(res, { text: out.text });
          return;
        }
        fail(res, 404, '未知接口 ' + method + ' ' + sub);
      } catch (e) {
        if (res.headersSent) { try { res.end(); } catch {} return; }
        fail(res, 400, String(e && e.message || e).slice(0, 1500));
      }
    },
  });
  // On plugin reload/unload, end every live SSE and mirror stream so clients notice and reconnect to the new Host.
  return () => {
    try { unregister(); } catch {}
    for (const cleanup of [...activeCleanups]) { try { cleanup(); } catch {} }
    activeCleanups.clear();
  };
}

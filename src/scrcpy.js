/**
 * scrcpy-server 3.3.4 session for the assistant: one H.264 stream + control channel per device.
 * Protocol facts and field layouts follow the scrcpy protocol and the MIT-licensed
 * dsh-android-pane reference implementation (see THIRD_PARTY_NOTICES.md).
 */
import { spawn } from 'node:child_process';
import { connect as tcpConnect, createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const SERVER_VERSION = '3.3.4';
const REMOTE_JAR = '/data/local/tmp/dsh_super_android_scrcpy.jar';
const ACTION_DOWN = 0;
const ACTION_UP = 1;
const ACTION_MOVE = 2;
const pluginRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SCRCPY_SERVER_PATH = join(pluginRoot, 'assets', 'scrcpy-server-v3.3.4');

function run(adbPath, args, signal, timeoutMs) {
  return new Promise((resolve, reject) => {
    const child = spawn(adbPath, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      try { child.kill('SIGKILL'); } catch {}
      reject(new Error('adb ' + args.slice(0, 3).join(' ') + ' timeout after ' + timeoutMs + 'ms'));
    }, timeoutMs);
    child.stdout?.on('data', (d) => { stdout += d.toString('utf8'); });
    child.stderr?.on('data', (d) => { stderr += d.toString('utf8'); });
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('exit', (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error('adb ' + args.slice(0, 3).join(' ') + ' failed exit=' + code + ' stderr=' + stderr.slice(-300)));
        return;
      }
      resolve({ code: code ?? -1, stdout, stderr });
    });
    if (signal) {
      if (signal.aborted) { try { child.kill('SIGKILL'); } catch {} }
      else signal.addEventListener('abort', () => { try { child.kill('SIGKILL'); } catch {} }, { once: true });
    }
  });
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr != null ? addr.port : 0;
      srv.close(() => (port > 0 ? resolve(port) : reject(new Error('no free local port'))));
    });
    srv.on('error', reject);
  });
}

function readExactly(sock, n, timeoutMs) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let have = 0;
    let timer = null;
    const cleanup = () => {
      if (timer != null) clearTimeout(timer);
      sock.off('readable', onReadable);
      sock.off('end', onEnd);
      sock.off('error', onErr);
    };
    const fail = (e) => { cleanup(); if (timeoutMs != null) sock.destroy(); reject(e); };
    const onReadable = () => {
      try {
        for (;;) {
          const chunk = sock.read();
          if (chunk == null) break;
          chunks.push(chunk);
          have += chunk.length;
          if (have >= n) {
            cleanup();
            const all = Buffer.concat(chunks);
            const rest = all.subarray(n);
            if (rest.length > 0) sock.unshift(rest);
            resolve(all.subarray(0, n));
            return;
          }
        }
      } catch (e) { fail(e); }
    };
    const onEnd = () => fail(new Error('scrcpy connection closed early (needed ' + n + ', got ' + have + ')'));
    const onErr = (e) => fail(e);
    sock.on('readable', onReadable);
    sock.once('end', onEnd);
    sock.once('error', onErr);
    if (timeoutMs != null) timer = setTimeout(() => fail(new Error('read timeout (' + have + '/' + n + ')')), timeoutMs);
    onReadable();
  });
}

/** Split an Annex B byte stream into NAL units (start codes removed, NAL header kept). */
export function splitAnnexB(data) {
  const out = [];
  let i = 0;
  let start = -1;
  while (i < data.length - 2) {
    if (data[i] === 0 && data[i + 1] === 0 && data[i + 2] === 1) {
      const scLen = i > 0 && data[i - 1] === 0 ? 4 : 3;
      const nalStart = i - (scLen - 3);
      if (start >= 0 && nalStart > start) out.push(data.subarray(start, nalStart));
      start = i + 3;
      i += 3;
    } else i++;
  }
  if (start >= 0 && start < data.length) out.push(data.subarray(start));
  return out;
}

export function parseH264AnnexB(data) {
  const nals = splitAnnexB(data);
  let sps = null;
  let pps = null;
  for (const nal of nals) {
    if (nal.length === 0) continue;
    const type = nal[0] & 0x1f;
    if (type === 7 && sps == null) sps = nal;
    if (type === 8 && pps == null) pps = nal;
  }
  if (sps == null) return null;
  const dims = parseSpsSize(sps);
  const hex = (n) => n.toString(16).padStart(2, '0');
  return {
    sps, pps, width: dims.w, height: dims.h,
    codecString: 'avc1.' + hex(sps[1] ?? 0x42) + hex(sps[2] ?? 0x00) + hex(sps[3] ?? 0x1f),
  };
}

function isKeyAccessUnit(data) {
  for (const nal of splitAnnexB(data)) {
    if (nal.length > 0 && (nal[0] & 0x1f) === 5) return true;
  }
  return false;
}

/** Minimal Exp-Golomb SPS reader for coded width/height. */
export function parseSpsSize(sps) {
  try {
    // sps[0] is the NAL header; the SPS RBSP starts at sps[1] (profile_idc, constraint flags, level_idc...).
    const body = sps.subarray(1);
    let bitPos = 0;
    const readBit = () => {
      const byte = body[Math.floor(bitPos / 8)];
      if (byte === undefined) throw new Error('sps eof');
      const bit = (byte >> (7 - (bitPos % 8))) & 1;
      bitPos++;
      return bit;
    };
    const readBits = (n) => { let v = 0; for (let i = 0; i < n; i++) v = (v << 1) | readBit(); return v; };
    const readUe = () => {
      let zeros = 0;
      while (readBit() === 0) { zeros++; if (zeros > 31) throw new Error('sps ue'); }
      return (1 << zeros) - 1 + (zeros > 0 ? readBits(zeros) : 0);
    };
    const readSe = () => { const ue = readUe(); return ue % 2 === 0 ? -(ue / 2) : (ue + 1) / 2; };
    readBits(24);
    readUe();
    const chromaFormatIdc = readUe();
    if (chromaFormatIdc === 3) readBits(1);
    readUe(); readUe(); readBits(1); readBits(1);
    readUe();
    const picOrderCntType = readUe();
    if (picOrderCntType === 0) readUe();
    else if (picOrderCntType === 1) { readBits(1); readSe(); readSe(); const n = readUe(); for (let i = 0; i < n; i++) readSe(); }
    readUe(); readBits(1);
    const picWidthInMbsMinus1 = readUe();
    const picHeightInMapUnitsMinus1 = readUe();
    const frameMbsOnlyFlag = readBits(1);
    if (frameMbsOnlyFlag === 0) readBits(1);
    readBits(1);
    const cropL = readBits(1);
    let crop = { l: 0, r: 0, t: 0, b: 0 };
    if (cropL === 1) crop = { l: readUe(), r: readUe(), t: readUe(), b: readUe() };
    const chromaUnit = chromaFormatIdc === 0 ? 1 : 2;
    const width = (picWidthInMbsMinus1 + 1) * 16 - (crop.l + crop.r) * chromaUnit;
    const height = (2 - frameMbsOnlyFlag) * (picHeightInMapUnitsMinus1 + 1) * 16 - (crop.t + crop.b) * chromaUnit * (2 - frameMbsOnlyFlag);
    return { w: width, h: Math.max(16, height) };
  } catch { return { w: 0, h: 0 }; }
}

export class ScrcpySession {
  constructor(adbPath, serial, quality = {}, log = () => {}) {
    this.adbPath = adbPath;
    this.serial = serial;
    this.quality = { maxSize: 1080, maxFps: 30, bitRate: 6_000_000, ...quality };
    this.log = log;
    this.proc = null;
    this.videoSock = null;
    this.controlSock = null;
    this.videoBuf = Buffer.alloc(0);
    this.closed = true;
    this.stderrTail = '';
    this.sinks = new Set();
    this.metaSinks = new Set();
    this.deadSinks = new Set();
    this.meta = null;
    this.scid = '';
    this.port = 0;
    this.gop = [];
    this.lastConfigFrame = null;
    this.displaySize = { w: 1080, h: 1920 };
    this.viewerAt = 0;
    this.startedAt = 0;
  }

  get running() { return !this.closed && this.proc != null; }
  onFrame(fn) { this.sinks.add(fn); return () => this.sinks.delete(fn); }
  onMeta(fn) { this.metaSinks.add(fn); if (this.meta != null) fn(this.meta); return () => this.metaSinks.delete(fn); }
  onDead(fn) { this.deadSinks.add(fn); return () => this.deadSinks.delete(fn); }
  touchViewer() { this.viewerAt = Date.now(); }
  hasActiveViewer(windowMs = 90_000) { return this.viewerAt > 0 && Date.now() - this.viewerAt < windowMs; }
  replayGop() { return [...this.gop]; }
  replayDecodable() { return this.gop.some((f) => f.config) && this.gop.some((f) => f.key); }

  touchSpace() {
    if (this.meta != null && this.meta.streamWidth > 0) return { w: this.meta.streamWidth, h: this.meta.streamHeight };
    return this.displaySize;
  }

  async start(signal) {
    if (this.running) return this.meta;
    this.closed = false;
    const scidHex = Math.floor(Math.random() * 0x7fffffff).toString(16).padStart(8, '0');
    this.scid = scidHex;
    const port = await freePort();
    this.port = port;
    await run(this.adbPath, ['-s', this.serial, 'push', SCRCPY_SERVER_PATH, REMOTE_JAR], signal, 20_000);
    await run(this.adbPath, ['-s', this.serial, 'forward', 'tcp:' + port, 'localabstract:scrcpy_' + scidHex], signal, 10_000);
    const wmSize = await run(this.adbPath, ['-s', this.serial, 'shell', 'wm size'], signal, 8_000).then((r) => r.stdout, () => '');
    const m = /(\d+)x(\d+)/.exec(wmSize);
    if (m != null) this.displaySize = { w: Number(m[1]), h: Number(m[2]) };
    const q = this.quality;
    const serverArgs = [
      '-s', this.serial, 'shell',
      'CLASSPATH=' + REMOTE_JAR + ' app_process / com.genymobile.scrcpy.Server ' + SERVER_VERSION + ' ' + [
        'scid=' + scidHex,
        'log_level=error',
        'video=true',
        'audio=false',
        'control=true',
        'send_frame_meta=true',
        'send_dummy_byte=true',
        'cleanup=true',
        'tunnel_forward=true',
        'stay_awake=true',
        'downsize_on_error=true',
        'video_codec=h264',
        'max_size=' + (q.maxSize > 0 ? q.maxSize : 0),
        'max_fps=' + q.maxFps,
        'video_bit_rate=' + q.bitRate,
        'video_codec_options=i-frame-interval=2',
      ].join(' '),
    ];
    this.log('[' + this.serial + '] spawning scrcpy server on port ' + port);
    this.proc = spawn(this.adbPath, serverArgs, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    this.proc.stdout?.on('data', (d) => {
      const s = d.toString('utf8');
      if (s.includes('ERROR')) this.log('[' + this.serial + '] server: ' + s.trim().slice(0, 300));
    });
    this.proc.stderr?.on('data', (d) => {
      this.stderrTail = (this.stderrTail + d.toString('utf8')).slice(-2000);
    });
    this.proc.on('exit', (code, sig) => {
      if (this.closed) return;
      this.markDead('scrcpy server exited code=' + (code ?? 'null') + ' signal=' + (sig ?? 'null') + ' ' + this.stderrTail.slice(-300));
    });
    try {
      const video = await this.connectSocketWithDummy(port, signal);
      const sock = video;
      this.videoSock = sock;
      sock.on('error', (e) => this.markDead('video socket error: ' + String(e)));
      sock.on('close', () => this.markDead('video socket closed'));
      const ctl = await this.connectControl(port, signal);
      this.controlSock = ctl;
      ctl.on('error', (e) => this.log('[' + this.serial + '] control socket error: ' + String(e)));
      const nameBuf = await readExactly(sock, 64, 6000);
      const deviceName = nameBuf.toString('utf8').replace(/\0+$/, '');
      const codecHeader = await readExactly(sock, 12, 6000);
      const codecId = codecHeader.readUInt32BE(0);
      if (codecId !== 0x68323634) throw new Error('unexpected codec header 0x' + codecId.toString(16));
      const w = codecHeader.readUInt32BE(4);
      const h = codecHeader.readUInt32BE(8);
      this.meta = { deviceName, streamWidth: w, streamHeight: h, codecString: 'avc1.640028' };
      sock.on('data', (d) => this.onVideoData(d));
      await this.waitForConfig(signal);
      this.startedAt = Date.now();
      this.touchViewer();
      this.log('[' + this.serial + '] stream ready ' + this.meta.streamWidth + 'x' + this.meta.streamHeight + ' ' + this.meta.codecString);
      return this.meta;
    } catch (e) {
      const hint = this.stderrTail !== '' ? ' | stderr: ' + this.stderrTail.slice(-400) : '';
      this.stop();
      throw new Error('scrcpy start failed (' + this.serial + '): ' + (e instanceof Error ? e.message : String(e)) + hint);
    }
  }

  async connectSocketWithDummy(port, signal) {
    const deadline = Date.now() + 15_000;
    let lastErr = '';
    for (;;) {
      if (Date.now() > deadline) throw new Error('video handshake timeout ' + lastErr);
      if (this.proc?.exitCode != null) throw new Error('scrcpy server exited ' + this.stderrTail.slice(-200));
      let sock = null;
      try {
        sock = await this.connectWithRetry(port, signal, 1500);
        const dummy = await readExactly(sock, 1, 8000);
        if (dummy[0] !== 0x00) throw new Error('bad dummy byte 0x' + dummy[0].toString(16));
        return sock;
      } catch (e) {
        lastErr = String(e instanceof Error ? e.message : e).slice(0, 160);
        try { sock?.destroy(); } catch {}
        if (lastErr.includes('bad dummy byte')) throw new Error(lastErr);
        await run(this.adbPath, ['-s', this.serial, 'forward', 'tcp:' + this.port, 'localabstract:scrcpy_' + this.scid], signal, 5000).catch(() => undefined);
        await new Promise((r) => setTimeout(r, 250));
      }
    }
  }

  async connectControl(port, signal) {
    const deadline = Date.now() + 10_000;
    for (;;) {
      if (Date.now() > deadline) throw new Error('control connect timeout');
      try { return await this.connectWithRetry(port, signal, 1500); }
      catch (e) { if (signal?.aborted) throw e; await new Promise((r) => setTimeout(r, 150)); }
    }
  }

  connectWithRetry(port, signal, totalMs) {
    const deadline = Date.now() + totalMs;
    const attempt = () => new Promise((resolve, reject) => {
      if (signal?.aborted) { reject(new Error('aborted')); return; }
      const s = tcpConnect({ port, host: '127.0.0.1' }, () => { s.setNoDelay(true); resolve(s); });
      s.once('error', (e) => reject(e));
    });
    return (async () => {
      for (;;) {
        try { return await attempt(); }
        catch (e) {
          if (Date.now() >= deadline) throw new Error('connect scrcpy port ' + port + ' timeout: ' + String(e));
          await new Promise((r) => setTimeout(r, 120));
        }
      }
    })();
  }

  onVideoData(d) {
    this.videoBuf = Buffer.concat([this.videoBuf, d]);
    for (;;) {
      if (this.videoBuf.length < 12) return;
      const ptsFlags = this.videoBuf.readBigUInt64BE(0);
      const len = this.videoBuf.readUInt32BE(8);
      if (len > 16_000_000) { this.markDead('bad frame length ' + len); return; }
      if (this.videoBuf.length < 12 + len) return;
      const data = Buffer.from(this.videoBuf.subarray(12, 12 + len));
      this.videoBuf = this.videoBuf.subarray(12 + len);
      const isConfig = (ptsFlags & 0x8000000000000000n) !== 0n;
      const isKeyFlag = (ptsFlags & 0x4000000000000000n) !== 0n;
      const pts = Number(ptsFlags & 0x3fffffffffffffffn);
      if (isConfig) {
        const parsed = parseH264AnnexB(data);
        if (parsed != null && parsed.sps != null && this.meta != null) {
          const nextW = parsed.width || this.meta.streamWidth;
          const nextH = parsed.height || this.meta.streamHeight;
          const changed = nextW !== this.meta.streamWidth || nextH !== this.meta.streamHeight || parsed.codecString !== this.meta.codecString;
          if (changed) {
            this.meta = { ...this.meta, streamWidth: nextW, streamHeight: nextH, codecString: parsed.codecString };
            for (const fn of this.metaSinks) { try { fn(this.meta); } catch {} }
          }
        }
      }
      const key = isConfig || isKeyFlag || isKeyAccessUnit(data);
      const frame = { pts, data, key, config: isConfig };
      if (isConfig) {
        this.lastConfigFrame = frame;
        this.gop = [frame];
      } else if (key) {
        this.gop = this.lastConfigFrame != null ? [this.lastConfigFrame, frame] : [frame];
      } else {
        this.gop.push(frame);
        if (this.gop.length > 240 || this.gop.reduce((a, f) => a + f.data.length, 0) > 2_500_000) this.gop = [];
      }
      for (const fn of this.sinks) { try { fn(frame); } catch (e) { this.log('frame sink error: ' + String(e)); } }
    }
  }

  waitForConfig(signal, timeoutMs = 12_000) {
    return new Promise((resolve, reject) => {
      const started = Date.now();
      const timer = setInterval(() => {
        if (signal?.aborted) { clearInterval(timer); reject(new Error('aborted')); return; }
        if (this.gop.some((f) => f.config)) { clearInterval(timer); resolve(); return; }
        if (Date.now() - started > timeoutMs) { clearInterval(timer); reject(new Error('waiting for H.264 config timed out')); }
      }, 50);
    });
  }

  send(buf) {
    const sock = this.controlSock;
    if (sock == null || sock.destroyed) throw new Error('scrcpy control channel not ready');
    sock.write(buf);
  }

  /** Tap in stream coordinates. */
  tapStream(x, y) {
    this.injectTouch(x, y, ACTION_DOWN);
    this.injectTouch(x, y, ACTION_UP);
  }

  /** Inject one touch pointer; pointerId 0 is the primary finger, 1+ are additional fingers (pinch/zoom). */
  injectTouchFor(pointerId, x, y, action) {
    const { w, h } = this.touchSpace();
    x = Math.max(0, Math.min(w - 1, Math.round(x)));
    y = Math.max(0, Math.min(h - 1, Math.round(y)));
    const b = Buffer.alloc(32);
    b.writeUInt8(2, 0);
    b.writeUInt8(action, 1);
    b.writeBigUInt64BE(BigInt(pointerId || 0), 2);
    b.writeUInt32BE(x, 10);
    b.writeUInt32BE(y, 14);
    b.writeUInt16BE(w, 18);
    b.writeUInt16BE(h, 20);
    b.writeUInt16BE(action === ACTION_UP ? 0 : 0xffff, 22);
    b.writeUInt32BE(0, 24);
    b.writeUInt32BE(0, 28);
    this.send(b);
  }

  injectTouch(x, y, action) {
    this.injectTouchFor(0, x, y, action);
  }

  /** Two-finger pinch in stream coordinates: startRadius -> endRadius over durationMs (grow = spread = zoom in). */
  async injectPinch(cx, cy, startRadius, endRadius, durationMs) {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const steps = Math.max(4, Math.min(36, Math.round(durationMs / 18)));
    const interval = Math.max(6, Math.round(durationMs / steps));
    const clampR = (r) => Math.max(6, Math.min(r, cx - 3, this.touchSpace().w - 3 - cx, cy - 3, this.touchSpace().h - 3 - cy));
    let r0 = clampR(startRadius);
    const r1 = clampR(endRadius);
    this.injectTouchFor(0, cx - r0, cy, ACTION_DOWN);
    await sleep(14);
    this.injectTouchFor(1, cx + r0, cy, ACTION_DOWN);
    for (let i = 1; i <= steps; i++) {
      await sleep(interval);
      const t = i / steps;
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const r = r0 + (r1 - r0) * e;
      this.injectTouchFor(0, cx - r, cy, ACTION_MOVE);
      this.injectTouchFor(1, cx + r, cy, ACTION_MOVE);
    }
    await sleep(36);
    this.injectTouchFor(1, cx + r1, cy, ACTION_UP);
    await sleep(16);
    this.injectTouchFor(0, cx - r1, cy, ACTION_UP);
  }

  async injectSwipe(x1, y1, x2, y2, durationMs) {
    const steps = Math.max(2, Math.min(40, Math.round(durationMs / 16)));
    const interval = Math.max(8, Math.round(durationMs / steps));
    this.injectTouch(x1, y1, ACTION_DOWN);
    for (let i = 1; i <= steps; i++) {
      await new Promise((r) => setTimeout(r, interval));
      const t = i / steps;
      this.injectTouch(Math.round(x1 + (x2 - x1) * t), Math.round(y1 + (y2 - y1) * t), ACTION_MOVE);
    }
    await new Promise((r) => setTimeout(r, interval));
    this.injectTouch(x2, y2, ACTION_UP);
  }

/**
   * Generic single/multi-finger gesture in stream coordinates.
   * fingers: [{ points: [[x, y], ...] }, ...] — each finger follows its polyline over durationMs after holdMs.
   * Single-point paths stay pressed for holdMs (+ durationMs) which gives taps and long presses.
   */
  async injectGesture(fingers, options = {}) {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const list = (Array.isArray(fingers) ? fingers : [])
      .filter((f) => f && Array.isArray(f.points) && f.points.length > 0)
      .slice(0, 5)
      .map((f) => ({ points: f.points.map((p) => [Number(p[0]) || 0, Number(p[1]) || 0]) }));
    if (list.length === 0) throw new Error('gesture requires at least one finger path with points');
    const durationMs = Math.max(0, Math.min(4500, Math.round(Number(options.durationMs ?? 300) || 0)));
    const holdMs = Math.max(0, Math.min(4500, Math.round(Number(options.holdMs ?? 0) || 0)));
    const steps = durationMs > 0 ? Math.max(2, Math.min(90, Math.round(durationMs / 16))) : 0;
    const interval = steps > 0 ? Math.max(4, Math.round(durationMs / steps)) : 0;
    const posAt = (points, t) => {
      if (points.length === 1) return points[0];
      const segs = points.length - 1;
      const f = Math.max(0, Math.min(1, t)) * segs;
      const i = Math.min(segs - 1, Math.floor(f));
      const u = f - i;
      return [points[i][0] + (points[i + 1][0] - points[i][0]) * u, points[i][1] + (points[i + 1][1] - points[i][1]) * u];
    };
    for (let k = 0; k < list.length; k++) {
      const p = posAt(list[k].points, 0);
      this.injectTouchFor(k, p[0], p[1], ACTION_DOWN);
      if (list.length > 1) await sleep(12);
    }
    if (holdMs > 0) await sleep(holdMs);
    if (steps > 0) {
      for (let i = 1; i <= steps; i++) {
        await sleep(interval);
        const t = i / steps;
        for (let k = 0; k < list.length; k++) {
          const p = posAt(list[k].points, t);
          this.injectTouchFor(k, p[0], p[1], ACTION_MOVE);
        }
      }
    }
    await sleep(18);
    for (let k = list.length - 1; k >= 0; k--) {
      const p = posAt(list[k].points, 1);
      this.injectTouchFor(k, p[0], p[1], ACTION_UP);
      if (list.length > 1) await sleep(12);
    }
  }

  injectKey(action, keycode, metaState = 0, repeat = 0) {
    const b = Buffer.alloc(14);
    b.writeUInt8(0, 0);
    b.writeUInt8(action, 1);
    b.writeUInt32BE(keycode >>> 0, 2);
    b.writeUInt32BE(repeat >>> 0, 6);
    b.writeUInt32BE(metaState >>> 0, 10);
    this.send(b);
  }

  tapKey(keycode, metaState = 0) {
    this.injectKey(ACTION_DOWN, keycode, metaState);
    this.injectKey(ACTION_UP, keycode, metaState);
  }

  setClipboardPaste(text) {
    const payload = Buffer.from(text, 'utf8');
    if (payload.length > 1_000_000) throw new Error('text longer than 1MB');
    const b = Buffer.alloc(14 + payload.length);
    b.writeUInt8(9, 0); // TYPE_SET_CLIPBOARD (8 is GET_CLIPBOARD; writing 8 here corrupts the control stream)
    b.writeBigUInt64BE(0n, 1);
    b.writeUInt8(1, 9);
    b.writeUInt32BE(payload.length, 10);
    payload.copy(b, 14);
    this.send(b);
  }

  /** ASCII goes through TYPE_INJECT_TEXT; Unicode goes through the clipboard paste path. */
  injectText(text) {
    const ascii = /^[\x20-\x7e]*$/.test(text);
    if (ascii && Buffer.byteLength(text, 'utf8') <= 300) {
      const payload = Buffer.from(text, 'utf8');
      const b = Buffer.alloc(5 + payload.length);
      b.writeUInt8(1, 0);
      b.writeUInt32BE(payload.length, 1);
      payload.copy(b, 5);
      this.send(b);
      return;
    }
    this.setClipboardPaste(text);
  }

  scroll(x, y, deltaX, deltaY) {
    const { w, h } = this.touchSpace();
    const b = Buffer.alloc(21);
    b.writeUInt8(3, 0);
    b.writeUInt32BE(Math.max(0, Math.min(w - 1, Math.round(x))), 1);
    b.writeUInt32BE(Math.max(0, Math.min(h - 1, Math.round(y))), 5);
    b.writeUInt16BE(w, 9);
    b.writeUInt16BE(h, 11);
    b.writeInt16BE(Math.max(-32768, Math.min(32767, Math.trunc(deltaX * 2048))), 13);
    b.writeInt16BE(Math.max(-32768, Math.min(32767, Math.trunc(deltaY * 2048))), 15);
    b.writeUInt32BE(0, 17);
    this.send(b);
  }

  markDead(reason) {
    if (this.closed) return;
    this.closed = true;
    this.log('[' + this.serial + '] stream dead: ' + reason);
    this.stopSockets();
    for (const fn of this.deadSinks) { try { fn(reason); } catch {} }
  }

  stopSockets() {
    for (const sock of [this.videoSock, this.controlSock]) { try { sock?.destroy(); } catch {} }
    this.videoSock = null;
    this.controlSock = null;
  }

  stop() {
    if (this.closed && this.proc == null) return;
    this.closed = true;
    this.stopSockets();
    if (this.port !== 0) {
      try {
        spawn(this.adbPath, ['-s', this.serial, 'forward', '--remove', 'tcp:' + this.port], { stdio: 'ignore', windowsHide: true }).unref();
      } catch {}
      this.port = 0;
      this.scid = '';
    }
    if (this.proc != null) { try { this.proc.kill('SIGKILL'); } catch {} this.proc = null; }
    this.sinks.clear();
    this.gop = [];
    this.lastConfigFrame = null;
  }
}

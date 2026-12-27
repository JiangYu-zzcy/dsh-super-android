/**
 * adb process helpers and device discovery for the Android assistant.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

let cachedBin;

/** Resolve the adb executable: explicit config, ADB env, PATH ('adb'), then common SDK locations. */
export function resolveAdbPath(configured) {
  if (cachedBin !== undefined) return cachedBin;
  const candidates = [];
  if (configured) candidates.push(configured);
  if (process.env.ADB) candidates.push(process.env.ADB);
  const exe = process.platform === 'win32' ? 'adb.exe' : 'adb';
  for (const root of [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, process.env.ANDROID_SDK]) {
    if (root) candidates.push(join(root, 'platform-tools', exe));
  }
  if (process.platform === 'win32') {
    const local = process.env.LOCALAPPDATA
    if (local) candidates.push(join(local, 'Android', 'Sdk', 'platform-tools', exe));
  }
  for (const c of candidates) {
    if (c === 'adb' || existsSync(c)) { cachedBin = c; return c; }
  }
  cachedBin = 'adb';
  return cachedBin;
}

/** Run a child process once, collecting output; never rejects on a non-zero exit. */
export function spawnCollect(bin, args, opts = {}) {
  const { timeoutMs = 20000, input, signal, cwd, env, shell = false } = opts;
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(bin, args, { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'], cwd, env, shell });
    } catch (error) {
      resolve({ code: -1, stdout: '', stderr: String(error && error.message || error), error });
      return;
    }
    const out = [];
    const err = [];
    let outLen = 0;
    let errLen = 0;
    let settled = false;
    let timedOut = false;
    const finish = (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (signal && onAbort) signal.removeEventListener('abort', onAbort);
      resolve({ code: code == null ? -1 : code, stdout: Buffer.concat(out).toString('utf8'), stderr: Buffer.concat(err).toString('utf8'), timedOut });
    };
    const timer = setTimeout(() => {
      timedOut = true;
      try { child.kill('SIGKILL'); } catch {}
      // give the process a moment, then settle even if 'close' never comes
      setTimeout(() => finish(-1), 300);
    }, Math.max(1000, timeoutMs));
    const onAbort = () => { try { child.kill('SIGKILL'); } catch {} };
    if (signal) {
      if (signal.aborted) onAbort();
      else signal.addEventListener('abort', onAbort, { once: true });
    }
    child.stdout.on('data', (d) => { if (outLen < 4_000_000) { out.push(d); outLen += d.length; } });
    child.stderr.on('data', (d) => { if (errLen < 400_000) { err.push(d); errLen += d.length; } });
    child.on('error', (e) => { err.push(Buffer.from(String(e.message || e))); finish(-1); });
    child.on('close', (code) => finish(code));
    try { if (input != null) child.stdin.end(input); else child.stdin.end(); } catch {}
  });
}

export function runAdb(adbPath, args, opts = {}) {
  return spawnCollect(adbPath, args, opts);
}

export function adbExec(adbPath, serial, args, opts = {}) {
  return spawnCollect(adbPath, ['-s', serial, ...args], opts);
}

export function adbShell(adbPath, serial, command, opts = {}) {
  return spawnCollect(adbPath, ['-s', serial, 'shell', command], opts);
}

/** Parse `adb devices -l` into structured rows. */
export function parseDevices(stdout) {
  const devices = [];
  for (const rawLine of String(stdout || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === '' || line.startsWith('List of devices') || line.startsWith('*')) continue;
    const parts = line.split(/\s+/);
    if (parts.length < 2) continue;
    const serial = parts[0];
    const state = parts[1];
    const info = {};
    for (const token of parts.slice(2)) {
      const i = token.indexOf(':');
      if (i > 0) info[token.slice(0, i)] = token.slice(i + 1);
    }
    const wireless = serial.includes('_adb-tls-connect') || (serial.includes(':') && !serial.startsWith('emulator-'));
    devices.push({
      serial,
      state,
      kind: serial.startsWith('emulator-') ? 'emulator' : 'physical',
      wireless,
      model: info.model ? info.model.replace(/_/g, ' ') : undefined,
      product: info.product,
      device: info.device,
      transportId: info.transport_id,
    });
  }
  return devices;
}

export function listDevices(adbPath, opts = {}) {
  return runAdb(adbPath, ['devices', '-l'], { timeoutMs: 8000, ...opts }).then((r) => {
    if (r.code !== 0) {
      throw new Error('adb devices 失败: ' + ((r.stderr || r.stdout || '').trim().slice(0, 300) || ('exit ' + r.code)));
    }
    return parseDevices(r.stdout);
  });
}

/** One shell roundtrip: model, Android release, SDK, display size. Cached by caller. */
export async function readDeviceFacts(adbPath, serial, signal) {
  const cmd = 'getprop ro.product.model; getprop ro.build.version.release; getprop ro.build.version.sdk; wm size';
  const r = await adbShell(adbPath, serial, cmd, { timeoutMs: 8000, signal });
  const lines = r.stdout.replace(/\r/g, '').split('\n').map((l) => l.trim());
  const size = lines.find((l) => /^\d+x\d+$/.test(l)) || '';
  const m = /(\d+)x(\d+)/.exec(lines.find((l) => l.startsWith('Physical size')) || size || '');
  return {
    model: lines[0] || undefined,
    android: lines[1] || undefined,
    sdk: lines[2] && /^\d+$/.test(lines[2]) ? Number(lines[2]) : undefined,
    naturalWidth: m ? Number(m[1]) : undefined,
    naturalHeight: m ? Number(m[2]) : undefined,
  };
}

/** Quote a string for the device-side POSIX shell (single quotes). */
export function shQuote(value) {
  return "'" + String(value).replace(/'/g, "'\\''") + "'";
}

/** Base64 for the embedded ADBKeyboard broadcast. */
export function toBase64(text) {
  return Buffer.from(text, 'utf8').toString('base64');
}


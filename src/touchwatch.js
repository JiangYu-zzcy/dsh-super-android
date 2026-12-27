/** Watches the physical touchscreen via getevent to detect the human taking over the phone.
 *  Injected touches (adb input / scrcpy) go through InputManager and never appear as kernel input events,
 *  so only real finger touches land here. */
import { spawn } from 'node:child_process';

const TOUCH_NAME_RE = /touch|goodix|synaptics|focaltech|ft[0-9]|silead|sec_|novatek|himax|ts$|tp$/i;

/** Parse `getevent -pl` output into [{path, name}]. */
export function parseEventDevices(text) {
  const out = [];
  let pending = null;
  for (const raw of String(text || '').split(/\r?\n/)) {
    const add = /^add device \d+: (\/dev\/input\/event\d+)/.exec(raw.trim());
    if (add) { pending = { path: add[1], name: '' }; continue; }
    const name = /^\s*name:\s+"([^"]*)"/.exec(raw);
    if (name && pending) { pending.name = name[1]; out.push(pending); pending = null; }
  }
  return out;
}

/** Choose the best physical touchscreen device: name looks like a touchscreen and not a uinput proxy. */
export function pickTouchDevice(devices) {
  const real = devices.filter((d) => !/uinput/i.test(d.name || ''));
  const named = real.find((d) => TOUCH_NAME_RE.test(d.name || ''));
  return named || undefined;
}

/** One getevent output line reports finger contact (down or moving while down). */
export function isTouchActivityLine(line) {
  const s = String(line || '');
  if (/BTN_TOUCH\s+DOWN/i.test(s)) return true;
  const mt = /ABS_MT_TRACKING_ID\s+([0-9a-fA-F]+)/.exec(s);
  if (mt && !/^f+$/i.test(mt[1])) return true;
  return false;
}

export class UserTouchWatcher {
  constructor(hub, serial, adbPath) {
    this.hub = hub;
    this.serial = serial;
    this.adbPath = adbPath;
    this.proc = null;
    this.status = 'stopped';
    this.device = '';
    this.stopped = false;
    this.lastNotify = 0;
    this.stderr = '';
  }

  start() {
    if (this.stopped || this.proc) return;
    this.status = 'starting';
    this.resolveDevice().then(() => this.spawnWatcher()).catch((e) => {
      this.status = 'unsupported';
      this.stderr = String(e && e.message || e).slice(0, 160);
      this.hub.emit({ type: 'control', serial: this.serial, control: this.hub.getControlState(this.serial) });
    });
  }

  async resolveDevice() {
    const res = await this.hub.adbShellRaw(this.serial, 'getevent -pl', 6000);
    const devices = parseEventDevices(res.stdout);
    const chosen = pickTouchDevice(devices);
    this.device = chosen ? chosen.path : '';
    this.deviceName = chosen ? chosen.name : '';
  }

  spawnWatcher() {
    if (this.stopped) return;
    const args = ['-s', this.serial, 'shell', '-tt', 'getevent', '-lt'];
    if (this.device) args.push(this.device);
    let proc;
    try { proc = spawn(this.adbPath, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); }
    catch (e) { this.status = 'unsupported'; return; }
    this.proc = proc;
    this.status = 'listening';
    this.hub.emit({ type: 'control', serial: this.serial, control: this.hub.getControlState(this.serial) });
    let buf = '';
    proc.stdout.on('data', (d) => {
      buf += d.toString('utf8');
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() || '';
      if (buf.length > 8192) buf = buf.slice(-2048);
      for (const line of lines) {
        if (!isTouchActivityLine(line)) continue;
        const now = Date.now();
        if (now - this.lastNotify < 180) continue;
        this.lastNotify = now;
        this.hub.noteUserActivity(this.serial, 'touch');
      }
    });
    proc.stderr.on('data', (d) => { this.stderr = (this.stderr + d.toString('utf8')).slice(-400); });
    proc.on('error', () => { this.status = 'unsupported'; this.proc = null; });
    proc.on('exit', (code) => {
      if (this.proc === proc) this.proc = null;
      if (this.stopped) { this.status = 'stopped'; return; }
      // getevent ended (permission revoked, device gone): mark unsupported and retry once later
      this.status = 'unsupported';
      this.hub.emit({ type: 'control', serial: this.serial, control: this.hub.getControlState(this.serial) });
    });
  }

  stop() {
    this.stopped = true;
    this.status = 'stopped';
    const proc = this.proc;
    this.proc = null;
    if (proc) { try { proc.kill('SIGKILL'); } catch {} }
    try { this.hub.adbShellRaw(this.serial, 'pkill -f getevent -lt', 2500).catch(() => {}); } catch {}
  }
}
/**
 * Model-facing tools for the DSH 超级 Android 操作助手. Eight tools, compact renders.
 */
import { defineTool } from './tool-def.js';
import { formatSnapshot } from './snapshot.js';
import { imageInputActive, savePngAttachment, captureScreenshotPng, renderWithImage, IMAGE_REF_SCHEMA } from './vision.js';
import { SHORTCUTS, KEY_SHORTCUTS } from './shortcuts.js';
import { formatPerfReport, summarizeSamples } from './perfmon.js';

const OUTPUT = {
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      text: { type: 'string', required: true },
      image: IMAGE_REF_SCHEMA,
    },
  },
  render: renderWithImage,
};

const DEVICE_PARAM = {
  type: 'string',
  description: 'adb serial. Defaults to the last used device or the only online device.',
};

const STEP_ITEMS = {
  type: 'object',
  additionalProperties: false,
  properties: {
    op: { type: 'string', required: true, enum: ['tap', 'text', 'key', 'swipe', 'scroll', 'pinch', 'wait', 'assert', 'open', 'sleep'], description: 'tap/text/key/swipe/scroll/pinch/wait/assert/open/sleep.' },
    ref: { type: 'string', description: 'Element ref from the latest android_observe (e.g. e12), OR a panel pick token like android:p3 (or the [安卓组件 android:p3 "…"] text from chat). Tap/text accept both; stale refs and picks are re-found by identity.' },
    text: { type: 'string', description: 'tap: visible label/content-desc to find. text: the text to type. wait/assert: the text expected to appear (or disappear with gone=true).' },
    id: { type: 'string', description: 'tap: resource-id or its ":id/" tail. wait/assert: resource-id expected.' },
    key: { type: 'string', description: 'key: back, home, recents, enter, delete, tab, escape, power, volume_up, volume_down, menu, search, or KEYCODE_*.' },
    x: { type: 'number', description: 'Physical display pixel X for tap, or swipe start X.' },
    y: { type: 'number', description: 'Physical display pixel Y for tap, or swipe start Y.' },
    x2: { type: 'number', description: 'Swipe end X.' },
    y2: { type: 'number', description: 'Swipe end Y.' },
    direction: { type: 'string', enum: ['up', 'down', 'left', 'right'], description: 'swipe/scroll direction named by the content that should come into view (down = reveal lower content).' },
    zoom: { type: 'string', enum: ['in', 'out'], description: 'pinch: in = two fingers spread to zoom in; out = fingers pinch together to zoom out. Uses the scrcpy mirror control channel (auto-starts it if needed).' },
    amount: { type: 'number', description: 'Swipe distance as a screen fraction 0.1-0.9 (default 0.45).' },
    durationMs: { type: 'integer', description: 'Swipe duration in ms (default 260).' },
    enter: { type: 'boolean', description: 'text: press Enter after typing.' },
    replace: { type: 'boolean', description: 'text: clear existing content of the field first.' },
    gone: { type: 'boolean', description: 'wait/assert: expect the text/id to be absent.' },
    timeoutMs: { type: 'integer', description: 'wait/assert timeout (default 6000 wait, 2500 assert).' },
    target: { type: 'string', description: 'open: built-in shortcut alias.' },
    package: { type: 'string', description: 'open: package name (for app launch, app-info, or with activity).' },
    activity: { type: 'string', description: 'open: component "pkg/.Activity" or ".Activity" with package.' },
    url: { type: 'string', description: 'open: deep-link URI (VIEW intent).' },
    action: { type: 'string', description: 'open: raw intent action, e.g. android.settings.SETTINGS.' },
    data: { type: 'string', description: 'open: intent data URI.' },
    ms: { type: 'integer', description: 'sleep duration in ms.' },
  },
};

export function createTools(hub, vision) {
  const androidObserve = defineTool({
    name: 'android_observe',
    description: 'Look at the Android screen as a compact numbered list of controls with refs (e1, e2, …). Call this once before acting, and again only when the screen may have changed; never dump the raw view tree. Returns the foreground app, screen size and only meaningful nodes (text/desc/id/clickable). With screenshot=true an image-capable model also receives the PNG; use it sparingly (image tokens). Chat messages may carry tiny pick tokens like [安卓组件 android:p3 "活动中心"] from the user\'s panel: pass android:p3 as ref to android_do directly, or call android_ref for its full details — never ask the user to paste a long reference.',
    parameters: {
      device: DEVICE_PARAM,
      full: { type: 'boolean', description: 'Include more nodes (up to 60 instead of 30).' },
      filter: { type: 'string', description: 'Only elements whose text, content-desc, id tail or role contains this (case-insensitive).' },
      limit: { type: 'integer', description: 'Max elements to list (default 30; full default 60; max 120).' },
      screenshot: { type: 'boolean', description: 'Attach a PNG of the screen (only if the routed model accepts images).' },
    },
    output: OUTPUT,
    timeoutMs: 90000,
    async execute(args, exec) {
      const row = await hub.pickDevice(args.device);
      const res = await hub.observe(row.serial, { full: args.full === true, filter: args.filter || '', limit: args.limit }, exec.signal);
      let text = 'device: ' + row.serial + (row.model ? ' (' + row.model + ')' : '') + '\n' + res.text;
      let image;
      if (args.screenshot === true) {
        if (await imageInputActive(vision, exec)) {
          try {
            const png = await captureScreenshotPng(hub.bin, row.serial, exec.signal);
            const ref = await savePngAttachment(vision, png, 'android-' + Date.now() + '.png');
            if (ref) image = ref;
            else text += '\n(screenshot not attached: attachment store unavailable)';
          } catch (e) {
            text += '\n(screenshot failed: ' + String(e && e.message || e).slice(0, 140) + ')';
          }
        } else {
          text += '\n(screenshot skipped: this model route does not declare image input)';
        }
      }
      return image ? { text, image } : { text };
    },
  });

  const androidDo = defineTool({
    name: 'android_do',
    description: 'Run several UI steps on the Android device in ONE call. Prefer this over many single-action calls: put the whole flow and its assertions into steps. Steps run in order on the host; a failed wait/assert stops the batch. Returns a compact per-step report and the resulting screen (omitted when unchanged). The user can pause or stop at any time (and touching the phone auto-pauses a running batch): the call then returns a partial report naming the interruption instead of fighting the user — resume with the remaining steps after they continue. Ops: tap(ref|text|id|x+y) · text(text, optional ref to focus first, enter, replace) · key · swipe/scroll(direction or x1,y1,x2,y2) · pinch/zoom(zoom=in|out, optional x/y, durationMs) · wait / assert(text, id, app, activity, gone, timeoutMs) · open(target|package|activity|url|action+data) · sleep(ms). ref accepts an observe ref (e12) or a panel pick token (android:p3).',
    parameters: {
      device: DEVICE_PARAM,
      steps: { type: 'array', required: true, description: 'Ordered steps. Each step has op plus the fields that op uses.', items: STEP_ITEMS },
      observe: { type: 'boolean', description: 'Append the final screen snapshot when it changed (default true).' },
      stopOnError: { type: 'boolean', description: 'Stop at the first failed step (default true).' },
    },
    output: OUTPUT,
    timeoutMs: 600000,
    async execute(args, exec) {
      const row = await hub.pickDevice(args.device);
      const steps = Array.isArray(args.steps) ? args.steps : [];
      if (steps.length === 0) throw new Error('steps must contain at least one step');
      if (steps.length > 40) throw new Error('at most 40 steps per call');
      const res = await hub.runSteps(row.serial, steps, { signal: exec.signal, observe: args.observe !== false, stopOnError: args.stopOnError !== false });
      const lines = [];
      if (res.interrupted) {
        const tag = res.interrupted.code === 'CTRL_STOPPED' ? '⏹ 已停止' : res.interrupted.code === 'CTRL_PAUSE_TIMEOUT' ? '⏸ 暂停超时，已中止' : res.interrupted.code === 'CTRL_ABORTED' ? '⏹ 已取消' : '⏸ 已暂停';
        lines.push(tag + ' · 完成 ' + res.completed + '/' + res.total + ' · ' + res.elapsedMs + 'ms');
      } else {
        lines.push((res.ok ? '✓ ' : '✗ ') + res.completed + '/' + res.total + ' steps ok · ' + res.elapsedMs + 'ms');
      }
      for (const s of res.steps) {
        const note = s.note ? ' — ' + s.note.replace(/\s*\n\s*/g, ' | ').slice(0, 500) : '';
        lines.push((s.ok ? '✓ ' : '✗ ') + s.n + ' ' + s.op + note + ' (' + s.ms + 'ms)');
      }
      if (res.interrupted) {
        lines.push('中断原因: ' + res.interrupted.message);
        lines.push('未执行剩余 ' + Math.max(0, res.total - res.completed) + ' 步。等用户确认或点击“继续”后，从第 ' + (res.completed + 1) + ' 步继续即可；已成功的步骤不要重复。');
        if (res.paused) lines.push('设备当前仍处于暂停状态（用户继续前，新的 android_do 调用会被拒绝）。');
      }
      if (res.snapshot) {
        if (res.screenChanged) lines.push(formatSnapshot(res.snapshot, { limit: 30 }).text);
        else lines.push('screen unchanged: ' + (res.snapshot.app.component || '?'));
      }
      return { text: 'device: ' + row.serial + '\n' + lines.join('\n') };
    },
  });

  const aliasList = [...SHORTCUTS.map((s) => s.id), ...KEY_SHORTCUTS.map((s) => s.id)].join(', ');
  const androidOpen = defineTool({
    name: 'android_open',
    description: 'Jump straight to an Android page instead of tapping through menus. Pass one of: target (built-in alias), url (deep link), package (launch the app), activity ("pkg/.Activity" or with package), or action (+ optional data). Returns the foreground app/activity. target aliases: ' + aliasList + '.',
    parameters: {
      device: DEVICE_PARAM,
      target: { type: 'string', description: 'Built-in page alias, e.g. wifi, bluetooth, app-info (needs package), notifications, battery, storage, display, developer, accessibility, about, home, recents.' },
      package: { type: 'string', description: 'Package name: launch its launcher activity, target app-info, or pair with activity.' },
      activity: { type: 'string', description: 'Explicit component "pkg/.Activity" (or ".Activity" together with package).' },
      url: { type: 'string', description: 'Deep-link URI opened with android.intent.action.VIEW.' },
      action: { type: 'string', description: 'Raw intent action.' },
      data: { type: 'string', description: 'Intent data URI for action.' },
      waitMs: { type: 'integer', description: 'How long to wait for the foreground app to change (default 2500).' },
      observe: { type: 'boolean', description: 'Append the compact screen snapshot after the jump (default false).' },
    },
    output: OUTPUT,
    timeoutMs: 45000,
    async execute(args, exec) {
      const row = await hub.pickDevice(args.device);
      const r = await hub.withControl(row.serial, '快捷跳转', (token) => hub.open(row.serial, { target: args.target, package: args.package, activity: args.activity, url: args.url, action: args.action, data: args.data, waitMs: args.waitMs }, exec.signal, { motion: true, token }), exec.signal);
      let text = 'device: ' + row.serial + '\n已跳转: ' + r.summary + ' → ' + (r.foreground.component || '未知页面');
      if (args.observe === true) {
        const snap = await hub.snapshot(row.serial, { force: true, signal: exec.signal });
        text += '\n' + formatSnapshot(snap, { limit: 30 }).text;
      }
      return { text };
    },
  });

  const androidDevice = defineTool({
    name: 'android_device',
    description: 'Android devices and wireless ADB. action=list (default): devices with state/model and mDNS pairing/connect services; pair: host + port + 6-digit code from the phone’s "Pair device with pairing code" dialog (then auto-connects when the connect endpoint is discovered); connect: address ("ip:port") or host+port; disconnect: address or device; info: model, Android version, resolution, battery, WLAN IP.',
    parameters: {
      device: DEVICE_PARAM,
      action: { type: 'string', enum: ['list', 'pair', 'connect', 'disconnect', 'info'], description: 'Default list.' },
      host: { type: 'string', description: 'Hostname/IP for pair or connect.' },
      port: { type: 'integer', description: 'Port for pair (pairing port from the dialog) or connect (default 5555).' },
      code: { type: 'string', description: '6-digit pairing code.' },
      address: { type: 'string', description: '"ip:port" for connect/disconnect.' },
    },
    output: OUTPUT,
    timeoutMs: 60000,
    async execute(args, exec) {
      const action = args.action || 'list';
      const res = await hub.wireless({ action, device: args.device, host: args.host, port: args.port, code: args.code, address: args.address }, exec.signal);
      return { text: res.text };
    },
  });

  const androidLogcat = defineTool({
    name: 'android_logcat',
    description: 'Read Android logcat, bounded. Default: last lines snapshot. app limits to the running process pid, level sets minimum priority (V/D/I/W/E/F), filter is a JS regex on each line, crash=true reads the crash buffer, durationSec>0 captures live output for that many seconds (1-30), lines defaults to 60 (max 200).',
    parameters: {
      device: DEVICE_PARAM,
      app: { type: 'string', description: 'Package name to restrict to its running process.' },
      level: { type: 'string', enum: ['V', 'D', 'I', 'W', 'E', 'F'], description: 'Minimum log priority.' },
      filter: { type: 'string', description: 'Regular expression applied to each line.' },
      crash: { type: 'boolean', description: 'Read the crash buffer.' },
      durationSec: { type: 'integer', description: 'Live capture window in seconds (max 30).' },
      lines: { type: 'integer', description: 'Number of matching lines to return (default 60, max 200).' },
      buffer: { type: 'string', enum: ['main', 'system', 'crash', 'events', 'radio', 'all'], description: 'Log buffer when app is not set.' },
    },
    output: OUTPUT,
    timeoutMs: 60000,
    async execute(args, exec) {
      const row = await hub.pickDevice(args.device);
      const res = await hub.logs(row.serial, { app: args.app, level: args.level, filter: args.filter, crash: args.crash === true, durationSec: args.durationSec, lines: args.lines, buffer: args.buffer }, exec.signal);
      return { text: 'device: ' + row.serial + '\n' + res.text };
    },
  });

  const androidDev = defineTool({
    name: 'android_dev',
    description: 'Developer operations. action=shell (run command on device) · install (apkPath) · install-keyboard (push bundled ADBKeyboard for non-ASCII input; switchIme=true also selects it) · stop (force-stop app) · clear (wipe app data, destructive) · meminfo (app) · perf (app: gfxinfo frame stats + PSS memory; reset=true clears counters) · build (Gradle assemble<variant> for projectPath [+module], install the newest APK and launch unless launch=false).',
    parameters: {
      device: DEVICE_PARAM,
      action: { type: 'string', required: true, enum: ['shell', 'install', 'install-keyboard', 'stop', 'clear', 'meminfo', 'perf', 'build'] },
      command: { type: 'string', description: 'shell: command string run on the device.' },
      apkPath: { type: 'string', description: 'install: local APK path.' },
      app: { type: 'string', description: 'Package name for stop/clear/meminfo/perf.' },
      projectPath: { type: 'string', description: 'build: Gradle project root.' },
      module: { type: 'string', description: 'build: module name (e.g. app).' },
      variant: { type: 'string', description: 'build: variant, default debug.' },
      launch: { type: 'boolean', description: 'build: launch after install (default true).' },
      reset: { type: 'boolean', description: 'perf: reset gfxinfo counters after reading.' },
      switchIme: { type: 'boolean', description: 'install-keyboard: activate ADBKeyboard as the current IME.' },
    },
    output: OUTPUT,
    timeoutMs: 900000,
    async execute(args, exec) {
      const row = await hub.pickDevice(args.device);
      const res = await hub.dev(row.serial, args, exec.signal);
      return { text: 'device: ' + row.serial + '\n' + res.text };
    },
  });

  const androidRef = defineTool({
    name: 'android_ref',
    description: 'Resolve a picked component reference from the panel. Picks appear in chat as tiny tokens like [安卓组件 android:p3 "活动中心"]; pass the token (android:p3) here to get class, resource-id, text, description, bounds and page in one compact line. You can also pass android:p3 directly as ref to android_do tap/text steps without calling this. Omit ref to list recent picks.',
    parameters: {
      device: DEVICE_PARAM,
      ref: { type: 'string', description: 'Pick token such as android:p3 or p3 (the whole [安卓组件 android:p3 "…"] text also works). Omit to list recent picks.' },
    },
    output: OUTPUT,
    timeoutMs: 15000,
    async execute(args, exec) {
      const raw = args.ref === undefined || args.ref === null ? '' : String(args.ref).trim();
      if (!raw) {
        let serial = args.device;
        if (!serial) { try { const row = await hub.pickDevice(); serial = row.serial; } catch {} }
        const picks = hub.listPicks({ serial, limit: 10 });
        if (picks.length === 0) return { text: '还没有组件引用。请用户在面板的投屏（选取组件）或组件页选取控件后再调用。' };
        const lines = picks.map((p) => p.token + ' "' + p.label + '" · ' + (p.page || '?'));
        return { text: '最近选取的组件（把 token 当 ref 传给 android_do；或 android_ref({ref:token}) 看详情）:\n' + lines.join('\n') };
      }
      const m = /android:(p\d+)/i.exec(raw) || /^@?(p\d+)$/i.exec(raw);
      const rec = hub.getPick(m ? m[1] : raw);
      return { text: hub.pickDetail(rec) };
    },
  });

  const androidPerf = defineTool({
    name: 'android_perf',
    description: 'Record per-app performance for debugging. action=start (app required): launches the app if needed and samples every interval — CPU% (process + busiest threads), GPU busy%, FPS/jank/frame percentiles and GPU percentiles from gfxinfo, PSS/RSS + heap breakdown, CPU/battery temperature, battery. With durationSec (1-120) it samples that long, stops and returns the summary in one call; without it the recording runs in the background until action=stop. stop: finish and summarize. report: summary of a record (id, default latest/active). records: list saved records. stack: attempt native thread stacks via debuggerd (root/debuggable only; always returns the busiest-thread ranking). Full timelines live under ~/.dsh/dsh-super-android/records and are charted in the panel.',
    parameters: {
      device: DEVICE_PARAM,
      action: { type: 'string', enum: ['start', 'stop', 'report', 'records', 'stack'], description: 'Default report.' },
      app: { type: 'string', description: 'Package name, e.g. com.example.app (start/stack require it).' },
      intervalMs: { type: 'integer', description: 'start: sampling interval ms (500-10000, default from settings 1000).' },
      durationSec: { type: 'integer', description: 'start: sample this many seconds (1-120), stop and return the report.' },
      id: { type: 'string', description: 'Record id for stop/report/stack (default: active or latest).' },
    },
    output: OUTPUT,
    timeoutMs: 300000,
    async execute(args, exec) {
      const action = args.action || 'report';
      const row = await hub.pickDevice(args.device);
      const head = 'device: ' + row.serial + (row.model ? ' (' + row.model + ')' : '');
      if (action === 'start') {
        if (!args.app) throw new Error('android_perf start requires app (package name)');
        const started = await hub.perf.start(row.serial, { app: args.app, intervalMs: args.intervalMs });
        const secs = args.durationSec === undefined || args.durationSec === null ? 0 : Math.max(1, Math.min(120, Math.round(args.durationSec)));
        if (!secs) {
          return { text: head + '\n性能记录已开始: ' + started.id + ' · ' + args.app + ' · 间隔 ' + started.meta.intervalMs + 'ms\n先用 android_do 操作应用，再调用 android_perf({action:"stop"}) 结束并获取汇总；完整时间线在面板“性能”页。' };
        }
        await new Promise((r) => setTimeout(r, secs * 1000));
        const out = await hub.perf.stop(row.serial, { id: started.id });
        return { text: head + '\n' + formatPerfReport(out.meta, out.samples) };
      }
      if (action === 'stop') {
        const out = await hub.perf.stop(row.serial, { id: args.id });
        return { text: head + '\n' + formatPerfReport(out.meta, out.samples) };
      }
      if (action === 'report') {
        let id = args.id;
        if (!id) {
          const live = hub.perf.active.get(row.serial);
          if (live) {
            const sum = summarizeSamples(live.samples);
            const meta = { id: live.id, app: live.app, durationMs: Date.now() - live.startedAt, summary: sum, file: live.dir + '/meta.json' };
            return { text: head + '\n（实时，记录仍在进行）\n' + formatPerfReport(meta, live.samples) };
          }
          const recs = hub.perf.listRecords({ serial: row.serial });
          if (recs.length === 0) throw new Error('还没有性能记录；先 action=start');
          id = recs[0].id;
        }
        const rec = hub.perf.getRecord(id);
        return { text: head + '\n' + formatPerfReport(rec.meta, rec.samples) };
      }
      if (action === 'records') {
        const recs = hub.perf.listRecords({ serial: row.serial });
        if (recs.length === 0) return { text: head + '\n还没有性能记录。' };
        const lines = recs.slice(0, 10).map((m) => m.id + ' · ' + m.app + ' · ' + Math.round((m.durationMs || 0) / 1000) + 's · ' + (m.sampleCount || 0) + ' 样本' + (m.summary && m.summary.avgFps !== null && m.summary.avgFps !== undefined ? ' · 平均 FPS ' + m.summary.avgFps : '') + (m.active ? ' · 进行中' : ''));
        return { text: head + '\n' + lines.join('\n') };
      }
      if (action === 'stack') {
        if (!args.app) throw new Error('android_perf stack requires app (package name)');
        const snap = await hub.perf.stackSnapshot(row.serial, { app: args.app, id: args.id });
        const lines = [head, snap.message];
        if (snap.threadsCpu && snap.threadsCpu.length) lines.push('最忙线程（累计 CPU ticks）: ' + snap.threadsCpu.slice(0, 6).map((t) => t.name + '(' + t.tid + ') ' + t.cpuTicks).join(' · '));
        if (snap.stack) lines.push('调用栈（前 40 行）:\n' + snap.stack.split('\n').slice(0, 40).join('\n'));
        if (snap.savedTo) lines.push('已保存: ' + snap.savedTo);
        return { text: lines.join('\n') };
      }
      throw new Error('unknown action: ' + action);
    },
  });

  return [androidObserve, androidDo, androidOpen, androidRef, androidDevice, androidLogcat, androidDev, androidPerf];
}

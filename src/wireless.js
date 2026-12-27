/** Wireless ADB management: list/discover, pair, connect, disconnect, device info. */
import { adbShell, runAdb, shQuote } from './adb.js';

function parseMdns(stdout) {
  const services = [];
  for (const line of String(stdout || '').split(/\r?\n/)) {
    const m = /^(\S+)\s+(_adb[\w.-]+)\s+(\S+:\d+)\s*$/.exec(line.trim());
    if (m) services.push({ name: m[1], type: m[2], address: m[3] });
  }
  return services;
}

export async function mdnsServices(bin, signal) {
  const r = await runAdb(bin, ['mdns', 'services'], { timeoutMs: 8000, signal });
  return parseMdns(r.stdout);
}

export async function runWirelessAction(hub, args = {}, signal) {
  const action = String(args.action || 'list').toLowerCase();
  if (action === 'list' || action === 'devices' || action === 'mdns') {
    const { devices, online } = await hub.devices();
    const services = await mdnsServices(hub.bin, signal).catch(() => []);
    const lines = [];
    if (devices.length === 0) lines.push('没有 adb 设备。');
    for (const d of devices) {
      lines.push((d.state === 'device' ? '✓ ' : '· ') + d.serial + ' [' + d.state + ']' + (d.model ? ' ' + d.model : '') + (d.wireless ? ' (无线)' : '') + (d.android ? ' Android ' + d.android : ''));
    }
    if (services.length > 0) {
      lines.push('mDNS 发现:');
      for (const s of services) lines.push('  ' + s.name + ' ' + s.type + ' ' + s.address);
    }
    return { text: '设备 ' + online.length + ' 台在线' + (services.length ? '，mDNS ' + services.length + ' 项' : '，mDNS 未发现配对/连接服务') + '\n' + lines.join('\n'), devices, services };
  }
  if (action === 'pair') {
    const host = String(args.host || '').trim();
    const port = Number(args.port);
    const code = String(args.code || '').trim();
    if (!host || !Number.isFinite(port) || port <= 0 || port > 65535) throw new Error('pair needs host and port (from 无线调试 → 使用配对码配对设备)');
    if (!/^\d{6}$/.test(code)) throw new Error('pair needs the 6-digit pairing code');
    const target = host + ':' + port;
    const r = await runAdb(hub.bin, ['pair', target, code], { timeoutMs: 25_000, signal });
    const out = ((r.stdout || '') + ' ' + (r.stderr || '')).replace(/\r/g, ' ').trim();
    if (!/Successfully paired/i.test(out)) throw new Error('adb pair failed: ' + out.slice(-300));
    // Best effort: discover the TLS connect endpoint on the same host and connect right away.
    let connectText = '';
    if (args.autoConnect !== false) {
      const services = await mdnsServices(hub.bin, signal).catch(() => []);
      const candidate = services.find((s) => s.type === '_adb-tls-connect._tcp' && s.address.startsWith(host + ':'));
      if (candidate) {
        const c = await runAdb(hub.bin, ['connect', candidate.address], { timeoutMs: 15_000, signal });
        connectText = '\n' + ((c.stdout || '') + (c.stderr || '')).trim().slice(0, 200);
      } else {
        connectText = '\n配对成功。请回到手机「无线调试」页面查看 IP 地址和端口，再用 connect 连接（配对端口与连接端口不同）。';
      }
    }
    return { text: '配对成功: ' + target + connectText };
  }
  if (action === 'connect') {
    let target = String(args.address || '').trim();
    const host = String(args.host || '').trim();
    const port = Number(args.port || 5555);
    if (!target && host) target = host + ':' + port;
    if (!target || !/^[\w.:-]+:\d+$/.test(target)) throw new Error('connect needs address (host:port) or host + port');
    const r = await runAdb(hub.bin, ['connect', target], { timeoutMs: 20_000, signal });
    const out = ((r.stdout || '') + (r.stderr || '')).trim();
    if (!/connected to|already connected/i.test(out)) throw new Error('adb connect failed: ' + out.slice(0, 300));
    return { text: out.slice(0, 300) };
  }
  if (action === 'disconnect') {
    let target = String(args.address || '').trim();
    if (!target && args.device) target = String(args.device);
    if (!target && args.host) target = String(args.host) + ':' + Number(args.port || 5555);
    if (!target) throw new Error('disconnect needs address (host:port) or device serial');
    if (args.device) { try { hub.stopMirror(args.device); } catch {} }
    const r = await runAdb(hub.bin, ['disconnect', target], { timeoutMs: 10_000, signal });
    return { text: 'adb disconnect ' + target + ': ' + ((r.stdout || '') + (r.stderr || '')).trim().slice(0, 200) };
  }
  if (action === 'info') {
    const row = await hub.pickDevice(args.device);
    const serial = row.serial;
    const facts = await hub.deviceFacts(serial);
    const r = await adbShell(hub.bin, serial, "dumpsys battery | grep -E ' level:| temperature:' | head -2; ip -f inet addr show wlan0 2>/dev/null | grep 'inet ' | head -1", { timeoutMs: 8000, signal });
    const out = r.stdout.replace(/\r/g, '').trim();
    const level = /level:\s*(\d+)/.exec(out)?.[1];
    const temp = /temperature:\s*(\d+)/.exec(out)?.[1];
    const ip = /inet\s+(\d+\.\d+\.\d+\.\d+)/.exec(out)?.[1];
    const text = [
      serial + (row.model ? ' (' + row.model + ')' : ''),
      'Android ' + (facts.android || '?') + ' / SDK ' + (facts.sdk ?? '?') + ' / ' + (facts.naturalWidth || '?') + 'x' + (facts.naturalHeight || '?'),
      '连接: ' + (row.wireless ? '无线 ADB' : 'USB') + (row.state === 'device' ? ' · 在线' : ' · ' + row.state),
      level ? '电量: ' + level + '%' + (temp ? ' · 温度 ' + (Number(temp) / 10).toFixed(1) + '°C' : '') : '电量: 未知',
      ip ? 'WLAN IP: ' + ip : 'WLAN IP: 未取到',
    ].join('\n');
    return { text };
  }
  throw new Error('unknown wireless action "' + action + '"; use list|pair|connect|disconnect|info');
}


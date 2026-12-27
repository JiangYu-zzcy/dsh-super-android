/**
 * Quick-jump destinations: Android Settings actions plus a few key events.
 * Every entry resolves to an `am start` intent on the device.
 */
export const SHORTCUTS = [
  { id: 'settings', label: '系统设置', action: 'android.settings.SETTINGS' },
  { id: 'wifi', label: 'WLAN / Wi-Fi', action: 'android.settings.WIFI_SETTINGS' },
  { id: 'bluetooth', label: '蓝牙', action: 'android.settings.BLUETOOTH_SETTINGS' },
  { id: 'apps', label: '应用管理', action: 'android.settings.APPLICATION_SETTINGS' },
  { id: 'app-info', label: '应用详情', action: 'android.settings.APPLICATION_DETAILS_SETTINGS', needsPackage: true, data: 'package:{package}' },
  { id: 'notifications', label: '通知', action: 'android.settings.NOTIFICATION_SETTINGS' },
  { id: 'battery', label: '电池', action: 'android.settings.BATTERY_SAVER_SETTINGS' },
  { id: 'storage', label: '存储', action: 'android.settings.INTERNAL_STORAGE_SETTINGS' },
  { id: 'display', label: '显示', action: 'android.settings.DISPLAY_SETTINGS' },
  { id: 'sound', label: '声音', action: 'android.settings.SOUND_SETTINGS' },
  { id: 'location', label: '位置信息', action: 'android.settings.LOCATION_SOURCE_SETTINGS' },
  { id: 'security', label: '安全', action: 'android.settings.SECURITY_SETTINGS' },
  { id: 'accessibility', label: '无障碍', action: 'android.settings.ACCESSIBILITY_SETTINGS' },
  { id: 'developer', label: '开发者选项', action: 'android.settings.APPLICATION_DEVELOPMENT_SETTINGS' },
  { id: 'language', label: '语言与输入', action: 'android.settings.LOCALE_SETTINGS' },
  { id: 'date', label: '日期与时间', action: 'android.settings.DATE_SETTINGS' },
  { id: 'about', label: '关于手机', action: 'android.settings.DEVICE_INFO_SETTINGS' },
];
export const KEY_SHORTCUTS = [
  { id: 'home', label: '返回桌面', keyevent: 'KEYCODE_HOME' },
  { id: 'recents', label: '最近任务', keyevent: 'KEYCODE_APP_SWITCH' },
];
export function findShortcut(target) {
  const needle = String(target || '').toLowerCase();
  return SHORTCUTS.find((s) => s.id === needle) || null;
}

/** Build the device-side `am start` command for a shortcut or explicit intent options. */
export function buildIntentCommand(shortcut, options = {}) {
  const args = ['am', 'start', '-W'];
  const action = shortcut ? shortcut.action : options.action;
  const data = shortcut && shortcut.needsPackage ? shortcut.data.replace('{package}', options.package || '') : options.data;
  if (action) args.push('-a', action);
  if (data) args.push('-d', data);
  if (options.component) args.push('-n', options.component);
  if (options.package && !action && !options.component) args.push('-p', options.package);
  if (options.extras) {
    for (const [k, v] of Object.entries(options.extras)) {
      if (typeof v === 'string') args.push('--es', k, v);
      else if (typeof v === 'number') args.push('--ei', k, String(v));
      else if (typeof v === 'boolean') args.push('--ez', k, String(v));
    }
  }
  const quote = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'";
  return args.map((a) => (/^[A-Za-z0-9_./:%@-]+$/.test(a) ? a : quote(a))).join(' ');
}

/** Parse `am start -W` output. */
export function parseAmStart(stdout) {
  const text = String(stdout || '').replace(/\r/g, '');
  const status = /Status:\s*(\S+)/.exec(text)?.[1];
  const total = /TotalTime:\s*(\d+)/.exec(text)?.[1];
  const component = /(?:Activity|LaunchActivity):\s*([\w.$]+\/[\w.$]+)/.exec(text)?.[1]
    || /cmp=([\w.$]+\/[\w.$]+)/.exec(text)?.[1];
  const error = /(Error:[^\n]+|Exception[^\n]+|Permission Denial[^\n]+)/.exec(text)?.[1];
  return { status, totalTimeMs: total ? Number(total) : undefined, component, error: error || undefined, ok: !error && (status === undefined || status === 'ok' || status === 'ok ') };
}


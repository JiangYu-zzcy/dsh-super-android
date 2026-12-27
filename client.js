/**
 * DSH 超级 Android 操作助手 — browser module (0.2 experience upgrade).
 * Native right-sidebar tab: high-fps scrcpy mirror with virtual AI cursor, pause/takeover
 * controls, short reference chips, component picker, logcat, per-app performance recorder,
 * wireless ADB and a settings page.
 */
window.__ModuleLoader__.load({
  id: 'dsh-super-android',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useRef, useCallback, useMemo } = React;

    const API = '/_dsh/dsh-super-android';
    const KIND = 'super-android';
    const DEF_ID = 'dsh-super-android/tab';
    const NS = 'superAndroid';
    const VERSION = '0.2.0';

    const QUICK_TARGETS = [
      ['settings', 'qt_settings'], ['wifi', 'qt_wifi'], ['bluetooth', 'qt_bluetooth'],
      ['notifications', 'qt_notifications'], ['battery', 'qt_battery'], ['storage', 'qt_storage'],
      ['display', 'qt_display'], ['apps', 'qt_apps'], ['developer', 'qt_developer'],
      ['about', 'qt_about'], ['home', 'home'], ['recents', 'recents'],
    ];

    const ZH = {
      tabTitle: 'Android 操作助手', guideTitle: 'Android 操作助手',
      guideDesc: '投屏 · 光标动画 · 短引用 · 日志 · 性能 · 设置',
      headerButton: 'Android', headerTitle: '打开 DSH 超级 Android 操作助手',
      tabMirror: '投屏', tabElements: '组件', tabLogs: '日志', tabPerf: '性能', tabSettings: '设置',
      noDevice: '未发现已连接的 Android 设备。可点右上角无线图标配对或连接手机。',
      rescan: '刷新设备列表',
      online: '在线', offline: '离线', wireless: '无线', usb: 'USB', emulator: '模拟器',
      connecting: '正在连接设备并启动 H.264 投屏…',
      streamEnded: '投屏已结束', streamError: '投屏出错', retry: '重试',
      pickOn: '选取组件 · 开', pickOff: '选取组件',
      pickHint: '选取模式：移动鼠标预览控件边界，点一下即可把短引用芯片插入对话框。',
      touchHint: '正常模式：点按或拖动操作手机，滚轮滚动；你动手时 AI 会自动暂停。',
      pickBusy: '识别中…', pickNotFound: '这里没有识别到控件，请点有文字或图标的区域', pickPreparing: '正在建立控件索引…',
      cited: '已插入组件引用', citedFail: '插入引用失败，请点一下输入框后重试', noInput: '当前会话的输入框不可用',
      back: '返回', home: '主页', recents: '多任务', enterKey: '回车', volDown: '音量−', volUp: '音量+',
      typePlaceholder: '向手机输入文字（中文需投屏运行或 ADBKeyboard）', send: '发送',
      quickJump: '快捷跳转…',
      qt_settings: '系统设置', qt_wifi: 'WLAN', qt_bluetooth: '蓝牙', qt_notifications: '通知',
      qt_battery: '电池', qt_storage: '存储', qt_display: '显示', qt_apps: '应用管理',
      qt_developer: '开发者选项', qt_about: '关于手机',
      keyboard: '输入法', kbTitle: '中文输入（ADBKeyboard）',
      kbHint: '投屏运行时中文通过剪贴板粘贴即可输入；若想在不开投屏时也能输入中文，可安装 ADBKeyboard 并切换为当前输入法。',
      kbInstall: '安装并切换 ADBKeyboard', kbInstalling: '正在安装…',
      aiIdle: 'AI 空闲', aiWorking: 'AI 正在操作', aiPaused: 'AI 已暂停',
      aiStop: '停止', aiPause: '暂停', aiResume: '继续', aiPauseIdle: '暂停 AI',
      pausedUser: 'AI 已被手动暂停', pausedTouch: '检测到你正在操作手机，AI 已自动暂停',
      pausedPanel: '你在操作投屏面板，AI 已暂停',
      pausedHint: '点“继续”让 AI 接着做；点“停止”结束本次操作。',
      pausedOverlayTitle: 'AI 已暂停', currentStep: '当前步骤',
      touchWatchOn: '物理触摸检测：开', touchWatchOff: '物理触摸检测：关',
      touchWatchStarting: '物理触摸检测：准备中', touchWatchUnsupported: '物理触摸检测不可用',
      wirelessTitle: '无线 ADB', wirelessDesc: '配对、连接或断开手机，支持 mDNS 自动发现',
      devicesTitle: '已连接设备', mdnsTitle: 'mDNS 发现', mdnsEmpty: '没有发现 mDNS 配对 / 连接服务',
      mdnsHint: '点选服务可填入下方表单', pairTitle: '配对码配对',
      pairTitleHint: '手机：开发者选项 → 无线调试 → 使用配对码配对设备',
      host: '主机 / IP', port: '配对端口', code: '6 位配对码', pairBtn: '配对并连接',
      connectTitle: '连接已配对设备', connectAddr: '地址 ip:port', connectBtn: '连接', disconnect: '断开',
      installKb: '安装 ADBKeyboard', wirelessRefresh: '刷新', pairing: '正在配对…', connectingW: '正在连接…',
      elementsRefresh: '刷新', elementsHint: '点一行把组件引用插入对话框；AI 会用短 token 解析并按身份定位。',
      elementsEmpty: '当前没有控件数据', elementsCount: '个控件',
      elementsFilterPlaceholder: '筛选文本 / id / 类型', cite: '引用',
      elementsStale: '快照已过期，正在后台刷新…',
      logsRefresh: '刷新', logsAuto: '自动刷新', logsLevel: '级别', logsApp: '包名',
      logsAppPlaceholder: '包名（留空 = 全部）', logsFilter: '正则过滤', logsLines: '行数',
      logsCrash: '崩溃缓冲', logsCopy: '复制', logsEmpty: '暂无日志', logsNow: '当前应用',
      perfTitle: '应用性能记录', perfSubtitle: '真实帧率、Jank、CPU / GPU、内存、温度与最忙线程，支持保存回看',
      perfTarget: '目标应用', perfTargetPlaceholder: '输入或选择包名', perfForeground: '取当前前台',
      perfInterval: '采样间隔', perfStart: '开始记录', perfStop: '停止记录', perfRecording: '记录中',
      perfLaunchHint: '未运行时会自动启动应用', perfAppsLoading: '读取应用列表…',
      perfReveal: '打开记录文件夹', perfRefreshRecords: '刷新记录',
      perfCardFps: '帧率', perfCardJank: 'Jank', perfCardFrame90: '帧耗时 P90', perfCardFrame99: '帧耗时 P99',
      perfCardCpu: 'CPU', perfCardGpu: 'GPU', perfCardPss: '内存 PSS', perfCardRss: '内存 RSS',
      perfCardTemp: 'CPU 温度', perfCardThreads: '线程', perfCardBattery: '电量',
      perfNoData: '选择应用并开始记录，实时曲线与指标会出现在这里。', perfLive: '实时', perfHistory: '历史回看',
      perfChartTitle: '趋势', chartFps: '帧率', chartFrame: '帧耗时', chartCpuGpu: 'CPU / GPU', chartMemory: '内存',
      perfAvg: '均值', perfPeak: '峰值', perfMin: '最低', perfThreadsTitle: '最忙线程',
      perfThreadsEmpty: '暂无最忙线程数据', perfStackTitle: '调用栈 / 线程快照', perfStackBtn: '抓取调用栈',
      perfStackBusy: '正在抓取…',
      perfStackHint: '原生调用栈通常需要 root 或可调试应用；失败时 Host 会如实提示，并给出线程 CPU 排行。',
      perfRecordsTitle: '记录列表', perfRecordsEmpty: '还没有记录', perfRecordOpen: '查看',
      perfRecordExport: 'JSON', perfRecordExportCsv: 'CSV', perfRecordDelete: '删除',
      perfRecordViewing: '正在查看：', perfRecordBackLive: '回到实时', perfRecordSamples: '样本',
      perfRecordDuration: '时长', perfRecordLoading: '加载记录中…', perfRecordSelect: '点击一条记录查看完整曲线',
      perfHint: '完整数据保存在本机 ~/.dsh/dsh-super-android/records',
      perfDeleteConfirm: '删除这条性能记录？', perfStackNone: '尚未抓取调用栈。',
      settingsTitle: '设置', settingsSubtitle: '投屏质量、动画与接管、引用、性能采样与日志偏好，保存在本机',
      setMirror: '投屏', setMirrorSize: '最大分辨率', setMirrorSizeHint: '按比例缩小到该尺寸上限；原始 = 不缩放（更耗性能）',
      setMirrorFps: '帧率上限', setMirrorBitrate: '码率',
      setMotion: '虚拟光标与操作动画', setMotionEnabled: '显示虚拟光标和动作动画',
      setMotionEnabledHint: 'AI 操作手机时在投屏上显示平滑滑动的光标、点击波纹、滑动轨迹与输入提示',
      setMotionSpeed: '动画速度', speedSlow: '慢', speedNormal: '标准', speedFast: '快', speedFastest: '很快',
      setCursor: '显示光标箭头', setRipple: '点击波纹',
      setControl: '暂停与用户接管', setAutoPause: '我操作手机时自动暂停 AI',
      setAutoPauseHint: '监听物理触摸与面板操作；AI 会停下来等你点“继续”',
      setPauseTimeout: '暂停等待上限', setPauseTimeoutHint: '超过后 AI 自动放弃本次批量操作',
      setRef: '组件引用', setRefMode: '插入输入框的形式', setRefChip: '短芯片（推荐）', setRefText: '短文本',
      setRefChipHint: '输入框只显示一个紧凑芯片，发送时才序列化为 [安卓组件 android:p1 "…"]',
      setRefTextHint: '直接插入约 30 字符的 [安卓组件 android:p1 "…"] 文本', setRefLabelMax: '芯片标签最大字数',
      setPerf: '性能采样', setPerfInterval: '默认采样间隔', setPerfMax: '最多保留样本（单次记录）',
      setPerfMemEvery: '内存 / 线程采样频率',
      setPerfMemEveryHint: '每 N 次采样读取一次 meminfo 与线程明细（更省设备性能）',
      setLogs: '日志', setLogsLines: '默认行数', setLogsAuto: '自动刷新间隔',
      setAbout: '关于', setAdbPath: 'adb 路径（可选）',
      setAdbPathHint: '留空自动查找；修改后下次重载插件生效', setConfigPath: '配置文件',
      setTools: 'AI 工具', setToolsList: 'observe · do · open · ref · device · logcat · dev · perf',
      setSave: '保存设置', setReset: '恢复默认', setSaving: '保存中…', setDirty: '有未保存的更改',
      setSavedToast: '设置已保存', setResetToast: '已恢复默认设置',
      setMirrorRestartNote: '投屏参数变更会重启投屏连接', setRecordsPath: '记录目录',
      copyDone: '已复制', copyFail: '复制失败', close: '关闭',
    };

    const EN = {
      tabTitle: 'Android Assistant', guideTitle: 'Android Assistant',
      guideDesc: 'Mirror · cursor motion · chips · logs · perf · settings',
      headerButton: 'Android', headerTitle: 'Open DSH Super Android Assistant',
      tabMirror: 'Mirror', tabElements: 'Elements', tabLogs: 'Logs', tabPerf: 'Perf', tabSettings: 'Settings',
      noDevice: 'No Android device connected. Use the wireless button at the top right to pair or connect.',
      rescan: 'Refresh devices', online: 'online', offline: 'offline', wireless: 'wireless', usb: 'USB', emulator: 'emulator',
      connecting: 'Connecting and starting the H.264 mirror…', streamEnded: 'Mirror ended', streamError: 'Mirror error', retry: 'Retry',
      pickOn: 'Pick · ON', pickOff: 'Pick element',
      pickHint: 'Pick mode: hover to preview bounds, click a control to insert a short reference chip into the composer.',
      touchHint: 'Touch mode: tap or drag to control the phone, wheel to scroll. Your touch auto-pauses the AI.',
      pickBusy: 'Inspecting…', pickNotFound: 'No control at this point — click something with text or an icon', pickPreparing: 'Building control index…',
      cited: 'Element reference inserted', citedFail: 'Could not insert — click the composer and try again',
      noInput: 'The composer is unavailable in this session',
      back: 'Back', home: 'Home', recents: 'Recents', enterKey: 'Enter', volDown: 'Vol−', volUp: 'Vol+',
      typePlaceholder: 'Type text on the phone (CJK needs mirror or ADBKeyboard)', send: 'Send', quickJump: 'Quick jump…',
      qt_settings: 'Settings', qt_wifi: 'Wi-Fi', qt_bluetooth: 'Bluetooth', qt_notifications: 'Notifications',
      qt_battery: 'Battery', qt_storage: 'Storage', qt_display: 'Display', qt_apps: 'Apps',
      qt_developer: 'Developer options', qt_about: 'About phone',
      keyboard: 'Keyboard', kbTitle: 'CJK input (ADBKeyboard)',
      kbHint: 'While the mirror runs, CJK text is pasted through the clipboard. To type CJK without the mirror, install ADBKeyboard and switch to it.',
      kbInstall: 'Install & switch ADBKeyboard', kbInstalling: 'Installing…',
      aiIdle: 'AI idle', aiWorking: 'AI is operating', aiPaused: 'AI paused',
      aiStop: 'Stop', aiPause: 'Pause', aiResume: 'Resume', aiPauseIdle: 'Pause AI',
      pausedUser: 'AI was paused manually', pausedTouch: 'You touched the phone — AI paused automatically',
      pausedPanel: 'You interacted with the panel — AI is paused',
      pausedHint: 'Resume lets the AI continue; Stop ends this operation.',
      pausedOverlayTitle: 'AI paused', currentStep: 'Current step',
      touchWatchOn: 'Touch watch: on', touchWatchOff: 'Touch watch: off',
      touchWatchStarting: 'Touch watch: starting', touchWatchUnsupported: 'Touch watch unavailable',
      wirelessTitle: 'Wireless ADB', wirelessDesc: 'Pair, connect or disconnect a phone; mDNS discovery included',
      devicesTitle: 'Connected devices', mdnsTitle: 'mDNS discovery', mdnsEmpty: 'No mDNS pairing / connect services found',
      mdnsHint: 'Click a service to fill the forms below', pairTitle: 'Pair with a code',
      pairTitleHint: 'Phone: Developer options → Wireless debugging → Pair device with pairing code',
      host: 'Host / IP', port: 'Pairing port', code: '6-digit code', pairBtn: 'Pair & connect',
      connectTitle: 'Connect a paired device', connectAddr: 'Address ip:port', connectBtn: 'Connect', disconnect: 'Disconnect',
      installKb: 'Install ADBKeyboard', wirelessRefresh: 'Refresh', pairing: 'Pairing…', connectingW: 'Connecting…',
      elementsRefresh: 'Refresh', elementsHint: 'Click a row to insert a reference chip; the AI resolves the short token and relocates by identity.',
      elementsEmpty: 'No controls captured yet', elementsCount: 'controls',
      elementsFilterPlaceholder: 'Filter text / id / class', cite: 'Cite', elementsStale: 'Snapshot is stale — refreshing in the background…',
      logsRefresh: 'Refresh', logsAuto: 'Auto refresh', logsLevel: 'Level', logsApp: 'Package',
      logsAppPlaceholder: 'package (empty = all)', logsFilter: 'Regex filter', logsLines: 'Lines',
      logsCrash: 'Crash buffer', logsCopy: 'Copy', logsEmpty: 'No logs', logsNow: 'Foreground app',
      perfTitle: 'Per-app performance', perfSubtitle: 'Real FPS, jank, CPU / GPU, memory, thermals and busiest threads — recorded and replayable',
      perfTarget: 'Target app', perfTargetPlaceholder: 'Type or pick a package', perfForeground: 'Use foreground',
      perfInterval: 'Interval', perfStart: 'Start recording', perfStop: 'Stop recording', perfRecording: 'REC',
      perfLaunchHint: 'The app is launched automatically if not running', perfAppsLoading: 'Loading installed apps…',
      perfReveal: 'Open records folder', perfRefreshRecords: 'Refresh records',
      perfCardFps: 'Frame rate', perfCardJank: 'Jank', perfCardFrame90: 'Frame P90', perfCardFrame99: 'Frame P99',
      perfCardCpu: 'CPU', perfCardGpu: 'GPU', perfCardPss: 'Memory PSS', perfCardRss: 'Memory RSS',
      perfCardTemp: 'CPU temp', perfCardThreads: 'Threads', perfCardBattery: 'Battery',
      perfNoData: 'Pick an app and start recording — live charts and metrics will appear here.', perfLive: 'Live', perfHistory: 'Saved',
      perfChartTitle: 'Trend', chartFps: 'FPS', chartFrame: 'Frame time', chartCpuGpu: 'CPU / GPU', chartMemory: 'Memory',
      perfAvg: 'avg', perfPeak: 'peak', perfMin: 'min', perfThreadsTitle: 'Busiest threads',
      perfThreadsEmpty: 'No thread data yet', perfStackTitle: 'Stacks / threads snapshot', perfStackBtn: 'Capture stacks',
      perfStackBusy: 'Capturing…',
      perfStackHint: 'Native stacks usually need root or a debuggable app; when refused the Host says so and returns a thread-CPU ranking instead.',
      perfRecordsTitle: 'Records', perfRecordsEmpty: 'No records yet', perfRecordOpen: 'Open',
      perfRecordExport: 'JSON', perfRecordExportCsv: 'CSV', perfRecordDelete: 'Delete',
      perfRecordViewing: 'Viewing:', perfRecordBackLive: 'Back to live', perfRecordSamples: 'samples',
      perfRecordDuration: 'duration', perfRecordLoading: 'Loading record…', perfRecordSelect: 'Click a record to see its full charts',
      perfHint: 'Full data stays on this machine in ~/.dsh/dsh-super-android/records',
      perfDeleteConfirm: 'Delete this performance record?', perfStackNone: 'No stack captured yet.',
      settingsTitle: 'Settings', settingsSubtitle: 'Mirror quality, motion & takeover, references, sampling and log defaults — stored locally',
      setMirror: 'Mirror', setMirrorSize: 'Max size', setMirrorSizeHint: 'Downscaled to this bound; Original = no downscale (heavier)',
      setMirrorFps: 'FPS limit', setMirrorBitrate: 'Bitrate',
      setMotion: 'Virtual cursor & motion', setMotionEnabled: 'Show cursor and operation animations',
      setMotionEnabledHint: 'While the AI operates, glide a cursor across the mirror with click ripples, swipe trails and typing cues',
      setMotionSpeed: 'Animation speed', speedSlow: 'Slow', speedNormal: 'Normal', speedFast: 'Fast', speedFastest: 'Fastest',
      setCursor: 'Show cursor arrow', setRipple: 'Click ripples',
      setControl: 'Pause & takeover', setAutoPause: 'Auto-pause the AI when I use the phone',
      setAutoPauseHint: 'Watches physical touches and panel input; the AI waits until you press Resume',
      setPauseTimeout: 'Pause wait limit', setPauseTimeoutHint: 'After this the AI abandons the current batch',
      setRef: 'Element references', setRefMode: 'Insertion form', setRefChip: 'Short chip (recommended)', setRefText: 'Short text',
      setRefChipHint: 'The composer shows one compact chip; it serializes to [安卓组件 android:p1 "…"] only at send time',
      setRefTextHint: 'Inserts the ~30-char [安卓组件 android:p1 "…"] text directly', setRefLabelMax: 'Max chip label length',
      setPerf: 'Performance sampling', setPerfInterval: 'Default interval', setPerfMax: 'Max samples per record',
      setPerfMemEvery: 'Memory / threads cadence',
      setPerfMemEveryHint: 'Reads meminfo and per-thread details every N samples (lighter on the device)',
      setLogs: 'Logs', setLogsLines: 'Default lines', setLogsAuto: 'Auto refresh interval',
      setAbout: 'About', setAdbPath: 'adb path (optional)',
      setAdbPathHint: 'Empty = auto-detect; takes effect after the plugin reloads', setConfigPath: 'Config file',
      setTools: 'AI tools', setToolsList: 'observe · do · open · ref · device · logcat · dev · perf',
      setSave: 'Save settings', setReset: 'Reset to defaults', setSaving: 'Saving…', setDirty: 'Unsaved changes',
      setSavedToast: 'Settings saved', setResetToast: 'Defaults restored',
      setMirrorRestartNote: 'Changing mirror options restarts the mirror', setRecordsPath: 'Records folder',
      copyDone: 'Copied', copyFail: 'Copy failed', close: 'Close',
    };

    const CSS = [
      '.dsa-root{position:relative;display:flex;flex-direction:column;height:100%;min-height:520px;min-width:0;overflow:hidden;color:var(--dsw-alias-label-primary,#1f2328);font-family:var(--dsw-font-family,ui-sans-serif,system-ui,-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif);font-size:13px;line-height:1.45;--dsa-brand:#2f9e6e;--dsa-brand-2:#3b82f6;--dsa-brand-soft:rgba(47,158,110,.12);--dsa-bg:var(--dsw-alias-bg-base,#fff);--dsa-card:var(--dsw-alias-bg-layer-1,#fff);--dsa-layer2:var(--dsw-alias-bg-layer-2,#f3f5f7);--dsa-hover:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-3,#eef1f4));--dsa-line:var(--dsw-alias-border-l1,rgba(15,23,42,.09));--dsa-fg:var(--dsw-alias-label-primary,#1f2328);--dsa-fg2:var(--dsw-alias-label-secondary,#4b5563);--dsa-fg3:var(--dsw-alias-label-caption,#6b7280);background:linear-gradient(180deg,var(--dsa-bg) 0%,color-mix(in oklab,var(--dsa-bg) 93%,var(--dsa-brand) 7%) 100%);}',
      '.dsa-root *{box-sizing:border-box;}',
      '.dsa-root button,.dsa-root input,.dsa-root select{font-family:inherit;}',
      '.dsa-root ::-webkit-scrollbar{width:8px;height:8px;}.dsa-root ::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--dsa-fg3) 32%,transparent);border-radius:999px;border:2px solid transparent;background-clip:padding-box;}.dsa-root ::-webkit-scrollbar-track{background:transparent;}',
      '.dsa-topbar{display:flex;align-items:center;gap:7px;padding:12px 12px 8px;flex:none;}',
      '.dsa-device{flex:1;min-width:0;display:flex;align-items:center;gap:8px;background:var(--dsa-card);border:1px solid var(--dsa-line);border-radius:13px;padding:5px 9px 5px 10px;box-shadow:0 1px 2px rgba(15,23,42,.04);}',
      '.dsa-dot{width:8px;height:8px;border-radius:50%;background:#94a3b8;flex:none;box-shadow:0 0 0 3px rgba(148,163,184,.16);}',
      '.dsa-dot.on{background:#22c55e;box-shadow:0 0 0 3px rgba(34,197,94,.18);}',
      '.dsa-device-select{appearance:none;-webkit-appearance:none;border:0;outline:0;background:transparent;color:var(--dsa-fg);font-size:12.5px;font-weight:650;flex:1;min-width:0;cursor:pointer;text-overflow:ellipsis;padding:2px 0;}',
      '.dsa-device-select:disabled{color:var(--dsa-fg3);}',
      '.dsa-device-meta{font-size:10px;color:var(--dsa-fg3);white-space:nowrap;flex:none;}',
      '.dsa-iconbtn{width:31px;height:31px;flex:none;display:inline-flex;align-items:center;justify-content:center;border-radius:10px;border:1px solid var(--dsa-line);background:var(--dsa-card);color:var(--dsa-fg2);cursor:pointer;transition:background .15s,color .15s,transform .08s,border-color .15s;padding:0;}',
      '.dsa-iconbtn:hover{background:var(--dsa-hover);color:var(--dsa-fg);}',
      '.dsa-iconbtn:active{transform:scale(.93);}',
      '.dsa-iconbtn.on{background:var(--dsa-brand-soft);border-color:color-mix(in srgb,var(--dsa-brand) 50%,transparent);color:var(--dsa-brand);}',
      '.dsa-iconbtn:disabled{opacity:.4;cursor:not-allowed;}',
      '.dsa-tabs{display:flex;gap:2px;margin:0 12px 8px;padding:4px;border-radius:13px;background:var(--dsa-layer2);border:1px solid var(--dsa-line);flex:none;}',
      '.dsa-tab{flex:1;min-width:0;display:flex;align-items:center;justify-content:center;gap:5px;padding:6px 4px;border:0;border-radius:9px;background:transparent;color:var(--dsa-fg2);font-size:11.5px;font-weight:600;cursor:pointer;transition:background .16s,color .16s,box-shadow .16s;white-space:nowrap;}',
      '.dsa-tab:hover{color:var(--dsa-fg);}',
      '.dsa-tab.on{background:var(--dsa-card);color:var(--dsa-fg);box-shadow:0 1px 4px rgba(15,23,42,.10),0 0 0 1px var(--dsa-line);}',
      '.dsa-tab.on svg{color:var(--dsa-brand);}',
      '.dsa-tab .rec{width:6px;height:6px;border-radius:50%;background:#ef4444;animation:dsa-blink 1.2s infinite;}',
      '.dsa-main{flex:1;min-height:0;display:flex;flex-direction:column;padding:0 12px 10px;overflow:hidden;}',
      '.dsa-pane{flex:1;min-height:0;display:flex;flex-direction:column;gap:9px;overflow-y:auto;padding:1px 1px 4px;}',
      '.dsa-mirror-tab{flex:1;min-height:0;display:flex;flex-direction:column;gap:8px;overflow-y:auto;padding:1px 1px 2px;}',
      '.dsa-card{background:var(--dsa-card);border:1px solid var(--dsa-line);border-radius:16px;box-shadow:0 1px 2px rgba(15,23,42,.03);}',
      '.dsa-pad{padding:12px;}',
      '.dsa-hint{font-size:10.5px;line-height:1.55;color:var(--dsa-fg3);margin:0;}',
      '.dsa-empty{padding:22px 14px;text-align:center;color:var(--dsa-fg3);font-size:11.5px;line-height:1.6;}',
      '.dsa-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;border:1px solid var(--dsa-line);background:var(--dsa-card);color:var(--dsa-fg);border-radius:11px;padding:7px 11px;font-size:12px;font-weight:600;cursor:pointer;transition:background .15s,border-color .15s,transform .08s,filter .15s,box-shadow .15s;white-space:nowrap;line-height:1.2;}',
      '.dsa-btn:hover{background:var(--dsa-hover);}.dsa-btn:active{transform:scale(.965);}.dsa-btn:disabled{opacity:.42;cursor:not-allowed;transform:none;filter:none;}',
      '.dsa-btn.primary{border-color:transparent;background:linear-gradient(135deg,var(--dsa-brand),#2b8fd8 85%);color:#fff;box-shadow:0 6px 16px rgba(47,158,110,.26);}',
      '.dsa-btn.primary:hover{filter:brightness(1.07);background:linear-gradient(135deg,var(--dsa-brand),#2b8fd8 85%);}',
      '.dsa-btn.active{background:var(--dsa-brand-soft);border-color:color-mix(in srgb,var(--dsa-brand) 55%,transparent);color:var(--dsa-brand);}',
      '.dsa-btn.warn{color:#b45309;border-color:rgba(245,158,11,.4);background:rgba(245,158,11,.1);}',
      '.dsa-btn.danger{color:#dc2626;border-color:rgba(239,68,68,.32);background:rgba(239,68,68,.08);}',
      '.dsa-btn.ghost{background:transparent;border-color:transparent;color:var(--dsa-fg2);}',
      '.dsa-btn.ghost:hover{background:var(--dsa-hover);}',
      '.dsa-btn.small{padding:4px 8px;font-size:10.5px;border-radius:8px;gap:4px;}',
      '.dsa-btn.dangerfade{color:#dc2626;border-color:rgba(239,68,68,.32);background:linear-gradient(135deg,#ef4444,#f97316);color:#fff;border-color:transparent;box-shadow:0 6px 16px rgba(239,68,68,.25);}',
      '.dsa-selectwrap{position:relative;display:inline-flex;align-items:center;min-width:0;max-width:100%;}',
      '.dsa-selectwrap svg{position:absolute;right:8px;pointer-events:none;color:var(--dsa-fg3);}',
      '.dsa-select{appearance:none;-webkit-appearance:none;border:1px solid var(--dsa-line);background:var(--dsa-card);color:var(--dsa-fg);border-radius:11px;padding:6px 25px 6px 9px;font-size:11.5px;font-weight:600;max-width:100%;cursor:pointer;outline:none;min-width:0;}',
      '.dsa-select:focus{border-color:color-mix(in srgb,var(--dsa-brand) 55%,transparent);}',
      '.dsa-input{flex:1;min-width:0;border:1px solid var(--dsa-line);background:var(--dsa-layer2);color:var(--dsa-fg);border-radius:11px;padding:8px 10px;font-size:12px;outline:none;transition:border-color .15s,box-shadow .15s,background .15s;}',
      '.dsa-input:focus{border-color:color-mix(in srgb,var(--dsa-brand) 55%,transparent);box-shadow:0 0 0 3px var(--dsa-brand-soft);background:var(--dsa-card);}',
      '.dsa-input::placeholder{color:var(--dsa-fg3);}',
      '.dsa-input.small{padding:5px 8px;font-size:11px;border-radius:9px;}',
      '.dsa-seg{display:inline-flex;background:var(--dsa-layer2);border:1px solid var(--dsa-line);border-radius:10px;padding:2px;gap:1px;flex-wrap:wrap;}',
      '.dsa-seg button{border:0;background:transparent;color:var(--dsa-fg2);font-size:11px;font-weight:650;padding:3px 8px;border-radius:7px;cursor:pointer;transition:background .15s,color .15s,box-shadow .15s;line-height:1.4;}',
      '.dsa-seg button:hover{color:var(--dsa-fg);}',
      '.dsa-seg button.on{background:var(--dsa-card);color:var(--dsa-fg);box-shadow:0 1px 3px rgba(15,23,42,.12);}',
      '.dsa-seg button:disabled{opacity:.4;cursor:default;}',
      '.dsa-stagewrap{position:relative;height:clamp(310px,50vh,600px);flex:none;border-radius:20px;border:1px solid var(--dsa-line);overflow:hidden;display:flex;align-items:center;justify-content:center;background:radial-gradient(120% 85% at 50% 0%,rgba(47,158,110,.20),transparent 58%),radial-gradient(95% 85% at 85% 100%,rgba(59,130,246,.18),transparent 62%),var(--dsa-layer2);}',
      '.dsa-stage-shell{position:relative;flex:none;}',
      '.dsa-stage{position:absolute;inset:0;width:100%;height:100%;overflow:hidden;border-radius:18px;background:#05080a;box-shadow:0 22px 48px rgba(0,0,0,.36),0 0 0 1px rgba(255,255,255,.07);outline:none;touch-action:none;user-select:none;-webkit-user-select:none;}',
      '.dsa-video{position:absolute;inset:0;width:100%;height:100%;display:block;background:#05080a;}',
      '.dsa-root[data-pick="true"] .dsa-stage{cursor:crosshair;}',
      '.dsa-hover-layer{position:absolute;inset:0;pointer-events:none;z-index:2;}',
      '.dsa-hoverbox{position:absolute;border:2px solid #34d399;background:rgba(52,211,153,.14);border-radius:6px;box-shadow:0 0 0 1px rgba(255,255,255,.45) inset,0 4px 14px rgba(0,0,0,.25);transition:left .05s linear,top .05s linear,width .05s linear,height .05s linear;}',
      '.dsa-hoverbox span{position:absolute;left:-2px;bottom:100%;margin-bottom:4px;background:#0f172a;color:#f8fafc;font-size:10px;font-weight:600;padding:2px 6px;border-radius:6px;white-space:nowrap;max-width:220px;overflow:hidden;text-overflow:ellipsis;box-shadow:0 4px 10px rgba(0,0,0,.3);}',
'      .dsa-cursor-layer{position:absolute;inset:0;pointer-events:none;z-index:3;overflow:hidden;}',
'      .dsa-pointer{position:absolute;left:0;top:0;width:0;height:0;will-change:transform;}',
'      .dsa-cursor-tip{position:absolute;left:-2px;top:-2px;width:21px;height:21px;display:block;filter:drop-shadow(0 1px 2px rgba(15,23,42,.38));}',
'      .dsa-cursor-tip.pressing{animation:dsa-pointer-press 270ms cubic-bezier(.2,0,.2,1);}',
'      @keyframes dsa-pointer-press{0%{transform:scale(1);}36%{transform:scale(.86);}100%{transform:scale(1);}}',
'      .dsa-ripple{position:absolute;left:-21px;top:-21px;width:42px;height:42px;border:2px solid var(--dsw-alias-trajectory-accent,#3b82f6);border-radius:50%;box-sizing:border-box;opacity:0;animation:dsa-ripple 680ms ease-out forwards;}',
'      @keyframes dsa-ripple{0%{transform:scale(.15);opacity:.8;}100%{transform:scale(1);opacity:0;}}',
'      .dsa-dragline{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible;}',
'      .dsa-dragline line{stroke:var(--dsw-alias-trajectory-accent,#3b82f6);stroke-width:1.5;stroke-dasharray:5 4;vector-effect:non-scaling-stroke;opacity:.85;}',
'      .dsa-cursor-label{position:absolute;left:50%;bottom:18px;transform:translateX(-50%);max-width:84%;padding:5px 12px 5px 22px;border-radius:999px;background:rgba(10,15,22,.86);color:#f8fafc;font-size:11px;font-weight:600;line-height:1.5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border:1px solid rgba(255,255,255,.12);box-shadow:0 8px 24px rgba(0,0,0,.32);pointer-events:none;}',
'      .dsa-cursor-label::before{content:"";position:absolute;left:10px;top:50%;width:5px;height:5px;margin-top:-2.5px;border-radius:50%;background:#60a5fa;}',
      '.dsa-stage-chips{position:absolute;top:8px;left:8px;right:8px;display:flex;gap:5px;flex-wrap:wrap;z-index:5;pointer-events:none;}',
      '.dsa-chip{display:inline-flex;align-items:center;background:rgba(8,12,16,.62);color:#f8fafc;border:1px solid rgba(255,255,255,.14);backdrop-filter:blur(8px);border-radius:999px;padding:2px 8px;font-size:10px;font-weight:600;letter-spacing:.2px;font-variant-numeric:tabular-nums;line-height:1.55;}',
      '.dsa-chip.brand{background:linear-gradient(135deg,rgba(47,158,110,.94),rgba(59,130,246,.92));border-color:transparent;}',
      '.dsa-chip.live::before{content:"";display:inline-block;width:5px;height:5px;border-radius:50%;background:#34d399;margin-right:5px;box-shadow:0 0 0 3px rgba(52,211,153,.25);}',
      '.dsa-stage-cover{position:absolute;inset:0;z-index:6;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:9px;padding:18px;text-align:center;background:rgba(5,9,13,.82);color:#e2e8f0;font-size:11.5px;line-height:1.55;backdrop-filter:blur(2px);}',
      '.dsa-stage-cover .dsa-cover-title{font-size:13px;font-weight:700;color:#fff;}',
      '.dsa-stage-cover .dsa-cover-err{color:#fca5a5;font-size:10.5px;word-break:break-word;max-width:260px;}',
      '.dsa-spinner{width:22px;height:22px;border-radius:50%;border:2.5px solid rgba(255,255,255,.22);border-top-color:#34d399;animation:dsa-spin .8s linear infinite;flex:none;}',
      '.dsa-spinner.dark{border-color:color-mix(in srgb,var(--dsa-fg3) 25%,transparent);border-top-color:var(--dsa-brand);}',
      '.dsa-pause-cover{position:absolute;inset:0;z-index:8;display:flex;align-items:flex-start;justify-content:center;padding:38px 12px 12px;background:linear-gradient(180deg,rgba(6,10,14,.34),rgba(6,10,14,0) 46%);pointer-events:none;animation:dsa-fade .18s ease;}',
      '.dsa-pause-card{width:100%;max-width:245px;text-align:center;border-radius:16px;padding:13px 13px 12px;background:rgba(17,24,32,.95);border:1px solid rgba(255,255,255,.13);color:#f1f5f9;box-shadow:0 18px 44px rgba(0,0,0,.45);pointer-events:auto;}',
      '.dsa-pause-icon{width:34px;height:34px;border-radius:12px;display:inline-flex;align-items:center;justify-content:center;background:rgba(245,158,11,.18);color:#fbbf24;margin-bottom:5px;}',
      '.dsa-pause-title{font-size:13px;font-weight:750;margin:0 0 2px;}',
      '.dsa-pause-desc{font-size:11px;line-height:1.5;color:#cbd5e1;margin:0 0 10px;}',
      '.dsa-pause-actions{display:flex;gap:7px;justify-content:center;}',
      '.dsa-pause-card .dsa-btn{flex:1;max-width:110px;}',
      '.dsa-pickbusy{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);z-index:7;background:rgba(8,12,16,.78);color:#fff;border:1px solid rgba(255,255,255,.14);backdrop-filter:blur(8px);border-radius:999px;padding:4px 12px;font-size:10.5px;font-weight:600;display:flex;align-items:center;gap:6px;white-space:nowrap;}',
      '.dsa-mirrorbar{display:flex;align-items:center;gap:7px;flex:none;flex-wrap:wrap;}',
      '.dsa-mirrorbar .dsa-selectwrap{flex:1;min-width:110px;}',
      '.dsa-mirrorbar .dsa-select{width:100%;text-overflow:ellipsis;}',
      '.dsa-dock{flex:none;display:flex;flex-direction:column;gap:7px;padding:9px;border-radius:16px;background:var(--dsa-card);border:1px solid var(--dsa-line);box-shadow:0 1px 2px rgba(15,23,42,.03);}',
      '.dsa-keys{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:5px;}',
      '.dsa-key{height:32px;border-radius:10px;border:1px solid var(--dsa-line);background:var(--dsa-layer2);color:var(--dsa-fg);display:inline-flex;align-items:center;justify-content:center;gap:4px;cursor:pointer;font-size:10.5px;font-weight:650;transition:background .15s,transform .08s,border-color .15s,color .15s;padding:0 3px;min-width:0;white-space:nowrap;overflow:hidden;}',
      '.dsa-key:hover{background:var(--dsa-hover);border-color:color-mix(in srgb,var(--dsa-brand) 30%,var(--dsa-line));color:var(--dsa-brand);}',
      '.dsa-key:active{transform:scale(.94);}',
      '.dsa-key:disabled{opacity:.4;cursor:not-allowed;}',
      '.dsa-typebar{display:flex;gap:6px;align-items:center;}',
      '.dsa-send{width:37px;height:35px;flex:none;border:0;border-radius:11px;background:linear-gradient(135deg,var(--dsa-brand),var(--dsa-brand-2));color:#fff;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 4px 12px rgba(47,158,110,.28);transition:transform .08s,filter .15s;}',
      '.dsa-send:hover{filter:brightness(1.08);}.dsa-send:active{transform:scale(.94);}.dsa-send:disabled{opacity:.38;box-shadow:none;cursor:not-allowed;}',
      '.dsa-aibar{display:flex;align-items:center;gap:8px;flex:none;padding:7px 9px;border-radius:14px;background:var(--dsa-card);border:1px solid var(--dsa-line);}',
      '.dsa-sdot{width:8px;height:8px;border-radius:50%;background:#94a3b8;flex:none;}',
      '.dsa-sdot.working{background:var(--dsa-brand);animation:dsa-pulse 1.25s infinite;}',
      '.dsa-sdot.paused{background:#f59e0b;box-shadow:0 0 0 3px rgba(245,158,11,.18);}',
      '.dsa-aitext{flex:1;min-width:0;display:flex;flex-direction:column;line-height:1.3;}',
      '.dsa-aititle{font-size:11.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.dsa-aisub{font-size:10px;color:var(--dsa-fg3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.dsa-aiactions{display:flex;gap:5px;flex:none;}',
      '.dsa-el-tools{display:flex;gap:6px;align-items:center;flex:none;}',
      '.dsa-el-list{display:flex;flex-direction:column;gap:4px;}',
      '.dsa-el-row{display:flex;align-items:center;gap:8px;padding:7px 8px;border-radius:12px;border:1px solid transparent;background:var(--dsa-card);cursor:pointer;transition:background .18s ease,border-color .18s ease,transform .14s ease,box-shadow .18s ease;text-align:left;width:100%;color:inherit;box-shadow:0 1px 1px rgba(15,23,42,.02);}',
      '.dsa-el-row:hover{background:var(--dsa-hover);border-color:color-mix(in srgb,var(--dsa-brand) 32%,var(--dsa-line));transform:translateY(-1px);box-shadow:0 4px 10px rgba(15,23,42,.06);}',
      '.dsa-el-row:active{transform:scale(.992);}',
      '.dsa-role{font-size:9px;font-weight:750;text-transform:uppercase;letter-spacing:.35px;padding:2px 5px;border-radius:6px;background:var(--dsa-layer2);color:var(--dsa-fg2);flex:none;min-width:42px;text-align:center;line-height:1.5;}',
      '.dsa-role.button,.dsa-role.view,.dsa-role.imgbtn{background:rgba(47,158,110,.13);color:#17805a;}',
      '.dsa-role.input,.dsa-role.check,.dsa-role.switch,.dsa-role.slider{background:rgba(59,130,246,.13);color:#2563eb;}',
      '.dsa-role.image{background:rgba(168,85,247,.12);color:#7c3aed;}',
      '.dsa-role.list,.dsa-role.scroll,.dsa-role.pager{background:rgba(245,158,11,.13);color:#b45309;}',
      '.dsa-el-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px;}',
      '.dsa-el-label{font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.35;}',
      '.dsa-el-label.empty{color:var(--dsa-fg3);font-weight:500;}',
      '.dsa-el-meta{font-size:9.5px;color:var(--dsa-fg3);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.4;}',
      '.dsa-el-cite{display:inline-flex;align-items:center;gap:3px;font-size:10px;font-weight:650;color:var(--dsa-brand);padding:3px 6px;border-radius:7px;background:var(--dsa-brand-soft);opacity:.88;flex:none;}',
      '.dsa-logs-controls{display:flex;flex-wrap:wrap;gap:6px;align-items:center;flex:none;}',
      '.dsa-terminal{flex:1;min-height:230px;border-radius:14px;background:#0b1117;border:1px solid rgba(255,255,255,.07);color:#cbd5e1;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"Cascadia Mono",monospace;font-size:10.5px;line-height:1.65;overflow:auto;padding:9px 10px 12px;box-shadow:inset 0 1px 0 rgba(255,255,255,.04);}',
      '.dsa-terminal.large{min-height:200px;max-height:42vh;}',
      '.dsa-logline{display:flex;gap:7px;white-space:pre-wrap;word-break:break-word;padding:0 2px;}',
      '.dsa-logline.head{color:#7dd3fc;font-weight:600;}',
      '.dsa-logtime{color:#64748b;flex:none;}',
      '.dsa-loglevel{flex:none;font-weight:750;width:9px;}',
      '.dsa-loglevel.I{color:#60a5fa;}.dsa-loglevel.W{color:#fbbf24;}.dsa-loglevel.E{color:#f87171;}.dsa-loglevel.F{color:#fb7185;}.dsa-loglevel.D{color:#94a3b8;}.dsa-loglevel.V{color:#94a3b8;}',
      '.dsa-logtag{color:#5eead4;flex:none;max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '.dsa-logmsg{min-width:0;flex:1;}',
      '.dsa-perf-body{display:flex;flex-direction:column;gap:9px;}',
      '.dsa-perf-target{display:flex;gap:6px;align-items:center;flex-wrap:wrap;}',
      '.dsa-perf-target .dsa-input{flex:1;min-width:140px;}',
      '.dsa-perf-recordbar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}',
      '.dsa-stat-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;}',
      '.dsa-stat{position:relative;display:flex;flex-direction:column;gap:1px;min-height:72px;padding:8px 10px 6px;border-radius:14px;background:var(--dsa-card);border:1px solid var(--dsa-line);overflow:hidden;box-shadow:0 1px 2px rgba(15,23,42,.03);transition:background .35s ease,border-color .35s ease,box-shadow .35s ease;}',
      '.dsa-stat-top{display:flex;justify-content:space-between;align-items:center;font-size:10px;font-weight:650;color:var(--dsa-fg3);line-height:1.3;}',
      '.dsa-stat-val{font-size:21px;font-weight:750;letter-spacing:-.5px;line-height:1.18;font-variant-numeric:tabular-nums;}',
      '.dsa-stat-num{display:inline-block;animation:dsa-val-in .42s cubic-bezier(.2,0,.2,1);}',
      '@keyframes dsa-val-in{from{opacity:.45;transform:translateY(2.5px)}to{opacity:1;transform:translateY(0)}}',
      '.dsa-stat-val small{font-size:10px;font-weight:600;color:var(--dsa-fg3);margin-left:2px;letter-spacing:0;}',
      '.dsa-stat-sub{font-size:9.5px;color:var(--dsa-fg3);font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.dsa-stat.good .dsa-stat-val{color:#17805a;}.dsa-stat.warn .dsa-stat-val{color:#d97706;}.dsa-stat.bad .dsa-stat-val{color:#dc2626;}',
      '.dsa-spark{width:100%;height:17px;display:block;margin-top:auto;overflow:visible;}',
      '.dsa-chart-card{padding:10px 11px 8px;display:flex;flex-direction:column;gap:6px;}',
      '.dsa-chart-head{display:flex;align-items:center;justify-content:space-between;gap:8px;}',
      '.dsa-chart-title{font-size:11.5px;font-weight:700;}',
      '.dsa-chart{width:100%;height:148px;display:block;overflow:visible;}',
      '.dsa-legend{display:flex;gap:10px;flex-wrap:wrap;font-size:10px;color:var(--dsa-fg2);}',
      '.dsa-legend i{display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:4px;}',
      '.dsa-chart-empty{height:148px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:var(--dsa-fg3);font-size:11px;text-align:center;padding:0 26px;line-height:1.6;}',
      '.dsa-section-title{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11.5px;font-weight:700;color:var(--dsa-fg);margin:2px 1px 0;}',
      '.dsa-thread{display:flex;align-items:center;gap:7px;padding:4px 0;font-size:11px;}',
      '.dsa-thread-name{flex:1;min-width:0;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:10.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.dsa-thread-bar{width:84px;height:5px;border-radius:999px;background:var(--dsa-layer2);overflow:hidden;flex:none;}',
      '.dsa-thread-bar i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,var(--dsa-brand),var(--dsa-brand-2));transition:width .55s cubic-bezier(.2,0,.2,1);}',
      '.dsa-thread-pct{width:46px;text-align:right;font-variant-numeric:tabular-nums;color:var(--dsa-fg2);font-size:10.5px;flex:none;}',
      '.dsa-reclist{display:flex;flex-direction:column;gap:5px;}',
      '.dsa-record{display:flex;align-items:center;gap:7px;padding:7px 8px;border-radius:12px;background:var(--dsa-layer2);border:1px solid transparent;transition:border-color .15s,background .15s;}',
      '.dsa-record.on{border-color:color-mix(in srgb,var(--dsa-brand) 45%,transparent);background:var(--dsa-brand-soft);}',
      '.dsa-record-main{flex:1;min-width:0;cursor:pointer;display:flex;flex-direction:column;line-height:1.35;}',
      '.dsa-record-name{font-size:11.5px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.dsa-record-meta{font-size:9.5px;color:var(--dsa-fg3);font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.dsa-record-actions{display:flex;gap:3px;flex:none;}',
      '.dsa-stack-box{margin-top:7px;border-radius:11px;background:var(--dsa-layer2);border:1px solid var(--dsa-line);padding:8px 9px;font-size:10.5px;line-height:1.55;color:var(--dsa-fg2);}',
      '.dsa-stack-pre{margin:6px 0 0;max-height:170px;overflow:auto;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:9.5px;line-height:1.5;white-space:pre-wrap;word-break:break-word;color:var(--dsa-fg2);}',
      '.dsa-set-group{border-radius:16px;background:var(--dsa-card);border:1px solid var(--dsa-line);padding:2px 12px 4px;box-shadow:0 1px 2px rgba(15,23,42,.03);}',
      '.dsa-set-group h4{margin:10px 0 0;font-size:10px;letter-spacing:.7px;text-transform:uppercase;color:var(--dsa-fg3);font-weight:750;}',
      '.dsa-set-row{display:flex;align-items:flex-start;gap:10px;padding:9px 0;border-top:1px solid var(--dsa-line);}',
      '.dsa-set-row:first-of-type{border-top:0;}',
      '.dsa-set-group h4 + .dsa-set-row{border-top:0;}',
      '.dsa-set-label{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px;}',
      '.dsa-set-name{font-size:12px;font-weight:600;line-height:1.4;}',
      '.dsa-set-desc{font-size:10px;color:var(--dsa-fg3);line-height:1.45;}',
      '.dsa-set-ctrl{flex:none;display:flex;align-items:center;gap:5px;justify-content:flex-end;flex-wrap:wrap;max-width:56%;padding-top:1px;}',
      '.dsa-switch{width:37px;height:22px;border-radius:999px;background:var(--dsa-layer2);border:1px solid var(--dsa-line);position:relative;cursor:pointer;transition:background .18s,border-color .18s;flex:none;padding:0;}',
      '.dsa-switch::after{content:"";position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.28);transition:transform .2s cubic-bezier(.3,1.4,.5,1);}',
      '.dsa-switch.on{background:var(--dsa-brand);border-color:var(--dsa-brand);}',
      '.dsa-switch.on::after{transform:translateX(15px);}',
      '.dsa-savebar{position:sticky;bottom:0;display:flex;align-items:center;gap:8px;padding:10px 2px 2px;background:linear-gradient(to top,var(--dsa-bg) 60%,transparent);z-index:2;}',
      '.dsa-savebar .grow{flex:1;min-width:0;}',
      '.dsa-code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:10px;color:var(--dsa-fg2);background:var(--dsa-layer2);padding:5px 7px;border-radius:8px;word-break:break-all;line-height:1.5;border:1px solid var(--dsa-line);}',
      '.dsa-radio-row{display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end;}',
      '.dsa-toast{position:absolute;left:50%;bottom:18px;transform:translateX(-50%);z-index:90;max-width:86%;padding:7px 13px;border-radius:999px;background:rgba(15,23,42,.92);color:#f8fafc;font-size:11.5px;font-weight:600;box-shadow:0 10px 30px rgba(0,0,0,.28);animation:dsa-toastin .2s cubic-bezier(.2,.9,.3,1);text-align:center;}',
      '.dsa-overlay{position:absolute;inset:0;z-index:70;background:rgba(5,10,15,.44);backdrop-filter:blur(4px);display:flex;align-items:flex-end;justify-content:center;padding:7px;animation:dsa-fade .16s ease;}',
      '.dsa-sheet{width:100%;max-height:90%;overflow-y:auto;border-radius:20px;background:var(--dsa-bg);border:1px solid var(--dsa-line);box-shadow:0 26px 70px rgba(0,0,0,.36);padding:13px 13px 14px;animation:dsa-rise .24s cubic-bezier(.2,.9,.3,1);}',
      '.dsa-sheet-head{display:flex;align-items:center;gap:8px;margin-bottom:10px;}',
      '.dsa-sheet-title{flex:1;min-width:0;font-size:13.5px;font-weight:750;}',
      '.dsa-formrow{display:flex;gap:6px;align-items:center;margin-top:6px;flex-wrap:wrap;}',
      '.dsa-formrow .dsa-input{min-width:70px;}',
      '.dsa-formrow .w-sm{flex:0 0 74px;}.dsa-formrow .w-md{flex:0 0 108px;}',
      '.dsa-sheet h5{margin:12px 0 2px;font-size:11px;font-weight:700;color:var(--dsa-fg);}',
      '.dsa-sheet p.dsa-hint{margin:2px 0 0;}',
      '.dsa-wmsg{margin-top:8px;font-size:10.5px;line-height:1.5;color:var(--dsa-fg2);background:var(--dsa-layer2);border-radius:9px;padding:6px 8px;white-space:pre-wrap;word-break:break-word;}',
      '.dsa-mdn{display:flex;flex-direction:column;gap:4px;margin-top:5px;}',
      '.dsa-mdn button{display:flex;align-items:center;gap:6px;text-align:left;font-size:10.5px;padding:5px 7px;border-radius:9px;border:1px solid var(--dsa-line);background:var(--dsa-card);color:var(--dsa-fg);cursor:pointer;}',
      '.dsa-mdn button:hover{background:var(--dsa-hover);}',
      '.dsa-devrow{display:flex;align-items:center;gap:7px;padding:6px 0;font-size:11px;border-top:1px solid var(--dsa-line);}',
      '.dsa-devrow:first-of-type{border-top:0;}',
      '.dsa-err{color:#dc2626;font-size:10.5px;line-height:1.5;background:rgba(239,68,68,.08);border:1px solid rgba(239,68,68,.2);border-radius:9px;padding:6px 8px;}',
      '.dsa-header-btn{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px;border-radius:9px;border:1px solid var(--dsw-alias-border-l1,rgba(15,23,42,.1));background:transparent;color:var(--dsw-alias-label-primary,inherit);font:inherit;font-size:12px;font-weight:650;cursor:pointer;transition:background .15s,border-color .15s,transform .08s;}',
      '.dsa-header-btn:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-2,rgba(128,128,128,.12)));border-color:var(--dsw-alias-border-l2,rgba(15,23,42,.16));}',
      '.dsa-header-btn:active{transform:scale(.96);}',
      '.dsa-fade-in{animation:dsa-fade .18s ease;}',
      '.dsa-stageinfo{display:flex;align-items:center;gap:6px;min-height:15px;padding:0 3px;flex:none;flex-wrap:wrap;}',
      '.dsa-stageinfo-text{font-size:10px;font-weight:600;color:var(--dsa-fg3);font-variant-numeric:tabular-nums;letter-spacing:.2px;}',
      '.dsa-stageinfo-pick{font-size:10px;font-weight:700;color:var(--dsa-brand);background:var(--dsa-brand-soft);padding:1px 7px;border-radius:999px;}',
      '.dsa-stageinfo-busy{margin-left:auto;display:inline-flex;align-items:center;gap:4px;font-size:10px;font-weight:600;color:var(--dsa-fg2);}',
      '@property --dsa-ring-angle{syntax:"<angle>";inherits:false;initial-value:0deg;}',
      '.dsa-ai-ring{position:absolute;inset:-3px;z-index:6;border-radius:22px;padding:3px;pointer-events:none;background:conic-gradient(from var(--dsa-ring-angle),rgba(59,130,246,0) 0 18%,#38bdf8 36%,#60a5fa 46%,#a78bfa 56%,rgba(59,130,246,0) 72% 100%);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;animation:dsa-ring-spin 2.2s linear infinite;filter:drop-shadow(0 0 7px rgba(59,130,246,.6));}',
      '@keyframes dsa-ring-spin{to{--dsa-ring-angle:360deg;}}',
      '.dsa-ai-ring.paused{background:conic-gradient(from var(--dsa-ring-angle),rgba(251,191,36,.06) 0 22%,#fbbf24 42%,#f59e0b 56%,rgba(251,191,36,.06) 78% 100%);animation-duration:4.4s;filter:drop-shadow(0 0 6px rgba(245,158,11,.4));}',
      '.dsa-cursor-tip{transform-origin:2px 2px;}',
      '.dsa-cursor-badge{position:absolute;left:13px;top:15px;display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:7px;background:linear-gradient(145deg,#2855a1,#3972cb);color:#fff;border:1.5px solid #f0f6ff;box-shadow:0 3px 10px rgba(15,23,42,.38);pointer-events:none;z-index:2;}',
      '.dsa-badge-text{font-family:Georgia,"Times New Roman",serif;font-size:13px;font-weight:800;line-height:1;}',
      '.dsa-badge-text .dsa-i{transform:translateY(-.5px);}',
      '.dsa-badge-text.typing{animation:dsa-i-blink .8s steps(1,end) infinite;}',
      '@keyframes dsa-i-blink{0%,55%{opacity:1;}56%,100%{opacity:.35;}}',
      '.dsa-badge-scroll,.dsa-badge-zoom{border-radius:999px;background:rgba(240,246,255,.97);color:#2855a1;width:22px;height:22px;}',
      '.dsa-badge-scroll svg{animation:dsa-scroll-nudge 1.05s ease-in-out infinite;}',
      '.dsa-badge-scroll.dir-up svg{animation-direction:reverse;}',
      '@keyframes dsa-scroll-nudge{0%,100%{transform:translateY(-1.2px);}50%{transform:translateY(1.2px);}}',
      '.dsa-badge-zoom.in svg{animation:dsa-zoom-in .72s ease-out infinite;}',
      '.dsa-badge-zoom.out svg{animation:dsa-zoom-out .72s ease-out infinite;}',
      '@keyframes dsa-zoom-in{0%{transform:scale(.82);}60%{transform:scale(1.12);}100%{transform:scale(.82);}}',
      '@keyframes dsa-zoom-out{0%{transform:scale(1.12);}60%{transform:scale(.82);}100%{transform:scale(1.12);}}',
      '@keyframes dsa-spin{to{transform:rotate(360deg);}}',
      '@keyframes dsa-pulse{0%{box-shadow:0 0 0 0 rgba(47,158,110,.5);}70%{box-shadow:0 0 0 6px rgba(47,158,110,0);}100%{box-shadow:0 0 0 0 rgba(47,158,110,0);}}',
      '@keyframes dsa-blink{0%,100%{opacity:1;}50%{opacity:.35;}}',
      '@keyframes dsa-spin{to{transform:rotate(360deg);}}',
      '@keyframes dsa-fade{from{opacity:0;}to{opacity:1;}}',
      '@keyframes dsa-rise{from{opacity:0;transform:translateY(10px) scale(.985);}to{opacity:1;transform:none;}}',
      '@keyframes dsa-toastin{from{opacity:0;transform:translate(-50%,8px);}to{opacity:1;transform:translate(-50%,0);}}',
    ].join('\n');

    // ---------- icons ----------
    function mkIcon(paths, strokeWidth) {
      return function Icon(props) {
        const p = props || {};
        const size = p.size || 16;
        return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: strokeWidth || p.strokeWidth || 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', className: p.className, 'aria-hidden': true },
          paths.map(function (d, i) { return h('path', { key: i, d: d }); }));
      };
    }
    const AndroidIcon = mkIcon(['M7 10h10a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2z', 'M8.5 10 7 7.5', 'M15.5 10 17 7.5', 'M9.5 14h.01', 'M14.5 14h.01']);
    const MirrorIcon = mkIcon(['M3 5h18v11H3z', 'M8 20h8', 'M12 16v4']);
    const PointerIcon = mkIcon(['M5 3l14 8-6 1.8L10 19z']);
    const LayersIcon = mkIcon(['M12 3l9 5-9 5-9-5z', 'M3 13l9 5 9-5']);
    const TerminalIcon = mkIcon(['M4 5h16v14H4z', 'm7 9 3 3-3 3', 'M13 15h4']);
    const GaugeIcon = mkIcon(['M4 17a8 8 0 1 1 16 0', 'M12 13l4-3', 'M12 17h.01']);
    const SettingsIcon = mkIcon(['M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z', 'M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 9 19.36a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.64 15a1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.64 9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.64h.08A1.7 1.7 0 0 0 10.09 3V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1z']);
    const WifiIcon = mkIcon(['M5 12.5a10 10 0 0 1 14 0', 'M8.5 16.5a5 5 0 0 1 7 0', 'M12 20h.01', 'M2 9a15 15 0 0 1 20 0']);
    const RefreshIcon = mkIcon(['M20 11a8 8 0 0 0-14.5-4.5L4 8', 'M4 4v4h4', 'M4 13a8 8 0 0 0 14.5 4.5L20 16', 'M20 20v-4h-4']);
    const PauseIcon = mkIcon(['M9 5v14', 'M15 5v14'], 2.6);
    const PlayIcon = mkIcon(['M8 5l11 7-11 7z']);
    const StopIcon = mkIcon(['M6 6h12v12H6z']);
    const BackIcon = mkIcon(['M15 5l-7 7 7 7']);
    const HomeIcon = mkIcon(['M4 11l8-7 8 7', 'M6 10v9h12v-9', 'M10 19v-5h4v5']);
    const RecentsIcon = mkIcon(['M5 6h14v12H5z']);
    const EnterIcon = mkIcon(['M20 6v6a2 2 0 0 1-2 2H5', 'm9 10-4 4 4 4']);
    const VolUpIcon = mkIcon(['M4 9h3l4-3v12l-4-3H4z', 'M15 9a4 4 0 0 1 0 6', 'M18 6a8 8 0 0 1 0 12']);
    const VolDownIcon = mkIcon(['M4 9h3l4-3v12l-4-3H4z', 'M15 9a4 4 0 0 1 0 6']);
    const KeyboardIcon = mkIcon(['M3 7h18v10H3z', 'M6 10h.01', 'M9 10h.01', 'M12 10h.01', 'M15 10h.01', 'M18 10h.01', 'M7 14h10']);
    const ChevronDownIcon = mkIcon(['M6 9l6 6 6-6']);
    const CopyIcon = mkIcon(['M9 9h11v11H9z', 'M5 15V4h11']);
    const DownloadIcon = mkIcon(['M12 4v11', 'm7 10 5 5 5-5', 'M5 20h14']);
    const TrashIcon = mkIcon(['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13', 'M10 11v6', 'M14 11v6']);
    const FolderIcon = mkIcon(['M3 6h6l2 2h10v11H3z']);
    const XIcon = mkIcon(['M6 6l12 12', 'M18 6L6 18']);
    const CheckIcon = mkIcon(['m5 12 5 5 9-11']);
    const SearchIcon = mkIcon(['M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z', 'm20 20-4-4']);
    const SendIcon = mkIcon(['M12 19V5', 'm6 11 6-6 6 6']);
    const StackIcon = mkIcon(['M6 7h12v10H6z', 'M9 3v4', 'M15 3v4', 'M9 17v4', 'M15 17v4', 'M3 9h4', 'M3 15h4', 'M17 9h4', 'M17 15h4']);
    const ClockIcon = mkIcon(['M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z', 'M12 8v5l3 2']);
    const InfoIcon = mkIcon(['M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z', 'M12 11v5', 'M12 8h.01']);
    const QuoteIcon = mkIcon(['M5 5h14v11h-6l-4 4v-4H5z']);
    const SparkIcon = mkIcon(['M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z']);

    // ---------- helpers ----------
    function cx() {
      let out = '';
      for (let i = 0; i < arguments.length; i++) { const a = arguments[i]; if (a) out += (out ? ' ' : '') + a; }
      return out;
    }
    async function fetchJson(path, options) {
      const opts = options || {};
      const headers = {};
      if (opts.body) headers['content-type'] = 'application/json';
      if (opts.headers) Object.assign(headers, opts.headers);
      const res = await fetch(API + path, { method: opts.method || (opts.body ? 'POST' : 'GET'), body: opts.body, headers: headers, cache: 'no-store', signal: opts.signal });
      let data = null;
      try { data = await res.json(); } catch (e) {}
      if (!res.ok || !data || data.ok !== true) throw new Error((data && data.error && data.error.message) || (path + ' HTTP ' + res.status));
      return data;
    }
    function postJson(path, body, options) { return fetchJson(path, Object.assign({ method: 'POST', body: JSON.stringify(body || {}) }, options || {})); }
    function pad2(n) { return String(n).padStart(2, '0'); }
    function fmtTime(ts) { const d = new Date(ts); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds()); }
    function fmtDate(ts) { const d = new Date(ts); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
    function fmtDur(ms) {
      if (ms == null) return '—';
      const s = Math.max(0, ms) / 1000;
      if (s < 60) return s.toFixed(1) + 's';
      return Math.floor(s / 60) + 'm ' + pad2(Math.floor(s % 60)) + 's';
    }
    function fmtNum(v, digits) {
      if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
      const n = Number(v);
      if (digits === 0) return String(Math.round(n));
      const d = digits === undefined ? 1 : digits;
      return n.toFixed(d).replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1');
    }
    function fmtMB(kb) { if (kb === null || kb === undefined) return '—'; const mb = kb / 1024; return mb >= 100 ? String(Math.round(mb)) : mb.toFixed(1); }
    function cleanText(v) { return String(v === null || v === undefined ? '' : v).replace(/\s+/g, ' ').trim(); }
    function copyText(text) {
      if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
      return new Promise(function (resolve, reject) {
        try { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); document.body.removeChild(ta); ok ? resolve() : reject(new Error('copy failed')); } catch (e) { reject(e); }
      });
    }
    function downloadText(name, text, mime) {
      const blob = new Blob([text], { type: mime || 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    }
    function samplesToCsv(samples) {
      const cols = ['t', 'dtMs', 'running', 'pid', 'fps', 'jankPct', 'frameP50', 'frameP90', 'frameP95', 'frameP99', 'gpuP50', 'gpuP90', 'gpuP95', 'gpuP99', 'cpuPct', 'gpuPct', 'pssKB', 'rssKB', 'javaHeapKB', 'nativeHeapKB', 'graphicsKB', 'codeKB', 'stackKB', 'threads', 'threadsTop', 'cpuTemp', 'batteryTemp', 'battery', 'thermalStatus', 'foreground'];
      const esc = function (v) { if (v === null || v === undefined) return ''; const s = typeof v === 'object' ? JSON.stringify(v) : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
      return cols.join(',') + '\n' + samples.map(function (s) { return cols.map(function (c) { return esc(s[c]); }).join(','); }).join('\n');
    }
    function parseLogLine(line) {
      const m = /^(\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\.\d+)\s+(\d+)\s+(\d+)\s+([VDIWEF])\s+([^:]+?)\s*:\s?(.*)$/.exec(line);
      if (m) return { time: m[1], pid: m[2], tid: m[3], level: m[4], tag: m[5], msg: m[6] };
      return null;
    }
    function readSaved(key, fallback) {
      try { const raw = window.localStorage.getItem('dsa:' + key); return raw === null ? fallback : JSON.parse(raw); } catch (e) { return fallback; }
    }
    function writeSaved(key, value) { try { window.localStorage.setItem('dsa:' + key, JSON.stringify(value)); } catch (e) {} }

    function scanAnnexB(data) {
      let sps = false, pps = false, idr = false, codec = null;
      let zeros = 0, nalStart = -1; const nals = [];
      for (let i = 0; i < data.length; i++) {
        const b = data[i];
        if (b === 0) { zeros++; continue; }
        if (b === 1 && zeros >= 2) {
          if (nalStart >= 0 && i - zeros > nalStart) nals.push(data.subarray(nalStart, i - zeros));
          nalStart = i + 1;
        }
        zeros = 0;
      }
      if (nalStart >= 0) nals.push(data.subarray(nalStart));
      for (let j = 0; j < nals.length; j++) {
        const nal = nals[j];
        if (!nal.length) continue;
        const t = nal[0] & 31;
        if (t === 7) { sps = true; if (!codec && nal.length >= 4) { const hex = function (n) { return n.toString(16).padStart(2, '0'); }; codec = 'avc1.' + hex(nal[1]) + hex(nal[2]) + hex(nal[3]); } }
        if (t === 8) pps = true;
        if (t === 5) idr = true;
      }
      return { sps: sps, pps: pps, idr: idr, codec: codec };
    }

    /** Fetch stream -> framed packets -> H.264 AnnexB -> WebCodecs VideoDecoder -> VideoFrame callback. */
    function MirrorStream(serial, callbacks) {
      this.serial = serial; this.cb = callbacks || {}; this.buf = new Uint8Array(0);
      this.decoder = null; this.codec = null; this.codecCfg = null; this.stopped = false; this.reader = null; this.ctrl = null; this.tick = 0; this.lastDataAt = 0;
    }
    MirrorStream.prototype.start = async function () {
      const self = this;
      this.ctrl = new AbortController();
      const res = await fetch(API + '/stream?serial=' + encodeURIComponent(this.serial), { signal: this.ctrl.signal, cache: 'no-store' });
      if (!res.ok || !res.body) {
        let detail = ''; try { const j = await res.json(); detail = j && j.error && j.error.message; } catch (e) {}
        throw new Error(detail || ('stream HTTP ' + res.status));
      }
      this.reader = res.body.getReader();
      this.pump();
    };
    MirrorStream.prototype.pump = async function () {
      try {
        for (;;) {
          if (this.stopped) return;
          const r = await this.reader.read();
          if (this.stopped) return;
          if (r.done) { this.fail('stream ended', true); return; }
          this.lastDataAt = Date.now();
          this.append(r.value); this.drain();
        }
      } catch (e) { if (!this.stopped) this.fail('stream interrupted: ' + String(e && e.message || e), true); }
    };
    MirrorStream.prototype.append = function (chunk) {
      const merged = new Uint8Array(this.buf.length + chunk.length);
      merged.set(this.buf); merged.set(chunk, this.buf.length); this.buf = merged;
    };
    MirrorStream.prototype.fail = function (message, ended) {
      if (this.stopped) return;
      this.stopped = true;
      try { this.decoder && this.decoder.close(); } catch (e) {}
      this.decoder = null;
      if (typeof this.cb.onError === 'function') this.cb.onError(message, ended === true);
    };
    MirrorStream.prototype.drain = function () {
      for (;;) {
        if (this.buf.length < 16) return;
        const view = new DataView(this.buf.buffer, this.buf.byteOffset, this.buf.byteLength);
        const type = view.getUint32(0); const pts = Number(view.getBigUint64(4)); const len = view.getUint32(12);
        if (len > 16000000) { this.fail('bad frame header'); return; }
        if (this.buf.length < 16 + len) return;
        const payload = this.buf.slice(16, 16 + len);
        this.buf = this.buf.slice(16 + len);
        if (type === 0) { try { const meta = JSON.parse(new TextDecoder().decode(payload)); if (typeof this.cb.onMeta === 'function') this.cb.onMeta(meta); } catch (e) {} }
        else if (type === 1) this.handleVideo(payload, pts);
        else if (type === 3) { this.fail(new TextDecoder().decode(payload) || 'stream ended'); return; }
      }
    };
    MirrorStream.prototype.initDecoder = function (codec) {
      if (typeof VideoDecoder === 'undefined') throw new Error('this browser does not support WebCodecs VideoDecoder');
      try { this.decoder && this.decoder.close(); } catch (e) {}
      const self = this;
      this.decoder = new VideoDecoder({
        output: function (frame) { try { if (typeof self.cb.onFrame === 'function') self.cb.onFrame(frame); } catch (e) {} finally { frame.close(); } },
        error: function (e) { self.fail('VideoDecoder error: ' + String(e && e.message || e)); },
      });
      this.decoder.configure({ codec: codec, optimizeForLatency: true });
    };
    MirrorStream.prototype.handleVideo = function (data, pts) {
      const info = scanAnnexB(data);
      if (info.sps || info.pps) {
        this.codecCfg = data.slice();
        const codec = info.codec || this.codec || 'avc1.640028';
        this.codec = codec;
        try { this.initDecoder(codec); } catch (e) { this.fail(String(e && e.message || e)); return; }
        if (!info.idr) return;
      }
      if (!this.decoder) return;
      const isKey = info.idr || info.sps;
      let chunkData = data;
      if (isKey && !info.sps && this.codecCfg) { chunkData = new Uint8Array(this.codecCfg.length + data.length); chunkData.set(this.codecCfg); chunkData.set(data, this.codecCfg.length); }
      if (!pts) pts = ++this.tick * 1000;
      try { this.decoder.decode(new EncodedVideoChunk({ type: isKey ? 'key' : 'delta', timestamp: pts, data: chunkData })); }
      catch (e) { this.fail('decode failed: ' + String(e && e.message || e)); }
    };
    MirrorStream.prototype.stop = function () {
      if (this.stopped) return;
      this.stopped = true;
      try { this.ctrl && this.ctrl.abort(); } catch (e) {}
      try { this.reader && this.reader.cancel(); } catch (e) {}
      try { this.decoder && this.decoder.close(); } catch (e) {}
      this.decoder = null; this.reader = null; this.codecCfg = null;
    };

    // ---------- small primitives ----------
    function Btn(props) {
      const p = props;
      return h('button', { type: 'button', title: p.title, disabled: p.disabled, className: cx('dsa-btn', p.variant, p.small && 'small', p.active && 'active', p.className), onClick: p.onClick, style: p.style, 'aria-label': p.title || p['aria-label'] }, p.children);
    }
    function IconBtn(props) {
      return h('button', { type: 'button', title: props.title, 'aria-label': props.title || props['aria-label'], disabled: props.disabled, className: cx('dsa-iconbtn', props.active && 'on', props.className), onClick: props.onClick }, props.children);
    }
    function Seg(props) {
      return h('div', { className: cx('dsa-seg', props.className), role: 'group', 'aria-label': props.label }, (props.options || []).map(function (o) {
        return h('button', { key: String(o.value), type: 'button', disabled: o.disabled, className: cx(props.value === o.value && 'on'), 'aria-pressed': props.value === o.value, title: o.title, onClick: function () { if (!o.disabled && props.onChange) props.onChange(o.value); } }, o.label);
      }));
    }
    function Switch(props) {
      return h('button', { type: 'button', role: 'switch', 'aria-checked': Boolean(props.on), 'aria-label': props.label, title: props.label, className: cx('dsa-switch', props.on && 'on'), onClick: function () { if (props.onChange) props.onChange(!props.on); } });
    }
    function SelectWrap(props) {
      return h('span', { className: 'dsa-selectwrap', style: props.style },
        h('select', { className: cx('dsa-select', props.className), value: props.value, disabled: props.disabled, 'aria-label': props.ariaLabel, title: props.title, onChange: props.onChange, style: props.selectStyle }, props.children),
        h(ChevronDownIcon, { size: 12 }));
    }
    function Spinner(props) { return h('span', { className: cx('dsa-spinner', props.dark && 'dark'), style: props.style }); }
    function Sheet(props) {
      const t = props.t;
      return h('div', { className: 'dsa-overlay', onPointerDown: function (e) { if (e.target === e.currentTarget && props.onClose) props.onClose(); } },
        h('div', { className: 'dsa-sheet', role: 'dialog', 'aria-label': props.title },
          h('div', { className: 'dsa-sheet-head' },
            props.icon ? h('span', { style: { color: 'var(--dsa-brand)', display: 'inline-flex' } }, props.icon) : null,
            h('div', { className: 'dsa-sheet-title' }, props.title),
            h(IconBtn, { title: t('close'), onClick: props.onClose }, h(XIcon, { size: 15 }))),
          props.children));
    }

    function useFitSize(ref, ratio) {
      const [size, setSize] = useState({ w: 0, h: 0 });
      useEffect(function () {
        const el = ref.current; if (!el) return undefined;
        const update = function () {
          const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || !ratio) return;
          const w = Math.min(r.width - 10, (r.height - 10) * ratio); const hgt = w / ratio;
          if (w < 40 || hgt < 40) return;
          setSize(function (prev) { return (Math.abs(prev.w - w) < 0.8 && Math.abs(prev.h - hgt) < 0.8) ? prev : { w: Math.round(w), h: Math.round(hgt) }; });
        };
        update();
        let ro = null;
        if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(update); ro.observe(el); }
        window.addEventListener('resize', update);
        return function () { if (ro) ro.disconnect(); window.removeEventListener('resize', update); };
      }, [ratio]);
      return size;
    }

    // ---------- virtual AI cursor / action animation overlay (modeled after DSH Computer Use's pointer) ----------
    function bezierEase(x1, y1, x2, y2) {
      return function (t) {
        let lo = 0, hi = 1, u = t;
        for (let i = 0; i < 18; i++) {
          u = (lo + hi) / 2;
          const bx = 3 * (1 - u) * (1 - u) * u * x1 + 3 * (1 - u) * u * u * x2 + u * u * u;
          if (bx < t) lo = u; else hi = u;
        }
        return 3 * (1 - u) * (1 - u) * u * y1 + 3 * (1 - u) * u * u * y2 + u * u * u;
      };
    }
    const dsaEase = bezierEase(0.2, 0, 0.2, 1);
    const DSA_PTR_PATH = 'M1.833 4.652Q0 0 4.652 1.833L27.883 10.984Q33 13 27.945 15.167L21.941 17.739Q19 19 17.739 21.941L15.167 27.945Q13 33 10.984 27.883Z';

    function CursorOverlay(props) {
      const { subscribe, size, enabled, showCursor, ripples, onAiActivity } = props;
      const pointerRef = useRef(null);
      const cfgRef = useRef({ enabled: enabled, showCursor: showCursor, ripples: ripples });
      cfgRef.current = { enabled: enabled, showCursor: showCursor, ripples: ripples };
      const sizeRef = useRef(size); sizeRef.current = size;
      const [animSeq, setAnimSeq] = useState(0);
      const onAiRef = useRef(onAiActivity); onAiRef.current = onAiActivity;
      const stRef = useRef({ x: 0.5, y: 0.32, fromX: 0.5, fromY: 0.32, toX: 0.5, toY: 0.32, t0: 0, dur: 0, moving: false, swipe: null });
      const [rippleList, setRippleList] = useState([]);
      const [pressSeq, setPressSeq] = useState(0);
      const [pressing, setPressing] = useState(false);
      const [label, setLabel] = useState(null);
      const [drag, setDrag] = useState(null);
      const [mode, setMode] = useState('default');
      const [typing, setTyping] = useState(false);
      const [zoomDir, setZoomDir] = useState('in');
      const [scrollDir, setScrollDir] = useState('down');
      const pressTimer = useRef(null); const labelTimer = useRef(null); const dragTimer = useRef(null); const modeTimer = useRef(null); const typingTimer = useRef(null); const rippleSeq = useRef(0);
      useEffect(function () { return function () { [pressTimer, labelTimer, dragTimer, modeTimer, typingTimer].forEach(function (r) { if (r.current) clearTimeout(r.current); }); }; }, []);

      useEffect(function () {
        if (!subscribe) return undefined;
        return subscribe(function (ev) {
          if (!ev || ev.type !== 'action' || !ev.action) return;
          const cfg = cfgRef.current; if (!cfg.enabled) return;
          const a = ev.action; const st = stRef.current; const now = performance.now();
          if (onAiRef.current) onAiRef.current();
          const laterMode = function (kind, ms) {
            if (modeTimer.current) clearTimeout(modeTimer.current);
            setMode(kind);
            modeTimer.current = setTimeout(function () { setMode(function (cur) { return cur === kind ? 'default' : cur; }); }, ms);
          };
          if (a.kind === 'cursor') {
            let cx = st.x, cy = st.y;
            if (st.moving) { const u = Math.min(1, Math.max(0, (now - st.t0) / st.dur)); const k = dsaEase(u); cx = st.fromX + (st.toX - st.fromX) * k; cy = st.fromY + (st.toY - st.fromY) * k; }
            st.fromX = cx; st.fromY = cy; st.toX = a.x; st.toY = a.y; st.t0 = now; st.dur = Math.max(60, Number(a.durationMs) || 260); st.moving = true;
            setAnimSeq(function (x) { return x + 1; });
            if (a.mode === 'text') { if (modeTimer.current) clearTimeout(modeTimer.current); setMode('text'); }
            else if (a.mode) { if (modeTimer.current) clearTimeout(modeTimer.current); setMode('default'); setTyping(false); }
          } else if (a.kind === 'click') {
            st.x = a.x; st.y = a.y; st.toX = a.x; st.toY = a.y; st.moving = false;
            setAnimSeq(function (x) { return x + 1; });
            if (cfg.ripples) {
              const id = ++rippleSeq.current;
              setRippleList(function (prev) { return prev.concat([{ id: id }]).slice(-3); });
              setTimeout(function () { setRippleList(function (prev) { return prev.filter(function (r) { return r.id !== id; }); }); }, 720);
            }
            setPressing(true); setPressSeq(function (x) { return x + 1; });
            if (pressTimer.current) clearTimeout(pressTimer.current);
            pressTimer.current = setTimeout(function () { setPressing(false); }, 270);
          } else if (a.kind === 'swipe' || a.kind === 'scroll') {
            st.moving = false; st.x = a.x1; st.y = a.y1; st.toX = a.x2; st.toY = a.y2;
            st.swipe = { x1: a.x1, y1: a.y1, x2: a.x2, y2: a.y2, t0: now, dur: Math.max(60, Number(a.durationMs) || 260) };
            setAnimSeq(function (x) { return x + 1; });
            if (a.kind === 'swipe') {
              setMode('default'); setTyping(false);
              setDrag({ x1: a.x1, y1: a.y1, x2: a.x2, y2: a.y2 });
              if (dragTimer.current) clearTimeout(dragTimer.current);
              dragTimer.current = setTimeout(function () { setDrag(null); }, Math.max(60, Number(a.durationMs) || 260) + 80);
            } else {
              setDrag(null);
              setTyping(false);
              const dir = String(a.direction || '').toLowerCase();
              setScrollDir(dir === 'up' ? 'up' : 'down');
              laterMode('scroll', Math.max(60, Number(a.durationMs) || 260) + 950);
            }
          } else if (a.kind === 'pinch') {
            setTyping(false); setDrag(null);
            setZoomDir(a.direction === 'out' ? 'out' : 'in');
            if (rippleList.length === 0 && cfg.ripples) { /* badge animation carries the zoom state */ }
            laterMode('zoom', (Number(a.durationMs) || 360) + 1050);          } else if (a.kind === 'longpress') {
            st.x = a.x; st.y = a.y; st.toX = a.x; st.toY = a.y; st.moving = false;
            setAnimSeq(function (x) { return x + 1; });
            setPressing(true); setPressSeq(function (x) { return x + 1; });
            if (pressTimer.current) clearTimeout(pressTimer.current);
            pressTimer.current = setTimeout(function () { setPressing(false); }, Math.max(320, Number(a.durationMs) || 650));
          } else if (a.kind === 'gesture') {
            if (Array.isArray(a.paths) && a.paths.length && a.paths[0].length) {
              const path = a.paths[0]; const first = path[0]; const last = path[path.length - 1];
              st.moving = false; st.x = first[0]; st.y = first[1]; st.toX = last[0]; st.toY = last[1];
              const dur = Math.max(60, Number(a.durationMs) || 350);
              st.swipe = { x1: first[0], y1: first[1], x2: last[0], y2: last[1], t0: now, dur: dur };
              setAnimSeq(function (x) { return x + 1; });
              setDrag({ x1: first[0], y1: first[1], x2: last[0], y2: last[1] });
              if (dragTimer.current) clearTimeout(dragTimer.current);
              dragTimer.current = setTimeout(function () { setDrag(null); }, dur + 80);
            }
          } else if (a.kind === 'rotate') {
            setTyping(false); setDrag(null); setZoomDir('in');
            laterMode('zoom', (Number(a.durationMs) || 500) + 1050);
          } else if (a.kind === 'type') {
            if (modeTimer.current) clearTimeout(modeTimer.current);
            setMode('text'); setTyping(true);
            if (typingTimer.current) clearTimeout(typingTimer.current);
            typingTimer.current = setTimeout(function () { setTyping(false); }, 1250);
            let text = '⌨  ' + (a.text || '') + (a.count > a.text.length ? '…' : '');
            const id = Date.now() + Math.random();
            setLabel({ id: id, text: text });
            if (labelTimer.current) clearTimeout(labelTimer.current);
            labelTimer.current = setTimeout(function () { setLabel(function (cur) { return cur && cur.id === id ? null : cur; }); }, 1500);
          } else if (a.kind === 'key' || a.kind === 'open') {
            if (modeTimer.current) clearTimeout(modeTimer.current);
            setMode('default'); setTyping(false);
            const text = a.kind === 'key' ? '⏎  ' + String(a.key || '') : '↗  ' + String(a.label || '');
            const id = Date.now() + Math.random();
            setLabel({ id: id, text: text });
            if (labelTimer.current) clearTimeout(labelTimer.current);
            labelTimer.current = setTimeout(function () { setLabel(function (cur) { return cur && cur.id === id ? null : cur; }); }, 1200);
          } else if (a.kind === 'stop') {
            st.moving = false; st.swipe = null; setDrag(null); setLabel(null); setTyping(false); setMode('default');
          } else if (a.kind === 'resume') {
            setLabel(null);
          }
        });
      }, [subscribe]);

      useEffect(function () {
        let raf = 0; let alive = true;
        const place = function () {
          const st = stRef.current; const el = pointerRef.current; if (!el) return;
          const W = size.w || 0; const H = size.h || 0; if (!W || !H) return;
          el.style.transform = 'translate3d(' + (st.x * W).toFixed(2) + 'px,' + (st.y * H).toFixed(2) + 'px,0)';
        };
        const tick = function () {
          if (!alive) return;
          const st = stRef.current; const now = performance.now(); let active = false;
          if (st.moving) { const u = Math.min(1, Math.max(0, (now - st.t0) / st.dur)); const k = dsaEase(u); st.x = st.fromX + (st.toX - st.fromX) * k; st.y = st.fromY + (st.toY - st.fromY) * k; if (u >= 1) st.moving = false; else active = true; }
          if (st.swipe) { const sw = st.swipe; const u = Math.min(1, Math.max(0, (now - sw.t0) / sw.dur)); const k = dsaEase(u); st.x = sw.x1 + (sw.x2 - sw.x1) * k; st.y = sw.y1 + (sw.y2 - sw.y1) * k; if (u >= 1) { st.swipe = null; st.toX = sw.x2; st.toY = sw.y2; } else active = true; }
          place();
          if (active) raf = requestAnimationFrame(tick);
        };
        tick();
        return function () { alive = false; cancelAnimationFrame(raf); };
      }, [animSeq, size.w, size.h, enabled, showCursor]);

      if (!enabled) return null;
      const W = (size && size.w) || 0; const H = (size && size.h) || 0;
      const textMode = mode === 'text' || typing;
      return h('div', { className: 'dsa-cursor-layer', 'aria-hidden': !showCursor },
        (showCursor && drag && W && H) ? h('svg', { className: 'dsa-dragline', viewBox: '0 0 ' + W + ' ' + H, preserveAspectRatio: 'none', 'aria-hidden': true },
          h('line', { x1: drag.x1 * W, y1: drag.y1 * H, x2: drag.x2 * W, y2: drag.y2 * H })) : null,
        h('div', { ref: pointerRef, className: 'dsa-pointer' },
          showCursor ? rippleList.map(function (r) { return h('span', { key: r.id, className: 'dsa-ripple' }); }) : null,
          showCursor ? h('span', { key: pressSeq, className: cx('dsa-cursor-tip', pressing && 'pressing') },
            h('svg', { width: 21, height: 21, viewBox: '-3 -3 40 40', 'aria-hidden': true },
              h('defs', null, h('linearGradient', { id: 'dsaPtrGrad', x2: '85%', y2: '100%' },
                h('stop', { stopColor: '#2855a1' }), h('stop', { offset: '.6', stopColor: '#3972cb' }), h('stop', { offset: '1', stopColor: '#6096e4' }))),
              h('path', { fill: 'url(#dsaPtrGrad)', stroke: '#f0f6ff', strokeWidth: '2.8', paintOrder: 'stroke', d: DSA_PTR_PATH }))) : null,
          (showCursor && textMode) ? h('span', { className: cx('dsa-cursor-badge dsa-badge-text', typing && 'typing'), title: '输入' }, h('span', { className: 'dsa-i' }, 'I')) : null,
          (showCursor && mode === 'scroll' && !textMode) ? h('span', { className: cx('dsa-cursor-badge dsa-badge-scroll', 'dir-' + scrollDir), title: '滚动' },
            h('svg', { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.3, strokeLinecap: 'round', strokeLinejoin: 'round' },
              h('path', { d: 'M7 9l5-5 5 5' }), h('path', { d: 'M7 15l5 5 5-5' }))) : null,
          (showCursor && mode === 'zoom' && !textMode) ? h('span', { className: cx('dsa-cursor-badge dsa-badge-zoom', zoomDir), title: '缩放' },
            h('svg', { width: 15, height: 15, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' },
              h('circle', { cx: 10.5, cy: 10.5, r: 5.6 }), h('path', { d: 'm14.8 14.8 4.7 4.7' }), h('path', { d: zoomDir === 'out' ? 'M8 10.5h5' : 'M8 10.5h5M10.5 8v5' }))) : null),
        (showCursor && label) ? h('div', { key: label.id, className: 'dsa-cursor-label' }, label.text) : null);
    }

    // ---------- Mirror tab: stream + touch + picker + virtual cursor + AI control ----------
    function MirrorTab(props) {
      const { t, serial, device, config, control, subscribe, insertPick, showToast, onControl, onOpenWireless, restartKey } = props;
      const [streamState, setStreamState] = useState('connecting');
      const [streamError, setStreamError] = useState('');
      const [meta, setMeta] = useState(null);
      const [aiCursor, setAiCursor] = useState(false);
      const [reconnect, setReconnect] = useState(0);
      const [pickMode, setPickMode] = useState(false);
      const [pickBusy, setPickBusy] = useState(false);
      const [typed, setTyped] = useState('');
      const [jumpValue, setJumpValue] = useState('');
      const [kbOpen, setKbOpen] = useState(false);
      const [kbMsg, setKbMsg] = useState('');
      const [kbBusy, setKbBusy] = useState(false);
      const [elsIndex, setElsIndex] = useState({ elements: [], display: null, hash: '', at: 0, loading: false, loaded: false, stale: false, error: '', total: 0 });
      const [hoverEl, setHoverEl] = useState(null);

      const stageWrapRef = useRef(null); const stageRef = useRef(null); const videoRef = useRef(null); const fpsRef = useRef(null); const framesRef = useRef(0);
      const dragRef = useRef(null); const hoverKeyRef = useRef(''); const fetchingRef = useRef(false); const cursorAtRef = useRef(0);
      const pickModeRef = useRef(false); pickModeRef.current = pickMode;
      const pickBusyRef = useRef(false); pickBusyRef.current = pickBusy;
      const elsRef = useRef(elsIndex); elsRef.current = elsIndex;
      const serialRef = useRef(serial); serialRef.current = serial;
      const metaRef = useRef(meta); metaRef.current = meta;
      const streamStateRef = useRef(streamState); streamStateRef.current = streamState;

      const ratio = meta && meta.streamHeight ? (meta.streamWidth / meta.streamHeight) : (488 / 1080);
      const size = useFitSize(stageWrapRef, ratio);
      const motion = (config && config.motion) || { enabled: true, cursor: true, ripples: true };
      // The cursor only shows while the AI is actually operating (or paused mid-operation); any manual click hides it.
      const ctrlBusy = Boolean(control && Number(control.busy) > 0);
      const ctrlPaused = Boolean(control && control.paused);
      useEffect(function () { setAiCursor(ctrlBusy && !ctrlPaused); }, [ctrlBusy, ctrlPaused]);
      const aiActive = useCallback(function () { setAiCursor(true); }, []);
      const hideAiCursor = useCallback(function () { setAiCursor(false); }, []);

      useEffect(function () {
        if (!serial) return undefined;
        let disposed = false; let retryTimer = null; let startFails = 0;
        setStreamState('connecting'); setStreamError(''); setMeta(null); if (fpsRef.current) fpsRef.current.textContent = '0'; framesRef.current = 0;
        const drawFrame = function (vf) {
          const canvas = videoRef.current; if (!canvas) return;
          const w = vf.displayWidth || 0; const hh = vf.displayHeight || 0;
          if (!w || !hh) return;
          if (canvas.width !== w || canvas.height !== hh) { canvas.width = w; canvas.height = hh; }
          const ctx = canvas.getContext('2d', { alpha: false }); if (ctx) ctx.drawImage(vf, 0, 0, w, hh);
          framesRef.current++;
        };
        const stream = new MirrorStream(serial, {
          onMeta: function (m) { if (!disposed) { startFails = 0; setMeta(m); setStreamState('live'); } },
          onFrame: function (vf) { if (!disposed) drawFrame(vf); },
          onError: function (message, ended) {
            if (disposed) return;
            setStreamState(ended ? 'ended' : 'error'); setStreamError(message);
            if (retryTimer) clearTimeout(retryTimer);
            retryTimer = setTimeout(function () { if (!disposed) setReconnect(function (x) { return x + 1; }); }, ended ? 1300 : 1600);
          },
        });
        stream.start().catch(function (e) {
          if (disposed) return;
          setStreamState('error'); setStreamError(String(e && e.message || e));
          startFails++;
          if (startFails <= 3) { if (retryTimer) clearTimeout(retryTimer); retryTimer = setTimeout(function () { if (!disposed) setReconnect(function (x) { return x + 1; }); }, 1800); }
        });
        const fpsTimer = setInterval(function () { const n = framesRef.current; framesRef.current = 0; if (!disposed && fpsRef.current) fpsRef.current.textContent = String(n); }, 1000);
        // The Host writes a heartbeat frame every second; 12s without any bytes means the connection is dead. Reconnect.
        const beatTimer = setInterval(function () {
          if (disposed) return;
          if (stream.lastDataAt > 0 && Date.now() - stream.lastDataAt > 12000) {
            disposed = true; if (retryTimer) clearTimeout(retryTimer); try { stream.stop(); } catch (e) {}
            setReconnect(function (x) { return x + 1; });
          }
        }, 3000);
        return function () { disposed = true; clearInterval(fpsTimer); clearInterval(beatTimer); if (retryTimer) clearTimeout(retryTimer); try { stream.stop(); } catch (e) {} };
      }, [serial, reconnect, restartKey]);

      const fetchEls = useCallback(function (force) {
        const s = serialRef.current; if (!s) return;
        if (fetchingRef.current && !force) return;
        fetchingRef.current = true;
        if (!elsRef.current.loaded) setElsIndex(function (p) { return Object.assign({}, p, { loading: true, error: '' }); });
        fetchJson('/elements?serial=' + encodeURIComponent(s) + '&limit=120&full=1' + (force ? '&refresh=1' : ''))
          .then(function (r) {
            if (serialRef.current !== s) return;
            setElsIndex({ elements: r.elements || [], display: r.display || null, hash: r.hash || '', at: r.at || 0, loading: false, loaded: true, stale: Boolean(r.stale), error: '', total: r.total || 0 });
          })
          .catch(function (e) { setElsIndex(function (p) { return Object.assign({}, p, { loading: false, error: String(e && e.message || e) }); }); })
          .then(function () { fetchingRef.current = false; }, function () { fetchingRef.current = false; });
      }, []);
      useEffect(function () { fetchEls(false); }, [serial, fetchEls]);

      useEffect(function () {
        if (!subscribe) return undefined;
        let timer = null;
        const off = subscribe(function (ev) {
          if (ev.type === 'snapshot') {
            if (timer) clearTimeout(timer);
            timer = setTimeout(function () { fetchEls(false); }, ev.stale ? 480 : 220);
          }
        });
        return function () { if (typeof off === 'function') off(); if (timer) clearTimeout(timer); };
      }, [subscribe, fetchEls]);

      const dims = function () {
        const m = metaRef.current; const v = videoRef.current;
        const sw = (m && m.streamWidth) || (v && v.width) || 488;
        const sh = (m && m.streamHeight) || (v && v.height) || 1080;
        return { sw: sw, sh: sh };
      };
      const toStream = function (e) {
        const stage = stageRef.current; const rect = stage.getBoundingClientRect(); const d = dims();
        return { x: Math.max(0, Math.min(d.sw, (e.clientX - rect.left) / rect.width * d.sw)), y: Math.max(0, Math.min(d.sh, (e.clientY - rect.top) / rect.height * d.sh)) };
      };
      const updateHover = function (pt) {
        const idx = elsRef.current; const display = idx.display;
        if (idx.stale || idx.loading || !display || !idx.elements || !idx.elements.length) { if (hoverKeyRef.current) { hoverKeyRef.current = ''; setHoverEl(null); } return; }
        const d = dims();
        const px = pt.x * display.width / d.sw; const py = pt.y * display.height / d.sh;
        let best = null; let bestArea = Infinity;
        for (let i = 0; i < idx.elements.length; i++) {
          const el = idx.elements[i]; const b = el.bounds; if (!b || !el.enabled) continue;
          if (px < b[0] || px > b[2] || py < b[1] || py > b[3]) continue;
          if (!(el.label || el.text || el.desc || el.rid || el.clickable)) continue;
          const area = (b[2] - b[0]) * (b[3] - b[1]);
          if (area < bestArea) { best = el; bestArea = area; }
        }
        const key = best ? best.ref + '|' + best.bounds.join(',') : '';
        if (key !== hoverKeyRef.current) { hoverKeyRef.current = key; setHoverEl(best); }
      };
      const clearHover = function () { if (hoverKeyRef.current) { hoverKeyRef.current = ''; setHoverEl(null); } };

      const togglePick = function () {
        const next = !pickMode; setPickMode(next);
        if (stageRef.current) stageRef.current.style.cursor = next ? 'crosshair' : '';
        if (next) {
          const cur = elsRef.current;
          fetchEls(Boolean(cur.stale) || !cur.loaded || (cur.at && Date.now() - cur.at > 4000));
        } else { dragRef.current = null; clearHover(); }
      };

      const onPointerDown = function (e) {
        if (!serial) return;
        const d = dims(); const pt = toStream(e);
        if (pickModeRef.current) {
          e.preventDefault();
          if (pickBusyRef.current) return;
          setPickBusy(true);
          postJson('/inspect', { serial: serial, x: pt.x, y: pt.y, streamWidth: d.sw, streamHeight: d.sh, refresh: false })
            .then(function (r) {
              if (r.found && r.pick) { insertPick(r.pick); if (!r.fast) fetchEls(false); }
              else { showToast(r.error || t('pickNotFound')); if (!r.found) fetchEls(false); }
            })
            .catch(function (err) { showToast(String(err && err.message || err)); })
            .finally(function () { setPickBusy(false); });
          return;
        }
        if (streamStateRef.current !== 'live') return;
        try { stageRef.current.setPointerCapture(e.pointerId); } catch (err) {}
        dragRef.current = { id: e.pointerId, last: 0 };
        postJson('/touch', { serial: serial, p: 'down', x: pt.x, y: pt.y }).catch(function (err) { showToast(String(err && err.message || err)); });
      };
      const onPointerMove = function (e) {
        if (pickModeRef.current) updateHover(toStream(e));
        else if (!dragRef.current && stageRef.current && streamStateRef.current === 'live') {
          const now0 = Date.now();
          if (now0 - cursorAtRef.current > 70) {
            cursorAtRef.current = now0;
            const idx = elsRef.current; let overInput = false;
            if (idx.loaded && !idx.stale && idx.display && idx.elements && idx.elements.length) {
              const d0 = dims(); const pt0 = toStream(e);
              const dpx = pt0.x * idx.display.width / d0.sw; const dpy = pt0.y * idx.display.height / d0.sh;
              let bestArea = Infinity;
              for (let i = 0; i < idx.elements.length; i++) {
                const el = idx.elements[i]; if (el.role !== 'input' || !el.enabled) continue;
                const b = el.bounds; if (!b) continue;
                if (dpx < b[0] || dpx > b[2] || dpy < b[1] || dpy > b[3]) continue;
                const area = (b[2] - b[0]) * (b[3] - b[1]);
                if (area < bestArea) { bestArea = area; overInput = true; }
              }
            }
            stageRef.current.style.cursor = overInput ? 'text' : '';
          }
        }
        const drag = dragRef.current; if (!drag || drag.id !== e.pointerId) return;
        const now = Date.now(); if (now - drag.last < 30) return; drag.last = now;
        const d = dims(); const pt = toStream(e);
        postJson('/touch', { serial: serial, p: 'move', x: pt.x, y: pt.y }).catch(function () {});
      };
      const onPointerUp = function (e) {
        const drag = dragRef.current; if (!drag || drag.id !== e.pointerId) return;
        dragRef.current = null; const pt = toStream(e);
        postJson('/touch', { serial: serial, p: 'up', x: pt.x, y: pt.y }).catch(function () {});
      };

      useEffect(function () {
        const stage = stageRef.current; if (!stage || !serial) return undefined;
        const onWheel = function (e) {
          if (pickModeRef.current) return;
          hideAiCursor();
          e.preventDefault();
          if (streamStateRef.current !== 'live') return;
          const rect = stage.getBoundingClientRect(); const d = dims();
          const x = (e.clientX - rect.left) / rect.width * d.sw; const y = (e.clientY - rect.top) / rect.height * d.sh;
          let dx = Math.max(-5, Math.min(5, -e.deltaX / 100)); let dy = Math.max(-5, Math.min(5, -e.deltaY / 100));
          if (dx === 0 && dy === 0) { dx = e.deltaX > 0 ? -1 : (e.deltaX < 0 ? 1 : 0); dy = e.deltaY > 0 ? -1 : (e.deltaY < 0 ? 1 : 0); }
          postJson('/touch', { serial: serial, p: 'scroll', x: x, y: y, dx: dx, dy: dy }).catch(function () {});
        };
        stage.addEventListener('wheel', onWheel, { passive: false });
        return function () { stage.removeEventListener('wheel', onWheel); };
      }, [serial, streamState, hideAiCursor]);

      const sendKey = function (key) { if (!serial) return; postJson('/key', { serial: serial, key: key }).catch(function (e) { showToast(String(e && e.message || e)); }); };
      const sendTyped = function () {
        const text = typed; if (!serial || text === '') return;
        setTyped('');
        postJson('/text', { serial: serial, text: text }).catch(function (e) { setTyped(text); showToast(String(e && e.message || e)); });
      };
      const doQuickJump = function (target) {
        setJumpValue('');
        if (!serial || !target) return;
        postJson('/open', { serial: serial, target: target })
          .then(function (r) { showToast((r.summary || target) + ' → ' + ((r.foreground && r.foreground.component) || '')); fetchEls(false); })
          .catch(function (e) { showToast(String(e && e.message || e)); });
      };
      const installKb = function () {
        setKbBusy(true); setKbMsg(t('kbInstalling'));
        postJson('/keyboard/install', { serial: serial, switchIme: true })
          .then(function (r) { setKbMsg(r.text || 'OK'); })
          .catch(function (e) { setKbMsg(String(e && e.message || e)); })
          .finally(function () { setKbBusy(false); });
      };

      const ctrl = control || { paused: false, busy: 0, currentStep: '', touchWatch: 'off', reason: '' };
      const busy = Number(ctrl.busy) > 0; const paused = Boolean(ctrl.paused);
      const queued = ctrl.queue ? Number(ctrl.queue.waiting) || 0 : 0;
      const reasonText = ctrl.reason === 'touch' ? t('pausedTouch') : ctrl.reason === 'panel' ? t('pausedPanel') : t('pausedUser');
      const watchText = ctrl.touchWatch === 'listening' ? t('touchWatchOn') : ctrl.touchWatch === 'starting' ? t('touchWatchStarting') : ctrl.touchWatch === 'unsupported' ? t('touchWatchUnsupported') : t('touchWatchOff');

      const sw = dims().sw; const sh = dims().sh;
      let hoverBox = null;
      if (hoverEl && elsIndex.display && hoverEl.bounds) {
        const d = elsIndex.display; const b = hoverEl.bounds;
        hoverBox = h('div', { className: 'dsa-hoverbox', style: { left: (b[0] / d.width * 100) + '%', top: (b[1] / d.height * 100) + '%', width: ((b[2] - b[0]) / d.width * 100) + '%', height: ((b[3] - b[1]) / d.height * 100) + '%' } },
          h('span', null, cleanText(hoverEl.label || hoverEl.text || hoverEl.desc || hoverEl.role).slice(0, 40)));
      }
      const cover = streamState !== 'live' ? h('div', { className: 'dsa-stage-cover' },
        streamState === 'error' || streamState === 'ended'
          ? [h(SparkIcon, { key: 'i', size: 22 }), h('div', { key: 't', className: 'dsa-cover-title' }, streamState === 'ended' ? t('streamEnded') : t('streamError')), h('div', { key: 'e', className: 'dsa-cover-err' }, streamError || ''), h(Btn, { key: 'r', small: true, onClick: function () { setReconnect(function (x) { return x + 1; }); } }, t('retry'))]
          : [h(Spinner, { key: 's' }), h('div', { key: 't' }, t('connecting'))]) : null;
      const pauseCover = paused ? h('div', { className: 'dsa-pause-cover' },
        h('div', { className: 'dsa-pause-card', onPointerDown: function (e) { e.stopPropagation(); }, onPointerUp: function (e) { e.stopPropagation(); }, onPointerMove: function (e) { e.stopPropagation(); }, onWheel: function (e) { e.stopPropagation(); } },
          h('span', { className: 'dsa-pause-icon' }, h(PauseIcon, { size: 17 })),
          h('p', { className: 'dsa-pause-title' }, t('pausedOverlayTitle')),
          h('p', { className: 'dsa-pause-desc' }, reasonText + ' · ' + t('pausedHint')),
          h('div', { className: 'dsa-pause-actions' },
            h(Btn, { small: true, variant: 'primary', onClick: function () { onControl('resume'); } }, h(PlayIcon, { size: 11 }), t('aiResume')),
            h(Btn, { small: true, variant: 'danger', onClick: function () { onControl('stop'); } }, h(StopIcon, { size: 10 }), t('aiStop'))))) : null;
      const stageStyle = size.w ? { width: size.w + 'px', height: size.h + 'px' } : { width: '46%', aspectRatio: String(ratio) };
      const stage = h('div', { className: 'dsa-stagewrap', ref: stageWrapRef },
        h('div', { className: 'dsa-stage-shell', style: stageStyle },
          h('div', { className: 'dsa-stage', ref: stageRef, tabIndex: 0, title: t('touchHint'),
            onPointerDown: onPointerDown, onPointerMove: onPointerMove, onPointerUp: onPointerUp, onPointerCancel: onPointerUp,
            onPointerLeave: function () { if (pickModeRef.current) clearHover(); if (stageRef.current) stageRef.current.style.cursor = pickModeRef.current ? 'crosshair' : ''; } },
            h('canvas', { ref: videoRef, className: 'dsa-video', 'aria-label': 'Android screen' }),
            h('div', { className: 'dsa-hover-layer' }, hoverBox),
            h(CursorOverlay, { subscribe: subscribe, size: size, enabled: motion.enabled !== false, showCursor: motion.cursor !== false && aiCursor, ripples: motion.ripples !== false, onAiActivity: aiActive }),
            cover, pauseCover),
          (busy || paused) ? h('div', { className: cx('dsa-ai-ring', paused && 'paused'), 'aria-hidden': true }) : null));
      const stageInfo = h('div', { className: 'dsa-stageinfo' },
        h('span', { className: 'dsa-stageinfo-text' }, meta ? ('H.264 · ' + meta.streamWidth + '×' + meta.streamHeight + ' · ') : t('connecting'), meta ? h('span', { ref: fpsRef }, '0') : null, meta ? ' fps' : null),
        pickMode ? h('span', { className: 'dsa-stageinfo-pick' }, '◎ ' + t('pickOn')) : null,
        pickMode && pickBusy ? h('span', { className: 'dsa-stageinfo-busy' }, h(Spinner, { style: { width: '10px', height: '10px', borderWidth: '1.5px' } }), t('pickBusy')) : null);

      const keyBtn = function (key, label, icon) {
        return h('button', { key: key, type: 'button', className: 'dsa-key', title: label, onClick: function () { sendKey(key); } }, icon, h('span', null, label));
      };
      const dock = h('div', { className: 'dsa-dock' },
        h('div', { className: 'dsa-keys' },
          keyBtn('back', t('back'), h(BackIcon, { size: 13 })),
          keyBtn('home', t('home'), h(HomeIcon, { size: 13 })),
          keyBtn('recents', t('recents'), h(RecentsIcon, { size: 12 })),
          keyBtn('enter', t('enterKey'), h(EnterIcon, { size: 13 })),
          keyBtn('volume_down', t('volDown'), h(VolDownIcon, { size: 13 })),
          keyBtn('volume_up', t('volUp'), h(VolUpIcon, { size: 13 }))),
        h('div', { className: 'dsa-typebar' },
          h('input', { className: 'dsa-input', value: typed, placeholder: t('typePlaceholder'), 'aria-label': t('typePlaceholder'),
            onChange: function (e) { setTyped(e.target.value); },
            onKeyDown: function (e) { if (e.key === 'Enter' && !(e.nativeEvent && e.nativeEvent.isComposing)) { e.preventDefault(); sendTyped(); } } }),
          h('button', { type: 'button', className: 'dsa-send', disabled: !serial || typed === '', onClick: sendTyped, title: t('send'), 'aria-label': t('send') }, h(SendIcon, { size: 16 }))));

      const kbPanel = kbOpen ? h('div', { className: 'dsa-card dsa-pad', style: { display: 'flex', flexDirection: 'column', gap: '6px', flex: 'none' } },
        h('div', { style: { fontSize: '11.5px', fontWeight: 700 } }, t('kbTitle')),
        h('p', { className: 'dsa-hint' }, t('kbHint')),
        h('div', null, h(Btn, { small: true, disabled: kbBusy, onClick: installKb }, h(KeyboardIcon, { size: 12 }), kbBusy ? t('kbInstalling') : t('kbInstall'))),
        kbMsg ? h('div', { className: 'dsa-wmsg', style: { marginTop: 0 } }, kbMsg) : null) : null;

      const aibar = (!busy && !paused && !queued) ? null : h('div', { className: 'dsa-aibar' },
        h('span', { className: cx('dsa-sdot', paused ? 'paused' : (busy ? 'working' : '')) }),
        h('div', { className: 'dsa-aitext' },
          h('div', { className: 'dsa-aititle' }, paused ? t('aiPaused') : (busy ? t('aiWorking') : t('aiIdle'))),
          h('div', { className: 'dsa-aisub' }, (paused ? reasonText : (busy ? (ctrl.currentStep || '…') : watchText)) + (queued ? ' · 排队 ' + queued : ''))),
        h('div', { className: 'dsa-aiactions' },
          paused
            ? [h(Btn, { key: 'r', small: true, variant: 'primary', onClick: function () { onControl('resume'); } }, h(PlayIcon, { size: 11 }), t('aiResume')), h(Btn, { key: 's', small: true, variant: 'danger', onClick: function () { onControl('stop'); } }, t('aiStop'))]
            : (busy
              ? [h(Btn, { key: 'p', small: true, variant: 'warn', onClick: function () { onControl('pause'); } }, h(PauseIcon, { size: 12 }), t('aiPause')), h(Btn, { key: 's', small: true, variant: 'danger', onClick: function () { onControl('stop'); } }, t('aiStop'))]
              : [h(Btn, { key: 'p', small: true, variant: 'ghost', onClick: function () { onControl('pause'); } }, h(PauseIcon, { size: 12 }), t('aiPauseIdle'))])));

      return h('div', { className: 'dsa-mirror-tab', onPointerDownCapture: hideAiCursor },
        stage, stageInfo,
        h('div', { className: 'dsa-mirrorbar' },
          h(Btn, { active: pickMode, onClick: togglePick, title: t('pickHint') }, h(PointerIcon, { size: 13 }), pickMode ? t('pickOn') : t('pickOff')),
          h(SelectWrap, { value: jumpValue, ariaLabel: t('quickJump'), onChange: function (e) { doQuickJump(e.target.value); } },
            h('option', { value: '' }, t('quickJump')),
            QUICK_TARGETS.map(function (pair) { return h('option', { key: pair[0], value: pair[0] }, t(pair[1])); })),
          h(IconBtn, { title: t('keyboard'), active: kbOpen, onClick: function () { setKbOpen(!kbOpen); } }, h(KeyboardIcon, { size: 15 })),
          h(IconBtn, { title: t('wirelessTitle'), onClick: onOpenWireless }, h(WifiIcon, { size: 15 }))),
        pickMode ? h('p', { className: 'dsa-hint', style: { padding: '0 2px' } }, t('pickHint')) : null,
        kbPanel, dock, aibar);
    }

    // ---------- Elements tab ----------
    function ElementsTab(props) {
      const { t, serial, subscribe, insertPick, showToast, active } = props;
      const activeRef = useRef(active); activeRef.current = active;
      const [data, setData] = useState({ elements: [], total: 0, omitted: 0, app: {}, hash: '', loading: false, loaded: false, error: '', stale: false, at: 0 });
      const [filter, setFilter] = useState('');
      const [busy, setBusy] = useState(false);
      const [pickBusyRef, setPickBusyRef] = useState('');
      const serialRef = useRef(serial); serialRef.current = serial;
      const fetchRef = useRef(false);
      const dataRef = useRef(data); dataRef.current = data;

      const load = useCallback(function (force) {
        const s = serialRef.current; if (!s) return;
        if (fetchRef.current && !force) return;
        fetchRef.current = true; setBusy(true);
        fetchJson('/elements?serial=' + encodeURIComponent(s) + '&limit=120&full=1' + (force ? '&refresh=1' : ''))
          .then(function (r) {
            if (serialRef.current !== s) return;
            setData({ elements: r.elements || [], total: r.total || 0, omitted: r.omitted || 0, app: r.app || {}, hash: r.hash || '', loading: false, loaded: true, error: '', stale: Boolean(r.stale), at: r.at || 0 });
          })
          .catch(function (e) { setData(function (p) { return Object.assign({}, p, { loading: false, error: String(e && e.message || e) }); }); })
          .then(function () { fetchRef.current = false; setBusy(false); }, function () { fetchRef.current = false; setBusy(false); });
      }, []);
      useEffect(function () { setData({ elements: [], total: 0, omitted: 0, app: {}, hash: '', loading: true, loaded: false, error: '', stale: false, at: 0 }); if (activeRef.current) load(false); }, [serial, load]);
      useEffect(function () { if (active) load(false); }, [active, load]);
      useEffect(function () {
        if (!subscribe) return undefined;
        let timer = null;
        const off = subscribe(function (ev) {
          if (ev.type !== 'snapshot' || !activeRef.current) return;
          if (timer) clearTimeout(timer);
          timer = setTimeout(function () { load(false); }, ev.stale ? 500 : 250);
        });
        return function () { if (typeof off === 'function') off(); if (timer) clearTimeout(timer); };
      }, [subscribe, load]);

      const quote = function (el) {
        if (!serial || pickBusyRef) return;
        setPickBusyRef(el.ref);
        postJson('/pick', { serial: serial, ref: el.ref, snapHash: dataRef.current.hash })
          .then(function (r) { if (r.pick) insertPick(r.pick); })
          .catch(function (e) { showToast(String(e && e.message || e)); load(false); })
          .finally(function () { setPickBusyRef(''); });
      };

      const needle = filter.trim().toLowerCase();
      const list = useMemo(function () {
        if (!needle) return data.elements;
        return data.elements.filter(function (el) { return [el.label, el.text, el.desc, el.rid, el.role, el.cls].some(function (v) { return String(v || '').toLowerCase().includes(needle); }); });
      }, [data.elements, needle]);

      return h('div', { className: 'dsa-pane' },
        h('div', { className: 'dsa-el-tools' },
          h('input', { className: 'dsa-input small', value: filter, placeholder: t('elementsFilterPlaceholder'), 'aria-label': t('elementsFilterPlaceholder'), onChange: function (e) { setFilter(e.target.value); } }),
          h(IconBtn, { title: t('elementsRefresh'), disabled: busy, onClick: function () { load(true); } }, busy ? h(Spinner, { dark: true, style: { width: '14px', height: '14px', borderWidth: '2px' } }) : h(RefreshIcon, { size: 14 }))),
        h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', padding: '0 2px' } },
          h('span', { className: 'dsa-hint' }, list.length + ' / ' + (data.total || data.elements.length) + ' ' + t('elementsCount') + (data.omitted ? ' · ' + t('elementsCount') : '') + (data.app && data.app.component ? ' · ' + data.app.component : '')),
          data.stale ? h('span', { className: 'dsa-hint', style: { color: '#d97706' } }, t('elementsStale')) : null),
        data.error ? h('div', { className: 'dsa-err' }, data.error) : null,
        (!data.loaded && busy) ? h('div', { className: 'dsa-card dsa-empty', style: { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' } }, h(Spinner, { dark: true }), t('pickPreparing'))
          : (list.length === 0 ? h('div', { className: 'dsa-card dsa-empty' }, data.error ? data.error : t('elementsEmpty'))
            : h('div', { className: 'dsa-el-list' }, list.map(function (el) {
              const label = cleanText(el.label || el.text || el.desc) || (el.rid ? el.rid.split('/').pop() : '') || '(空)';
              const meta = (el.rid || (el.cls || '').split('.').pop() || el.role) + ' · ' + el.bounds.join(',');
              return h('button', { key: el.ref + ':' + el.bounds.join(','), type: 'button', className: 'dsa-el-row', title: t('elementsHint'), onClick: function () { quote(el); } },
                h('span', { className: 'dsa-role ' + el.role }, el.role || 'view'),
                h('span', { className: 'dsa-el-main' },
                  h('span', { className: cx('dsa-el-label', !cleanText(el.label || el.text || el.desc) && 'empty') }, cleanText(label)),
                  h('span', { className: 'dsa-el-meta' }, meta)),
                h('span', { className: 'dsa-el-cite' }, h(QuoteIcon, { size: 11 }), pickBusyRef === el.ref ? '…' : t('cite')));
            }))),
        h('p', { className: 'dsa-hint', style: { padding: '0 2px' } }, t('elementsHint')));
    }

    // ---------- Logs tab ----------
    function LogsTab(props) {
      const { t, serial, config, showToast, active } = props;
      const cfgLogs = (config && config.logs) || { lines: 120, autoRefreshMs: 2500 };
      const [level, setLevel] = useState('V');
      const [app, setApp] = useState('');
      const [filter, setFilter] = useState('');
      const [lines, setLines] = useState(cfgLogs.lines || 120);
      const [crash, setCrash] = useState(false);
      const [auto, setAuto] = useState(true);
      const [text, setText] = useState('');
      const [busy, setBusy] = useState(false);
      const [error, setError] = useState('');
      const reqRef = useRef(0);
      const serialRef = useRef(serial); serialRef.current = serial;
      const load = useCallback(function (silent) {
        const s = serialRef.current; if (!s) return;
        const my = ++reqRef.current;
        if (!silent) { setBusy(true); setError(''); }
        let qs = '?serial=' + encodeURIComponent(s) + '&lines=' + encodeURIComponent(String(lines));
        if (level && level !== 'V') qs += '&level=' + encodeURIComponent(level);
        if (app.trim()) qs += '&app=' + encodeURIComponent(app.trim());
        if (filter.trim()) qs += '&filter=' + encodeURIComponent(filter.trim());
        if (crash) qs += '&crash=1';
        fetchJson('/logs' + qs).then(function (r) { if (my !== reqRef.current) return; setText(r.text || ''); setError(''); })
          .catch(function (e) { if (my !== reqRef.current) return; if (!silent) setError(String(e && e.message || e)); })
          .finally(function () { if (my === reqRef.current && !silent) setBusy(false); });
      }, [lines, level, app, filter, crash]);
      const loadRef = useRef(load); loadRef.current = load;
      const initedRef = useRef('');
      useEffect(function () {
        if (!serial || !active) return undefined;
        const first = initedRef.current !== serial;
        initedRef.current = serial;
        const timer = setTimeout(function () { loadRef.current(!first); }, 280);
        return function () { clearTimeout(timer); };
      }, [serial, lines, level, app, filter, crash, active]);
      useEffect(function () {
        if (!auto || !serial || !active) return undefined;
        const id = setInterval(function () { loadRef.current(true); }, Math.max(1000, cfgLogs.autoRefreshMs || 2500));
        return function () { clearInterval(id); };
      }, [auto, serial, cfgLogs.autoRefreshMs, active]);

      const useForeground = function () {
        if (!serial) return;
        fetchJson('/apps?serial=' + encodeURIComponent(serial)).then(function (r) { if (r.foreground && r.foreground.package) setApp(r.foreground.package); }).catch(function (e) { showToast(String(e && e.message || e)); });
      };
      const copyLogs = function () { copyText(text || '').then(function () { showToast(t('copyDone')); }).catch(function () { showToast(t('copyFail')); }); };
      const rawLines = useMemo(function () { return (text || '').split(/\r?\n/); }, [text]);
      const rendered = [];
      for (let i = 0; i < rawLines.length; i++) {
        const line = rawLines[i]; if (line === '' && i === rawLines.length - 1) continue;
        const parsed = parseLogLine(line);
        if (parsed) {
          rendered.push(h('div', { key: i, className: 'dsa-logline' },
            h('span', { className: 'dsa-logtime' }, parsed.time.slice(5)),
            h('span', { className: 'dsa-loglevel ' + parsed.level }, parsed.level),
            h('span', { className: 'dsa-logtag' }, parsed.tag.trim()),
            h('span', { className: 'dsa-logmsg' }, parsed.msg)));
        } else {
          const head = /^(logcat|device:|crash buffer|live capture|--- )/.test(line) || line.startsWith('\u2026') || /^\d+ lines/.test(line);
          rendered.push(h('div', { key: i, className: cx('dsa-logline', head && 'head') }, line || ' '));
        }
      }

      return h('div', { className: 'dsa-pane' },
        h('div', { className: 'dsa-logs-controls' },
          h(Seg, { label: t('logsLevel'), value: level, onChange: setLevel, options: ['V', 'D', 'I', 'W', 'E', 'F'].map(function (x) { return { value: x, label: x }; }) }),
          h(Btn, { small: true, active: crash, onClick: function () { setCrash(!crash); }, title: t('logsCrash') }, t('logsCrash')),
          h(SelectWrap, { value: String(lines), ariaLabel: t('logsLines'), onChange: function (e) { setLines(Number(e.target.value)); } },
            [60, 120, 200].map(function (n) { return h('option', { key: n, value: String(n) }, n + ' ' + t('logsLines')); })),
          h(Btn, { small: true, active: auto, onClick: function () { setAuto(!auto); } }, t('logsAuto')),
          h(IconBtn, { title: t('logsRefresh'), disabled: busy, onClick: function () { loadRef.current(false); } }, busy ? h(Spinner, { dark: true, style: { width: '14px', height: '14px', borderWidth: '2px' } }) : h(RefreshIcon, { size: 14 })),
          h(IconBtn, { title: t('logsCopy'), onClick: copyLogs }, h(CopyIcon, { size: 14 }))),
        h('div', { className: 'dsa-logs-controls' },
          h('input', { className: 'dsa-input small', style: { flex: '1 1 150px' }, value: app, placeholder: t('logsApp'), 'aria-label': t('logsApp'), onChange: function (e) { setApp(e.target.value); } }),
          h(Btn, { small: true, onClick: useForeground }, t('logsNow')),
          h('input', { className: 'dsa-input small', style: { flex: '1 1 130px' }, value: filter, placeholder: t('logsFilter'), 'aria-label': t('logsFilter'), onChange: function (e) { setFilter(e.target.value); } })),
        error ? h('div', { className: 'dsa-err' }, error) : null,
        h('div', { className: 'dsa-terminal' },
          !text && busy ? h('div', { className: 'dsa-empty', style: { color: '#94a3b8' } }, '…') : null,
          !text && !busy ? h('div', { style: { color: '#64748b' } }, t('logsEmpty')) : null,
          rendered));
    }

    // ---------- tiny charts ----------
    function Spark(props) {
      const vals = (props.values || []).map(function (v) { return (typeof v === 'number' && isFinite(v)) ? v : null; });
      const valid = vals.filter(function (v) { return v !== null; });
      if (valid.length < 2) return h('svg', { className: 'dsa-spark', viewBox: '0 0 120 18', preserveAspectRatio: 'none' }, h('line', { x1: 0, y1: 17, x2: 120, y2: 17, stroke: 'currentColor', strokeOpacity: 0.14, strokeWidth: 1 }));
      const min = Math.min.apply(null, valid); const max = Math.max.apply(null, valid); const span = (max - min) || 1;
      const pts = [];
      for (let i = 0; i < vals.length; i++) { if (vals[i] === null) continue; const x = 1 + i / (vals.length - 1) * 118; const y = 16 - (vals[i] - min) / span * 14; pts.push([x, y]); }
      const d = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
      const last = pts[pts.length - 1];
      return h('svg', { className: 'dsa-spark', viewBox: '0 0 120 18', preserveAspectRatio: 'none', 'aria-hidden': true },
        h('path', { d: d, fill: 'none', stroke: props.color || '#2f9e6e', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', opacity: 0.9 }),
        h('circle', { cx: last[0], cy: last[1], r: 1.8, fill: props.color || '#2f9e6e' }));
    }
    function smoothSegment(pts) {
      if (!pts.length) return '';
      if (pts.length === 1) return 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
      let d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
      for (let i = 1; i < pts.length - 1; i++) {
        const xc = (pts[i][0] + pts[i + 1][0]) / 2; const yc = (pts[i][1] + pts[i + 1][1]) / 2;
        d += ' Q' + pts[i][0].toFixed(1) + ' ' + pts[i][1].toFixed(1) + ' ' + xc.toFixed(1) + ' ' + yc.toFixed(1);
      }
      const last = pts[pts.length - 1]; d += ' L' + last[0].toFixed(1) + ' ' + last[1].toFixed(1);
      return d;
    }
    function LineChart(props) {
      const samples = props.samples || []; const series = props.series || [];
      const W = 300; const H = 148; const PL = 6; const PR = 8; const PT = 12; const PB = 16;
      const targets = series.map(function (se) { return samples.map(function (s) { const v = se.get(s); return (typeof v === 'number' && isFinite(v)) ? v : null; }); });
      const lastT = samples.length ? samples[samples.length - 1].t : 0;
      const sig = String(samples.length) + ':' + String(lastT) + ':' + series.map(function (se) { return se.name; }).join(',');
      const dispRef = useRef(null);
      const resetRef = useRef(props.resetKey);
      const rafRef = useRef(0);
      const [, setFrame] = useState(0);
      // Tween displayed values toward the new sample so the trend line glides instead of jumping every second.
      useEffect(function () {
        const prev = dispRef.current;
        const resetChanged = resetRef.current !== props.resetKey; resetRef.current = props.resetKey;
        const from = prev ? prev.vals : null; const prevSig = prev ? prev.sig : '';
        dispRef.current = { sig: sig, vals: targets };
        if (!from || prevSig === sig) return undefined;
        if (resetChanged) { setFrame(function (x) { return x + 1; }); return undefined; }
        const shapeSame = from.length === targets.length && from.every(function (arr, si) { return arr.length === targets[si].length; });
        if (!shapeSame) { setFrame(function (x) { return x + 1; }); return undefined; }
        const starts = targets.map(function (arr, si) {
          const oldArr = from[si] || []; let lastPrev = null;
          for (let i = oldArr.length - 1; i >= 0; i--) { if (oldArr[i] !== null && oldArr[i] !== undefined) { lastPrev = oldArr[i]; break; } }
          return arr.map(function (v, i) {
            if (v === null) return null;
            let f = oldArr[i];
            if (f === null || f === undefined) f = (i >= oldArr.length && lastPrev !== null) ? lastPrev : v;
            return f;
          });
        });
        const t0 = performance.now(); const dur = 520; let alive = true;
        const step = function () {
          if (!alive) return;
          const u = Math.min(1, (performance.now() - t0) / dur); const k = 1 - Math.pow(1 - u, 3);
          const vals = targets.map(function (arr, si) { return arr.map(function (v, i) { if (v === null) return null; const a = starts[si][i]; if (a === null || a === undefined) return v; return a + (v - a) * k; }); });
          dispRef.current = { sig: sig, vals: vals };
          setFrame(function (x) { return x + 1; });
          if (u < 1) rafRef.current = requestAnimationFrame(step);
        };
        rafRef.current = requestAnimationFrame(step);
        return function () { alive = false; cancelAnimationFrame(rafRef.current); };
      }, [sig, props.resetKey]);
      const seriesVals = (dispRef.current && dispRef.current.sig === sig) ? dispRef.current.vals : (dispRef.current ? dispRef.current.vals : targets);
      const all = []; seriesVals.forEach(function (arr) { arr.forEach(function (v) { if (v !== null) all.push(v); }); });
      if (all.length === 0 || samples.length === 0) return null;
      let min = 0; let max = Math.max.apply(null, all);
      if (props.fixedMax !== undefined) { max = props.fixedMax; min = props.min !== undefined ? props.min : 0; }
      else { max = max * 1.18; if (max <= 0) max = 1; }
      const N = samples.length;
      const xAt = function (i) { return PL + (N === 1 ? 0.5 : i / (N - 1)) * (W - PL - PR); };
      const yAt = function (v) { return PT + (1 - (v - min) / (max - min || 1)) * (H - PT - PB); };
      const grid = [0.25, 0.5, 0.75].map(function (f) { const y = PT + f * (H - PT - PB); return h('line', { key: 'g' + f, x1: PL, x2: W - PR, y1: y, y2: y, stroke: 'var(--dsa-line)', strokeDasharray: '3 4', strokeWidth: 1 }); });
      const paths = series.map(function (se, si) {
        const vals = seriesVals[si] || []; const pts = []; const node = []; let seg = [];
        const flush = function (key) { if (!seg.length) return; const d = smoothSegment(seg); node.push(h('path', { key: se.name + '-l-' + key, d: d, fill: 'none', stroke: se.color, strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' })); const first = seg[0]; const lastP = seg[seg.length - 1]; const base = H - PB; const area = d + ' L' + lastP[0].toFixed(1) + ' ' + base + ' L' + first[0].toFixed(1) + ' ' + base + ' Z'; node.push(h('path', { key: se.name + '-a-' + key, d: area, fill: se.color, opacity: 0.09 })); seg = []; };
        for (let i = 0; i < N; i++) { const v = vals[i]; if (v === null || v === undefined) { flush(i); continue; } const p = [xAt(i), yAt(v)]; seg.push(p); pts.push(p); }
        flush('end');
        if (pts.length) { const lp = pts[pts.length - 1]; node.push(h('circle', { key: se.name + '-d', cx: lp[0], cy: lp[1], r: 3, fill: se.color, stroke: 'var(--dsa-card)', strokeWidth: 1.5 })); }
        return h('g', { key: se.name }, node);
      });
      return h('svg', { className: 'dsa-chart', viewBox: '0 0 ' + W + ' ' + H, preserveAspectRatio: 'none', role: 'img', 'aria-label': props.label || 'chart' },
        grid,
        h('text', { x: W - PR, y: H - 3, fontSize: 9, fill: 'var(--dsa-fg3)', textAnchor: 'end' }, (props.format ? props.format(max) : fmtNum(max)) + (props.unit ? ' ' + props.unit : '')),
        h('text', { x: W - PR, y: PT + 8, fontSize: 9, fill: 'var(--dsa-fg3)', textAnchor: 'end' }, props.minLabel || ''),
        paths);
    }

    // ---------- Perf tab ----------
    function perfSummary(samples) {
      const nums = function (key) { return samples.map(function (s) { return s[key]; }).filter(function (v) { return typeof v === 'number' && isFinite(v); }); };
      const avg = function (a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : null; };
      const mx = function (a) { return a.length ? Math.max.apply(null, a) : null; };
      const mn = function (a) { return a.length ? Math.min.apply(null, a) : null; };
      const r1 = function (v) { return v === null || v === undefined ? null : Math.round(v * 10) / 10; };
      const avgPss = avg(nums('pssKB'));
      return {
        sampleCount: samples.length, avgFps: r1(avg(nums('fps'))), minFps: r1(mn(nums('fps'))), avgJankPct: r1(avg(nums('jankPct'))),
        avgFrameP90: r1(avg(nums('frameP90'))), avgFrameP99: r1(avg(nums('frameP99'))),
        avgCpuPct: r1(avg(nums('cpuPct'))), peakCpuPct: r1(mx(nums('cpuPct'))),
        avgGpuPct: r1(avg(nums('gpuPct'))), peakGpuPct: r1(mx(nums('gpuPct'))),
        avgPssKB: avgPss === null ? null : Math.round(avgPss), peakPssKB: mx(nums('pssKB')), peakRssKB: mx(nums('rssKB')),
        peakCpuTemp: r1(mx(nums('cpuTemp'))), lastBattery: samples.length ? samples[samples.length - 1].battery : null,
      };
    }

    function PerfTab(props) {
      const { t, serial, config, subscribe, showToast, active } = props;
      const activeRef = useRef(active); activeRef.current = active;
      const cfgPerf = (config && config.perf) || { intervalMs: 1000 };
      const [apps, setApps] = useState([]); const [fgApp, setFgApp] = useState(null);
      const [target, setTarget] = useState('');
      const [intervalMs, setIntervalMs] = useState(cfgPerf.intervalMs || 1000);
      const [monitor, setMonitor] = useState({ recording: false });
      const [liveSamples, setLiveSamples] = useState([]);
      const [records, setRecords] = useState([]);
      const [recordsDir, setRecordsDir] = useState('');
      const [selected, setSelected] = useState(null);
      const [selectedId, setSelectedId] = useState('');
      const [busyStart, setBusyStart] = useState(false); const [busyStop, setBusyStop] = useState(false);
      const [err, setErr] = useState('');
      const [chartKey, setChartKey] = useState('fps');
      const [stackBusy, setStackBusy] = useState(false); const [stackResult, setStackResult] = useState(null);
      const [recordBusy, setRecordBusy] = useState(false);
      const [tick, setTick] = useState(0);
      const serialRef = useRef(serial); serialRef.current = serial;
      const liveIdRef = useRef(''); const selectedIdRef = useRef(''); selectedIdRef.current = selectedId;
      const monitorRef = useRef(monitor); monitorRef.current = monitor;
      const targetRef = useRef(target); targetRef.current = target;
      const appsLoadedRef = useRef(false);

      useEffect(function () { if (serial) setTarget(readSaved('perfTarget:' + serial, '')); }, [serial]);
      useEffect(function () { setIntervalMs((config && config.perf && config.perf.intervalMs) || 1000); }, [config]);

      const loadApps = useCallback(function () {
        const s = serialRef.current; if (!s) return;
        fetchJson('/apps?serial=' + encodeURIComponent(s)).then(function (r) {
          if (serialRef.current !== s) return;
          setApps(r.apps || []); setFgApp(r.foreground || null); appsLoadedRef.current = true;
          if (!targetRef.current && r.foreground && r.foreground.package) setTarget(r.foreground.package);
        }).catch(function () {});
      }, []);
      useEffect(function () { appsLoadedRef.current = false; setApps([]); setFgApp(null); loadApps(); }, [serial, loadApps]);

      const loadRecords = useCallback(function () {
        const s = serialRef.current; if (!s) return;
        fetchJson('/perf/records?serial=' + encodeURIComponent(s)).then(function (r) { setRecords(r.records || []); if (r.dir) setRecordsDir(r.dir); }).catch(function () {});
      }, []);
      useEffect(function () { setRecords([]); setSelected(null); setSelectedId(''); liveIdRef.current = ''; setLiveSamples([]); loadRecords(); setMonitor({ recording: false }); }, [serial, loadRecords]);
      useEffect(function () { if (serial) loadRecords(); }, [serial, loadRecords]);

      const pollMonitor = useCallback(function () {
        const s = serialRef.current; if (!s) return;
        fetchJson('/perf/monitor?serial=' + encodeURIComponent(s)).then(function (r) { if (serialRef.current === s) setMonitor(r.state || { recording: false }); }).catch(function () {});
      }, []);
      const fetchLive = useCallback(function () {
        const s = serialRef.current; if (!s) return;
        fetchJson('/perf/live?serial=' + encodeURIComponent(s) + '&limit=180').then(function (r) {
          if (serialRef.current !== s) return;
          const st = r.state || { recording: false };
          if (st.recording) { liveIdRef.current = st.id || ''; setLiveSamples(r.samples || []); setMonitor(st); }
        }).catch(function () {});
      }, []);
      // Only poll and tick while the Perf tab is visible; the Host keeps sampling in the background and we catch up on activation.
      useEffect(function () { if (!active) return undefined; pollMonitor(); fetchLive(); loadRecords(); const id = setInterval(pollMonitor, 2500); return function () { clearInterval(id); }; }, [active, pollMonitor, fetchLive, loadRecords]);
      useEffect(function () { if (!monitor.recording || !active) return undefined; const id = setInterval(function () { setTick(function (x) { return x + 1; }); }, 1000); return function () { clearInterval(id); }; }, [monitor.recording, active]);

      const openRecord = useCallback(function (id) {
        if (!id) return;
        setRecordBusy(true);
        fetchJson('/perf/record?id=' + encodeURIComponent(id))
          .then(function (r) { setSelected({ meta: r.meta, samples: r.samples || [], stacks: r.stacks || [] }); setSelectedId(id); setStackResult(null); })
          .catch(function (e) { showToast(String(e && e.message || e)); })
          .finally(function () { setRecordBusy(false); });
      }, [showToast]);

      useEffect(function () {
        if (!subscribe) return undefined;
        return subscribe(function (ev) {
          if (!activeRef.current) return;
          if (ev.type === 'perf' && ev.state) {
            setMonitor(ev.state);
            if (ev.stoppedId) { loadRecords(); if (ev.stoppedId !== selectedIdRef.current) openRecord(ev.stoppedId); }
            if (ev.state.recording) loadRecords();
          } else if (ev.type === 'perf-sample' && ev.sample) {
            const smp = ev.sample;
            setLiveSamples(function (prev) { if (prev.length && prev[prev.length - 1].t === smp.t) return prev; const next = prev.concat([smp]); return next.length > 260 ? next.slice(-260) : next; });
          }
        });
      }, [subscribe, loadRecords, openRecord]);

      const recId = monitor.recording ? monitor.id : '';
      useEffect(function () {
        if (monitor.recording && recId && recId !== liveIdRef.current) {
          liveIdRef.current = recId;
          setLiveSamples(monitor.lastSample ? [monitor.lastSample] : []);
          setSelected(null); setSelectedId(''); setStackResult(null); setErr('');
          fetchLive();
        }
      }, [recId, monitor.recording]);
      useEffect(function () {
        if (monitor.recording && monitor.lastSample) {
          const smp = monitor.lastSample;
          setLiveSamples(function (prev) { if (prev.length && prev[prev.length - 1].t === smp.t) return prev; const next = prev.concat([smp]); return next.length > 260 ? next.slice(-260) : next; });
        }
      }, [monitor.lastSample && monitor.lastSample.t]);

      const startRecording = function () {
        const app = target.trim(); if (!app) return;
        setBusyStart(true); setErr('');
        writeSaved('perfTarget:' + serial, app);
        postJson('/perf/start', { serial: serial, app: app, intervalMs: intervalMs })
          .then(function (r) { setMonitor(r.state || { recording: true }); setLiveSamples([]); setSelected(null); setSelectedId(''); setStackResult(null); loadRecords(); })
          .catch(function (e) { setErr(String(e && e.message || e)); })
          .finally(function () { setBusyStart(false); });
      };
      const stopRecording = function () {
        setBusyStop(true); setErr('');
        postJson('/perf/stop', { serial: serial })
          .then(function (r) { setMonitor({ recording: false }); setSelected({ meta: r.meta, samples: r.samples || [], stacks: [] }); setSelectedId(r.id || (r.meta && r.meta.id) || ''); loadRecords(); })
          .catch(function (e) { setErr(String(e && e.message || e)); })
          .finally(function () { setBusyStop(false); });
      };
      const captureStack = function () {
        const app = (selected && selected.meta.app) || target.trim() || (monitor.recording ? monitor.app : '');
        if (!app) { showToast(t('perfTargetPlaceholder')); return; }
        setStackBusy(true); setErr('');
        postJson('/perf/stack', { serial: serial, app: app, id: (selected && selected.meta.id) || (monitor.recording ? monitor.id : undefined) })
          .then(function (r) { setStackResult(r.stack || null); })
          .catch(function (e) { setErr(String(e && e.message || e)); })
          .finally(function () { setStackBusy(false); });
      };
      const reveal = function () { postJson('/perf/reveal', {}).then(function (r) { if (r.dir) showToast(r.dir); }).catch(function (e) { showToast(String(e && e.message || e)); }); };
      const exportRecord = function (id, format) {
        fetchJson('/perf/record?id=' + encodeURIComponent(id)).then(function (r) {
          if (format === 'csv') downloadText(id + '.csv', samplesToCsv(r.samples || []), 'text/csv');
          else downloadText(id + '.json', JSON.stringify({ meta: r.meta, samples: r.samples, stacks: r.stacks || [] }, null, 2), 'application/json');
        }).catch(function (e) { showToast(String(e && e.message || e)); });
      };
      const deleteRecord = function (id) {
        if (typeof window.confirm === 'function' && !window.confirm(t('perfDeleteConfirm'))) return;
        postJson('/perf/record/delete', { id: id }).then(function () { if (selectedIdRef.current === id) { setSelected(null); setSelectedId(''); } loadRecords(); }).catch(function (e) { showToast(String(e && e.message || e)); });
      };

      const viewing = selected;
      const samples = viewing ? viewing.samples : (monitor.recording ? liveSamples : []);
      const summary = useMemo(function () { return perfSummary(samples); }, [samples]);
      const latest = samples.length ? samples[samples.length - 1] : null;
      const lastThreads = useMemo(function () { for (let i = samples.length - 1; i >= 0; i--) { if (samples[i].threadsTop && samples[i].threadsTop.length) return samples[i].threadsTop; } return []; }, [samples]);

      const card = function (title, value, unit, sub, sparkValues, color, cls) {
        return h('div', { className: cx('dsa-stat', cls) },
          h('div', { className: 'dsa-stat-top' }, h('span', null, title)),
          h('div', { className: 'dsa-stat-val' }, h('span', { key: String(value), className: 'dsa-stat-num' }, value), unit ? h('small', null, unit) : null),
          h('div', { className: 'dsa-stat-sub' }, sub || '\u00a0'),
          h(Spark, { values: sparkValues, color: color }));
      };
      const fpsCls = summary.avgFps === null ? '' : summary.avgFps < 30 ? 'bad' : summary.avgFps < 50 ? 'warn' : 'good';
      const jankVal = latest ? (latest.jankPct !== null && latest.jankPct !== undefined ? latest.jankPct : latest.jankCumPct) : null;
      const jankCls = jankVal === null || jankVal === undefined ? '' : jankVal > 10 ? 'bad' : jankVal > 5 ? 'warn' : 'good';
      const frameCls = latest ? (latest.frameP90 > 32 ? 'bad' : latest.frameP90 > 16 ? 'warn' : 'good') : '';
      const cpuCls = latest ? (latest.cpuPct > 80 ? 'bad' : latest.cpuPct > 50 ? 'warn' : 'good') : '';
      const gpuCls = latest ? (latest.gpuPct > 85 ? 'bad' : latest.gpuPct > 65 ? 'warn' : 'good') : '';
      const tempCls = latest ? (latest.cpuTemp > 80 ? 'bad' : latest.cpuTemp > 65 ? 'warn' : 'good') : '';
      const subAvgPeak = function (avg, peak, suffix) { return t('perfAvg') + ' ' + fmtNum(avg) + (suffix || '') + ' · ' + t('perfPeak') + ' ' + fmtNum(peak) + (suffix || ''); };

      const stats = h('div', { className: 'dsa-stat-grid' },
        card(t('perfCardFps'), fmtNum(latest && latest.fps), 'fps', t('perfMin') + ' ' + fmtNum(summary.minFps) + ' · ' + t('perfAvg') + ' ' + fmtNum(summary.avgFps), samples.map(function (s) { return s.fps; }), '#10b981', fpsCls),
        card(t('perfCardJank'), fmtNum(jankVal), '%', t('perfAvg') + ' ' + fmtNum(summary.avgJankPct, 2) + '%', samples.map(function (s) { return s.jankPct; }), '#f97316', jankCls),
        card(t('perfCardFrame90'), fmtNum(latest && latest.frameP90), 'ms', 'P99 ' + fmtNum(latest && latest.frameP99) + 'ms · ' + t('perfAvg') + ' ' + fmtNum(summary.avgFrameP90) + 'ms', samples.map(function (s) { return s.frameP90; }), '#3b82f6', frameCls),
        card(t('perfCardCpu'), fmtNum(latest && latest.cpuPct), '%', subAvgPeak(summary.avgCpuPct, summary.peakCpuPct, '%'), samples.map(function (s) { return s.cpuPct; }), '#3b82f6', cpuCls),
        card(t('perfCardGpu'), fmtNum(latest && latest.gpuPct), '%', subAvgPeak(summary.avgGpuPct, summary.peakGpuPct, '%'), samples.map(function (s) { return s.gpuPct; }), '#8b5cf6', gpuCls),
        card(t('perfCardPss'), fmtMB(latest && latest.pssKB), 'MB', t('perfPeak') + ' ' + fmtMB(summary.peakPssKB) + ' MB · ' + t('perfAvg') + ' ' + fmtMB(summary.avgPssKB) + ' MB', samples.map(function (s) { return s.pssKB ? s.pssKB / 1024 : null; }), '#f59e0b', ''),
        card(t('perfCardRss'), fmtMB(latest && latest.rssKB), 'MB', t('perfPeak') + ' ' + fmtMB(summary.peakRssKB) + ' MB', samples.map(function (s) { return s.rssKB ? s.rssKB / 1024 : null; }), '#2f9e6e', ''),
        card(t('perfCardTemp'), fmtNum(latest && latest.cpuTemp), '°C', t('perfPeak') + ' ' + fmtNum(summary.peakCpuTemp) + '°C · ' + t('perfCardBattery') + ' ' + fmtNum(latest && latest.battery, 0) + '%', samples.map(function (s) { return s.cpuTemp; }), '#ef4444', tempCls));

      const CHART_DEFS = {
        fps: { title: t('chartFps'), unit: 'fps', series: [{ name: 'FPS', color: '#10b981', get: function (s) { return s.fps; } }] },
        frame: { title: t('chartFrame'), unit: 'ms', series: [{ name: 'P90', color: '#3b82f6', get: function (s) { return s.frameP90; } }, { name: 'P99', color: '#f97316', get: function (s) { return s.frameP99; } }] },
        cpuGpu: { title: t('chartCpuGpu'), unit: '%', fixedMax: 100, series: [{ name: 'CPU', color: '#3b82f6', get: function (s) { return s.cpuPct; } }, { name: 'GPU', color: '#8b5cf6', get: function (s) { return s.gpuPct; } }] },
        mem: { title: t('chartMemory'), unit: 'MB', series: [{ name: 'PSS', color: '#f59e0b', get: function (s) { return s.pssKB ? s.pssKB / 1024 : null; } }, { name: 'RSS', color: '#2f9e6e', get: function (s) { return s.rssKB ? s.rssKB / 1024 : null; } }] },
      };
      const cd = CHART_DEFS[chartKey] || CHART_DEFS.fps;
      const chartCard = h('div', { className: 'dsa-card dsa-chart-card' },
        h('div', { className: 'dsa-chart-head' },
          h('div', { className: 'dsa-chart-title' }, t('perfChartTitle') + ' · ' + cd.title),
          h(Seg, { value: chartKey, onChange: setChartKey, options: [{ value: 'fps', label: t('chartFps') }, { value: 'frame', label: t('chartFrame') }, { value: 'cpuGpu', label: t('chartCpuGpu') }, { value: 'mem', label: t('chartMemory') }] })),
        !samples.some(function (s) { return cd.series.some(function (se) { const v = se.get(s); return typeof v === 'number' && isFinite(v); }); })
          ? h('div', { className: 'dsa-chart-empty' }, h(GaugeIcon, { size: 22 }), t('perfNoData'))
          : h(React.Fragment, null,
              h(LineChart, { samples: samples, series: cd.series, fixedMax: cd.fixedMax, unit: cd.unit, label: cd.title, resetKey: chartKey }),
              h('div', { className: 'dsa-legend' }, cd.series.map(function (se) {
                let lv = null; for (let i = samples.length - 1; i >= 0; i--) { const v = se.get(samples[i]); if (typeof v === 'number' && isFinite(v)) { lv = v; break; } }
                return h('span', { key: se.name }, h('i', { style: { background: se.color } }), se.name + ' ' + fmtNum(lv) + (cd.unit ? ' ' + cd.unit : ''));
              }))));

      const threadsCard = h('div', { className: 'dsa-card dsa-pad' },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' } },
          h(StackIcon, { size: 13 }), h('div', { className: 'dsa-chart-title', style: { flex: 1 } }, t('perfThreadsTitle')),
          h('span', { className: 'dsa-hint' }, (latest && latest.threads ? latest.threads + ' ' + t('perfCardThreads') : ''))),
        lastThreads.length === 0 ? h('div', { className: 'dsa-hint', style: { padding: '3px 0' } }, t('perfThreadsEmpty'))
          : lastThreads.map(function (th, i) {
              return h('div', { key: i, className: 'dsa-thread' },
                h('span', { className: 'dsa-thread-name' }, th.name),
                h('span', { className: 'dsa-thread-bar' }, h('i', { style: { width: Math.max(3, Math.min(100, th.pct)) + '%' } })),
                h('span', { className: 'dsa-thread-pct' }, fmtNum(th.pct, 1) + '%'));
            }));

      const stackCard = h('div', { className: 'dsa-card dsa-pad' },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } },
          h('div', { className: 'dsa-chart-title', style: { flex: 1 } }, t('perfStackTitle')),
          h(Btn, { small: true, disabled: stackBusy, onClick: captureStack }, stackBusy ? h(Spinner, { dark: true, style: { width: '11px', height: '11px', borderWidth: '1.6px' } }) : h(StackIcon, { size: 12 }), stackBusy ? t('perfStackBusy') : t('perfStackBtn'))),
        h('p', { className: 'dsa-hint', style: { marginTop: '3px' } }, t('perfStackHint')),
        stackResult ? h('div', { className: 'dsa-stack-box' },
          h('div', { style: { fontWeight: 650, color: stackResult.ok ? '#17805a' : 'var(--dsa-fg2)' } }, stackResult.message || ''),
          stackResult.threadsCpu && stackResult.threadsCpu.length ? h('div', { style: { marginTop: '4px', fontFamily: 'ui-monospace,Menlo,Consolas,monospace', fontSize: '10px' } }, t('perfThreadsTitle') + ': ' + stackResult.threadsCpu.slice(0, 6).map(function (x) { return x.name + '(' + x.tid + ') ' + x.cpuTicks; }).join(' · ')) : null,
          stackResult.stack ? h('pre', { className: 'dsa-stack-pre' }, stackResult.stack.split('\n').slice(0, 60).join('\n')) : null,
          stackResult.savedTo ? h('div', { className: 'dsa-hint', style: { marginTop: '4px', wordBreak: 'break-all' } }, stackResult.savedTo) : null) : null);

      const recList = h('div', { className: 'dsa-card dsa-pad' },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '5px' } },
          h('div', { className: 'dsa-chart-title', style: { flex: 1 } }, t('perfRecordsTitle') + (records.length ? ' (' + records.length + ')' : '')),
          recordBusy ? h(Spinner, { dark: true, style: { width: '12px', height: '12px', borderWidth: '1.8px' } }) : null,
          h(IconBtn, { title: t('perfRefreshRecords'), onClick: loadRecords }, h(RefreshIcon, { size: 13 })),
          h(IconBtn, { title: t('perfReveal'), onClick: reveal }, h(FolderIcon, { size: 13 }))),
        records.length === 0 ? h('div', { className: 'dsa-hint', style: { padding: '4px 0' } }, t('perfRecordsEmpty'))
          : h('div', { className: 'dsa-reclist' }, records.map(function (m) {
              const on = selectedId === m.id;
              return h('div', { key: m.id, className: cx('dsa-record', on && 'on') },
                h('div', { className: 'dsa-record-main', onClick: function () { openRecord(m.id); } },
                  h('span', { className: 'dsa-record-name' }, (m.label || m.app) + (m.active ? ' · ' + t('perfRecording') : '')),
                  h('span', { className: 'dsa-record-meta' }, fmtDate(m.startedAt) + ' · ' + fmtDur(m.active ? Date.now() - m.startedAt : m.durationMs) + ' · ' + (m.sampleCount || 0) + ' ' + t('perfRecordSamples') + (m.summary && m.summary.avgFps !== null && m.summary.avgFps !== undefined ? ' · ' + fmtNum(m.summary.avgFps) + ' fps' : ''))),
                h('div', { className: 'dsa-record-actions' },
                  h(Btn, { small: true, variant: 'ghost', title: t('perfRecordExport'), onClick: function () { exportRecord(m.id, 'json'); } }, h(DownloadIcon, { size: 11 })),
                  h(Btn, { small: true, variant: 'ghost', title: t('perfRecordExportCsv'), onClick: function () { exportRecord(m.id, 'csv'); } }, 'CSV'),
                  h(IconBtn, { title: t('perfRecordDelete'), onClick: function () { deleteRecord(m.id); } }, h(TrashIcon, { size: 12 }))));
            })),
        recordsDir ? h('p', { className: 'dsa-hint', style: { marginTop: '6px', wordBreak: 'break-all' } }, recordsDir) : null);

      const viewingBar = viewing ? h('div', { className: 'dsa-card dsa-pad', style: { display: 'flex', alignItems: 'center', gap: '8px' } },
        h('div', { style: { flex: 1, minWidth: 0 } },
          h('div', { className: 'dsa-chart-title' }, t('perfRecordViewing') + ' ' + (viewing.meta.label || viewing.meta.app)),
          h('div', { className: 'dsa-hint' }, fmtDate(viewing.meta.startedAt) + ' · ' + fmtDur(viewing.meta.durationMs) + ' · ' + (viewing.samples.length) + ' ' + t('perfRecordSamples'))),
        h(Btn, { small: true, onClick: function () { setSelected(null); setSelectedId(''); setStackResult(null); } }, t('perfRecordBackLive'))) : null;

      return h('div', { className: 'dsa-pane' },
        h('div', { className: 'dsa-card dsa-pad', style: { display: 'flex', flexDirection: 'column', gap: '7px', flex: 'none' } },
          h('div', { className: 'dsa-perf-target' },
            h('input', { className: 'dsa-input small', list: 'dsa-perf-apps', value: target, placeholder: t('perfTargetPlaceholder'), 'aria-label': t('perfTarget'), onChange: function (e) { setTarget(e.target.value); writeSaved('perfTarget:' + serial, e.target.value.trim()); } }),
            h('datalist', { id: 'dsa-perf-apps' }, apps.map(function (a) { return h('option', { key: a, value: a }); })),
            h(Btn, { small: true, title: fgApp && fgApp.component ? fgApp.component : '', onClick: function () { if (fgApp && fgApp.package) { setTarget(fgApp.package); writeSaved('perfTarget:' + serial, fgApp.package); } else loadApps(); } }, t('perfForeground'))),
          h('div', { className: 'dsa-perf-recordbar' },
            h('span', { className: 'dsa-hint' }, t('perfInterval')),
            h(Seg, { value: intervalMs, onChange: setIntervalMs, disabled: monitor.recording, options: [{ value: 500, label: '0.5s' }, { value: 1000, label: '1s' }, { value: 2000, label: '2s' }, { value: 5000, label: '5s' }] }),
            monitor.recording
              ? h(Btn, { small: true, variant: 'danger', disabled: busyStop, onClick: stopRecording }, h(StopIcon, { size: 10 }), t('perfStop'))
              : h(Btn, { small: true, variant: 'primary', disabled: busyStart || !target.trim(), onClick: startRecording }, h(PlayIcon, { size: 11 }), t('perfStart')),
            monitor.recording ? h('span', { className: 'dsa-hint', style: { color: '#dc2626', fontWeight: 700, fontVariantNumeric: 'tabular-nums' } }, '● ' + t('perfRecording') + ' ' + fmtDur((Date.now() - (monitor.startedAt || Date.now())))) : null),
          h('p', { className: 'dsa-hint' }, t('perfLaunchHint') + ' · ' + t('perfHint'))),
        err ? h('div', { className: 'dsa-err' }, err) : null,
        viewingBar,
        h('div', { className: 'dsa-perf-body' }, stats, chartCard, threadsCard, stackCard, recList));
    }

    // ---------- Settings tab ----------
    function SettingsTab(props) {
      const { t, config, configPath, showToast, onSave, onReset } = props;
      const [draft, setDraft] = useState(function () { return JSON.parse(JSON.stringify(config)); });
      const [saving, setSaving] = useState(false);
      useEffect(function () { setDraft(JSON.parse(JSON.stringify(config))); }, [config]);
      const dirty = JSON.stringify(draft) !== JSON.stringify(config);
      const up = function (section, key, value) {
        setDraft(function (prev) { const next = JSON.parse(JSON.stringify(prev)); if (section) next[section][key] = value; else next[key] = value; return next; });
      };
      const save = function () {
        setSaving(true);
        Promise.resolve(onSave(draft)).then(function () { showToast(t('setSavedToast')); }).catch(function (e) { showToast(String(e && e.message || e)); }).finally(function () { setSaving(false); });
      };
      const reset = function () {
        setSaving(true);
        Promise.resolve(onReset()).then(function () { showToast(t('setResetToast')); }).catch(function (e) { showToast(String(e && e.message || e)); }).finally(function () { setSaving(false); });
      };
      const row = function (name, desc, ctrl) {
        return h('div', { className: 'dsa-set-row', key: name },
          h('div', { className: 'dsa-set-label' }, h('span', { className: 'dsa-set-name' }, name), desc ? h('span', { className: 'dsa-set-desc' }, desc) : null),
          h('div', { className: 'dsa-set-ctrl' }, ctrl));
      };
      const group = function (title, rows) { return h('div', { className: 'dsa-set-group', key: title }, h('h4', null, title), rows); };

      return h('div', { className: 'dsa-pane' },
        h('p', { className: 'dsa-hint', style: { padding: '0 2px' } }, t('settingsSubtitle')),
        group(t('setMirror'), [
          row(t('setMirrorSize'), t('setMirrorSizeHint'), h(Seg, { value: draft.mirror.maxSize, label: t('setMirrorSize'), options: [{ value: 0, label: t('setMirrorSize') === 'Max size' ? 'Original' : '原始' }, { value: 720, label: '720p' }, { value: 1080, label: '1080p' }, { value: 1440, label: '1440p' }, { value: 2160, label: '2K' }], onChange: function (v) { up('mirror', 'maxSize', v); } })),
          row(t('setMirrorFps'), null, h(Seg, { value: draft.mirror.maxFps, options: [{ value: 30, label: '30' }, { value: 60, label: '60' }, { value: 90, label: '90' }, { value: 120, label: '120' }], onChange: function (v) { up('mirror', 'maxFps', v); } })),
          row(t('setMirrorBitrate'), null, h(Seg, { value: draft.mirror.bitRate, options: [{ value: 4000000, label: '4M' }, { value: 6000000, label: '6M' }, { value: 8000000, label: '8M' }, { value: 12000000, label: '12M' }], onChange: function (v) { up('mirror', 'bitRate', v); } })),
          h('p', { className: 'dsa-hint', style: { padding: '0 0 8px' } }, t('setMirrorRestartNote'))]),
        group(t('setMotion'), [
          row(t('setMotionEnabled'), t('setMotionEnabledHint'), h(Switch, { on: draft.motion.enabled, label: t('setMotionEnabled'), onChange: function (v) { up('motion', 'enabled', v); } })),
          row(t('setMotionSpeed'), null, h(Seg, { value: draft.motion.speed, options: [{ value: 0.5, label: t('speedSlow') }, { value: 1, label: t('speedNormal') }, { value: 1.5, label: t('speedFast') }, { value: 2, label: t('speedFastest') }], onChange: function (v) { up('motion', 'speed', v); } })),
          row(t('setCursor'), null, h(Switch, { on: draft.motion.cursor, label: t('setCursor'), onChange: function (v) { up('motion', 'cursor', v); } })),
          row(t('setRipple'), null, h(Switch, { on: draft.motion.ripples, label: t('setRipple'), onChange: function (v) { up('motion', 'ripples', v); } }))]),
        group(t('setControl'), [
          row(t('setAutoPause'), t('setAutoPauseHint'), h(Switch, { on: draft.control.autoPauseOnTouch, label: t('setAutoPause'), onChange: function (v) { up('control', 'autoPauseOnTouch', v); } })),
          row(t('setPauseTimeout'), t('setPauseTimeoutHint'), h(Seg, { value: draft.control.pauseTimeoutMs, options: [{ value: 30000, label: '30s' }, { value: 60000, label: '1m' }, { value: 180000, label: '3m' }, { value: 300000, label: '5m' }], onChange: function (v) { up('control', 'pauseTimeoutMs', v); } }))]),
        group(t('setRef'), [
          row(t('setRefMode'), draft.reference.mode === 'text' ? t('setRefTextHint') : t('setRefChipHint'), h(Seg, { value: draft.reference.mode, options: [{ value: 'chip', label: t('setRefChip') }, { value: 'text', label: t('setRefText') }], onChange: function (v) { up('reference', 'mode', v); } })),
          row(t('setRefLabelMax'), null, h(Seg, { value: draft.reference.labelMax, options: [12, 18, 24, 32].map(function (n) { return { value: n, label: String(n) }; }), onChange: function (v) { up('reference', 'labelMax', v); } }))]),
        group(t('setPerf'), [
          row(t('setPerfInterval'), null, h(Seg, { value: draft.perf.intervalMs, options: [{ value: 500, label: '0.5s' }, { value: 1000, label: '1s' }, { value: 2000, label: '2s' }, { value: 5000, label: '5s' }], onChange: function (v) { up('perf', 'intervalMs', v); } })),
          row(t('setPerfMax'), null, h(Seg, { value: draft.perf.maxSamples, options: [600, 1800, 3600, 7200].map(function (n) { return { value: n, label: n >= 1000 ? (n / 1000) + 'k' : String(n) }; }), onChange: function (v) { up('perf', 'maxSamples', v); } })),
          row(t('setPerfMemEvery'), t('setPerfMemEveryHint'), h(Seg, { value: draft.perf.memEvery, options: [1, 2, 3, 5].map(function (n) { return { value: n, label: '×' + n }; }), onChange: function (v) { up('perf', 'memEvery', v); } }))]),
        group(t('setLogs'), [
          row(t('setLogsLines'), null, h(Seg, { value: draft.logs.lines, options: [{ value: 60, label: '60' }, { value: 120, label: '120' }, { value: 200, label: '200' }], onChange: function (v) { up('logs', 'lines', v); } })),
          row(t('setLogsAuto'), null, h(Seg, { value: draft.logs.autoRefreshMs, options: [{ value: 1000, label: '1s' }, { value: 2500, label: '2.5s' }, { value: 5000, label: '5s' }], onChange: function (v) { up('logs', 'autoRefreshMs', v); } }))]),
        group(t('setAbout'), [
          row('DSH 超级 Android 操作助手', t('setTools') + ': ' + t('setToolsList'), h('span', { className: 'dsa-hint', style: { fontWeight: 650 } }, 'v' + VERSION)),
          row(t('setConfigPath'), null, h('span', { className: 'dsa-code', style: { maxWidth: '100%' } }, configPath || '~/.dsh/dsh-super-android/config.json')),
          row(t('setRecordsPath'), null, h('span', { className: 'dsa-code', style: { maxWidth: '100%' } }, '~/.dsh/dsh-super-android/records')),
          h('div', { className: 'dsa-set-row', style: { flexDirection: 'column', alignItems: 'stretch' } },
            h('span', { className: 'dsa-set-name' }, t('setAdbPath')),
            h('span', { className: 'dsa-set-desc' }, t('setAdbPathHint')),
            h('input', { className: 'dsa-input small', style: { marginTop: '5px' }, value: draft.adbPath, placeholder: 'adb', onChange: function (e) { up(null, 'adbPath', e.target.value); } }))]),
        h('div', { className: 'dsa-savebar' },
          h(Btn, { small: true, variant: 'ghost', disabled: saving, onClick: reset }, t('setReset')),
          h('span', { className: 'grow dsa-hint', style: { textAlign: 'right', color: dirty ? '#d97706' : undefined } }, dirty ? t('setDirty') : ''),
          h(Btn, { small: true, variant: 'primary', disabled: !dirty || saving, onClick: save }, saving ? h(Spinner, { style: { width: '12px', height: '12px', borderWidth: '1.8px' } }) : h(CheckIcon, { size: 12 }), saving ? t('setSaving') : t('setSave'))));
    }

    // ---------- Wireless sheet ----------
    function WirelessSheet(props) {
      const { t, serial, showToast, onClose, onRefreshDevices } = props;
      const [data, setData] = useState({ devices: [], services: [], text: '' });
      const [loading, setLoading] = useState(false);
      const [host, setHost] = useState(''); const [port, setPort] = useState(''); const [code, setCode] = useState('');
      const [addr, setAddr] = useState('');
      const [msg, setMsg] = useState(''); const [busy, setBusy] = useState('');
      const reload = useCallback(function () {
        setLoading(true);
        fetchJson('/wireless').then(function (r) { setData({ devices: r.devices || [], services: r.services || [], text: r.text || '' }); })
          .catch(function (e) { setMsg(String(e && e.message || e)); })
          .finally(function () { setLoading(false); });
      }, []);
      useEffect(function () { reload(); }, [reload]);
      const refreshDevices = function () { if (onRefreshDevices) { try { onRefreshDevices(); } catch (e) {} } };
      const pair = function () {
        setBusy('pair'); setMsg(t('pairing'));
        postJson('/wireless/pair', { host: host.trim(), port: Number(port), code: code.trim() })
          .then(function (r) { setMsg(r.text || 'OK'); reload(); refreshDevices(); })
          .catch(function (e) { setMsg(String(e && e.message || e)); })
          .finally(function () { setBusy(''); });
      };
      const connect = function () {
        setBusy('connect'); setMsg(t('connectingW'));
        postJson('/wireless/connect', { address: addr.trim() })
          .then(function (r) { setMsg(r.text || 'OK'); reload(); refreshDevices(); })
          .catch(function (e) { setMsg(String(e && e.message || e)); })
          .finally(function () { setBusy(''); });
      };
      const disconnect = function (d) {
        setBusy('disc:' + d.serial); setMsg('…');
        postJson('/wireless/disconnect', { device: d.serial })
          .then(function (r) { setMsg(r.text || 'OK'); reload(); refreshDevices(); })
          .catch(function (e) { setMsg(String(e && e.message || e)); })
          .finally(function () { setBusy(''); });
      };
      const installKb = function () {
        setBusy('kb'); setMsg(t('kbInstalling'));
        postJson('/keyboard/install', { serial: serial, switchIme: true })
          .then(function (r) { setMsg(r.text || 'OK'); })
          .catch(function (e) { setMsg(String(e && e.message || e)); })
          .finally(function () { setBusy(''); });
      };
      const pickService = function (s) {
        const parts = String(s.address || '').split(':');
        if (s.type && s.type.includes('pairing')) { setHost(parts[0] || ''); setPort(parts[1] || ''); }
        else setAddr(s.address || '');
      };

      return h(Sheet, { title: t('wirelessTitle'), icon: h(WifiIcon, { size: 17 }), onClose: onClose, t: t },
        h('p', { className: 'dsa-hint' }, t('wirelessDesc')),
        h('h5', null, t('devicesTitle')),
        data.devices.length === 0 ? h('div', { className: 'dsa-hint', style: { padding: '5px 0' } }, t('noDevice'))
          : data.devices.map(function (d) {
              const wireless = Boolean(d.wireless);
              return h('div', { key: d.serial, className: 'dsa-devrow' },
                h('span', { className: cx('dsa-dot', d.state === 'device' && 'on') }),
                h('div', { style: { flex: 1, minWidth: 0 } },
                  h('div', { style: { fontWeight: 650, fontSize: '11.5px' } }, (d.model || d.serial) + ' · ' + (d.state === 'device' ? t('online') : d.state)),
                  h('div', { className: 'dsa-hint', style: { wordBreak: 'break-all' } }, d.serial + (d.android ? ' · Android ' + d.android : ''))),
                wireless ? h(Btn, { small: true, variant: 'ghost', disabled: Boolean(busy), onClick: function () { disconnect(d); } }, t('disconnect')) : null);
            }),
        h('h5', null, t('mdnsTitle')),
        data.services.length === 0 ? h('p', { className: 'dsa-hint' }, t('mdnsEmpty'))
          : h('div', { className: 'dsa-mdn' }, data.services.map(function (s, i) {
              return h('button', { key: i, type: 'button', onClick: function () { pickService(s); } }, h(WifiIcon, { size: 12 }), h('span', null, s.address + ' · ' + s.type));
            })),
        data.services.length ? h('p', { className: 'dsa-hint', style: { marginTop: '3px' } }, t('mdnsHint')) : null,
        h('h5', null, t('pairTitle')),
        h('p', { className: 'dsa-hint' }, t('pairTitleHint')),
        h('div', { className: 'dsa-formrow' },
          h('input', { className: 'dsa-input small', style: { flex: '1 1 110px' }, value: host, placeholder: t('host'), 'aria-label': t('host'), onChange: function (e) { setHost(e.target.value); } }),
          h('input', { className: 'dsa-input small w-sm', value: port, placeholder: t('port'), 'aria-label': t('port'), inputMode: 'numeric', onChange: function (e) { setPort(e.target.value); } }),
          h('input', { className: 'dsa-input small w-md', value: code, placeholder: t('code'), 'aria-label': t('code'), inputMode: 'numeric', onChange: function (e) { setCode(e.target.value); } }),
          h(Btn, { small: true, variant: 'primary', disabled: busy === 'pair' || !host.trim() || !port || !code.trim(), onClick: pair }, busy === 'pair' ? h(Spinner, { style: { width: '11px', height: '11px', borderWidth: '1.6px' } }) : null, t('pairBtn'))),
        h('h5', null, t('connectTitle')),
        h('div', { className: 'dsa-formrow' },
          h('input', { className: 'dsa-input small', style: { flex: '1 1 150px' }, value: addr, placeholder: t('connectAddr'), 'aria-label': t('connectAddr'), onChange: function (e) { setAddr(e.target.value); } }),
          h(Btn, { small: true, variant: 'primary', disabled: busy === 'connect' || !addr.trim(), onClick: connect }, busy === 'connect' ? h(Spinner, { style: { width: '11px', height: '11px', borderWidth: '1.6px' } }) : null, t('connectBtn'))),
        h('div', { className: 'dsa-formrow', style: { marginTop: '12px' } },
          h(Btn, { small: true, disabled: busy === 'kb', onClick: installKb }, h(KeyboardIcon, { size: 12 }), busy === 'kb' ? t('kbInstalling') : t('installKb')),
          h(Btn, { small: true, variant: 'ghost', onClick: reload, disabled: loading }, loading ? '…' : t('wirelessRefresh'))),
        msg ? h('div', { className: 'dsa-wmsg' }, msg) : null);
    }

    // ---------- bridge to composer reference chips (filled in apply) ----------
    var bridge = { insertChip: null };
    const FALLBACK_CONFIG = { mirror: { maxSize: 1080, maxFps: 30, bitRate: 6000000 }, motion: { enabled: true, speed: 1, cursor: true, ripples: true }, control: { autoPauseOnTouch: true, pauseTimeoutMs: 180000 }, reference: { mode: 'chip', labelMax: 18 }, perf: { intervalMs: 1000, maxSamples: 3600, memEvery: 2 }, logs: { lines: 120, autoRefreshMs: 2500 } };

    function HeaderButton(props) {
      const t = props.t;
      return h(React.Fragment, null,
        h('style', null, CSS),
        h('button', { type: 'button', className: 'dsa-header-btn', title: t('headerTitle'), 'aria-label': t('headerTitle'), onClick: function () { try { props.openSuperAndroid(); } catch (e) {} } },
          h(AndroidIcon, { size: 15 }), h('span', null, t('headerButton'))));
    }

    function AndroidPanel(props) {
      const t = props.t;
      const inputActions = props.inputActions;
      const sessionId = props.sessionId;
      const [tab, setTabState] = useState(function () { const v = readSaved('tab', 'mirror'); return ['mirror', 'elements', 'logs', 'perf', 'settings'].indexOf(v) !== -1 ? v : 'mirror'; });
      const setTab = function (next) { setTabState(next); writeSaved('tab', next); };
      const [config, setConfig] = useState(FALLBACK_CONFIG);
      const [configPath, setConfigPath] = useState('');
      const [devices, setDevices] = useState([]);
      const [serial, setSerial] = useState('');
      const [control, setControl] = useState(null);
      const [toast, setToast] = useState('');
      const [wirelessOpen, setWirelessOpen] = useState(false);
      const [restartKey, setRestartKey] = useState(0);
      const [visited, setVisited] = useState({ mirror: true, elements: true, logs: true, perf: true, settings: true });
      const [eventsConn, setEventsConn] = useState('off');
      const toastTimer = useRef(null);
      const serialRef = useRef(serial); serialRef.current = serial;
      const configRef = useRef(config); configRef.current = config;
      const listenersRef = useRef(new Set());
      const hubIdRef = useRef('');
      const tabRef = useRef(tab); tabRef.current = tab;

      const showToast = useCallback(function (message) {
        setToast(message);
        if (toastTimer.current) clearTimeout(toastTimer.current);
        toastTimer.current = setTimeout(function () { setToast(''); }, 2800);
      }, []);
      useEffect(function () { return function () { if (toastTimer.current) clearTimeout(toastTimer.current); }; }, []);
      const subscribe = useCallback(function (fn) {
        listenersRef.current.add(fn);
        return function () { listenersRef.current.delete(fn); };
      }, []);
      const broadcast = function (evt) { listenersRef.current.forEach(function (fn) { try { fn(evt); } catch (e) {} }); };
      const applyConfig = useCallback(function (next) {
        if (!next) return;
        let changed = false;
        setConfig(function (prev) { changed = JSON.stringify(prev) !== JSON.stringify(next); return changed ? next : prev; });
      }, []);

      useEffect(function () {
        fetchJson('/config').then(function (r) { applyConfig(r.config); if (r.path) setConfigPath(r.path); }).catch(function () {});
      }, [applyConfig]);

      const refreshDevices = useCallback(function () {
        fetchJson('/devices').then(function (r) {
          const list = r.devices || []; const online = r.online || [];
          setDevices(function (prev) { try { return JSON.stringify(prev) === JSON.stringify(list) ? prev : list; } catch (e) { return list; } });
          setSerial(function (prev) {
            if (prev && online.indexOf(prev) !== -1) return prev;
            if (r.lastSerial && online.indexOf(r.lastSerial) !== -1) return r.lastSerial;
            return online[0] || '';
          });
        }).catch(function () {});
      }, []);
      useEffect(function () { refreshDevices(); const id = setInterval(refreshDevices, 4000); return function () { clearInterval(id); }; }, [refreshDevices]);
      useEffect(function () { return function () { const s = serialRef.current; if (s) postJson('/mirror/stop', { serial: s }).catch(function () {}); }; }, []);

      // SSE: control state + animation cues + snapshot/perf notifications
      const mode = tab === 'mirror' ? '1' : '0';
      useEffect(function () {
        if (!serial) { setControl(null); setEventsConn('off'); return undefined; }
        let disposed = false; let es = null; let watchdog = null; let lastSeen = 0;
        const connect = function () {
          if (disposed) return;
          try { if (es) es.close(); } catch (err) {}
          lastSeen = Date.now();
          const source = new EventSource(API + '/events?serial=' + encodeURIComponent(serial) + '&animate=' + mode);
          es = source;
          source.onopen = function () { lastSeen = Date.now(); if (!disposed) setEventsConn('on'); };
          source.onerror = function () { if (!disposed) setEventsConn('off'); };
          source.onmessage = function (e) {
            lastSeen = Date.now();
            let data; try { data = JSON.parse(e.data); } catch (err) { return; }
            if (!data || !data.type || data.type === 'ping') return;
            if (data.type === 'hello') {
              if (data.control) setControl(data.control);
              if (data.config) applyConfig(data.config);
              if (data.hubId) {
                const prevId = hubIdRef.current; hubIdRef.current = data.hubId;
                if (prevId && prevId !== data.hubId) { setRestartKey(function (x) { return x + 1; }); refreshDevices(); }
              }
              return;
            }
            if (data.type === 'control') { if (!data.serial || data.serial === serialRef.current) setControl(data.control); broadcast(data); return; }
            if (data.type === 'config') { applyConfig(data.config); return; }
            broadcast(data);
          };
        };
        connect();
        // Server pings every 5s: 16s of silence means the connection is dead (e.g. the Host plugin reloaded).
        watchdog = setInterval(function () {
          if (disposed) return;
          if (Date.now() - lastSeen > 16000) { if (!disposed) setEventsConn('off'); connect(); }
        }, 4000);
        return function () {
          disposed = true;
          if (watchdog) clearInterval(watchdog);
          try { if (es) es.close(); } catch (err) {}
        };
      }, [serial, mode, applyConfig, refreshDevices]);

      const insertPick = useCallback(function (pick) {
        if (!pick) return false;
        const modeRef = (configRef.current && configRef.current.reference && configRef.current.reference.mode) || 'chip';
        let ok = false;
        if (modeRef === 'chip') {
          try { if (bridge.insertChip && sessionId) ok = bridge.insertChip(sessionId, pick.id, pick.label, pick.clipboardText || ('android:' + pick.id)); } catch (e) { ok = false; }
        }
        if (!ok) {
          if (!inputActions) { showToast(t('noInput')); return false; }
          const text = pick.modelText || ('android:' + pick.id);
          for (let attempt = 0; attempt < 2 && !ok; attempt++) {
            try { const span = inputActions.captureInsertion(); ok = inputActions.insertText(text + ' ', span); } catch (e) { ok = false; }
          }
        }
        showToast(ok ? t('cited') : t('citedFail'));
        return ok;
      }, [sessionId, inputActions, showToast, t]);

      const onControl = useCallback(function (action) {
        const s = serialRef.current; if (!s) return;
        postJson('/control', { serial: s, action: action, reason: 'user' })
          .then(function (r) { if (r.control) setControl(r.control); })
          .catch(function (e) { showToast(String(e && e.message || e)); });
      }, [showToast]);

      const selectSerial = function (next) {
        if (next === serial) return;
        if (serial) postJson('/mirror/stop', { serial: serial }).catch(function () {});
        setControl(null); setSerial(next);
      };

      const mirrorChanged = function (prev, next) { return JSON.stringify(prev && prev.mirror) !== JSON.stringify(next && next.mirror); };
      const onSave = useCallback(function (draft) {
        return postJson('/config', { config: draft }).then(function (r) {
          const prev = configRef.current;
          applyConfig(r.config); if (r.path) setConfigPath(r.path);
          if (prev && mirrorChanged(prev, r.config)) { setRestartKey(function (x) { return x + 1; }); const s = serialRef.current; if (s) postJson('/mirror/stop', { serial: s }).catch(function () {}); }
          return r;
        });
      }, [applyConfig]);
      const onReset = useCallback(function () {
        return postJson('/config/reset', {}).then(function (r) {
          const prev = configRef.current;
          applyConfig(r.config); if (r.path) setConfigPath(r.path);
          if (prev && mirrorChanged(prev, r.config)) { setRestartKey(function (x) { return x + 1; }); const s = serialRef.current; if (s) postJson('/mirror/stop', { serial: s }).catch(function () {}); }
          return r;
        });
      }, [applyConfig]);

      let currentDevice = null;
      for (let i = 0; i < devices.length; i++) if (devices[i].serial === serial) currentDevice = devices[i];
      const onlineDevices = devices.filter(function (d) { return d.state === 'device'; });

      const topbar = h('div', { className: 'dsa-topbar' },
        h('div', { className: 'dsa-device' },
          h('span', { className: cx('dsa-dot', currentDevice && currentDevice.state === 'device' && 'on') }),
          h('select', { className: 'dsa-device-select', value: serial, 'aria-label': 'device', disabled: devices.length === 0, onChange: function (e) { selectSerial(e.target.value); } },
            devices.length === 0 ? h('option', { value: '' }, '—') : devices.map(function (d) {
              return h('option', { key: d.serial, value: d.serial, disabled: d.state !== 'device' }, (d.model || d.serial) + ' · ' + (d.state === 'device' ? (d.wireless ? t('wireless') : (d.kind === 'emulator' ? t('emulator') : t('usb'))) : d.state));
            })),
          currentDevice && currentDevice.android ? h('span', { className: 'dsa-device-meta' }, 'Android ' + currentDevice.android) : null),
        h(IconBtn, { title: t('rescan'), onClick: function () { refreshDevices(); } }, h(RefreshIcon, { size: 14 })),
        h(IconBtn, { title: t('wirelessTitle'), onClick: function () { setWirelessOpen(true); } }, h(WifiIcon, { size: 15 })));

      const tabsDef = [['mirror', MirrorIcon, 'tabMirror'], ['elements', LayersIcon, 'tabElements'], ['logs', TerminalIcon, 'tabLogs'], ['perf', GaugeIcon, 'tabPerf'], ['settings', SettingsIcon, 'tabSettings']];
      const tabsBar = h('div', { className: 'dsa-tabs', role: 'tablist' },
        tabsDef.map(function (def) {
          const Icon = def[1];
          return h('button', { key: def[0], type: 'button', role: 'tab', className: cx('dsa-tab', tab === def[0] && 'on'), 'aria-selected': tab === def[0], title: t(def[2]), onClick: function () { setTab(def[0]); } },
            h(Icon, { size: 14 }), h('span', null, t(def[2])));
        }));

      let body = null;
      if (!serial) {
        body = h('div', { className: 'dsa-main' },
          h('div', { className: 'dsa-card dsa-empty', style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', padding: '30px 18px' } },
            h(AndroidIcon, { size: 28 }),
            h('div', null, t('noDevice')),
            h('div', { style: { display: 'flex', gap: '7px' } },
              h(Btn, { small: true, onClick: function () { refreshDevices(); } }, h(RefreshIcon, { size: 12 }), t('rescan')),
              h(Btn, { small: true, variant: 'primary', onClick: function () { setWirelessOpen(true); } }, h(WifiIcon, { size: 12 }), t('wirelessTitle')))));
      } else {
        const host = function (id, node) { return node ? h('div', { key: id, className: 'dsa-tabhost', style: { display: tab === id ? 'contents' : 'none' } }, node) : null; };
        body = h('div', { className: 'dsa-main' },
          tab === 'mirror' ? h(MirrorTab, { key: serial, t: t, serial: serial, device: currentDevice, config: config, control: control, subscribe: subscribe, insertPick: insertPick, showToast: showToast, onControl: onControl, onOpenWireless: function () { setWirelessOpen(true); }, restartKey: restartKey }) : null,
          visited.elements ? host('elements', h(ElementsTab, { key: serial, t: t, serial: serial, active: tab === 'elements', subscribe: subscribe, insertPick: insertPick, showToast: showToast })) : null,
          visited.logs ? host('logs', h(LogsTab, { key: serial, t: t, serial: serial, active: tab === 'logs', config: config, showToast: showToast })) : null,
          visited.perf ? host('perf', h(PerfTab, { key: serial, t: t, serial: serial, active: tab === 'perf', config: config, subscribe: subscribe, showToast: showToast })) : null,
          visited.settings ? host('settings', h(SettingsTab, { key: serial, t: t, config: config, configPath: configPath, showToast: showToast, onSave: onSave, onReset: onReset })) : null);
      }

      return h(React.Fragment, null,
        h('style', null, CSS),
        h('div', { className: 'dsa-root', 'data-dsh-super-android': 'panel', 'data-events': eventsConn },
          topbar, tabsBar, body,
          wirelessOpen ? h(WirelessSheet, { t: t, serial: serial, showToast: showToast, onClose: function () { setWirelessOpen(false); }, onRefreshDevices: refreshDevices }) : null,
          toast ? h('div', { className: 'dsa-toast', role: 'status' }, toast) : null));
    }

    return {
      inject: ['slots', 'sidebarRight', 'sidebarRightTabs', 'locale', 'inputTriggers'],
      apply: function (ctx) {
        const t = ctx.locale.bind(NS);
        ctx.effect(function () { return ctx.locale.register(NS, { zh: ZH, en: EN }); }, 'dsh-super-android.copy');
        const openPanel = function () { try { ctx.sidebarRight.openTab(KIND); } catch (e) {} };

        // Programmatic reference-chip insertion + the '@' input source whose codec serializes chips at send time.
        ctx.inject(['conversation', 'sessions'], function (scope) {
          bridge.insertChip = function (sessionId, ref, label, clipboardText) {
            try {
              const sessions = scope.get('sessions') || scope.sessions;
              const conversation = scope.get('conversation') || scope.conversation;
              const binding = sessions && sessions.binding(sessionId);
              if (!binding || !conversation || !conversation.input) return false;
              const input = conversation.input.for(binding.ctx);
              if (!input) return false;
              if (typeof input.canInsertReferences === 'function' && !input.canInsertReferences()) return false;
              const ok = input.addReferences([{ source: 'android', ref: ref, label: label, clipboardText: clipboardText || ('android:' + ref) }]);
              if (ok) { try { input.focus(); } catch (e) {} }
              return Boolean(ok);
            } catch (e) { return false; }
          };
        });

        const source = {
          trigger: '@', name: 'android', order: 60, showGroupTitle: false,
          candidates: async function (session, req) {
            try {
              const r = await fetchJson('/picks?q=' + encodeURIComponent((req && req.query) || '') + '&limit=10', { signal: req && req.signal });
              return (r.picks || []).map(function (p) { return { name: p.id, label: p.label, description: p.token + ' · ' + (p.page || ''), value: p.id, icon: AndroidIcon }; });
            } catch (e) { return []; }
          },
          onPick: function (pick) {
            const c = (pick && pick.candidate) || {};
            const id = String(c.value || c.name || '').replace(/^android:/, '');
            return { insert: { source: 'android', ref: id, label: c.label || id, clipboardText: 'android:' + id } };
          },
          codec: {
            clipboardText: function (ref) { return 'android:' + ref; },
            serialize: async function (ref, signal) {
              try { const r = await fetchJson('/pick?id=' + encodeURIComponent(ref), { signal: signal }); return r.modelText || ('[安卓组件 android:' + ref + ']'); }
              catch (e) { return '[安卓组件 android:' + ref + ']'; }
            },
          },
        };
        const inputTriggers = (ctx.get && ctx.get('inputTriggers')) || ctx.inputTriggers;
        if (inputTriggers && typeof inputTriggers.registerSource === 'function') {
          ctx.effect(function () { return inputTriggers.registerSource(source); }, 'dsh-super-android.input-source');
        }
        ctx.effect(function () {
          return ctx.slots.inject('conversation.input.reference.icon', function () {
            return ctx.slots.register({ name: 'conversation.input.reference.icon', key: 'android' }, function AndroidRefIcon(props) {
              return h(AndroidIcon, { size: (props && props.size) || 14, className: props && props.className });
            });
          });
        }, 'dsh-super-android.reference-icon');

        ctx.effect(function () {
          return ctx.sidebarRightTabs.register({
            id: DEF_ID, kind: KIND, title: function () { return t('tabTitle'); },
            guide: [{ id: 'open', order: 32, title: function () { return t('guideTitle'); }, description: function () { return t('guideDesc'); }, icon: AndroidIcon }],
          });
        }, 'dsh-super-android.tabtype');
        ctx.effect(function () {
          return ctx.slots.inject('sidebar.right.pane.tab', function () {
            return ctx.slots.register({ name: 'sidebar.right.pane.tab', key: DEF_ID, locale: NS }, AndroidPanel);
          });
        }, 'dsh-super-android.panel');
        ctx.effect(function () {
          return ctx.slots.inject('conversation.session.header.actions', function () {
            return ctx.slots.register({ name: 'conversation.session.header.actions', id: 'super-android-open', locale: NS, inject: function () { return { openSuperAndroid: openPanel }; } }, HeaderButton);
          });
        }, 'dsh-super-android.header');
      },
    };
  },
});

# DSH 超级 Android 操作助手 · 详细说明

## 面板

原生右侧栏 Tab（`sidebarRightTabs` + `sidebar.right.pane.tab`），不操作 DOM、不注入根节点。五个页签：

1. **投屏**：顶部设备选择（型号 · 无线/USB）与刷新、无线弹层；中间是 9:20 手机视窗（scrcpy H.264 → WebCodecs），上面叠加仅在 AI 操作时显示的虚拟光标、拾取悬停框、暂停遮罩；**画框外**（手机视窗下方）是一行 `.dsa-stageinfo`：`H.264 · 宽×高 · N fps`、拾取模式徽标与“识别中…”，不再遮住投屏/状态栏。AI 操作或暂停时 `.dsa-ai-ring` 在画框外围画蓝紫流光边框（暂停时琥珀色慢转）。下方是 选取组件 / 快捷跳转 / 输入法 / 无线 工具栏、6 个按键 + 文字输入、AI 状态条（仅 AI 操作或暂停时出现）。
2. **组件**：搜索、刷新、控件列表（角色徽标 + 标签 + id/类/边界）；点一行即引用。
3. **日志**：级别 V/D/I/W/E/F、崩溃缓冲、行数、自动刷新（默认开、静默更新）、包名/当前前台、正则过滤、复制；等宽终端配色。
4. **性能**：目标应用（可输入、datalist、取当前前台）、采样间隔、开始/停止、8 张指标卡（FPS / Jank / 帧耗时 P90 / CPU / GPU / PSS / RSS / CPU 温度，带迷你曲线和颜色阈值）、主趋势图（FPS / 帧耗时 / CPU+GPU / 内存）、最忙线程、调用栈快照、历史记录（查看/导出 JSON/CSV/删除/打开目录）。
5. **设置**：投屏、虚拟光标与动画、暂停与接管、引用、性能采样、日志、关于与路径。保存后写 `~/.dsh/dsh-super-android/config.json`；投屏参数变更会重启投屏。

## 后台静默机制

- **快照守护**：只要面板的 SSE 连接存在（`/events`），Host 就启动 keeper：每 6 秒检查，快照过期或超过约 4.5 秒就在后台 `uiautomator dump`；`markStale`（手动触控/按键/打开页面/AI 操作结束）后 450ms 防抖自动补新。并发的 dump 会合并为同一次。
- **拾取正确性与速度**：`/inspect` 只信任「未过期且年龄 ≤9 秒」的快照（`fast:true`，实测约 1ms）；否则等待/合并一次新 dump 再命中，永不拿旧界面快照猜控件。`/elements` 默认返回缓存并触发后台刷新。
- **组件索引**：投屏页挂载即静默拉取全量控件（最多 120 条 + full）供悬停命中；每次快照事件（新的或过期）防抖刷新；组件页在切回该页签时静默刷新。拾取模式下悬停命中在浏览器本地完成，零设备请求。
- **日志 / 组件 / 性能页签的可见性门控**：组件常驻但隐藏时（display:none）不再轮询或重绘：日志自动刷新仅在可见时运行；性能页仅在可见时轮询 `/perf/monitor`、接收 SSE 样本与 1s 重绘计时；组件/日志/性能切回时静默刷新一次。Host 的 PerfMonitor 始终在后台采样，与面板解耦，切回时用 `/perf/live` 回填最近 180 个样本，不丢曲线。
- **渲染细节**：投屏 FPS 直接更新 DOM 文本节点（不再每秒 setState 重渲染）；面板每 4 秒拉设备列表但 JSON 未变时不 setState；性能卡片数值用 `dsa-stat-num` 上浮过渡、线程条宽度 550ms 缓动；主趋势图 `LineChart` 对新样本做 520ms ease-out 数值插值（切换指标瞬间对齐）；光标 rAF 仅在移动/滑动期间运行。
- **引用持久化**：`picks.json` 保留最近 300 条引用（含元素身份、页面、边界），插件重载后旧芯片仍可解析、可 `android_ref`、可被 `android_do` 以身份重定位。
- **连接自愈**：Host 卸载/重载时会主动结束所有进行中的 SSE 与投屏流；SSE 每 5 秒发送 ping 数据事件（不是注释），客户端 16 秒无消息就用看门狗重建连接；投屏流每 1 秒有 type 2 心跳帧，客户端 12 秒无字节即重连；hello 携带 Host hubId，一旦发现 Host 换实例，客户端自动重启投屏并刷新设备/配置。因此插件热重载后面板会自己恢复画面、状态条与光标动画，无需刷新窗口。

## 虚拟光标

仿 DSH Computer Use 的 `pointer.svg` 与 Pointer 动画：
- 钴蓝渐变（#2855a1 → #3972cb → #6096e4）圆角指针，浅色描边 #f0f6ff，21×21 px，`drop-shadow` 轻微投影；无光圈、无光晕、无拖尾点。
- **仅 AI 调用时显示**：`control.busy > 0 && !control.paused` 或收到 AI 动作事件时显示；AI 空闲/暂停、以及用户点击/滚轮/按键操作面板后立即隐藏，初始不显示。AI 操作时按 `cubic-bezier(0.2,0,0.2,1)` 滑向目标。rAF 仅在 moving/swipe 期间运行，其余时候只在动作/尺寸变化时按需写入 transform。
- 点击：按下时指针缩放到 0.86 并回弹（约 270ms），同时蓝色圆形波纹从 0.15 扩散到 1 并淡出（680ms，`--dsw-alias-trajectory-accent`）。
- 拖动/滑动：指针沿轨迹移动并显示 5-4 虚线轨迹；输入/按键/打开页面时底部出现胶囊提示（⌨ / ⏎ / ↗）。
- **多状态徽标**（位于指针右下 `left:13px;top:15px`）：
  - `mode:'text'` / `typing`：20×20 钴蓝渐变圆角块、白色 Georgia 粗体 **I**；输入中（`type` 事件/`typing`）加 `dsa-i-blink` 闪烁。AI `tap` 命中 input/EditText、`typeText` 均发 `mode:'text'`；手动鼠标悬停输入框时 MirrorTab 将舞台 `cursor:'text'`（70ms 节流命中本地控件缓存），离开恢复。
  - `mode:'scroll'`：22×22 白底圆 + 钴蓝上下箭头 chevron，`dsa-scroll-nudge` 随滚动方向轻推（`action.kind:'scroll'` 带 direction；`swipe/scroll` 步骤触发）。
  - `mode:'zoom'`：22×22 白底圆 + 钴蓝放大镜带 +/− 号，`dsa-zoom-in/out` 脉冲缩放（`action.kind:'pinch'` 带 `direction:'in'|'out'`）。
  - 非设置类状态在 `laterMode(kind, ms)` 定时后恢复默认箭头。
- 鼠标滚轮：MirrorTab wheel 处理器对 `deltaX/deltaY` 取反（`-deltaX/100`、`-deltaY/100`，零值也按相反方向回退），修正了此前方向相反的问题。
- **双指缩放**：`ScrcpySession.injectTouchFor(pointerId,x,y,action)` 在控制消息 offset2 写 pointerId；`injectPinch(cx,cy,r0,r1,ms)` 以双指 DOWN → 插值 MOVE → UP 注入。Hub `pinch(serial,{direction,x,y,durationMs},signal,opts)` 换算物理→stream 坐标、缺 mirror 自动启动、半径按边界 clamp，并 emit `cursor:zoom` 与 `pinch` 事件。`android_do` 支持 `op:'pinch'|'zoom'` + `zoom:'in'|'out'`（默认屏中心，`x/y` 为物理像素）。
- **流光边框**：`.dsa-ai-ring` 用 `@property --dsa-ring-angle` 驱动旋转 `conic-gradient`（#38bdf8/#60a5fa/#a78bfa）+ mask 环形 + drop-shadow，2.2s 线性循环；`:busy || paused` 时渲染，`.paused` 改琥珀色 4.4s 慢转；`inset:-3px;z-index:6;pointer-events:none`。
- 数据结构：`{type:'action', action:{kind:'cursor',x,y,durationMs,mode}}`（归一化坐标）、`click`、`swipe`、`pinch`、`type`、`key`、`open`、`stop`、`resume` 等，经 SSE 推送。主机只在存在 `animate=1` 的查看者且 `motion.enabled` 时才加入等待动画的停顿，无面板时不拖慢 AI。

## 引用芯片实现

- 使用 DSH 0.4 的原生引用机制：`ctx.inputTriggers.registerSource({ trigger:'@', name:'android', codec, candidates, onPick })` 注册 `@` 菜单来源（列出最近引用，可键盘挑选）；`conversation.input.for(actx).addReferences([{source:'android', ref:'p3', label:'WLAN', clipboardText:'android:p3'}])` 插入芯片；`conversation.input.reference.icon` 插槽注册 Android 图标。
- 发送时 `codec.serialize('p3')` 向 Host `/pick?id=p3` 取 `[安卓组件 android:p3 "WLAN"]`；Host 不可用时降级为 `[安卓组件 android:p3]`。
- 文本模式下改为 `inputActions.insertText(pick.modelText + ' ')`。
- `@` 菜单候选来自 `/picks?q=...`；`onPick` 直接产生 `ReferenceInsert`。

## 控制与接管（Host 状态机）

- 控制状态按设备：`paused / reason('user'|'touch'|'panel') / busy / stopEpoch / waiters / currentStep`。
- `beginOp`：暂停中直接抛 `CTRL_PAUSED`（明确拒绝新调用）；否则 busy+1，返回 token（含 stopEpoch）。
- `waitGate`：在每一步、等待循环（`waitFor`/`gateSleep`）与动作动画后检查；暂停时挂起，`resume` 唤醒并继续；`stop` 递增 stopEpoch 并唤醒为 `CTRL_STOPPED`；超时返回 `CTRL_PAUSE_TIMEOUT`；工具信号 abort 返回 `CTRL_ABORTED`。
- `noteUserActivity(kind)`：物理触摸或面板操作；自动暂停开启且 AI busy 时触发暂停；触摸同时把快照标脏并静默补新。
- `getevent` 物理触摸监听（`src/touchwatch.js`）：解析 `getevent -pl` 选真实触摸屏（排除 uinput），`getevent -lt` 检测 `BTN_TOUCH DOWN` 或非空的 `ABS_MT_TRACKING_ID`；注入的 scrcpy/adb input 不会出现在内核输入事件中。面板 SSE 断开即停监听。

## 性能采样细节

- 每 tick 并发执行：基础命令（pidof、/proc/pid/stat、status、kgsl gpubusy、电池、前台 Activity）、gfxinfo 摘要、thermalservice；按 `memEvery` 间隔追加 meminfo 与全线程 stat 列表。采样时间戳取 tick 开始时间，避免快慢 tick 导致速率算错。
- CPU%：Δ(utime+stime)/100Hz/Δt×100（单核百分比）；线程排行同样按 Δtick 计算。
- FPS：gfxinfo 渲染帧增量/Δt，封顶屏幕 `renderFrameRate`（本机 120）；Jank% 用 Δjanky/Δframes；百分比与 GPU 百分位来自 gfxinfo。首次样本只建立基线。
- GPU%：`/sys/class/kgsl/kgsl-3d0/gpubusy` 当前 busy/(busy+idle)（该计数器会重置，所以不用增量）。
- 内存：`dumpsys meminfo` 兼容 AOSP（TOTAL PSS: n KB）与 MIUI（TOTAL 表格行）；RSS 每 tick 从 `/proc/pid/status` 取。
- 温度：`dumpsys thermalservice` 缓存温度（取 CPU 最大值）+ `dumpsys battery` 电量与温度。
- 采样循环依实际 tick 耗时自适应等待，避免重叠；样本写 `samples.jsonl`（上限 maxSamples，默认 3600）。
- 持续记录/历史/导出/删除/打开目录、`debuggerd -b` 调用栈（权限不足时如实返回 + 线程排行）。

## HTTP 路由（前缀 `/_dsh/dsh-super-android`，要求 DSH 登录，仅本机回环）

`GET /devices`、`GET /events`(SSE)、`GET|POST /control`、`GET|POST /config`、`POST /config/reset`、`GET /stream`、`POST /mirror`、`POST /mirror/stop`、`POST /touch|/key|/text|/open`、`POST /inspect`、`GET /elements`、`POST /pick`、`GET /picks`、`GET /pick`、`GET /logs`、`GET /perf`、`GET /apps`、`GET /perf/monitor`、`GET /perf/live`、`POST /perf/start|/perf/stop`、`GET /perf/records`、`GET /perf/record`、`POST /perf/record/delete|/perf/reveal|/perf/stack`、`GET /wireless`、`POST /wireless/pair|connect|disconnect`、`POST /keyboard/install`。

## 工具参数要点

- `android_perf`：`action=start` 必填 `app`；`durationSec`（1–120）时一次调用内采样并返回汇总；不带则后台记录，之后 `stop`/`report`；`report` 默认最新或进行中的记录；`records` 列出；`stack` 需 `app`。
- `android_ref`：省略 `ref` 列最近引用；`ref` 支持 `android:p3`、`p3` 或整段 `[安卓组件 android:p3 …]`。
- `android_do` 的 `ref` 同时接受 `e12` 与 `android:p3`；`text` 步骤也会先按身份定位再输入。非 ASCII 文字经 scrcpy 控制通道 SET_CLIPBOARD（消息类型 9，paste=1）设置剪贴板并粘贴；此前误写成类型 8（GET_CLIPBOARD）会打乱控制流并导致 `video socket closed`，已修复。`pinch`/`zoom` 步骤接受 `zoom:'in'|'out'`、可选 `x/y`（物理像素，缺省屏中心）、`durationMs`，需 scrcpy 投屏控制通道（会自动启动）。
- `android_do` 中断时输出「⏹ 已停止 / ⏸ 暂停超时 / 已暂停」+ 已完成步数 + 剩余步骤提示，AI 可据此从断点继续。

## 安全与隐私

- 所有路由仅本机回环，POST 校验 same-origin；没有把设备 shell 暴露给公网。
- 记录/配置/引用文件都在 `~/.dsh/dsh-super-android/`；不保存账号凭据。
- `android_dev clear` 会清空应用数据（工具说明已标注破坏性）；`android_dev build` 仅在本机 Gradle 工程执行。

## 演示素材与测试台

- `docs/media/demo-operation.gif`（整面板，420×732，约 1.4 MB）与 `docs/media/demo-cursor.gif`（手机画面特写，400×752，约 2.2 MB）：均为真机实录，录自旧版单页测试台「DSH 测试台」，一次 `android_do` 批量 10/10 步（滚动 ↓/↑ → 点“点我 +1” → 点搜索框 → 输入“测试” → 筛选出 5 条）。`docs/media/panel.png` 为同次录屏的静态帧。
- `docs/media/trial-no-plugin.gif`（72 帧）与 `docs/media/trial-with-plugin.gif`（66 帧）：当前多页面工单版测试台上的端到端双对照试验录屏，真机屏幕逐帧抓取（约 1 fps），按实际耗时 10× 压缩，顶部条显示该次会话的模型调用 / 工具调用 / 耗时 / token。
- 录制方法（仅用于文档素材，不属于插件运行时）：Windows PowerShell 以 `CopyFromScreen` 抓取面板区域（源帧约 12 fps，BMP），Pillow 裁剪手机画面区域并量化为 64 色 GIF（58 ms/帧，约 12.3 s）。抓取区域仅包含插件面板内手机画面与面板控件，不包含桌面/聊天内容；原始帧与脚本保存在 `.capture/`（不进入 git 白名单）。
- `demo-app/`：纯 Java 演示测试台（包名 `com.dsh.testbench`），现已改为多页面工单流程：列表页（统计 + 筛选 + 新建/重置 + 工单卡片）、新建表单（标题/分类/优先级/数量/备注/提交）、详情页（核对 + 标记完成 + 返回列表）。数据在内存中，重启回到初始 3 条工单。无 AndroidX/Gradle 依赖，`demo-app/build.sh` 直接调用 `aapt2` / `javac` / `d8` / `zipalign` / `apksigner` 生成 APK。
- 录制时临时在 `~/.dsh/dsh-super-android/config.json` 设置了 `control.autoPauseOnTouch=false` 与 `motion.speed=0.85`（避免物理触摸打断、光标略慢便于观看）；录制完成后已恢复默认配置并重载插件。

## 参考与实现来源

- **DSH `@deepseek-ai/dsh-cua-animations`**：`pointer.svg` 钴蓝渐变圆角指针（#2855a1 → #3972cb → #6096e4，`#f0f6ff` 2.8 描边，21×21，viewBox -3 -3 40 40）、`Pointer.module.css` 的按下缩放/回弹（75ms）、蓝色波纹（680ms）与 `cubic-bezier(0.2, 0, 0.2, 1)`；`Pointer.tsx` 的 SVG 结构。本插件用 DOM/SVG + CSS + 事件驱动 rAF 复现了指针，并自创多状态徽标与纯 CSS `@property` 流转边框。
- **DSH 插件体系**：`sidebarRightTabs` / `sidebar.right.pane.tab` 侧栏挂载、`conversation.session.header.actions` 头部按钮、`InputTriggerSource`（@ 触发源）+ `addReferences` + `reference.icon` 插槽 + codec（发送时才序列化短芯片）、`webServer` 本地路由（mountRoutes）、`ctx.tools.register`、locale。
- **scrcpy 3.3.4（Genymobile，Apache-2.0）**：设备端 server 与协议（设备信息、H.264 帧封装、touch/key/text/clipboard/scroll 控制消息，SET_CLIPBOARD 类型 9、多指 pointerId offset2）。
- **dsh-android-pane（hoyyang，MIT）**：scrcpy 会话协议实现的参考（已重写，详见 THIRD_PARTY_NOTICES.md）。
- **ADBKeyboard（senzhk，Apache-2.0）**：可选非 ASCII 输入法（该设备 MIUI 拦截了 adb 安装，实际中文输入使用 scrcpy 剪贴板粘贴）。
- **Android 平台**：`uiautomator dump` 控件树、`gfxinfo` 帧/百分位/Jank、`dumpsys meminfo/thermalservice/battery`、`kgsl-3d0/gpubusy`、`/proc/<pid>`、`getevent` 物理触摸、`debuggerd -b` 调用栈。
- **W3C WebCodecs**：`VideoDecoder` 解码 H.264 到 Canvas 2D。

## 测试与验证摘要（2026-12-27）

- 单元测试：`node --test tests/unit.test.mjs tests/upgrade.test.mjs` → **23 / 23 通过**。
- 端到端对照试验（当前多页面工单版测试台）：同一任务两次均成功；不用插件 18 次模型调用 / 16 次 run_code / 90.5 s / 1,735,216 token，用插件 10 次模型调用 / 8 次 run_code（内部 observe×1 + do×7）/ 60.5 s / 881,264 token；详见 `docs/trials/summary.json`。
- v0.2.0 新增验证：skill `android-ui-operator` 注册成功；12 步 recipe 34.3 s→12.7 s；手势 4/4 + 7/7；跨会话队列（两个子代理会话）A 等待 4.7 s 后执行；单测 23/23。
- 真机（小米 23113RKC6C · Android 17 · 1440×3200 · 无线 ADB）：演示测试台批量 10/10 步成功（17.65s）；录制 297 帧 / 24.06s；pinch in 成功；组件拾取与芯片插入成功；暂停恢复 5/5、stop 489ms 内中断返回 partial；性能 5s / 5 样本落盘；重载后自动恢复投屏与动画；中文输入成功。
- 完整测试矩阵、问题修复与安装教程见仓库根目录 `README.md` 的「测试结果」「安装教程」章节。

## 端到端对照试验（2026-12-27）

同一模型（`deepseek-account/deepseek-flash`，DeepSeek-V4.1-Flash）、同一任务说明（只有工具约束不同）、同一初始 App 状态，两个独立子代理分别执行：

1. 新建工单 Weekly Sync（分类 工作 / 优先级 高 / 数量 3 / 备注 demo）并提交；
2. 打开详情核对标题、分类、优先级、数量、备注，点“标记完成”；
3. 返回列表，切到“已完成”筛选，读取顶部 待处理 / 已完成 / 高优先。

两次都成功，最终一致：Weekly Sync 已完成，统计 2 / 2 / 2。

| 指标 | 不用插件 | 用插件 | 变化 |
| --- | --- | --- | --- |
| 模型调用 | 18 | 10 | −44.4% |
| 外层工具调用 | 16（全部 `run_code`） | 8（全部 `run_code`） | −50.0% |
| 耗时（会话日志首末事件） | 90.5 s | 60.5 s | −33.2% |
| 非缓存输入 token | 98,197 | 5,360 | −94.5% |
| 输出 token | 9,243 | 2,176 | −76.5% |
| 缓存读取 token | 1,627,776 | 873,728 | −46.3% |
| 总 token（含缓存读取） | 1,735,216 | 881,264 | −49.2% |

- **不用插件**：先通过 `plugin_manager` 禁用插件；子代理用 `run_code` 写脚本调用 adb + `uiautomator dump`，自行解析 XML 算坐标；共 103 次 adb、14 次 dump、16 次 `input tap`，另用 `screencap` 截图自查一次。
- **用插件**：重新启用插件；子代理被约束只用 `android_*`，实际 `android_observe` ×1 + `android_do` ×7（其中一次批量 6 步）。
- 数据来源：`~/.dsh/sessions/<workspace-hash>/<session>/session.v4.jsonl.zstd`。`scripts/session-stats.mjs` 逐帧解压 zstd、按 `seq` 去重后，对 `assistant/message.usage` 求和，并统计 `tool-call` 块和 `turn/start`/`step/start`。
- 产物：`docs/trials/no-plugin.md`、`docs/trials/with-plugin.md`（逐次工具调用参数与最终回答，已脱敏设备序列号/adb 路径）、`docs/trials/no-plugin.json`、`docs/trials/with-plugin.json`、`docs/trials/summary.json`、`docs/trials/*-prompt.txt`；录屏 `docs/media/trial-no-plugin.gif`、`docs/media/trial-with-plugin.gif`；对比图 `docs/media/trial-compare.png`。
- 局限：单设备单次测量；token 是会话日志 usage 求和（含缓存读取），不是计费金额；两次试验均为无人值守子代理会话；耗时取日志首末事件差（wall time 83.7 s / 57.4 s）。

## 批量操作优化、手势、recipe 与跨会话队列（v0.2.0）

- **内置 skill**：`index.js` 在 apply 时调用 `registerSkill`，通过 `ctx.inject(['skills'], ...)` 向 DSH 技能服务 `register({ name:'android-ui-operator', source:'bundled', provider:'dsh-super-android', invocation:{modelInvocable:true,userInvocable:true}, path, resourceBase })`；内容在 `skills/android-ui-operator/SKILL.md`。新会话技能目录自动出现，`skill` 工具可加载。
- **批内快照复用**：`AndroidHub.resolveLocator` 对 ref 与 text/id 优先从最近快照（含批次内 stale 快照）解析；只有缓存无唯一匹配、或快照本身是 fresh 时出错才强制 `uiautomator dump`。`runSteps` 末尾若已有新鲜 `lastSnapshot`（来自 wait/assert）则直接复用；`waitFor` 首次抓屏前等待 120 ms 让 UI 落定。效果：12 步 recipe 真机 34.3 s → 12.7 s（-63%），tap 单步 2.6–3.5 s → 0.3–0.4 s。
- **手势**：`src/scrcpy.js` 新增 `injectGesture(fingers, { holdMs, durationMs })`，按 `ACTION_DOWN` → 多帧 `ACTION_MOVE` 插值 → `ACTION_UP` 注入 1–5 指轨迹；`src/hub.js` 新增 `longPress`（adb 零距离 swipe）、`doubleTap`、`drag`、`pathGesture`、`multiGesture`、`rotate`、`multiTap`、`multiSwipe`，`runSteps` / `describeStep` / `STEP_ITEMS` 同步支持。单指基础手势走 adb；拖拽/路径/多指/旋转走 scrcpy 控制通道（按需 `mirror()`）。
- **recipe**：`src/recipes.js` 的 `RecipeStore` 持久化到 `~/.dsh/dsh-super-android/recipes.json`，`renderRecipeSteps` 递归替换 `{{var}}` 占位符并报告缺失变量；新工具 `android_recipe` 提供 list/get/save/delete/run（run 复用 `runSteps` + 队列）。
- **跨会话 FIFO 队列**：`src/queue.js` 的 `DeviceQueue` 在 `~/.dsh/dsh-super-android/queues/<device-hash>/` 为每次设备操作创建按时间排序的 ticket 文件，最小 ticket 才可执行；1.5 s 更新 mtime 心跳，8 s 无心跳视为过期清理。`hub.serialized` 委托给它，`tools.js` 的 observe/do/open/logcat/dev/perf:start/recipe:run 都在队列里；`queueInfo` 进入控制状态并显示在面板与 `android_device` 列表，等待输出带 `排队等待 x.x s（前面还有 n 个操作）`。
- **实测**：longpress/doubletap/fling/scroll 4/4；drag/path/pinch/rotate/multitap/multiswipe/gesture 7/7；recipe 12/12；两个子代理会话同时调用 `android_do`（各 5×1000ms），B 于 +0ms 开始 5.36 s 完成，A +601ms 开始、排队 4.7 s 后执行 5.04 s，输出显示排队提示；单测 23/23。
## 基准测试（可复现）

`scripts/bench.mjs` 在真机上直接调用 Host 代码测量，结果写到 `docs/benchmarks.json`，图表见 `docs/media/bench-tokens.png`、`docs/media/bench-speed.png`。token 口径使用 DSH 内置 `@deepseek-ai/dsh-token-meter` 的固定估算（4 字符 ≈ 1 token + 每文本块 4），不是模型账单计数。

- 注意：`docs/benchmarks.json` 采集于较早的单页版测试台（“点我 +1”）；脚本已适配当前多页面工单版界面（两版流程自动选择），重跑会得到新界面的数字。

- 观察一块屏幕（DSH 测试台首页）：原始 `uiautomator dump` XML 22,209 字符 / 5,557 token；`android_observe` 默认输出 756 字符 / 193 token（−96.5%）。系统设置首页：35,604 字符 / 8,905 token → 1,021 字符 / 260 token（−97.1%）。
- 引用一个控件（“点我 +1”）：完整 `formatReference` 文本 240 字符 / 64 token；短芯片 `[安卓组件 android:p1 "点我 +1"]` 25 字符 / 11 token（−82.8%）。
- 拾取延迟（`inspectAt`）：删除快照后现场 dump 为 2,441 ms（3 次中位数）；新鲜快照命中为 ≤1 ms（5/5 fast，`Date.now` 取整为 0 ms）。
- 同一 8 步流程（点 +1 ×2、滚动 ↓/↑ 各一次、等待 ×4，默认 `observe:true`）：逐条 8 次调用共 35.56 s、返回 8 份快照合计 1,420 token；一次批量 1 次调用 16.36 s、返回 1 份快照 177 token（调用 −87.5%、耗时 −54.0%、快照文本 −87.5%）。
- 运行方式：`node scripts/bench.mjs`（需要已连接设备的 `com.dsh.testbench` 演示测试台；会临时启停该 App，结束后重置到首页）。

注意：单设备单次测量；token 为固定密度估算；快照文本体积的下降不代表整段会话账单同比例下降（系统提示、思考和模型输出不计入）。

## 安装方式

使用 DSH 自带的插件命令从 GitHub 仓库目录安装（该命令把参数转发给 profile 目录的 pnpm，并自动初始化 profile / 写入 bundles）：

```sh
git clone https://github.com/JiangYu-zzcy/dsh-super-android.git
dsh plugin --profile desktop add "<克隆下来的 dsh-super-android 目录>"
```

也可以直接安装 GitHub Release 的 tarball：

```sh
dsh plugin --profile desktop add "https://github.com/JiangYu-zzcy/dsh-super-android/releases/download/v0.2.0/dsh-super-android-0.2.0.tgz"
```

（npm 包 `dsh-super-android` 待发布；发布后可直接 `dsh plugin --profile desktop add dsh-super-android`。）
`dsh` 不在 PATH 时使用 DSH 安装目录的 `resources/runtime/cli/bin/dsh.cmd`（Windows）。详见 README 的安装章节。

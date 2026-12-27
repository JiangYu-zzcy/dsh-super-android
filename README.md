# DSH 超级 Android 操作助手

DSH Desktop 右侧栏的 Android 工具：scrcpy 投屏 + 给 AI 用的精简设备操作工具，支持暂停/接管和按 App 的性能记录。

## 端到端实测：同一任务，不用插件 vs 用插件

同一模型（`deepseek-account/deepseek-flash`，DeepSeek-V4.1-Flash）、同一任务说明（只有工具约束不同）、同一初始 App 状态，两个独立子代理各跑一遍：

> 在「DSH 测试台」新建工单 Weekly Sync（分类 工作 / 优先级 高 / 数量 3 / 备注 demo）→ 打开详情核对 → 标记完成 → 返回列表 → 切到“已完成”筛选并读取统计。

两次都成功，最终一致：Weekly Sync 已完成，待处理 2 / 已完成 2 / 高优先 2。

| 指标 | 不用插件（终端 + adb / uiautomator） | 用插件（`android_*`） | 变化 |
| --- | --- | --- | --- |
| 模型调用 | 18 | 10 | −44.4% |
| 外层工具调用 | 16（全部 `run_code`） | 8（全部 `run_code`） | −50.0% |
| 耗时（会话日志首末事件） | 90.5 s | 60.5 s | −33.2% |
| 非缓存输入 token | 98,197 | 5,360 | −94.5% |
| 输出 token | 9,243 | 2,176 | −76.5% |
| 缓存读取 token | 1,627,776 | 873,728 | −46.3% |
| 总 token（含缓存读取） | 1,735,216 | 881,264 | −49.2% |

![同一任务端到端对比](docs/media/trial-compare.png)

过程录屏（真机屏幕逐帧截取，约 1 fps；按实际耗时 10× 压缩；顶部为最终统计）：

- 不用插件：[docs/media/trial-no-plugin.gif](docs/media/trial-no-plugin.gif)
- 用插件：[docs/media/trial-with-plugin.gif](docs/media/trial-with-plugin.gif)

逐次过程（每次工具调用参数与最终回答）和原始汇总：[docs/trials/no-plugin.md](docs/trials/no-plugin.md)、[docs/trials/with-plugin.md](docs/trials/with-plugin.md)、[docs/trials/summary.json](docs/trials/summary.json)。统计脚本：`scripts/session-stats.mjs`（读 DSH 会话日志 `session.v4.jsonl.zstd` 的 usage 与事件）。

口径与局限：

- **不用插件**：先禁用插件；子代理用 `run_code` 写脚本调 adb + `uiautomator dump`，自行解析 XML 算坐标；共 103 次 adb、14 次 dump、16 次 `input tap`，另用 `screencap` 截图自查一次。
- **用插件**：启用插件；子代理被要求只用 `android_*`，实际 `android_observe` ×1 + `android_do` ×7（其中一次批量 6 步）。
- token 是 DSH 会话日志里每条 `assistant/message.usage` 求和（含缓存读取 `cacheRead`），不是账单金额；耗时取会话日志首末事件之差（wall time 另为 83.7 s / 57.4 s）。
- 同一台设备（小米 23113RKC6C / Android 17 / 1440×3200 / 无线 ADB）、单次测量，只代表这个任务规模下的量级。测试 App 是当前 `demo-app/` 的多页面工单版（列表 / 新建 / 详情 / 筛选）。

## 组件级补充数据（早期单页版测试台）

较早一轮真机测量，采集时测试台是单页计数器版本（“点我 +1”）。原始 JSON 在 `docs/benchmarks.json`，图表在 `docs/media/bench-tokens.png`、`docs/media/bench-speed.png`，脚本是 `scripts/bench.mjs`（已适配当前工单版界面，重跑会得到新界面的数字）。token 为估算值：DSH 内置 `@deepseek-ai/dsh-token-meter` 的固定规则（4 字符 ≈ 1 token，每个文本块 +4 结构开销），不是账单计数；对比双方同口径。

| 项目 | 基线 | 本插件 | 变化 |
| --- | --- | --- | --- |
| 看一块屏幕（单页版测试台首页） | 原始 XML 22,209 字符 / 5,557 token | 紧凑快照 756 字符 / 193 token | 字符 −96.6%，token −96.5% |
| 看一块屏幕（系统设置首页） | 原始 XML 35,604 字符 / 8,905 token | 紧凑快照 1,021 字符 / 260 token | token −97.1% |
| 引用一个控件（“点我 +1”） | 完整参考文本 240 字符 / 64 token | 短芯片 `[安卓组件 android:p1 "点我 +1"]` 25 字符 / 11 token | −82.8% |
| 拾取控件延迟 | 无缓存现场 dump：2,441 ms（3 次中位） | 新鲜快照命中：≤1 ms（5/5 fast） | — |
| 同一 8 步操作（单页版） | 逐条 8 次调用：35.56 s，返回 8 份快照（1,420 token） | 一次批量 1 次调用：16.36 s，返回 1 份快照（177 token） | 调用 −87.5%，耗时 −54.0%，快照文本 −87.5% |

注意：这组是组件级测量（快照体积、拾取延迟、批量开销），不代表整段会话的账单或真实任务收益；端到端结果以上一节为准。

## 为什么做

DSH 自带桌面 Computer Use，没有手机这一侧。直接让模型调 adb / uiautomator，每一步都得读一整棵 XML（本机实测一块屏幕 22–35 KB），token 贵，用户也看不到 AI 正在点哪里，出了问题没法中途接管。
所以做了一个侧栏工作台：人看实时投屏；AI 只看裁剪后的控件快照、用短 token 引用控件、一次调用跑多步；你随时可以暂停/停止，手摸手机时 AI 自动让位。

## 安装

和其他 DSH 插件一样，用 `dsh plugin` 从 GitHub 仓库目录安装（它会把参数转发给 profile 目录里的 pnpm，并自动把 bundle 写进 profile）：

```sh
git clone https://github.com/JiangYu-zzcy/dsh-super-android.git
dsh plugin --profile desktop add "<克隆下来的 dsh-super-android 目录>"
```

也可以直接安装 GitHub Release 里的 tarball：

```sh
dsh plugin --profile desktop add "https://github.com/JiangYu-zzcy/dsh-super-android/releases/download/v0.2.0/dsh-super-android-0.2.0.tgz"
```

（尚未发布到 npm；发布后可直接 `dsh plugin --profile desktop add dsh-super-android`。）

- DSH Desktop 的 `dsh` 命令若不在 PATH：在 DSH 设置里启用命令行工具，或用安装目录下的 `resources\runtime\cli\bin\dsh.cmd` 执行同一条命令。
- 首次安装会初始化 profile；从本地目录安装时 `node_modules/dsh-super-android` 链接到仓库目录，重启/重载 DSH 后生效。
- 需要：DSH `^0.4.0-rc.1`（自带 Node ≥24）、`adb`（Android SDK Platform-Tools，PATH 中或在插件设置里填路径）。
- 手机：开启开发者选项和 USB 调试（小米系额外打开“USB 调试（安全设置）”），USB 连接并授权，或 Android 11+ 无线调试。`adb devices` 能看到设备即可。
- 本插件已自带 `assets/scrcpy-server-v3.3.4` 和 `assets/ADBKeyboard.apk`。

验证安装：插件列表里 `include:dsh-super-android` 为 `active`，工具里出现 9 个 `android_*`（含 `android_recipe`）；新会话技能目录里有 `android-ui-operator`。DSH 会话右上角点 **Android**（或右侧栏「Android 操作助手」）。

## 用法

- **投屏** 页：选设备 → 看画面/点按/滚轮/输入/返回/主页等；「选取组件」后悬停高亮、点击把短引用芯片插入输入框。
- **AI 工具**（9 个）：`android_observe`（紧凑快照）、`android_do`（批量 tap/text/key/swipe/scroll/fling/longpress/doubletap/drag/path/pinch/rotate/multitap/multiswipe/gesture/wait/assert/open/sleep）、`android_recipe`（保存/列出/运行跨对话流程）、`android_open`、`android_ref`、`android_device`、`android_logcat`、`android_dev`、`android_perf`。
- **暂停/接管**：AI 操作时手机画框出现流光，投屏下方出现暂停/继续/停止；你手动触摸手机或操作面板时 AI 自动暂停。
- **日志 / 组件 / 性能 / 设置** 四个页签；设置写入 `~/.dsh/dsh-super-android/config.json`。

## 0.2.0：批量优先、手势、recipe 与多会话排队

- **新对话自动带上操作规范**：插件启动时通过 DSH `skills.register`（bundled，provider `dsh-super-android`）注册内置 skill `android-ui-operator`（`skills/android-ui-operator/SKILL.md`）。新会话的技能目录会直接显示它，模型按“先 `android_observe` 一次 → 把整段流程放进一次 `android_do`”执行，并知道手势、recipe 与排队规则。工具描述和 `observe` 输出里也加了同样的批量提示。
- **批内快照复用，步骤更快**：批量里的 ref / text 优先从最近快照定位（包括批次内已标记 stale 的快照），只有找不到、歧义或显式 `wait`/`assert` 才重新 `uiautomator dump`；批量末尾若已有新鲜的 `wait` 快照也直接复用。同一段 12 步 recipe（打开 App → 新建工单 → 填标题/分类/优先级/数量/备注 → 提交 → 等结果）真机从 **34.3 s 降到 12.7 s（−63%）**，单步 tap 从 2.6–3.5 s 降到约 0.3–0.4 s；剩余主要是 3 次必要的 uiautomator 抓屏（每次约 2–3 s）。
- **手势**：`android_do` 在 tap/text/key/swipe/scroll/pinch/wait/assert/open/sleep 之外新增 `longpress`（长按）、`doubletap`（双击）、`fling`（快滑/惯性）、`drag`（按住→拖动→松开，支持终点 ref/text/id 或 x2/y2）、`path`（折线路径）、`rotate`（双指旋转，角度/中心/半径）、`multitap`（2–5 指点击）、`multiswipe`（2–5 指并行滑动，如三指下滑）、`gesture`（任意 1–5 指轨迹 `paths`）。单指基础手势走 adb；拖拽、路径、多指与旋转走 scrcpy 多点触控通道（`ScrcpySession.injectGesture`，按需自动启动投屏会话）。
- **跨对话复用流程的 recipe**：新工具 `android_recipe`，支持 `list` / `get` / `save` / `delete` / `run`。步骤沿用 `android_do` 的 schema，字符串可写 `{{title}}` 占位符，`run` 时用 `vars` 填充并整段批量执行；保存在 `~/.dsh/dsh-super-android/recipes.json`，新对话可用 `list` 发现、`run` 直接执行。
- **多会话排队**：同一台设备的工具操作进入文件级 FIFO 队列（`~/.dsh/dsh-super-android/queues/<device>/`，ticket + 1.5 s 心跳，崩溃或卡死后 8 s 自动清理）。不同会话、不同 DSH 进程同时操作同一设备时不会交错；等待方工具输出会显示“排队等待 x.x s（前面还有 n 个操作）”，面板状态条显示排队数量，`android_device action=list` 也会列出当前队列。实测两个独立子代理会话同时操作同一台手机：B 先执行（5.36 s），A 排队等待 4.7 s 后执行（5.04 s）。

（上面端到端双对照是 0.1.0 的数据；0.2.0 的批内快照复用让同类批量步骤明显更快。）
## 面板演示（早期单页版测试台录制）

![整体演示](docs/media/demo-operation.gif)

特写（光标多状态与画框流光）：

![光标特写](docs/media/demo-cursor.gif)

以上是真机录屏，不是动效合成。录制时的演示 App 是旧版单页测试台（`com.dsh.testbench`）；一条 `android_do` 批量完成 10 步（滚动列表 → 点“点我 +1” → 点搜索框 → 输入“测试”筛选）。GIF 只截取面板里的手机画面区域。当前测试台已改为上方端到端试验使用的多页面工单版。

## 测试结果

单元测试：`node --test tests/unit.test.mjs tests/upgrade.test.mjs` → **23 / 23 通过**（配置归一化、性能解析、触摸监听辅助、快照解析/定位/重定位/旋转/引用文本、recipe 持久化/占位符渲染、跨实例 FIFO 队列与排队取消等）。

真机验证（上述设备，部分在早期单页版测试台上完成）：

- 端到端双对照两次均成功：无插件 18 次模型调用 / 90.5 s，用插件 10 次 / 60.5 s（见上方实测）；
- 批内快照复用优化后，同一 12 步 recipe 真机从 34.3 s 降到 12.7 s（单步 tap 从 2.6–3.5 s 降到约 0.3–0.4 s）；
- 手势真机：`longpress` / `doubletap` / `fling` / `scroll` 4/4；`drag` / `path` / `pinch` / `rotate` / `multitap` / `multiswipe` / `gesture` 7/7；
- `android_recipe` 保存 / 列出 / 读取 / 带占位符运行 / 删除全流程通过（12/12 步成功）；
- 跨会话 FIFO 队列：两个独立子代理会话同时操作，B 先执行（5.36 s），A 排队等待 4.7 s 后执行（5.04 s），A 输出带排队提示；
- 内置 skill `android-ui-operator` 已在新会话技能目录中注册，可通过 skill 工具加载；
- 投屏 H.264/WebCodecs 正常，动态画面约 27–30 fps（静态页面 0 fps 是无新帧，不是卡住）；
- 单页版测试台录制脚本 10/10 步成功（17.65 s），中文输入“测试”筛选 5 条；
- 双指缩放 `pinch in` 成功（1682 ms，收到 `cursor:zoom` 与 `pinch` 事件）；
- 组件选取插入短芯片成功；快照预热时 `/inspect` 命中 0–1 ms，快照过期同步刷新；
- 暂停后恢复继续执行 5/5；停止在 489 ms 内中断并返回 partial；物理触摸自动暂停可用；
- `android_perf` 5 秒采样 5 个样本，FPS/帧耗时/CPU/GPU/PSS/RSS/温度/最忙线程一次返回并落盘；
- 插件重载后自动断开旧连接并重连，投屏/状态条/光标动画自动恢复；
- 中文输入经 scrcpy `SET_CLIPBOARD`（消息类型 9）修复后可用；小米上 ADBKeyboard 安装会被系统拦住，此时用投屏剪贴板即可。

## 已知限制

- 只在一台小米 Android 17 手机上做了真机验证；其他 ROM、Android 版本、横竖屏、macOS/Linux 未系统测。
- `android_observe` 单次 `uiautomator dump` 约 2–3 秒；靠后台缓存/预热隐藏延迟。禁止 dump 或 `FLAG_SECURE` 的页面可能拿不到控件。
- 无线调试的配对码流程没有从零实测（当前设备是已连上无线 ADB 后使用）。
- 非 ASCII 文字需要投屏运行（剪贴板粘贴）或 ADBKeyboard；调用栈需要 root 或可调试 App。
- 性能指标依赖厂商 sysfs/dumpsys 字段（gfxinfo、kgsl gpubusy、thermalservice 等），部分机型会缺项。
- 端到端试验是单设备单次测量，token 取会话日志 usage（含缓存读取），不等于计费金额；任务规模、模型和提示词变化后数字会变。
- 批内快照复用以速度为优先：如果屏幕在步骤间大幅变化，旧的 ref/text 可能按旧快照定位；请用 `wait`/`assert` 或重新 `android_observe`。`wait`/`assert` 仍会现场 dump，单次约 2–3 s。
- 队列在同一用户下的 DSH 会话/进程间通过 `~/.dsh/dsh-super-android/queues/` 协调；不同用户或不同机器不共享；持有进程崩溃后 ticket 最多约 8 s 自动清理。
- 多指/旋转/路径手势依赖 scrcpy 控制通道（首次使用会启动投屏会话）；设备不支持或 scrcpy 起不来时会报错。

## 参考

- DSH Computer Use 的指针与动画：`@deepseek-ai/dsh-cua-animations`（`pointer.svg` 形状/配色、按下缩放与波纹时长、`cubic-bezier(0.2,0,0.2,1)`）。
- DSH 插件 API：`sidebarRightTabs` / `sidebar.right.pane.tab`、`InputTriggerSource` + `addReferences` 短引用芯片、`webServer` 路由、`ctx.tools.register`。
- token 估算口径：`@deepseek-ai/dsh-token-meter` 的 `estimate`（4 字符/token）。
- [scrcpy](https://github.com/Genymobile/scrcpy) 3.3.4（Apache-2.0）：H.264 流与触摸/按键/文本/剪贴板协议，使用其原版 server。
- [dsh-android-pane](https://github.com/hoyyang/dsh-android-pane)（MIT）：`src/scrcpy.js` 协议实现参考（重写）。
- [ADBKeyboard](https://github.com/senzhk/ADBKeyBoard)（Apache-2.0）：可选非 ASCII 输入法。
- Android 系统接口：`uiautomator dump`、`gfxinfo`、`dumpsys meminfo/thermalservice/battery`、`kgsl-3d0/gpubusy`、`/proc`、`getevent`、`debuggerd -b`；解码用 WebCodecs `VideoDecoder` + Canvas 2D。

## 目录

- `index.js` / `client.js`：Host 入口与侧栏面板（纯 JS，`window.__ModuleLoader__`）。
- `src/`：`hub.js`（设备、快照、控制门、拾取注册表、新手势）、`routes.js`（HTTP/SSE/投屏流）、`tools.js`（9 个工具）、`queue.js`（跨会话文件 FIFO 队列）、`recipes.js`（跨对话 recipe 存储/占位符渲染）、`scrcpy.js`（含 `injectGesture` 多点手势注入）、`snapshot.js`、`perfmon.js`、`touchwatch.js`、`config.js` 等。
- `skills/android-ui-operator/SKILL.md`：随插件注册的内置操作 skill。
- `docs/`：`DETAIL.md` 实现细节；`media/` 演示 GIF、端到端对比图与组件基准图；`benchmarks.json` 组件基准原始数据；`trials/` 端到端对照试验的提示词、逐次过程和汇总。
- `demo-app/`：演示用测试台（多页面工单，纯 Java，无 Gradle 依赖）；`scripts/bench.mjs` 组件基准脚本；`scripts/session-stats.mjs` 会话用量统计脚本；`scripts/smoke-*.mjs` 真机冒烟脚本；`tests/` 单元测试。
- `.gitignore` 是白名单式：默认忽略全部，只放行仓库文件；`package.json` 的 `files` 是 npm 发布白名单（tests/scripts/demo-app 不进包）。

第三方组件与许可见 `THIRD_PARTY_NOTICES.md`。


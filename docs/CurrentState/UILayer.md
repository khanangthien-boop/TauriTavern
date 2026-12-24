# UI Layer

TauriTavern 的可选界面层把侧边导航、应用栏、命令面板与扩展快捷方式叠加在上游 SillyTavern 页面之上，不替换页面结构，也不改动扩展生态所依赖的 DOM 与事件。

## 1. 边界

- 上游 `src/script.js` 与各功能脚本继续拥有抽屉、面板、聊天、角色与设置逻辑；界面层只负责呈现外壳与转发点击。
- 原生 DOM 节点保持原位：`#top-settings-holder`、`#chat`、`#form_sheld`、`#send_form`、各 `.drawer-content` 与 `#tauritavern_settings_button` 等都不被移动或克隆。
- 抽屉打开通过点击原生 `.drawer-toggle` 完成，因此上游的互斥、固定（pin）、右栏刷新与拖拽尺寸逻辑照常运行。
- 样式全部派生自 SmartTheme 变量，作用域限定在 `html.tt-ui` 与 `.ttui-*` 类名下；禁用界面层后原生样式立即恢复。

## 2. 开关与恢复

- 本地偏好：`localStorage['tauritavern:ui_layer']`。没有该键或值不为 `'off'` 时默认开启；写入 `'off'` 即关闭。
- URL 覆盖：`?ttui=0` 仅本次页面关闭，`?ttui=1` 仅本次页面开启，不写入偏好。
- `src/index.html` 的内联脚本在第一帧前恢复 `html.tt-ui` 类；`src/scripts/tauri/ui/state.js` 使用同一组键与类名。
- `html.tt-ui-ready` 只在界面层实际挂载后出现。布局偏移与原生顶栏按钮隐藏都依赖该类，因此脚本加载失败时不会留下没有侧栏的空位或隐藏的原生导航。
- 侧栏底部的 **Classic Interface**、命令面板动作与 `window.__TAURITAVERN__.ui.setEnabled(false)` 都会持久化关闭并立即卸载界面层；`setEnabled(true)` 可重新挂载。

## 3. 源码

| 文件 | 职责 |
| --- | --- |
| `src/css/tauritavern-ui.css` | `html.tt-ui` 下的设计令牌、外壳、面板/输入框重绘与移动端抽屉侧栏 |
| `src/css/tauritavern-ui-panels.css` | 按原生面板 id 分区的 glassmorphism 细节精修（AI Response 标签页与紧凑网格、API、Extensions、World Info、Formatting、User/Persona/Backgrounds、Character Management） |
| `src/scripts/tauri/ui/state.js` | 偏好读取、写入与 `tt-ui` / `tt-ui-ready` 类管理 |
| `src/scripts/tauri/ui/navigation.js` | 侧栏条目与原生面板 id 映射、原生 toggle 点击、当前面板订阅 |
| `src/scripts/tauri/ui/shell.js` | 侧栏、应用栏与遮罩的 DOM 构建与状态投影 |
| `src/scripts/tauri/ui/topbar-bridge.js` | 第三方顶栏启动按钮自动镜像、`data-ttui-topbar-action` 显式标记与 `topbar.register` API |
| `src/scripts/tauri/ui/command-palette.js` | Ctrl/Cmd+K 命令面板（键盘导航、过滤） |
| `src/scripts/tauri/ui/index.js` | 生命周期、Host ABI 暴露、快捷键与全局动作组装 |
| `src/scripts/tauri/ui/panels/ai-response.js` | AI Response 面板结构重排：把 4 个原生块移入 Presets / Output / Sampling / Advanced 四个真实标签页，提供者容器内包裹 `.ttui-ai-grid` 并区分紧凑瓦片（含 `.ttui-ai-slider-tile`）与全宽控件，Output 在上游隐藏公共生成块时自动隐藏并回退 Sampling；卸载时按原父节点与顺序还原 |

挂载点：`src/tauri/main/bootstrap.js` 在 `runAfterTauriReady` 后动态导入 `src/scripts/tauri/ui/index.js` 并调用 `installTauriTavernUi()`。

## 4. 顶栏桥接

- 自动发现 `#top-settings-holder` 的直接子元素（排除内置抽屉 id）与 `#top-bar` 内的可点击控件，并把它们隐藏到 `.ttui-native-hidden`，在原位保留节点与事件；应用栏中的镜像按钮点击时调用原控件的 `click()`。
- 显式标记：`data-ttui-topbar-action="<id>"`，可选 `data-ttui-topbar-label`、`data-ttui-topbar-icon`、`data-ttui-topbar-disabled="true"`。标记的控件保持可见，仅新增镜像入口。
- JavaScript API：`window.__TAURITAVERN__.ui.topbar.register({ id, label, icon?, onClick?, sourceSelector? })`，返回取消注册函数。界面层关闭时注册会被保留，等重新开启后继续生效。
- 观察器只过滤与 `#top-bar`、`#top-settings-holder` 或显式标记相关的变更，通过 `requestAnimationFrame` 合并刷新。

## 5. 视觉层（Glassmorphism）

- 所有材质令牌（模糊、饱和度、半透明底色、细边、内高光、柔和投影与高光渐变）都由 SmartTheme 变量 `color-mix()` 派生，主题切换时自动适配。
- 桌面端侧栏、应用栏、抽屉与 composer 都是带内高光和柔和阴影的浮层玻璃；移动端侧栏/抽屉改为覆盖式，`prefers-reduced-motion` 时关闭过渡与动画。
- 应用栏的状态胶囊显示当前导航分组（来自 `NAV_ITEMS` 的 `group`），不读取或伪造后端状态。
- **AI Response 控制台（结构性重排）**：`.scrollableInner` 顶部挂载自定义 Hero 头与粘性玻璃标签栏，四个标签对应真实标签面板（Presets、Output、Sampling、Advanced），同一时间只显示当前面板；原生 4 个块仍是原节点，仅被移入对应面板。标签支持点击与方向键/Home/End 轮换，ARIA 角色为 `tablist`/`tab`/`tabpanel`。上游通过 `#common-gen-settings-block` 的内联 `display` 隐藏公共生成设置（如 OpenAI）时，`MutationObserver` 会隐藏 Output 标签并在其激活时回退到 Sampling。
- **紧凑网格与上游开关隔离**：上游用内联 `display:block/none` 切换提供者容器（如 `#range_block_openai`、`#kobold_api-settings`、`#openai_settings`），因此不直接把这些容器改成 grid，而是在容器内部包裹 `.ttui-ai-grid`（容器隐藏时整组隐藏），未受开关控制的容器（如 `#pro-settings-block`）仅加 grid 类。JS 按是否含 `textarea`/`select`/`text_pole`/`menu_button`/`prompt_order`/`inline-drawer`/`#completion_prompt_manager` 等将子项标为全宽 `.ttui-ai-wide`，其余标为紧凑瓦片 `.ttui-ai-tile`；生成参数工具（`generation-params`）添加的 `.tt-gp-*` 类与 `.range-block-range` 显隐逻辑保持不变。
- **子控件重绘（不只是外框）**：左面板内的原生复选框改为渐变拨动开关，单选框改为圆点胶囊，下拉框使用自绘箭头，数字输入隐藏原生微调箭头并改成等宽胶囊，滑杆使用渐变填充与圆形 thumb，折叠标题改成圆形徽标行；纯滑杆瓦片通过 `.ttui-ai-slider-tile` 排成“标签 + 数值在上、滑轨在下”，预设卡把下拉框放到整行、操作按钮改成圆形玻璃图标按钮，日志偏置、prompt order、生成参数工具栏（`.tt-gp-*`）也使用同一套玻璃控件语言。这些只是 CSS 外观与布局，仍操作原生 `input`/`select`/`label`，不复制节点也不拦截事件。

## 6. 兼容与性能约束

- 面板结构重排只在同一 `.drawer-content` 内移动**原生节点本身**（不克隆、不重建、不隐藏控件、不跨面板移动），并记录 original parent/`nextSibling` 供 `setEnabled(false)` 还原；上游脚本和扩展依赖的 id/class/事件与 `.drawer-content` 祖先链保持有效。
- CSS 遵守 `docs/FrontendGuide.md` §6.6：不使用兄弟组合子 `+` / `~`，不使用 `:has()`。
- **点击穿透不变式**：`html.tt-ui-ready` 下 `#top-settings-holder` 必须以几何方式（而非整棵子树的 `pointer-events: none`）收起为 `height: 0`，并保持 `overflow: visible` 与 `.drawer-content` 可点击；否则它会以 `z-index: 3005` 覆盖应用栏并吞掉全部点击。应用栏层 `z-index: 3010` 高于原生顶栏层，移动端侧栏/遮罩再高于应用栏。
- 侧栏切换面板走原生 `.drawer-toggle`，不直接改 `.openDrawer` 类，也不触发伪造的 SillyTavern 业务事件。
- 界面层不读写聊天、角色或设置数据；没有新增后端命令、路由或存储格式。
- 移动端（≤ 900px）侧栏变为覆盖式抽屉，由应用栏菜单按钮与遮罩控制；桌面端保留固定侧栏并收窄/偏移 `#sheld` 与 `#top-settings-holder`。

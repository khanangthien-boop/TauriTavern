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
| `src/css/tauritavern-ui.css` | `html.tt-ui` 下的设计令牌、贴边全高外壳（侧栏 + 应用栏 + 全舞台聊天/输入区）、整页面板模式、玻璃控件与移动端抽屉侧栏 |
| `src/css/tauritavern-ui-panels.css` | 通用玻璃控件套件与按原生面板 id 分区的整页布局：AI Response、Characters 卡片画廊、API、World Info、Formatting、User Settings、Personas、Backgrounds、Extensions，以及响应式断点 |
| `src/scripts/tauri/ui/state.js` | 偏好读取、写入与 `tt-ui` / `tt-ui-ready` 类管理 |
| `src/scripts/tauri/ui/navigation.js` | 侧栏条目与原生面板 id 映射、原生 toggle 点击、当前面板订阅；用 `lastOpenedNavId` 追踪最后打开的侧栏面板，避免 pinned 抽屉抢占当前页 |
| `src/scripts/tauri/ui/shell.js` | 侧栏、应用栏与遮罩的 DOM 构建与状态投影；切换面板时同步 `html.tt-ui-panel-open` 与 `data-ttui-panel` |
| `src/scripts/tauri/ui/topbar-bridge.js` | 第三方顶栏启动按钮自动镜像、`data-ttui-topbar-action` 显式标记与 `topbar.register` API |
| `src/scripts/tauri/ui/command-palette.js` | Ctrl/Cmd+K 命令面板（键盘导航、过滤） |
| `src/scripts/tauri/ui/index.js` | 生命周期、Host ABI 暴露、快捷键与全局动作组装 |
| `src/scripts/tauri/ui/panels/ai-response.js` | AI Response 面板结构重排：把 4 个原生块移入 Presets / Output / Sampling / Advanced 四个真实标签页（仅注入粘性玻璃标签栏，不重复页面标题），提供者容器内包裹 `.ttui-ai-grid` 并区分紧凑瓦片（含 `.ttui-ai-slider-tile`）与全宽控件，Output 在上游隐藏公共生成块时自动隐藏并回退 Sampling；卸载时按原父节点与顺序还原 |
| `src/scripts/tauri/ui/panels/theme-studio.js` | User Settings 外观列（`#UI-Theme-Block`）的原生控件桥接：在 `#user-settings-block-content` 首位挂载自有 DOM `#ttui-theme-studio`（主题预设、显示、颜色、布局滑杆、界面开关五张卡片），原生列仅加 `.ttui-bridge-source-hidden` 隐藏；新控件写回原生控件并派发真实 `input`/`change`，观察器/事件把原生状态镜像回来，搜索框联动过滤行；卸载时移除自有节点与隐藏类 |

挂载点：`src/tauri/main/bootstrap.js` 在 `runAfterTauriReady` 后动态导入 `src/scripts/tauri/ui/index.js` 并调用 `installTauriTavernUi()`。

## 4. 顶栏桥接

- 自动发现 `#top-settings-holder` 的直接子元素（排除内置抽屉 id）与 `#top-bar` 内的可点击控件，并把它们隐藏到 `.ttui-native-hidden`，在原位保留节点与事件；应用栏中的镜像按钮点击时调用原控件的 `click()`。
- 显式标记：`data-ttui-topbar-action="<id>"`，可选 `data-ttui-topbar-label`、`data-ttui-topbar-icon`、`data-ttui-topbar-disabled="true"`。标记的控件保持可见，仅新增镜像入口。
- JavaScript API：`window.__TAURITAVERN__.ui.topbar.register({ id, label, icon?, onClick?, sourceSelector? })`，返回取消注册函数。界面层关闭时注册会被保留，等重新开启后继续生效。
- 观察器只过滤与 `#top-bar`、`#top-settings-holder` 或显式标记相关的变更，通过 `requestAnimationFrame` 合并刷新。

## 5. 视觉层（Glassmorphism）

- 所有材质令牌（模糊、饱和度、半透明底色、细边、内高光、柔和投影与高光渐变）都由 SmartTheme 变量 `color-mix()` 派生，主题切换时自动适配。层级用明确的 `--ttui-page-bg` / `--ttui-card-bg` / `--ttui-inset-bg` 与 `--ttui-elevation-*` 表达，不再叠加多层同色 tint；次要文字 `--ttui-muted` 保持约 82% 前景混合以保证小字对比度。
- 整页面板的页面标题已由应用栏显示：各面板顶部改为紧凑工具栏（保留文档链接与操作按钮），重复的 `h3` 标题由 CSS 隐藏；分区标题（`h4.standoutHeader`）为带底部分隔线的排版标题，折叠抽屉标题仍保持玻璃胶囊外观。Extensions 中非空 `.extension_container` 恢复为真实卡片，空容器不占位。
- 桌面端侧栏贴边全高（256px），应用栏占其右侧整条 60px，`#sheld` 固定在其下方；`html.tt-ui-ready` 下 `#chat` 是居中的编辑式消息流（最大约 900px）：AI 消息为无框正文，用户消息右对齐带强调色气泡，消息按钮悬停/聚焦时以玻璃胶囊浮现（触屏设备常显），`#send_form` 为圆角玻璃卡片（文本域在上、操作行在下）。移动端侧栏/抽屉改为覆盖式，`prefers-reduced-motion` 时关闭过渡与动画。
- **整页面板模式**：打开白名单面板时 `html.tt-ui-panel-open` + `data-ttui-panel="<nav>"` 标记当前页，对应 `.drawer-content.openDrawer` 铺满应用栏下方舞台、隐藏 `#sheld` 并独立滚动；非白名单弹窗仍保持浮层玻璃卡片样式。为兼容上游 pinned 抽屉，先隐藏所有打开的白名单面板，再仅用 `[data-ttui-panel="<nav>"]` 恢复当前面板的 `display:flex`。
- **Characters 卡片画廊**：`#rm_print_characters_block` 始终为自适应卡片网格，卡片纵向排布（4:3 封面头像、名称/版本、3 行简介、标签、收藏星标），覆盖上游 `body.charListGrid` 与 `.flex-container` 的换行行为；选卡信息与工具栏同样玻璃化。
- **通用控件套件**：`.drawer-content` 内的开关复选框、单选胶囊、下拉框、数字/文本输入、滑杆、折叠标题、菜单按钮与红色警示按钮统一派生自 SmartTheme 变量；保留内联 `display` 切换与 `.sr-only` 无障碍隐藏语义。
- 应用栏的状态胶囊显示当前导航分组（来自 `NAV_ITEMS` 的 `group`），不读取或伪造后端状态。
- **AI Response 控制台（结构性重排）**：`.scrollableInner` 顶部挂载粘性玻璃标签栏，四个标签对应真实标签面板（Presets、Output、Sampling、Advanced），同一时间只显示当前面板；原生 4 个块仍是原节点，仅被移入对应面板。标签支持点击与方向键/Home/End 轮换，ARIA 角色为 `tablist`/`tab`/`tabpanel`。上游通过 `#common-gen-settings-block` 的内联 `display` 隐藏公共生成设置（如 OpenAI）时，`MutationObserver` 会隐藏 Output 标签并在其激活时回退到 Sampling。
- **紧凑网格与上游开关隔离**：上游用内联 `display:block/none` 切换提供者容器（如 `#range_block_openai`、`#kobold_api-settings`、`#openai_settings`），因此不直接把这些容器改成 grid，而是在容器内部包裹 `.ttui-ai-grid`（容器隐藏时整组隐藏），未受开关控制的容器（如 `#pro-settings-block`）仅加 grid 类。JS 按是否含 `textarea`/`select`/`text_pole`/`menu_button`/`prompt_order`/`inline-drawer`/`#completion_prompt_manager` 等将子项标为全宽 `.ttui-ai-wide`，其余标为紧凑瓦片 `.ttui-ai-tile`；生成参数工具（`generation-params`）添加的 `.tt-gp-*` 类与 `.range-block-range` 显隐逻辑保持不变。
- **子控件重绘（不只是外框）**：左面板内的原生复选框改为渐变拨动开关，单选框改为圆点胶囊，下拉框使用自绘箭头，数字输入隐藏原生微调箭头并改成等宽胶囊，滑杆使用渐变填充与圆形 thumb，折叠标题改成圆形徽标行；纯滑杆瓦片通过 `.ttui-ai-slider-tile` 排成“标签 + 数值在上、滑轨在下”，预设卡把下拉框放到整行、操作按钮改成圆形玻璃图标按钮，日志偏置、prompt order、生成参数工具栏（`.tt-gp-*`）也使用同一套玻璃控件语言。这些只是 CSS 外观与布局，仍操作原生 `input`/`select`/`label`，不复制节点也不拦截事件。

## 6. 原生控件桥接（Theme Studio）

- 结构：新 DOM 全部是自有节点（`#ttui-theme-studio` 下的 `.ttui-studio-card` 等），不克隆也不移动原生节点；原生 `#UI-Theme-Block` 留在原位，只在界面层启用时由 `.ttui-bridge-source-hidden` 以 `display: none` 隐藏，`setEnabled(false)` 时移除该类即完全恢复。
- 控件映射：原生 `select` ≤5 个选项渲染为分段按钮组，否则渲染为自绘下拉；`input[type=range]` 渲染为滑杆 + 数字框（数字框只在 `change`/Enter 提交，避免半输入值被 range 的 min/max 夹断）；`input[type=checkbox]` 渲染为 `role="switch"` 按钮；`toolcool-color-picker` 渲染为 `<input type="color">`（`toHex6` 归一化 `rgb()/rgba()/hex3/hex6/hex8`，写回原生 `color` 属性即触发原生 `change`）；主题预设/绑定按钮渲染为图标按钮/胶囊并调用原生 `click()`。
- 双向同步：新控件对原生控件写值后派发冒泡的 `input` 与 `change`（与浏览器原生顺序一致）；`MutationObserver` 观察原生列的 `color/disabled/aria-pressed/aria-disabled/class` 属性与子树（如 `#themes` 选项异步填充、绑定按钮状态变化），面板打开时也重新同步。标签文本每次同步从原生 DOM 读取以跟随上游 i18n。
- 搜索联动：`#settingsSearch` 输入时按行文本（标签 + 提示 + 选项文本）过滤 `.ttui-studio-item`，卡片内无匹配项时整卡隐藏；清空即恢复。
- 局限（`shortcut:`）：颜色桥接经 `<input type="color">` 只保留不透明色，原生取色器的透明度会丢失；如果后续需要完整 alpha 或更多面板接入，再抽公共 bridge 工具并扩展到其它列/面板。

## 7. 兼容与性能约束

- 面板结构重排只在同一 `.drawer-content` 内移动**原生节点本身**（不克隆、不重建、不隐藏控件、不跨面板移动），并记录 original parent/`nextSibling` 供 `setEnabled(false)` 还原；上游脚本和扩展依赖的 id/class/事件与 `.drawer-content` 祖先链保持有效。例外：Theme Studio 隐藏原生外观列但保留节点与事件；AI Response 隐藏原生 `h3` 标题。
- CSS 遵守 `docs/FrontendGuide.md` §6.6：不使用兄弟组合子 `+` / `~`，不使用 `:has()`。
- **点击穿透不变式**：`html.tt-ui-ready` 下 `#top-settings-holder` 必须以几何方式（而非整棵子树的 `pointer-events: none`）收起为 `height: 0`，并保持 `overflow: visible` 与 `.drawer-content` 可点击；否则它会以 `z-index: 3005` 覆盖应用栏并吞掉全部点击。应用栏层 `z-index: 3010` 高于原生顶栏层，移动端侧栏/遮罩再高于应用栏。
- 侧栏切换面板走原生 `.drawer-toggle`，不直接改 `.openDrawer` 类，也不触发伪造的 SillyTavern 业务事件；CSS 只通过标记类与网格布局重排原生 DOM，不克隆或跨父节点搬运节点（AI Response 标签页的重排仍局限在同一 `.drawer-content` 内）。
- 界面层不读写聊天、角色或设置数据；没有新增后端命令、路由或存储格式。
- 移动端（≤ 900px）侧栏变为覆盖式抽屉，由应用栏菜单按钮与遮罩控制；桌面端保留固定侧栏并收窄/偏移 `#sheld` 与 `#top-settings-holder`。

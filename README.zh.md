# DS Kanban

[![CI](https://github.com/Stijnus/dsh-ds-kanban/actions/workflows/ci.yml/badge.svg)](https://github.com/Stijnus/dsh-ds-kanban/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Stijnus/dsh-ds-kanban)](https://github.com/Stijnus/dsh-ds-kanban/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Harness Web](https://img.shields.io/badge/Harness%20Web-0.2.x-5a4bff)](https://github.com/Stijnus/dsh-ds-kanban)

[English](README.md) | 中文

DS Kanban 把 DeepSeek Harness 会话变成一块实时操作看板。它是一个可安装的 DeepSeek Harness Web 插件 bundle：一个侧边栏面板页，直接投影 Harness 已经拥有的会话、工作区、目标和子 Agent。它不保存第二份任务数据库，不启动额外服务器，也不增加模型可见工具。

- 七个实时列：收件箱、就绪、运行中、等待中、阻塞或失败、空闲、目标已完成。
- 实时统计、全文搜索、工作区/状态/预设筛选、按工作区分组、密度与时间戳选项。
- 跟进栏列出尚未打开的已完成 Agent，最近完成优先，并显示工作区、Agent、子 Agent 数量与运行时长。
- 侧边栏图标上的待处理计数：等待你处理、失败、阻塞或接近上下文上限的任务。
- 无需打开对话即可查看持久目标与子 Agent。
- 新建任务、打开会话、停止当前轮次、归档、复制任务 ID，以及导出 JSON/CSV。
- 键盘导航、焦点管理、明暗主题 token，以及跟随 Harness 语言的英文/中文界面。
- 我的插件页面提供 **设置** 标签页，插件页版本栏提供带 npm 版本检查的 **最新发布** 卡片。
- 不轮询、不发遥测。唯一的外部请求是 Host 为版本卡片发起的带缓存 npm registry 查询；每分钟重绘一次以保持相对时间准确。

## 目录

- [环境要求](#环境要求)
- [安装](#安装)
- [快速开始](#快速开始)
- [使用](#使用)
- [配置](#配置)
- [开发](#开发)
- [故障排查](#故障排查)
- [安全与隐私](#安全与隐私)
- [限制与不可用数据](#限制与不可用数据)
- [模型体验](#模型体验)
- [参与贡献](#参与贡献)
- [许可证](#许可证)

## 环境要求

| 要求 | 说明 |
| --- | --- |
| DeepSeek Harness | Harness Web **`>=0.4.0-rc.1 <0.5.0-0`**。客户端集成使用侧边栏面板、主页面和 `uiWorkspace` 导航接口，并针对已发布的 `0.4.0-rc.1` Client 接口进行构建与测试。 |
| Profile | 一个启动 Web 客户端（`@deepseek-ai/dsh-web-app`）的 profile，例如 `dsh web` 使用的 `web` profile，或你的桌面 profile。 |
| 浏览器 | 支持 `localStorage` 和现代 CSS 的当前浏览器引擎。看板运行在 Harness Web UI 内，并继承其主题。 |
| 构建工具链 | 仅从源码构建时需要：Node `^22.19.0 || >=24.0.0` 和 pnpm 11。 |

> **兼容性：** 插件版本与 Harness 版本独立演进。本 README 记录 `0.4.x` 系列。如果安装后看不到看板，请参阅[故障排查](#故障排查)。

## 安装

把包安装到你实际启动的 profile 中。下文的 `<profile>` 就是该 profile 名：`dsh web` 使用 `web`，桌面应用使用 `desktop`。安装会改变 profile 组合和 Client bundle 发现，因此之后必须**重启该 profile 的 Host**。

### 方式一 —— npm（推荐）

```bash
dsh plugin --profile <profile> add dsh-ds-kanban@0.4.5
```

npm 版本由 GitHub Actions 从对应 tag 构建，并通过 npm trusted publishing 发布，附带 SLSA provenance 证明。

### 方式二 —— 发布 tarball

从 [GitHub Releases](https://github.com/Stijnus/dsh-ds-kanban/releases) 下载 `dsh-ds-kanban-<version>.tgz`，然后从本地安装：

```bash
dsh plugin --profile <profile> add ./dsh-ds-kanban-0.4.5.tgz
```

也可以直接把发布 URL 交给 pnpm：

```bash
dsh plugin --profile <profile> add https://github.com/Stijnus/dsh-ds-kanban/releases/download/v0.4.5/dsh-ds-kanban-0.4.5.tgz
```

tarball 已包含构建好的 Host 与 Client bundle，因此不需要构建许可。

### 方式三 —— 固定 git 引用

```bash
dsh plugin --profile <profile> add github:Stijnus/dsh-ds-kanban#v0.4.5
```

git 安装拉取的是源码，因此 pnpm 会运行包的 `prepare` 构建。pnpm 11+ 会先阻止该构建，直到显式允许：把 pnpm 打印的包键原样复制进 profile 的 `pnpm-workspace.yaml` 的 `allowBuilds` 映射（pnpm 10 使用 `onlyBuiltDependencies` 列表），然后重新执行 `add` 命令。固定 commit 或 tag，避免后续推送静默改变所运行的内容；并把这个允许视为在你的机器上执行该包构建的许可。

### 方式四 —— Plugins 界面（本地包）

解压发布 tarball，在解压目录中安装运行时依赖，然后在 Harness 中使用 **Plugins → Add plugin** 选择该目录：

```bash
cd <解压后的包目录>
pnpm install --prod --ignore-scripts
```

本地目录采用链接方式，pnpm 不会自动安装它的依赖；如果该目录自己的 `node_modules` 中没有 `@deepseek-ai/schemastery`，bundle 行会因 `Cannot find package '@deepseek-ai/schemastery'` 而无法激活。`--ignore-scripts` 会跳过 `prepare` 构建，因为 tarball 已包含构建好的 Host 与 Client bundle。该方式链接本地副本，而不是下载 registry 包；修改后需要重新构建并重新链接。

### 方式五 —— 插件市场索引

下面两个 format-1 索引都列出了 `dsh-ds-kanban`，可在 **插件 → 发现 → 索引源** 中添加：

```
https://raw.githubusercontent.com/Stijnus/dsh-ds-kanban/main/market-index.json
https://raw.githubusercontent.com/Stijnus/dsh-composer-predictions/main/market-index.json
```

第一个是本仓库自己的索引，第二个是全部 Stijnus 插件的汇总索引。

所有渠道安装的是同一个 bundle；选择与你 profile 的插件分发方式相符的渠道即可。

### 验证安装

1. 重启 profile（退出并重新打开桌面应用，或重启 `dsh <profile>`）。
2. 打开侧边栏面板列表。**DS 看板** 应与其它面板页一起出现，并带有清单图标。
3. 选中它。看板页打开，标题为 **DS 看板**。

如果没有出现入口，请检查 Host 启动输出中是否有失败的 `dsh-ds-kanban` bundle 行。

### 更新

用新版本重复安装，然后重启：

```bash
dsh plugin --profile <profile> add dsh-ds-kanban@0.4.5
```

profile 会精确固定 npm 版本、tarball、URL 或 git 引用，因此添加更新的规格会替换旧版本。

### 卸载

```bash
dsh plugin --profile <profile> remove dsh-ds-kanban
```

重启 profile。看板停止加载；Harness 会话、工作区和对话记录不受影响。看板偏好存放在浏览器中（见[配置](#配置)），可以单独清除。

## 快速开始

1. 从侧边栏打开 **DS 看板**。
2. 卡片会立即根据你当前的 Harness 会话出现。正在执行的任务进入 **运行中**；等待审批或回答的任务进入 **等待中**。
3. 选择 **新建任务**，选择工作区（可选预设），填写提示词并创建。真实 Harness 会话会被创建并打开。
4. 点击任意卡片可打开其底层会话。把空白卡片在 **收件箱** 和 **就绪** 之间拖动，用于安排尚未开始的工作。
5. 用 **DS 看板** 侧边栏行末尾的待处理数量发现需要你处理的任务；折叠为图标栏时显示为小圆点。

## 使用

### 看板列

每张卡片代表一个顶层 Harness 会话，按以下第一条匹配规则放置：

| 列 | 含义 |
| --- | --- |
| **收件箱** | 空白会话，没有目标、没有排队工作，也没有手动放置。这是默认落点。 |
| **就绪** | 你通过拖放手动移到此处的空白会话。 |
| **运行中** | 会话当前正在执行一轮。 |
| **等待中** | 有待处理交互——审批、提问或其它输入请求——阻塞了会话。 |
| **阻塞或失败** | 最近一次 Agent 尝试失败，或持久目标处于 `blocked` 阶段。 |
| **空闲** | 已停止但已有内容或目标的会话，或仍有排队消息的会话。 |
| **目标已完成** | 持久目标投影报告 `complete`。这并不代表审核者已验收。 |

状态优先级从高到低：

1. 等待中
2. 运行中
3. 阻塞或失败
4. 空闲（有排队工作）
5. 目标已完成
6. 空闲（非空会话或存在任意目标）
7. 收件箱 / 就绪（仅空白会话的手动放置）

自动状态始终优先于手动放置。已停止的一轮或侧边栏的未读完成提醒都不算成功。

### 卡片与操作

卡片显示标题和状态、工作区（或工作目录 / 任务 ID），以及已归档、排队消息、预设、下次模型、步骤数、Token 数、上下文用量等徽标；当 Agent 在非当前会话中停止时，还会显示「待查看」标记。当 Harness 提供数据时，目标区块还会显示目标内容、阶段、已使用轮次与上限，以及阻塞原因。

| 操作 | 方式 |
| --- | --- |
| 打开任务 | 点击卡片，或聚焦后按 <kbd>Enter</kbd>。这会打开真实 Harness 会话。 |
| 复制任务 ID | 卡片页脚的复制图标。失败时显示在看板错误横幅中。 |
| 停止当前轮次 | 任务运行时的停止图标。需要确认；排队中的工作会保留。 |
| 归档 | 未归档卡片上的归档图标。需要确认；在当前的 Client API 中是单向操作。 |
| 刷新 | 工具栏的 **刷新任务**。Agent 树刷新执行同样的列表刷新。 |
| 导出 | 工具栏的 **导出 JSON** 或 **导出 CSV**。 |

运行中的卡片若最近一次已知活动（上次提示或观测到的轮次开始）早于 **10 分钟**，会被标记为停滞。该阈值是固定的投影策略，不是可保存的偏好。待处理按钮只负责导航到会话；审批和回答仍由拥有该交互的 Harness UI 处理。

### 跟进已完成的 Agent

同时开着多个会话时，某个 Agent 在你阅读另一个会话时停下来，是最容易漏掉的情况。看板在列区上方保留 **跟进已完成的 Agent** 栏：每个「Agent 已停止、但当时不是当前会话」的会话占一行，最近完成的排在最前。

| 行内信息 | 来源 |
| --- | --- |
| 会话标题与工作区 | 会话列表与工作区投影 |
| Agent：预设，其次 provider/model | Agent 预设与模型选择投影 |
| 子 Agent 数量 | 该会话已发布的子 Agent 目录 |
| 目标内容或失败信息 | 卡片上的目标与运行时失败投影 |
| 完成时间与本次运行时长 | 本客户端根据会话列表的 `running` 标记观测 |

- 该栏覆盖整个工作区范围，**状态** 筛选或搜索都无法隐藏你尚未查看的完成记录。
- 选择一行即打开该会话。打开会话会清除提醒；看板只呈现 Harness 自己维护的提醒。
- 行会换行排成网格，不会横向滚动把内容藏起来。一次显示八行，**显示全部** 可展开其余行。
- **隐藏** / **显示** 折叠该栏，标题中的未查看数量仍会保留。
- 排序菜单中的 **最近完成** 会按同一完成时间对每一列排序。

卡片会明确标注最后一轮：运行中显示 **正在运行**，本客户端观测到停止时显示 **已完成 …**，其余情况显示 **上次提示 …**。空白卡片没有可标注的提示，因此显示 **创建于 …**。Harness 会话行上的可持久活动时间是最近一次人类提示，而不是 Agent 的最后工作，因此看板不会把它当作完成时间。**待查看** 徽标与栏中列出的卡片对应，已观测的轮次还会显示时长，例如 **运行 6 分钟**。

提醒与时长都是观测值而非持久历史：在本客户端启动之前发生的停止没有完成时间，会退回按提示时间排序。

### 筛选、排序与统计

- **搜索** 匹配任务 ID、标题、工作区标题、工作目录、预设、Provider 和模型；不区分大小写。
- **工作区** 把看板限制在一个工作区。
- **状态** 可显示全部状态、单一列或 **需要处理**。选择单一列会以可读宽度聚焦该列并隐藏其它列；**需要处理** 保留完整网格但只显示需要处理的卡片。选择 **全部状态** 可恢复未筛选的完整网格。
- **视图选项** 包含其余控件：预设或模型、排序、密度、时间戳格式、**仅活动任务**（运行中、等待中或阻塞）、**包括已归档**、**隐藏未开始的任务**，以及 **按工作区分组**。

任务在首次提示之前属于*空白*状态：没有步骤也没有 Token；如果没有目标或排队消息，它会停在收件箱或就绪列。**隐藏未开始的任务** 会从所有列中移除这些卡片，适合只监督已有内容会话的场景。该选项默认关闭，因为收件箱列依赖这些卡片。

排序方式：

| 排序 | 行为 |
| --- | --- |
| 最近活动 | 最新活动优先（默认），提示与观测到的完成都算活动。 |
| 最近完成 | 最近观测到的完成时间优先；没有观测记录的卡片按提示时间排序。 |
| 最早活动 | 最早活动优先，活动定义相同。 |
| 标题 | 按标题字母顺序。 |
| Token 用量 | Token 最多的优先；没有用量数据的任务排在最后。 |
| 上下文风险 | 最接近上下文上限的优先。 |

统计条显示可见任务、运行中任务、等待中任务、阻塞或失败任务、已完成目标、Token 总数、平均上下文用量和活动工作区。**只有可见任务/运行中/等待中/阻塞/已完成目标这几个卡片会筛选看板**；Token、上下文和工作区卡片仅用于展示。当可见卡片都没有上下文数据时，平均上下文显示 **不可用**。已完成卡片统计的是当前筛选条件下的“目标已完成”卡片，不是“今日完成”数。子 Agent 行不计入这些总量。

每列初始渲染 60 张卡片，并以每页 60 张继续显示更多。筛选和统计仍覆盖完整的匹配集合。

### 键盘与焦点

| 按键 | 操作 |
| --- | --- |
| <kbd>Tab</kbd> / <kbd>Shift</kbd> + <kbd>Tab</kbd> | 在控件间移动。 |
| 聚焦卡片时 <kbd>Enter</kbd> | 打开该任务。 |
| 聚焦卡片时 <kbd>←</kbd> / <kbd>→</kbd> | 把焦点移到下一个非空列的第一张卡片。 |
| <kbd>/</kbd> | 聚焦搜索框（焦点不在输入框或 textarea 时）。 |
| <kbd>Esc</kbd> | 关闭 **新建任务** 对话框。看板是页面，因此 Escape 不会关闭看板。 |

新建任务对话框会把 Tab 焦点限制在内部，并在关闭时把焦点还给打开它的控件。

### 新建任务

**新建任务** 对话框包含工作区、Agent 预设、标题和初始提示词。提示词必填，标题可选。工作区或预设保持默认选项时使用 Harness 默认值。预设列表只包含 Harness 公开的健康预设。

创建任务会按顺序执行真实 Harness 操作：在所选工作区创建会话、选择预设、在提供标题时重命名会话、排队初始提示词，并打开该会话。创建进行中会合并重复提交。如果后续步骤失败，对话框会报告错误，而已创建的任务仍留在看板上供恢复处理。

### 子 Agent

每张卡片汇总其会话公开的子 Agent，折叠时也显示运行数量。**显示 Agent** 展开层级；**全部 Agent**、**运行中的 Agent** 和 **等待中的 Agent** 可筛选层级，同时保留祖先路径。每行显示活动状态、单次或可继续模式，以及 **模型与用量** 折叠区，其中是 Harness 提供的详情。选择某个 Agent 会打开对应子会话；**刷新整个 Agent 树** 会刷新会话列表。

Harness `0.2.x` 只公开直接子会话，因此那里的层级只有一层。当 Host 公开嵌套 catalog 时，更深的行会在原位展开。子行始终不参与顶层筛选、统计和导出。未运行不代表成功。

### 目标与需要处理

当 Harness 提供持久目标时，卡片会显示其阶段、目标内容、已使用轮次与上限，以及阻塞说明。轮次衡量的是自动继续的用量，不是完成百分比。目标处于进行中时，会话仍可能空闲；该投影不提供自动继续是否已启用——请打开会话使用其目标控件。

**DS 看板** 侧边栏行末尾的待处理数量统计所有需要处理的顶层任务，不受看板筛选影响；折叠为图标栏时，同一状态显示为一个小圆点。原因按优先级如下：

| 原因 | 触发条件 |
| --- | --- |
| 需要审批 | 有待处理的审批交互。 |
| 等待回答 | 有待处理的提问交互。 |
| 需要输入 | 其它待处理交互类型；使用通用标签。 |
| 执行失败 | 最近一次 Agent 尝试报告错误。 |
| 任务受阻 | 处于阻塞列或目标受阻。 |
| 上下文使用率高 | 上下文用量达到或超过配置的警告阈值。 |

**需要处理** 状态筛选会在看板上显示同样的原因，但受其它筛选条件影响。

### 导出

**导出 JSON** 下载 `ds-kanban.json`；**导出 CSV** 下载 `ds-kanban.csv`。两者只包含当前筛选条件下可见的卡片，并且只包含明确允许的字段：

`id`、`title`、`workspace`、`status`、`archived`、`updatedAt`、`preset`、`provider`、`model`、`steps`、`totalTokens`、`contextPercent`

Harness 未提供时省略可选字段。JSON 为 `{ "version": 1, "exportedAt": "...", "tasks": [...] }`；CSV 为 RFC 4180 风格，含表头。导出绝不包含提示词、完整对话、工具结果、凭据、目标内容或阻塞原因。

### 语言与外观

界面跟随 Harness 语言，内置英文和中文词典。颜色、排版和控件均通过 Harness 主题 token 解析，因此明暗主题与宿主保持一致。密度可在舒适与紧凑之间切换，时间戳可在相对与绝对格式之间切换。布局可适配窄屏和移动端宽度。

## 配置

### 偏好存放位置

看板偏好是**浏览器本地**的。它们存放在 Harness Web 源下的 `localStorage` 键 `dsh-kanban:settings` 中，因此能在同一 origin 内跨页面刷新保留，但不会在浏览器或机器之间共享。如果 Harness UI 以不同的 origin（不同的 scheme、host 或端口）打开，浏览器会把它当作另一个站点并从默认值开始。它们与 Harness 会话、工作区和 profile 文件无关。

如果浏览器阻止存储（例如受限的隐私窗口），看板会显示 **偏好仅保存在内存中——Host 设置不可用。** 更改在页面生命周期内仍然生效，但刷新后重置。

插件的 Host 部分会在 Host 设置 provider 暴露 alpha 的原子 `register` 接口时尝试注册版本化的 `ds-kanban` 设置 schema。DSH 0.2.x 已用 SettingsForms 取代该 provider，不再提供这个接口，因此这里会跳过注册。`0.2.x` Client 同样没有绑定 Host 设置的通道；从 Host 读取偏好属于未来能力，不是当前的数据来源。已存数据按版本 1 校验：格式错误的 JSON、未知版本、非法列值、非法枚举、错误类型或超出范围的阈值都会被拒绝并改用默认值。被拒绝的数据在下一次成功写入前不会被重写。

### 我的插件页面与版本检查

DS Kanban 通过以 `dsh-ds-kanban` 为键的 `plugins.bundle.config` slot，为 **我的插件 → DS 看板** 提供真正的 **设置** 标签页。它编辑看板筛选与视图选项使用的同一份浏览器本地 `dsh-kanban:settings` 记录，因此任一处修改都会立即反映到另一处。该标签页包含排序、密度、时间戳、按工作区分组、工作区/状态/预设筛选、仅活动/已归档/空白任务开关，以及上下文警告阈值；阈值在看板中没有控件，通常在此设置。浏览器只能使用内存时，标签页会说明状态。

插件页面原生的右侧版本栏只列出从 registry 安装的 bundle 版本；`link:` 副本只显示当前版本、代码来源与包名。DS Kanban 通过 `plugins.bundle.settings` 列表 slot 以及挂载到 `[data-plugin-detail="dsh-ds-kanban"] [data-package-info]` 的 react-dom portal，在这些原生信息下方提供 **最新发布** 卡片。卡片显示状态（已是最新版本、有新版本、领先于 npm 版本、尚未发布到 npm、无法检查更新或无法比较版本）、上次检查的本地时间、**最新版本**（上方原生栏已显示当前版本）以及 **重新检查** 按钮。存在新版本时会链接到 GitHub release，并说明此链接副本应从 git 检出更新。版本卡片只出现在右侧栏中，设置标签页与主栏不会重复显示它。

卡片请求 Host 仅限 owner 的 `GET /ds-kanban/version` 路由。Host 从本包的 `package.json` 读取名称和版本，依次向 `registry.npmjs.org` 与 `registry.npmmirror.com` 查询 `latest` dist-tag，成功结果缓存五分钟，并接受 `?refresh=1` 以支持 **重新检查**；registry 失败会返回状态载荷而不是 HTTP 错误。路由通过 WebServer 的 peer（旧 Host 则通过 `Connection.admit()`）认证，要求 owner 身份，并对非 GET 方法返回 `405`。`lib/version-check.js` 是与其等价的零依赖辅助模块，由 `src/version-check.ts` 构建生成。

### 设置参考

设置可在看板中或 **我的插件 → DS 看板 → 设置** 中修改。下表中的值就是已存记录接受的值。

| 字段 | 修改位置 | 取值 | 默认值 | 作用 |
| --- | --- | --- | --- | --- |
| `workspace` | 工作区筛选 | 工作区 id，或 `""` | `""` | 把看板限制在一个工作区。 |
| `status` | 状态筛选或状态卡片 | `""`、`attention`、`inbox`、`ready`、`running`、`waiting`、`blocked`、`idle`、`done` | `""` | 按列或按需要处理筛选。单一列值会聚焦该列。 |
| `presetModel` | 视图选项 → 预设或模型 | 预设、Provider 或模型字符串，或 `""` | `""` | 按预设、Provider 或模型精确匹配卡片。 |
| `manual` | 在收件箱与就绪之间拖放 | 会话 id → `inbox` \| `ready` 的记录 | `{}` | 空白会话的手动放置。自动状态会覆盖它。 |
| `activeOnly` | 视图选项 → 仅活动任务 | `true` / `false` | `false` | 只保留运行中、等待中和阻塞或失败的卡片。 |
| `includeArchived` | 视图选项 → 包括已归档 | `true` / `false` | `false` | 显示已归档会话及其徽标。 |
| `hideBlank` | 视图选项 → 隐藏未开始的任务 | `true` / `false` | `false` | 从所有列隐藏空白会话（尚无提示、步骤或 Token）。 |
| `groupByWorkspace` | 视图选项 → 按工作区分组 | `true` / `false` | `false` | 按工作区渲染分组区块；筛选先于分组。 |
| `sort` | 视图选项 → 排序 | `recent`、`oldest`、`title`、`tokens`、`risk` | `recent` | 每组内的卡片顺序。 |
| `density` | 视图选项 → 密度 | `compact`、`comfortable` | `comfortable` | 卡片与列间距。 |
| `timeMode` | 视图选项 → 时间戳 | `relative`、`absolute` | `relative` | 最近活动的显示格式。 |
| `contextWarningPercent` | 我的插件 → 设置（看板无控件） | 整数 `1`–`100` | `80` | 警告色调、上下文待处理以及需要处理筛选的阈值。 |
| `version` | 仅修改存储记录 | `1` | `1` | 设置格式版本。未知版本会被拒绝。 |

搜索文本和 10 分钟停滞阈值不会持久化；每列 60 张的页大小是布局常量。

### 编辑或重置已存偏好

在 Harness 页面打开浏览器开发者控制台。要修改某个值，请把它合并进完整记录后刷新。从默认值开始可以确保在从未保存过偏好的浏览器中记录仍然有效：

```js
const key = 'dsh-kanban:settings'
const defaults = {
  version: 1, manual: {}, workspace: '', status: '', presetModel: '',
  activeOnly: false, includeArchived: false, hideBlank: false, groupByWorkspace: false,
  sort: 'recent', density: 'comfortable', timeMode: 'relative',
  contextWarningPercent: 80,
}
const settings = { ...defaults, ...JSON.parse(localStorage.getItem(key) ?? '{}') }
settings.contextWarningPercent = 70
localStorage.setItem(key, JSON.stringify(settings))
location.reload()
```

完整默认记录示例：

```json
{
  "version": 1,
  "manual": {},
  "workspace": "",
  "status": "",
  "presetModel": "",
  "activeOnly": false,
  "includeArchived": false,
  "hideBlank": false,
  "groupByWorkspace": false,
  "sort": "recent",
  "density": "comfortable",
  "timeMode": "relative",
  "contextWarningPercent": 80
}
```

要重置所有看板偏好，删除该键并刷新：

```js
localStorage.removeItem('dsh-kanban:settings')
location.reload()
```

已不存在会话的手动放置记录无害；它们会被忽略，也可以从记录中删除。

## 开发

### 环境准备

```bash
pnpm install
pnpm build
pnpm typecheck
pnpm test
```

`pnpm test` 会读取已构建的 Client 产物，因此在干净 checkout 上要先构建再测试。CI 会把 typecheck、build 和 test 作为独立步骤执行。

### 脚本

| 命令 | 作用 |
| --- | --- |
| `pnpm build` | 运行 `tsdown`：输出 Host ESM 入口（`lib/index.js`、`lib/index.d.ts`、`lib/version-check.js`、`lib/version-check.d.ts`）和浏览器 bundle（`lib/client.js` 及 source map），后者包装为 `window.__ModuleLoader__` 格式。 |
| `pnpm typecheck` | 运行 `tsc --noEmit`。 |
| `pnpm test` | 运行 Vitest 套件。默认环境为 Node；`.client` 规格按文件启用 jsdom。 |
| `pnpm exec vitest` | 开发时以 watch 模式运行 Vitest。 |
| `pnpm exec vitest bench --run tests/runtime.bench.ts` | 测量 1,000 个会话、20 个活动 Agent 时的运行状态发布性能；不包含 React 渲染或网络传输。 |
| `pnpm pack:check` | 把可发布 tarball 打包到 `.artifacts/`。 |
| `pnpm prepare` | 自动运行构建；git 安装也会执行它。 |

### 项目结构

```text
src/
├── index.ts              Host 半：设置 schema + 仅限 owner 的版本路由
├── manifest.ts           共享包名、仓库 URL 与版本端点
├── version-check.ts      零依赖的 npm dist-tag 查询与 semver 比较
├── settings.ts           共享设置类型、默认值与解码器
├── settings-schema.ts    Host 校验 schema（Schemastery）
└── client/
    ├── index.ts          Client 入口：外壳与我的插件 slot 注册
    ├── KanbanBoard.tsx   看板页、卡片、列、筛选、新建任务对话框
    ├── settings-panel.tsx 基于本地设置作用域的我的插件设置标签页
    ├── version-info.tsx  最新发布右侧栏卡片与 react-dom portal
    ├── board.ts          纯投影、筛选、排序、统计
    ├── runtime.ts        每会话生命周期订阅
    ├── completion.ts     观测到的轮次边界（用于跟进与时长）
    ├── local-settings.ts 浏览器本地设置作用域
    ├── AgentTree.tsx     折叠统计与可展开层级
    ├── AgentList.tsx     子 Agent 行与导航
    ├── actions.ts        合并重复提交的任务创建
    ├── export.ts         JSON/CSV 允许列表导出
    ├── locales.ts        英文与中文字典
    ├── styles.ts         基于主题 token 的样式表
    ├── icons.tsx         内置的 Harness 风格图标
    └── PanelIcon.tsx     侧边栏标记与待处理数量
tests/                    Vitest 规格、jsdom 组件测试、运行状态基准
cordis.patch.yml          Bundle patch：插入 Host 插件行
```

`package.json` 声明 `dsh.bundle.patch`，使包成为 bundle；`dsh.client` 声明 Web Client bundle 及其注入服务。`lib/` 是生成产物，不提交到仓库。

### 实现方式

- **没有第二份任务存储。** `board.ts` 从权威 Session 列表、Workspace 快照、待处理交互状态、每会话运行状态 face，以及可选投影（目标、模型、Token 用量、上下文压力）生成卡片；它从不写入这些事实。
- **三个外壳贡献项与两个插件页贡献项。** Client 注册一个 `sidebar.panellist` 项（清单图标）、与之匹配的 `sidebar.panellist.trailing` 待处理数量，以及一个 `main` 页面（看板）。展开时数量位于行末尾，折叠为图标栏时显示为小圆点，因此不会遮住图标。页面渲染在外壳的 slot 位置而不是覆盖外壳，因此侧边栏和外壳导航仍然可用。在插件页上还注册 `plugins.bundle.config`（设置标签页）和 `plugins.bundle.settings`（右侧栏版本卡片）。
- **仅一条 owner 版本路由，无轮询。** 所有变更复用现有已认证 Harness 服务：会话 create/retain/rename/prompt/cancel、`uiWorkspace` 导航、工作区归档、Agent 预设选择和会话刷新。Host 只增加尽力而为的设置注册和供版本卡片使用的 `GET /ds-kanban/version`；卡片仅在挂载与点击 **重新检查** 时请求，不做轮询。
- **Harness 0.2.2 接口。** 会话选择通过 `uiWorkspace`；新建会话在创建流程配置期间被 retain；Agent catalog 来自投影值；队列长度来自待处理提交；上下文与步骤指标回退到每会话投影快照。旧版 Host 仍使用其父级寻址 catalog 映射以及 retain/队列字段。
- **生命周期拥有的资源。** 插件作用域销毁时，会移除会话订阅、slot 注册、语言词典和注入的样式表；组件订阅会释放其设置监听器。
- **纯投影、便于 memo。** 运行状态回调抑制未变化的值，不可变快照保留未受影响的条目，未变化卡片保留对象身份，使 memo 卡片跳过无关更新。
- **单一 Client 产物。** 浏览器 bundle 是供 Harness module loader 使用的 CommonJS 包装。运行时外部依赖为 `react`、`react/jsx-runtime`、`react-dom`（用于右侧栏 portal）和 `@deepseek-ai/dsh-client-store`，并有测试断言该集合，使意外外部依赖在 CI 中失败。

关于所有权和数据流，参见 [`ARCHITECTURE.md`](ARCHITECTURE.md)；威胁摘要参见 [`SECURITY.md`](SECURITY.md)。

### 测试

测试套件覆盖投影与列优先级、筛选与排序、统计、设置解码与 schema 注册、运行状态订阅身份与销毁、任务创建、导出结构与词典完整性、键盘与焦点行为、面板待处理计数、Agent 树、监督状态、semver 比较与带缓存的 npm 查询、仅限 owner 的版本路由、基于真实偏好记录的我的插件设置标签页，以及右侧栏卡片的 portal、各版本状态与刷新。浏览器 bundle 测试会读取 `lib/client.js`，拒绝已删除或意外的模块引用。

### 发布

开发在 `main` 分支进行。发布以 `vX.Y.Z` tag 标记；`release.yml` 运行检查、打包 tarball、附加到 GitHub Release，并通过 trusted publishing 将同一版本发布到 npm，附带 SLSA provenance 证明。这要求保留 `NPM_PUBLISH` 仓库变量以及 `release.yml` 的 npm trusted publisher 配置。`ci.yml` 在推送和 Pull Request 上运行 typecheck、build、test 和打包冒烟测试。两个工作流都使用 Node 24 版本的 Actions，因此自托管 Actions Runner 必须为 `2.327.1` 或更高版本；GitHub 托管 Runner 已满足该要求。

适配更新的 Harness 版本时，把 `@deepseek-ai/dsh-*` 开发依赖更新到目标快照，重新运行 typecheck/build/test，实机验证看板，并把结果作为新版本发布。

## 故障排查

| 现象 | 可能原因 | 处理 |
| --- | --- | --- |
| 侧边栏没有 **DS 看板** 入口 | 包未安装到当前 profile、Host 未重启，或 bundle 行加载失败。 | 用 `dsh plugin --profile <profile> why dsh-ds-kanban` 确认 profile，重启 profile，并检查 Host 启动输出中是否有失败 bundle 行。 |
| 有入口但页面空白 | Client bundle 过期，或 Harness Client API 不匹配。 | 重新安装匹配的发布 tarball，重启，并检查浏览器控制台的 module-loader 错误。 |
| 刷新或重启后偏好重置 | 浏览器存储被阻止，或 Harness UI 的 origin/端口与之前不同。 | 存储被阻止时看板会显示仅内存警告。允许 Harness 源使用 `localStorage`，或从之前使用的相同 URL 打开看板。 |
| **连接已断开——正在显示最后收到的任务状态。** | Harness 连接断开。 | 连接循环重连期间看板保留最后快照；恢复后选择 **刷新任务**。 |
| 筛选、归档、取消、复制或刷新失败 | 连接断开或操作被拒绝。 | 查看内联错误横幅，恢复连接后重试。 |
| 任务看起来缺失 | 筛选、工作区选择、**仅活动任务**、**包括已归档** 或 **隐藏未开始的任务** 隐藏了它们。 | 清除筛选，选择 **全部状态** / **所有工作区**，并关闭隐藏选项。 |
| 某列显示的卡片少于实际数量 | 列按 60 张分页。 | 使用 **显示更多**；筛选和统计已覆盖全部匹配卡片。 |
| 指标或操作缺失 | Harness 未公开该数据或操作。 | 参见[限制与不可用数据](#限制与不可用数据)。不支持的值会被省略，绝不合成。 |
| 新建任务报错但出现了任务 | 会话创建成功，后续步骤失败。 | 打开已创建会话，在其中完成预设、标题或提示词设置。 |
| Agent 层级只有一层 | Harness `0.2.x` 只公开直接子 catalog。 | 属于预期行为。只有公开嵌套 catalog 的 Host 才会显示更深行。 |
| 升级后 Client loader 失败 | 构建产物与已安装版本不匹配。 | 安装匹配的发布 tarball 并重启；源码安装则运行 `pnpm build` 和 `pnpm test`。 |

## 安全与隐私

插件不创建 WebSocket 端点，不启动服务器，不执行浏览器提供的 shell 命令，也不发送遥测。它唯一的 HTTP 端点是需要 owner 认证的 `GET /ds-kanban/version`，用于向 npm registry 查询包的 `latest` dist-tag 并返回版本比较结果，不会发送会话或 profile 数据。它读取列表摘要和轻量生命周期/投影状态——包括可用时的目标内容与阻塞说明——但不会请求消息内容、提示词、完整对话、凭据、附件字节、工具结果负载或工作区文件。导出使用固定的摘要允许列表；目标文本只在本地显示，不进入导出。归档和取消需要显式确认，插件不提供删除操作。生命周期销毁会移除注册、订阅、词典和注入的样式表。

完整威胁与数据摘要见 [`SECURITY.md`](SECURITY.md)。

## 限制与不可用数据

- **Harness API 缺口。** 当前 Client API 不提供权威成本、任务开始/运行历史、持久完成时间戳、工具调用总数、Git 分支/worktree、变更文件数、简短最终结果摘要、置顶/取消置顶或取消归档。因此 DS Kanban 不提供成本或运行时间排序，并省略这些指标而不是合成它们。
- **完成统计。** 已完成统计计算的是当前筛选条件下的“目标已完成”卡片，不是每日完成数。
- **观测到的完成时间。** Harness 不提供可持久的「Agent 完成时间」。跟进栏的顺序、经过时间与运行时长都是本客户端在运行期间的观测：不会存储、不会跨重启保留，也绝不会声称客户端未观测到的完成。
- **归档在受支持的 Client API 中是单向的。** 已归档任务只有开启 **包括已归档** 时才可见。
- **仅顶层范围。** 看板投影顶层会话。子 Agent 行不参与筛选、统计和导出。
- **0.2.x 仅直接子 Agent。** 当前 Harness 只公开直接子 catalog，因此不显示更深层祖先。
- **固定策略常量。** 运行中卡片 10 分钟无活动即标记停滞，列按 60 张分页。
- **不轮询。** 看板通过实时订阅和重连循环更新。仅有一个用于显示的一分钟定时器，用来刷新相对时间与停滞阈值，不执行任何 I/O 或后台刷新。
- **模型标签。** 卡片显示的是 *下次* 模型选择，不一定是上一个请求实际使用的模型。
- **目标语义。** 目标进行中并不证明自动继续已启用，目标已完成也不代表编辑验收。
- **偏好** 存放在浏览器本地，不与 Harness profile 或跨机器同步。
- **没有审批权限。** 待处理操作只负责导航；审批和回答仍属于拥有该交互的 Harness UI。
- **任务控制有限。** 没有删除、重试或重新运行控件；归档是退役任务的唯一方式。

## 模型体验

无。DS Kanban 是面向操作者的 Client 投影，不增加模型可见工具、提示词内容或请求输入。

## 参与贡献

欢迎在 [github.com/Stijnus/dsh-ds-kanban](https://github.com/Stijnus/dsh-ds-kanban) 提交 Issue 和 Pull Request。提交前请运行：

```bash
pnpm install
pnpm typecheck
pnpm build
pnpm test
```

保持与 Harness Web `0.2.x` Client 接口兼容，为行为变更补充测试，并说明你验证所用的 Harness 版本。报告缺陷时请附上 Harness 版本、插件版本、浏览器、复现步骤和控制台输出。

## 许可证

[MIT](LICENSE) © 2026 Stijnus

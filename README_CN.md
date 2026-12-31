<div align="center">

# 🎯 Easy Prompt

<img src="icons/icon128.png" alt="Easy Prompt Logo" width="128" height="128">

一个强大的浏览器扩展，帮助您保存和快速重用各种 AI 平台的提示词（Prompts）。

[![GitHub release](https://img.shields.io/github/v/release/shalom-lab/easy-prompt?color=brightgreen)](https://github.com/shalom-lab/easy-prompt/releases)
[![GitHub stars](https://img.shields.io/github/stars/shalom-lab/easy-prompt?style=social)](https://github.com/shalom-lab/easy-prompt/stargazers)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](https://spdx.org/licenses/MIT.html)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](https://github.com/shalom-lab/easy-prompt/pulls)

[Chrome 网上应用店](https://chromewebstore.google.com/detail/easy-prompt/bnmkcmfcfogkjphiokihhgidegkplpak) · [介绍页](https://shalom-lab.github.io/easy-prompt/) · 支持 11 种语言 | [English](README.md) | [中文](README_CN.md)

</div>

[![Easy prompt](chrome-web-store/promo-marquee-1400x560.png)](https://shalom-lab.github.io/easy-prompt/)

> 💡 访问 [Prompt Hub](https://shalom-lab.github.io/awesome-prompt/)，发现社区精选提示词，管理个人提示词库，分享喜欢的作品。

官网首次访问时自动匹配浏览器语言并保存到本机，手动切换后沿用新选择。分享链接指定的语言只影响本次打开。

## 用 Easy Prompt 同步到 Awesome Prompt

在 [Prompt Hub](https://shalom-lab.github.io/awesome-prompt/) 中无需登录即可浏览「精选提示词」。选中提示词后，导出 JSON，再到 [Easy Prompt 插件](https://github.com/shalom-lab/easy-prompt) 中选择 **Import → Confirm**。

在插件 **Settings → Prompt Hub URL** 填写可信的 HTTPS 地址，例如自己 Fork 后部署的 GitHub Pages 网址。按回车或移开焦点自动保存到本机，点 **Reset** 恢复默认地址。更改链接不影响 GitHub 同步，插件不会将 Token 传给目标网站。

### 分类和标签

在 **Settings → Categories** 中每行填写一个分类，自动保存到本机，忽略空行和重复项。默认选项为「未分类」。双击提示词，在 **Category** 下拉框选择分类后保存。移除分类选项不会修改已有提示词。

在插件 **Tags** 输入框按空格生成标签，每条最多输入 3 个，重复标签只计算一次。点击 × 或在空输入框按退格移除。最后一个标签也可直接保存。网页或文件导入的更多标签会保留。

在 Awesome Prompt 的「我的提示词」点击 **编辑提示词**。输入分类，标签用空格分隔，按回车添加。多选后点击 **整理**，只勾选要统一替换的字段。保存需要私有仓库的 Contents 写权限。分类、标签和钉住状态可以组合筛选。投稿前请逐条检查将要公开的标签。

私有库和插件完整导出使用同一种记录格式。

```json
[{"text":"整理会议记录","pinned":true,"category":"办公","tags":["工作","会议纪要"]}]
```

- 只使用这四个字段，不迁移旧版注释。缺失标签时按空列表处理。
- 精选提示词与私有库共用 `text`、`category`、`tags`。从网页直接添加到私有库的副本默认未钉住、未收藏。个人状态 `pinned`、`favorite` 及可选的收藏同步时间戳 `favoriteUpdatedAt` 仅用于私有数据。
- 正文和钉住状态相同即视为同一记录。自动上传追加新记录并合并星标变更。已同步的提示词请在网页整理分类和标签，然后在插件点 **Pull to local**，以远端的分类和标签更新本地。

<a name="github-sync"></a>

### 连接个人提示词库（BYOK）

1. 在 GitHub 新建一个**私有仓库**，名称自定，建议勾选创建 README。不要把凭据写进仓库。
2. [创建细粒度 Token](https://github.com/settings/personal-access-tokens/new)，只授权该数据仓库。插件需要 **Contents → Read and write**，建议给网页单独创建 **Contents → Read-only** 的 Token。
3. 打开插件 **Settings → GitHub sync**，输入 `owner/repo` 或 GitHub 仓库链接和插件 Token。选择 **Pinned**（默认，仅钉住）、**Unpinned**（仅未钉住）或 **All**（全部），点击 **Save & sync**，允许访问 GitHub API。
4. **任选一种方式打开 Awesome Prompt。**
   - **方式一 · 使用[作者的站点](https://shalom-lab.github.io/awesome-prompt/)**。直接点击插件工具栏的 **Prompt Hub**，无需部署。
   - **方式二 · 部署自己的站点**。[Fork awesome-prompt](https://github.com/shalom-lab/awesome-prompt/fork) 并保留仓库名。在 Fork 的 **Actions** 中启用工作流，到 **Settings → Pages → Build and deployment** 将 **Source** 设为 **GitHub Actions**。进入 **Actions → Deploy to GitHub Pages → Run workflow**，选择 `main` 并运行。成功后，将 **Settings → Pages** 显示的网址（通常是 `https://你的用户名.github.io/awesome-prompt/`）填入插件 **Settings → Prompt Hub URL**。部署无需 Token，私有提示词和 Token 都不要放进公开 Fork。
5. **连接并验证**。打开所选站点，点击顶部设置齿轮，填写**第 1 步创建的私有数据仓库**和网页只读 Token，点击 **保存并连接**。在「我的提示词」点刷新，核对上传范围内的提示词是否出现。需要恢复部分提示词时，勾选后导出，再到插件点 **Import → Confirm**。

仓库地址格式正确后，点击右侧 GitHub 图标即可在新标签页打开仓库。可以先填仓库，再离开弹窗去复制 Token。未提交的仓库、Token 和上传范围暂存在扩展会话中，保存成功、关闭同步或重启浏览器后清除草稿。后台同步只使用已保存的配置。同一仓库的 Token 留空会沿用已保存的值。

插件默认仅保存在本地。开启后，本地修改会在后台合并上传，通常约 1 秒后开始。自动同步遇到网络中断或服务端临时错误会在约 5 分钟后重试。可在设置中查看状态或手动重试。

**增量合并**使用默认分支上的单个文件 `easy-prompts-data/prompts.json`（上限 1 MB）。上传追加所选范围内缺少的记录，并按更新时间合并星标。保存配置后，点击 **Pull to local** 会拉取全部远端记录，追加本地缺少的记录，并更新匹配记录的分类和标签。修改正文或切换钉住状态会保留新旧版本，删除和缩小同步范围不会清理另一端。远端删除仅在 Awesome Prompt 的 BYOK 私有库中手动确认。再次拉取可能恢复曾在本地删除的记录。

插件 Token 保存在扩展本地存储中，未单独加密。在插件弹窗的设置中关闭 **GitHub sync** 开关可清除凭据。网页凭据另存在浏览器 localStorage，同源脚本可读取。请在网页「设置」中清除。两端直接访问 GitHub。关闭同步不会删除远端文件，旧版本仍保留在 Git 历史中。

## 💻️ 用户界面

### 保存提示词
![Save Prompts](chrome-web-store/screenshot-01-1280x800.png)

### 插入提示词
![Insert Prompts](chrome-web-store/screenshot-04-1280x800.png)

### 管理提示词
![Manage Prompts](chrome-web-store/screenshot-03-1280x800.png)

## ✨ 功能特点

### 🚀 多平台支持
- ChatGPT
- Claude
- Gemini
- DeepSeek
- DALL·E
- MidJourney
- Bing AI
- Jasper
- Runway
- LLaMA
- Grok
- 等更多...

### 💾 智能管理
- 一键保存提示词
- 快速插入使用

### ⚡ 效率提升
- 右键菜单快捷访问
- 剪贴板集成

## 🔧 安装说明

<details open>
<summary><b>Chrome 网上应用店（推荐）</b></summary>

1. 访问 [Chrome 网上应用店](https://chromewebstore.google.com/detail/easy-prompt/bnmkcmfcfogkjphiokihhgidegkplpak)
2. 点击"添加至 Chrome"
3. 确认安装
</details>

<details>
<summary><b>Chrome / Edge / 360浏览器（手动安装）</b></summary>

1. 从 [Releases](https://github.com/shalom-lab/easy-prompt/releases) 下载 `chromium-<版本号>.zip`
2. 解压文件
3. 打开浏览器，访问 `chrome://extensions/` 或 `edge://extensions/`
4. 在右上角开启"开发者模式"
5. 点击"加载已解压的扩展程序"
6. 选择解压后的文件夹
</details>

<details>
<summary><b>Firefox 火狐浏览器</b></summary>

1. 从 [Releases](https://github.com/shalom-lab/easy-prompt/releases) 下载 `firefox-<版本号>.zip`
2. 在 Firefox 中访问 `about:debugging`
3. 点击左侧栏的"此 Firefox"
4. 点击"临时载入附加组件"
5. 直接选择下载的 ZIP 文件
</details>

## 📖 使用方法

- **提示词库**　在弹窗中点击搜索框右侧的筛选按钮，选择 **Open library**，在新标签页打开本地卡片库。点击卡片，在居中弹窗中查看或编辑。关闭弹窗后，卡片布局、筛选条件和浏览位置保持不变。按 Ctrl + Enter（macOS 用 ⌘ + Enter）保存。这里和弹窗共享同一份数据。按 `/` 搜索，可组合分类、收藏和钉住状态筛选。清除筛选后可拖动卡片左上角的手柄排序。删除、导入和放弃修改前都会要求确认。
- **保存**　在网页上选中文字，右键选择 **Save to Easy Prompt**。也可以打开弹窗，填写正文和可选标签，点击 **Add** 或按 Ctrl + Enter（macOS 上可用 ⌘ + Enter）。
- **插入**　新记录默认只作笔记。点击图钉后，在网页可编辑文本框内右键，选择 **Insert Prompt** 和对应条目。未钉住的内容仍可复制。
- **最近使用**　**Insert Prompt** 顶部用 🕘 标出最近成功插入的 5 条提示词，重复使用会移到最前。**Settings → Show last 5 inserts at the top** 默认开启，关闭后隐藏并暂停记录，再次开启可恢复原来的列表。记录只在本机保存，不参与导出或 GitHub 同步。
- **按分类插入**　在 **Settings** 开启 **Group Insert Prompt by category**（默认关闭）。右键菜单会多一层分类，例如 **Insert Prompt → 工作 → 会议纪要**。分类按已钉住的提示词首次出现的顺序排列，空分类归入「未分类」。
- **搜索插入**　点击网页输入框，按快捷键或右键选择 **Insert Prompt → Search…**，按正文、分类或标签查找已钉住的提示词。点击结果，或用 ↑ ↓ 选择并按 Enter 插入，按 Esc 取消。
- **更改快捷键**　建议的默认组合是 **Alt + P**。在 **Settings → Search and insert** 点击当前按键或 **Not assigned**，进入浏览器的扩展快捷键页。找到 **Easy Prompt → Search and insert a pinned prompt**，录入未占用的组合。Chrome 也可以直接打开 `chrome://extensions/shortcuts`。
- **收藏**　点击列表或编辑框的星标。**Favorites only** 可与 **All / Pinned / Unpinned** 组合。收藏不改变钉住状态或上传范围。
- **管理**　点击 **Import** 左侧的眼睛图标可收起或展开输入区。搜索正文、分类或标签。点击搜索框右侧的筛选按钮，可按钉住状态筛选或进入多选。清空搜索、关闭仅收藏并选 **All** 后可以拖动排序。双击内容可编辑。
- **批量删除**　点击筛选右侧的多选图标，用 **Select all** 全选当前结果，用 **Unselect all** 取消全选。部分选中时点 **Clear** 可清空选择。搜索或筛选时，隐藏的记录会取消选中。按 Delete 预览，按 Enter 确认或 Esc 取消。单条记录也可以点击正文后按 Delete。
- **备份**　**Export** 导出本地 JSON 文件。**Import** 支持字符串数组和包含 `text`、`category`、`tags`、`pinned` 的对象数组。导入时缺少 `pinned` 仍默认钉住。旧版 `prompt` / `keywords` 导出文件也能读取。点击 **Confirm** 合并导入，保留已有记录，跳过正文和钉住状态都相同的条目。点击 **Cancel** 取消导入。
- **网站权限**　工具栏里的齿轮可管理所有网站访问权限。通常可保持关闭。只有网页右键插入失败时才考虑开启。保存、复制和导出均无需此权限。

## 本地开发

使用 Node.js 22 或更高版本。运行 `npm test` 检查代码，运行 `npm run build` 在 `dist/` 生成两个浏览器的 ZIP 包。Windows 使用系统自带的 tar，其他平台需要 zip。开发时可在 Chromium 中直接加载项目目录。

可选的浏览器测试使用独立的 Chromium 临时配置。运行 `npm install --no-save playwright` 和 `npx playwright install chromium` 后执行 `npm run test:browser`。如果已有可加载扩展的 Chromium，可以用 `CHROMIUM_PATH` 指定其可执行文件，跳过浏览器下载。

## 🔒 隐私说明

- 默认仅在本地保存。开启同步后，选定范围的正文、标签、分类、星标状态和钉住状态会上传到指定的 GitHub 私有仓库。
- 最小化权限
- 开源透明

## 🤝 贡献指南

欢迎提交贡献！以下是参与方式：

1. Fork 这个仓库
2. 创建您的特性分支 (`git checkout -b feature/AmazingFeature`)
3. 提交您的修改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 创建一个 Pull Request

## 📄 开源协议

本项目采用 [MIT 许可证](https://spdx.org/licenses/MIT.html)

## 📞 联系方式

- 项目主页：https://github.com/shalom-lab/easy-prompt
- 问题反馈：请在 GitHub Issues 中提交

---

<div align="center">

如果您觉得这个项目有帮助，请给我们一个 ⭐️ Star！

</div>

<div align="center">

# 🎯 Easy Prompt

<img src="icons/icon128.png" alt="Easy Prompt Logo" width="128" height="128">

一个强大的浏览器扩展，帮助您保存和快速重用各种 AI 平台的提示词（Prompts）。

[![GitHub release](https://img.shields.io/github/v/release/shalom-lab/easy-prompt?color=brightgreen)](https://github.com/shalom-lab/easy-prompt/releases)
[![GitHub stars](https://img.shields.io/github/stars/shalom-lab/easy-prompt?style=social)](https://github.com/shalom-lab/easy-prompt/stargazers)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](https://spdx.org/licenses/MIT.html)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](https://github.com/shalom-lab/easy-prompt/pulls)

[English](README.md) | [中文](README_CN.md)

</div>

![Easy prompt](images/promotional_tile_large.png)

> 💡 **寻找优质提示词？**  
> 访问 [Awesome Prompt 提示词市场](https://shalom-lab.github.io/awesome-prompt/) 发现、分享和使用来自社区的精选提示词！

## 💻️ 用户界面

### 保存提示词
![Save Prompts](images/save-prompt.gif)

### 插入提示词
![Insert Prompts](images/insert-prompt.gif)

### 管理提示词
![Manage Prompts](images/manage-prompt.gif)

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

1. 访问 [Chrome 网上应用店](https://chromewebstore.google.com/detail/bnmkcmfcfogkjphiokihhgidegkplpak?utm_source=item-share-cb)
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

- **保存**　在网页上选中文字，右键选择 **Save to Easy Prompt**。也可以打开弹窗，填写正文和可选备注，点击 **Add** 或按 Ctrl + Enter（macOS 上可用 ⌘ + Enter）。
- **插入**　新记录默认只作笔记。点击图钉后，在网页可编辑文本框内右键，选择 **Insert Prompt** 和对应条目。未钉住的内容仍可复制。
- **管理**　点击 **Import** 左侧的眼睛图标可收起或展开输入区。搜索正文或备注。鼠标移入搜索栏或按 Tab 可显示筛选和多选按钮。清空搜索并选 **All** 后可以拖动排序。双击内容可编辑。
- **批量删除**　点击筛选右侧的多选图标，用 **Select all** 全选当前结果，用 **Unselect all** 取消全选。部分选中时点 **Clear** 可清空选择。搜索或筛选时，隐藏的记录会取消选中。按 Delete 预览，按 Enter 确认或 Esc 取消。单条记录也可以点击正文后按 Delete。
- **备份**　**Export** 导出本地 JSON 文件。**Import** 支持字符串数组和包含 `text`、`remark`、`pinned` 的对象数组。旧格式缺少 `pinned` 时默认钉住。**Append** 保留现有记录，跳过正文、备注和图钉状态都相同的新条目。**Replace** 用文件完整替换列表，请先备份。
- **网站权限**　工具栏里的齿轮可管理所有网站访问权限。通常可保持关闭。只有网页右键插入失败时才考虑开启。保存、复制和导出均无需此权限。

## 本地开发

使用 Node.js 22 或更高版本。运行 `npm test` 检查代码，运行 `npm run build` 在 `dist/` 生成两个浏览器的 ZIP 包。Windows 使用系统自带的 tar，其他平台需要 zip。开发时可在 Chromium 中直接加载项目目录。

可选的浏览器测试使用独立的 Chromium 临时配置。运行 `npm install --no-save playwright` 和 `npx playwright install chromium` 后执行 `npm run test:browser`。如果已有可加载扩展的 Chromium，可以用 `CHROMIUM_PATH` 指定其可执行文件，跳过浏览器下载。

## 🔒 隐私说明

- 所有数据本地存储
- 不上传服务器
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

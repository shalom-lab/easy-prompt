<div align="center">

# 🎯 Easy Prompt

<img src="icons/icon128.png" alt="Easy Prompt Logo" width="128" height="128">

A powerful browser extension that helps you save and quickly reuse prompts across various AI platforms.

[![GitHub release](https://img.shields.io/github/v/release/shalom-lab/easy-prompt?color=brightgreen)](https://github.com/shalom-lab/easy-prompt/releases)
[![GitHub stars](https://img.shields.io/github/stars/shalom-lab/easy-prompt?style=social)](https://github.com/shalom-lab/easy-prompt/stargazers)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](https://spdx.org/licenses/MIT.html)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](https://github.com/shalom-lab/easy-prompt/pulls)

[English](README.md) | [中文](README_CN.md)

</div>

> 💡 **Looking for amazing prompts?**  
> Visit our [Awesome Prompt Market](https://shalom-lab.github.io/awesome-prompt/) to discover, share and use curated prompts from the community!

![Easy prompt](images/promotional_tile_large.png)

## 💻️ UI

### Save Prompts
![Save Prompts](images/save-prompt.gif)

### Insert Prompts
![Insert Prompts](images/insert-prompt.gif)

### Manage Prompts
![Manage Prompts](images/manage-prompt.gif)

## ✨ Features

### 🚀 Multi-Platform Support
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
- And more...

### 💾 Smart Management
- One-click prompt saving
- Quick prompt insertion

### ⚡ Efficiency Boost
- Right-click menu access
- Clipboard integration

## 🔧 Installation

<details open>
<summary><b>Chrome Web Store (Recommended)</b></summary>

1. Visit the [Chrome Web Store](https://chromewebstore.google.com/detail/bnmkcmfcfogkjphiokihhgidegkplpak?utm_source=item-share-cb)
2. Click "Add to Chrome"
3. Confirm the installation
</details>

<details>
<summary><b>Chrome / Edge / 360 Browser (Manual Installation)</b></summary>

1. Download `chromium-<version>.zip` from [Releases](https://github.com/shalom-lab/easy-prompt/releases)
2. Unzip the file
3. Open Chrome/Edge, go to `chrome://extensions/` or `edge://extensions/`
4. Enable "Developer mode" in the top right corner
5. Click "Load unpacked" button
6. Select the unzipped folder
</details>

<details>
<summary><b>Firefox</b></summary>

1. Download `firefox-<version>.zip` from [Releases](https://github.com/shalom-lab/easy-prompt/releases)
2. Open `about:debugging` and select **This Firefox**.
3. Choose **Load Temporary Add-on** and select the downloaded ZIP.
</details>

## Usage

- **Save** selected text with **Save to Easy Prompt** in the context menu. In the popup, enter a prompt and an optional remark, then click **Add** or press Ctrl + Enter (⌘ + Enter on macOS).
- **Insert** a pinned prompt by right-clicking an editable text box and choosing **Insert Prompt**. New entries start unpinned. Click the pin to enable insertion or use the copy button for any entry.
- **Manage** the list by searching text or remarks. Hover over the search bar or use Tab to reveal the pin filter and multi-select controls. Clear search and select **All** to reorder by dragging. Double-click a prompt to edit it. Click the eye icon to the left of **Import** to toggle the input area.
- **Delete** one prompt by clicking its text and pressing Delete. For multiple prompts, use the checklist beside the filter, then use **Select all** or **Unselect all** for the visible results. **Clear** resets a partial selection. Changing the search or filter clears hidden selections. Press Delete to preview, then Enter to confirm or Esc to cancel.
- **Back up** with **Export**. **Import** reads a JSON array of strings or objects with `text`, `remark` and `pinned`. Legacy entries without `pinned` are pinned by default. **Append** skips exact matches across all three fields and keeps all existing entries. **Replace** overwrites the entire list, so export a backup first.

Prompts are stored locally. The gear opens **Settings**. Leave **Access to all sites** off unless right-click insertion fails. Saving, copying and exporting work without it.

## Local development

Use Node.js 22 or newer. Run `npm test` for checks and `npm run build` for both ZIPs under `dist/`. Packaging uses the system tar on Windows and zip elsewhere. Chromium can also load this project directory as an unpacked extension.

The optional browser checks use a temporary Chromium profile. Run `npm install --no-save playwright`, then `npx playwright install chromium` and `npm run test:browser`. To use an existing Chromium build with extension support, set `CHROMIUM_PATH` to its executable instead of downloading the browser.

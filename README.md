<div align="center">

# 🎯 Easy Prompt

<img src="icons/icon128.png" alt="Easy Prompt Logo" width="128" height="128">

A powerful browser extension that helps you save and quickly reuse prompts across various AI platforms.

[![GitHub release](https://img.shields.io/github/v/release/shalom-lab/easy-prompt?color=brightgreen)](https://github.com/shalom-lab/easy-prompt/releases)
[![GitHub stars](https://img.shields.io/github/stars/shalom-lab/easy-prompt?style=social)](https://github.com/shalom-lab/easy-prompt/stargazers)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](https://spdx.org/licenses/MIT.html)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](https://github.com/shalom-lab/easy-prompt/pulls)

[Chrome Web Store](https://chromewebstore.google.com/detail/easy-prompt/bnmkcmfcfogkjphiokihhgidegkplpak) · [Website](https://shalom-lab.github.io/easy-prompt/) · 11 languages | [English](README.md) | [中文](README_CN.md)

</div>

> 💡 Visit [Prompt Hub](https://shalom-lab.github.io/awesome-prompt/) to discover community prompts, manage your private library and share your favorites.

[![Easy prompt](chrome-web-store/promo-marquee-1400x560.png)](https://shalom-lab.github.io/easy-prompt/)

The website saves the first supported browser language locally. Switching languages updates this preference. Shared links can open in another language without changing your preference.

## Use Easy Prompt with Awesome Prompt

Browse **Featured Prompts** in [Prompt Hub](https://shalom-lab.github.io/awesome-prompt/) without signing in. Export a selection and choose **Import → Confirm** in [Easy Prompt](https://github.com/shalom-lab/easy-prompt).

In **Settings → Prompt Hub URL**, enter a trusted HTTPS address, such as your own GitHub Pages fork. Press Enter or leave the field to save locally. **Reset** restores the default. Changing the link does not change GitHub sync or send your token to the site.

### Categories and tags

In **Settings → Categories**, enter one category per line. The list saves locally, skips blank lines and duplicates, and always includes 未分类 (Uncategorized). Double-click a prompt and choose a **Category** before saving. Removing an option leaves existing prompts unchanged.

In the extension, press Space to add a tag. Enter up to three unique tags per prompt. Click × or press Backspace in the empty field to remove one. Saving includes the last tag. Extra tags from the website or imports are preserved.

In **My prompts**, choose **Edit prompt**. Enter a category, separate tags with spaces and press Enter to add them. Select several cards and choose **Organize** to replace only the checked fields. Saving requires Contents write permission for the private repository. Filter by category, tags and pin status together. Check each prompt’s tags before public submission.

The private file and full extension backups use this record format.

```json
[{"text":"Summarize the meeting","pinned":true,"category":"Office","tags":["work","notes"]}]
```

- Only these four fields are used. Older annotations are not migrated. Missing tags default to an empty array.
- Featured Prompts and your private library both use `text`, `category` and `tags`. Adding directly to your private library on the website creates an unpinned, unstarred copy. Only private records carry `pinned`, `favorite` and the optional `favoriteUpdatedAt` sync timestamp.
- Sync matches records on text and pin state. Uploads append new records and merge newer favorite changes. Organize existing synced prompts in the web app, then choose **Pull to local** to refresh local categories and tags.

<a name="github-sync"></a>

### Connect a private library (BYOK)

1. Create a **private GitHub repository** with any name. Initialize it with a README. Keep tokens out of the repository.
2. [Create a fine-grained token](https://github.com/settings/personal-access-tokens/new) limited to that repository. Grant **Contents → Read and write** for the extension. Use a separate **Contents → Read-only** token for the website.
3. In **Settings → GitHub sync**, enter `owner/repo` or a GitHub repository URL and the extension token. Choose **Pinned** (default), **Unpinned** or **All**. Click **Save & sync** and allow GitHub API access.
4. **Choose where to open Awesome Prompt.**
   - **Option A · Use the [hosted site](https://shalom-lab.github.io/awesome-prompt/).** Open **Prompt Hub** in Easy Prompt. No deployment needed.
   - **Option B · Host your own site.** [Fork awesome-prompt](https://github.com/shalom-lab/awesome-prompt/fork) and keep the repository name. In your fork, enable workflows under **Actions**. In **Settings → Pages → Build and deployment**, set **Source** to **GitHub Actions**. Under **Actions → Deploy to GitHub Pages → Run workflow**, select `main` and run it. After deployment, copy the URL from **Settings → Pages** (usually `https://YOUR-USERNAME.github.io/awesome-prompt/`) into the extension’s **Settings → Prompt Hub URL**. Keep your prompts and tokens out of the public fork. No token is needed for deployment.
5. **Connect and verify.** On your chosen site, click the settings gear and enter the **private data repository from step 1** and the website’s read-only token. Click **Save and connect**. Open **My prompts** and refresh to check that a prompt in your upload scope appears. To restore selected prompts, export them and choose **Import → Confirm** in the extension.

The GitHub icon opens the repository in a new tab when the address is valid. You can leave the popup to copy your token. The extension keeps the unfinished repository, token and upload scope in session storage until you save successfully, turn off sync or restart the browser. Background sync uses only saved settings. A blank token keeps the saved token for the same repository.

Sync is off by default. Local edits are saved immediately and batched for background upload after about one second. Automatic sync retries network and temporary server failures after about five minutes. Check status or retry in Settings.

**Incremental sync** appends missing records to `easy-prompts-data/prompts.json` on the default branch (1 MB limit). The filter applies to uploads only. After saving, choose **Pull to local** to append missing records from the whole remote file. Matching records can receive updated categories and tags. Text edits and pin changes keep both versions. Only the private BYOK view of Awesome Prompt can explicitly remove remote entries. Sync never propagates deletions, so pulling can restore locally deleted prompts.

The extension stores the token locally without additional encryption. Turn off **GitHub sync** in the popup settings to clear it. The website separately stores credentials in localStorage, accessible to same-origin scripts. Clear them in the website’s Settings. Both clients contact GitHub directly. Turning sync off leaves the snapshot and Git history intact.

## 💻️ UI

### Save Prompts
![Save Prompts](chrome-web-store/screenshot-01-1280x800.png)

### Insert Prompts
![Insert Prompts](chrome-web-store/screenshot-04-1280x800.png)

### Manage Prompts
![Manage Prompts](chrome-web-store/screenshot-03-1280x800.png)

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

1. Visit the [Chrome Web Store](https://chromewebstore.google.com/detail/easy-prompt/bnmkcmfcfogkjphiokihhgidegkplpak)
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

- **Prompt library** — Open the filter menu beside search and choose **Open library**. The new tab shares the popup’s local data. Click a card to view or edit it in a centered dialog. The grid, filters and scroll position stay in place. Press Ctrl + Enter (⌘ + Enter on macOS) to save. Press `/` to search, combine category, favorite and pin filters, or clear the filters to drag cards by their upper-left handles. The library asks before deleting, importing or discarding edits.
- **Save** selected text with **Save to Easy Prompt** in the context menu. In the popup, enter a prompt and optional tags, then click **Add** or press Ctrl + Enter (⌘ + Enter on macOS).
- **Insert** a pinned prompt by right-clicking an editable text box and choosing **Insert Prompt**. New entries start unpinned. Click the pin to enable insertion or use the copy button for any entry.
- **Recent prompts** appear at the top of **Insert Prompt** with a 🕘. The last five successful inserts are listed once each, newest first. Turn off **Settings → Show last 5 inserts at the top** to hide the list and pause recording. Turning it back on restores the previous list. History stays local and is excluded from exports and GitHub sync.
- **Group by category** in the right-click menu by turning on **Settings → Group Insert Prompt by category** (off by default). Categories appear in the order you first encounter them in the pinned list. Prompts without a category appear under **未分类**.
- **Search and insert** by focusing a text field and pressing your shortcut or choosing **Insert Prompt → Search…**. Search all pinned prompts by text, category or tag. Click a result or use ↑ ↓ and Enter to insert. Press Esc to cancel.
- **Change the shortcut** in **Settings → Search and insert**. Click the current shortcut or **Not assigned** to open your browser’s extension shortcuts. Find **Easy Prompt → Search and insert a pinned prompt** and enter an unused combination. The suggested default is **Alt + P**. Chrome users can also open `chrome://extensions/shortcuts` directly.
- **Favorites** — star a prompt in the list or editor. Combine **Favorites only** with **All / Pinned / Unpinned**. Stars do not change pin state or upload scope.
- **Manage** the list by searching text, categories or tags. Click the filter button beside search for pin filters and multi-select. Clear search, turn off Favorites only and select **All** to reorder by dragging. Double-click a prompt to edit it. Click the eye icon to the left of **Import** to toggle the input area.
- **Delete** one prompt by clicking its text and pressing Delete. For multiple prompts, use the checklist beside the filter, then use **Select all** or **Unselect all** for the visible results. **Clear** resets a partial selection. Changing the search or filter clears hidden selections. Press Delete to preview, then Enter to confirm or Esc to cancel.
- **Back up** with **Export**. **Import** reads a JSON array of strings or objects with `text`, `category`, `tags` and `pinned`. Imports without `pinned` still default to pinned. Older `prompt` / `keywords` exports remain readable. Choose **Confirm** to keep all existing entries and skip matches on text and pin state. **Cancel** leaves the list unchanged.

Prompts are stored locally. The gear opens **Settings**. Leave **Access to all sites** off unless right-click insertion fails. Saving, copying and exporting work without it.

## Local development

Use Node.js 22 or newer. Run `npm test` for checks and `npm run build` for both ZIPs under `dist/`. Packaging uses the system tar on Windows and zip elsewhere. Chromium can also load this project directory as an unpacked extension.

The optional browser checks use a temporary Chromium profile. Run `npm install --no-save playwright`, then `npx playwright install chromium` and `npm run test:browser`. To use an existing Chromium build with extension support, set `CHROMIUM_PATH` to its executable instead of downloading the browser.

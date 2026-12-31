const { copyFileSync, mkdirSync, writeFileSync, mkdtempSync, renameSync, rmSync } = require('node:fs');
const { join } = require('node:path');
const { execFileSync } = require('node:child_process');
const manifest = require('./manifest.json');

const version = process.argv[2] ?? manifest.version;
if (!/^(0|[1-9]\d{0,4})(\.(0|[1-9]\d{0,4})){0,3}$/.test(version) ||
    version.split('.').some(part => Number(part) > 65535) || !/[1-9]/.test(version)) {
  throw new Error('Invalid extension version');
}

const dist = join(__dirname, 'dist');
mkdirSync(dist, { recursive: true });
const stage = mkdtempSync(join(dist, '.stage-'));
const files = [manifest.action.default_popup, 'popup.js', manifest.background.service_worker,
  'styles.css', 'settings.js', 'settings.css', 'prompt-ui.js',
  'library.html', 'library.css', 'library.js', ...Object.values(manifest.icons)];
const packages = [];
try {
  mkdirSync(join(stage, 'icons'));
  for (const file of files) {
    copyFileSync(join(__dirname, file), join(stage, file));
  }
  for (const browser of ['chromium', 'firefox']) {
    const config = { ...manifest, version };
    if (browser === 'firefox') {
      config.background = { scripts: [manifest.background.service_worker] };
      config.browser_specific_settings = { gecko: { id: 'easy-prompt@shalom-lab.com' } };
    }
    writeFileSync(join(stage, 'manifest.json'), JSON.stringify(config, null, 2) + '\n');
    const name = browser + '-' + version + '.zip';
    const contents = ['manifest.json', ...files];
    if (process.platform === 'win32') {
      execFileSync('tar.exe', ['-a', '-cf', name, ...contents], { cwd: stage });
    } else {
      execFileSync('zip', ['-q', name, ...contents], { cwd: stage });
    }
    packages.push(name);
  }
  // Replace the last successful builds only after both archives have been created.
  for (const name of packages) {
    const file = join(dist, name);
    renameSync(join(stage, name), file);
    console.log(file);
  }
} finally {
  rmSync(stage, { recursive: true, force: true });
}

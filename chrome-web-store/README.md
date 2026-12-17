# Easy Prompt artwork

Open [UI.html](UI.html) in a browser to review five screenshots and two promotional tiles. The frames use real extension views with fictional prompts and a sample repository. The store icon comes from `icons/icon128.png`. Listing text lives in [copy-paste/en-US.md](copy-paste/en-US.md).

## Refresh the images

From the repository root, run `node chrome-web-store/capture.cjs --frames` with Playwright and Chromium installed. Set `CHROMIUM_PATH` if using a local Chromium executable. The script uses a temporary profile, regenerates the screenshots under `site/assets/`, renders the store images and refreshes the landing page cover. Check the callout positions after any extension layout change.

## Publish the site

The static site lives in `site/`. After committing changes on master, run `git subtree push --prefix=site origin gh-pages`. GitHub Pages serves the root of that branch. No build or API credentials are required by the site.

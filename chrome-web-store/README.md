# Easy Prompt artwork

Open [UI.html](UI.html) in a browser to review five screenshots and two promotional tiles. The frames use real extension views with fictional prompts and a sample repository. The store icon comes from `icons/icon128.png`. Listing text lives in [copy-paste/en-US.md](copy-paste/en-US.md).

## English promo video

[Piano version](video/Easy-Prompt-EN-Piano.mp4) · [Silent version](video/Easy-Prompt-EN.mp4) · [Thumbnail](video/thumbnail.png) · [Captions](video/Easy-Prompt-EN.srt) · [YouTube listing text](video/YouTube.txt)

The 36-second 1080p demo uses extension screenshots with sample data, animated callouts and an illustrated right-click menu. Upload the MP4 and optional captions to YouTube, then enter the YouTube URL in the English store listing.

The piano version uses bars 1–11 of J. S. Bach’s Prelude in C major, BWV 846, from *The Well-Tempered Clavier*, Book I ([Bach-Gesellschaft Ausgabe, vol. 14, edited by Franz Kroll, 1866](https://imslp.org/wiki/Well-Tempered_Clavier,_Book_1,_BWV_846-869_(Bach,_Johann_Sebastian))). The piano sound is synthesized locally, with a slight slowdown at the end. No third-party recording is included. Run `python chrome-web-store/video/piano.py` after rendering the silent version (NumPy, SciPy, FFmpeg).

To regenerate, run `node chrome-web-store/video/render.cjs` from the repository root with Playwright, Chromium and FFmpeg on Windows. Set `CHROMIUM_PATH` to the Chromium executable if needed. Use `--preview` for stills only or `--reuse` to reuse the last temporary capture. Timing and text are in `video/film.js`.

## Refresh the images

From the repository root, run `node chrome-web-store/capture.cjs --frames` with Playwright and Chromium installed. Set `CHROMIUM_PATH` if using a local Chromium executable. The script uses a temporary profile, regenerates the screenshots under `site/assets/`, renders the store images and refreshes the landing page cover. Check the callout positions after any extension layout change.

## Publish the site

The static site lives in `site/`. After committing changes on master, run `git subtree push --prefix=site origin gh-pages`. GitHub Pages serves the root of that branch. No build or API credentials are required by the site.

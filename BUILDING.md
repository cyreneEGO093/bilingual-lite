# Reproducible build / AMO source instructions

Version 0.9.0 is licensed under GPL-3.0-only. See `THIRD_PARTY_NOTICES.txt` for the bundled runtime and model licenses.

## Environment and commands

Version 0.9.0 was built in WSL (Ubuntu x64) with Node.js 24.19.0 and npm 11.17.0. Install Node.js from https://nodejs.org/ (Node 24 LTS recommended). The build scripts are portable Node/npm commands; no PowerShell, Python, browser binary, proxy, GPU, API key or account is required to build. ARM builds were not tested.

Unzip the source archive into an empty directory, open that directory in a terminal, and run:

```text
npm ci
npm test
npm run build
npm run lint:firefox
npm run zip
```

`npm ci` downloads public packages from the official npm registry using `package-lock.json`. The WXT postinstall prepares local types. The optional esbuild native helper is a build tool, not extension runtime code. Do not run `npm update` or replace the lockfile when reproducing this release.

Outputs are `dist/firefox-mv3/`, `dist/chrome-mv3/` and `dist/bilingual-lite-0.9.0-{firefox,chrome}.zip`. Compare extracted file contents rather than ZIP bytes, since archive timestamps may vary. Minification uses Vite; no obfuscation or remote execution is used. `web-ext` is pinned as a development tool for Mozilla validation and is not included in the installed extension.

PNG icons and legal texts are included in the source archive. `assets/icon.svg` is the original editable artwork. Regenerating PNGs is optional (`node scripts/create-icons.mjs`, with Playwright Chromium installed or `TEST_BROWSER_PATH` set), and is not part of the release build. The build records actually included npm runtime modules under `.wxt/license-audit/`; `npm run audit:licenses` regenerates their notices, module hashes and exact source snapshots. A new runtime dependency fails this audit pending license review.

## Local OCR assets

The source archive contains the original PP-OCRv6 Small ONNX weights and ONNX Runtime Web 1.31.1 under `third-party/ocr/`. Its README links to the pinned distributions and runtime source. Before build, zip or development, `scripts/prepare-ocr.mjs` verifies four SHA-256 values, copies both models and WASM unchanged, and replaces the unused dynamic module import in the bundled JS loader with an error. The worker source lives in `public/ocr/worker.mjs`. No model or executable code is downloaded at run time.

The extension CSP allows the packaged WebAssembly module. Firefox starts a dedicated worker from its background page. Chrome adds the offscreen permission and uses `ocr-host.html` to host the worker. Recognition starts on demand in the default local mode. The worker terminates after 20 seconds of inactivity.

## Functional review without a paid API account

Fresh installations default to local OCR with no dialog. Updating from a pre-0.8 profile opens the extension's options page once to disclose the new text routing. The dialog can restore vision mode and its saved service. When a tab cannot open, the pending notice appears on the next Options visit. No page content is sent by the notice.

1. Run `node scripts/reviewer-server.mjs`. It binds only to `127.0.0.1:8787`.
2. Load `dist/firefox-mv3/manifest.json` as a temporary extension using `about:debugging#/runtime/this-firefox`.
3. In extension Options set API Endpoint to `http://127.0.0.1:8787/v1`, clear API Key, leave the default model names, choose “视觉模型 · 发送图片” to test the vision service first, and save.
4. Open `http://127.0.0.1:8787/`, enable scrolling or whole-page translation, switch bilingual/translated-only, and scroll. The local server returns clearly labelled synthetic translations.
5. Open `http://127.0.0.1:8787/manga`, hover the image, test full translation, manual crop, clear/restore and move/resize handles. The toolbar can be manually dragged with its grip and collapsed with its button or Esc (Esc cancels selection first). `/mobile` exercises a fixed chat composer; `/mobile-manga` provides a responsive image for touch testing.
6. Open `/batch` and click “翻译整页图片”. Check overlays on the eligible images, including images below the fold. Hidden/small images are skipped. Repeat without additional API requests; right-click an image and choose “双语轻译：翻译此图片” to test a single image. A running batch can be stopped with the same button.
7. On Android, scroll `/mobile-feed` in both directions and observe the compact launcher's position. On `/mobile-manga`, translate the image, enter calibration, select a small bubble and drag the separate Move/Resize controls. Done hides them for reading.
8. Select text on `/`, right-click and choose “双语轻译：翻译选中文本”. Confirm only the selected text appears in the separate result panel, the page translation stays off, and Close/Esc removes the panel. Open the action popup repeatedly and check the heading, current-page actions and “完整设置” link.
9. Open `/social`, a synthetic social-feed fixture with X-style DOM selectors. In scrolling and whole-page modes, check Korean/Japanese bodies and a short reply; author names, dates and counters should remain outside the translations. Switch translated-only and confirm the metadata stays visible. The displayed Chinese strings are deterministic mock output.
10. On `/manga`, translate the full image and a crop, then use “清空译文”. Both overlays should disappear and calibration controls become unavailable. Translating again sends a new request. “清除遮罩／恢复遮罩” only hides/shows retained results.
11. In Options choose “图片翻译 → 翻译方式 → 本地 OCR + 文本翻译”, save and repeat the full and crop tests on `/manga`. The text endpoint receives recognized text, with no image or coordinates. A blank image causes no translation request. Switching back to vision mode restores the image service settings.
12. Close translation and confirm original content is restored. Ctrl+C stops the fixture server. No API key, account or payment is needed for this local workflow.

These fixtures exercise actual extension networking, rendering and settings, but do not test a third-party model's translation quality. The bundled recognizer runs locally. Real translation requires the user's chosen text or vision service; no credentials are distributed with the source or binary. If reviewers require live-service testing, the publisher must supply any temporary restricted credentials privately through AMO, never inside the public package.

In Options, test “悬浮工具大小” at 75%, 100% and 150% and inspect an already-open page. Under “自定义翻译提示词”, edit the three tasks, save and verify existing translations are cleared without additional requests. New translation requests use the matching task; restore defaults to reset all three. The mock server still returns synthetic text and does not evaluate translation style.

In Options, change “输出 Token 上限” from 1500 to 4096, save and reopen. Confirm persistence, then restart translation. All four translation tasks use the same per-request budget. The accepted range is 128–65536; invalid/empty inputs cannot be saved. The local mock does not incur charges or evaluate long-generation quality.

On desktop pages, right-click the floating controls panel (or its collapsed “译” button) and choose “暂时隐藏” to hide the floating controls on the current page without stopping active translation. Reload the page or click “显示悬浮窗” in the extension Popup to restore it.

On mobile, tap “译 → 选图” and tap an image to open tools. A long press should retain the native save menu. Use “译 → 更多” or the desktop right-click menu to exclude the current host, reload, then remove the host from Options and check the existing page.

Run `node scripts/controls-test.mjs` with a Playwright Chromium installation or `TEST_BROWSER_PATH` set to Chrome for Testing. This exercises two independent mock endpoints, selection and manual entry, exclusion synchronization, reload, removal and one-shot image picking. For the full desktop browser suites, see `scripts/browser-test.mjs` and `scripts/firefox-test.mjs`. Use disposable browser profiles and OpenSSL. The Firefox UI suite needs a dedicated geckodriver binary. In Firefox 162 set `MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1` for that isolated test process only.

Run `node scripts/ocr-test.mjs firefox` and `node scripts/ocr-test.mjs chrome` after building. Set `GECKODRIVER_PATH`, `TEST_FIREFOX_PATH` and `TEST_BROWSER_PATH` to the browser tooling described above. These tests run both bundled models, check full-image and crop placement, verify four tightly spaced paragraphs at three display widths, enforce text-only requests and verify that a blank image sends no translation request.

### Whole-work test coverage

The desktop suites run a loopback TLS simulator for gallery and reader pages using the bundled synthetic image. No connection to a live gallery or paid translation service is required. The fixtures exercise starting from a numbered page, forward scheduling, backfill, cached overlays, pause, resume, closing out the work, and switching providers. The controls suite also checks the narrow layout. These tests require OpenSSL and do not establish compatibility with a future change in the live site's markup or access restrictions.

## Optional paid text smoke test

The default build and review workflow above is free. `node scripts/live-text-test.mjs` is a separate, optional paid check of the actual text client using only synthetic Korean/Japanese posts. It requires curl on PATH and `OPENROUTER_API_KEY` in the process environment; optionally set `LIVE_SOCKS_PROXY`. Do not put a key in any file, source package or command committed to Git.

It queries the model catalog first, caps total completion HTTP attempts at two (including retries), enforces the existing 1500 output-token limit and rejects catalog pricing whose conservative two-call estimate exceeds $0.01. It records API-reported cost rather than treating the estimate as the final bill. Results go to ignored `evidence/live-text-0.6.2.json`; the release includes only a sanitized aggregate under `store/LIVE-TEXT-CHECK.json`. Do not run it unless you intend to authorize API charges. Neither this check nor the synthetic browser fixtures logs in to X.

## Optional Android interaction tests

Building the extension does not require Android tools. The following setup is only needed to run `npm run test:android`:

1. Install Android SDK Platform Tools, the Android Emulator and an Android 14 x86_64 system image from Google's official SDK distribution. Install official Firefox for Android and geckodriver. **Use a disposable emulator only. Starting a new geckodriver session can clear Firefox application data before loading a temporary profile.** The script also changes device orientation.
2. Start the emulator and confirm it is booted with `adb devices`. Enable ADB debugging. The tested emulator used 720×1280 pixels, density 320, 1536 MB RAM and Android's software keyboard enabled. Do not use a hardware keyboard that suppresses the IME. The test uses Firefox's `automationtest` launch extra to suppress first-run interruptions ([Mozilla implementation](https://bugzilla.mozilla.org/show_bug.cgi?id=2064671)); use Firefox 157 for this workflow. The tested AOSP image supports the runner's internal-storage mode; do not assume a non-root physical device can use this mode.
3. Set `ADB_BIN` to the absolute adb executable path, `GECKODRIVER_PATH` to geckodriver, and `TEST_ANDROID_DEVICE` to the serial shown by adb (for example `emulator-5554`). No custom proxy or API key is needed. Then run `npm run zip` and `npm run test:android` from the source root. The runner starts geckodriver with internal Android test storage, temporarily installs the Firefox ZIP, and uses `adb reverse` for its loopback mock server.
4. The test covers responsive settings, background requests, translation modes, movable/collapsible controls without automatic avoidance or input-focus collapse, UI scaling, a real Android soft keyboard, feed scrolling, native taps/long press, image selection, tiny bubbles with external move/resize controls, and landscape. Screenshots use synthetic fixtures only. The runner closes its session and removes its port forwarding when finished.

Historical emulator coverage for v0.6.0 used Windows x64, Android Emulator 37.2.12, Android 14 (API 34), Platform Tools 37.0.1, geckodriver 0.37.1 and Firefox Android 157.0. This is emulator validation, not physical-device or iOS coverage. Test screenshots are under `evidence/android-*.png`.

For manual Android review, forward the review server with `adb -s <serial> reverse tcp:8787 tcp:8787`, configure the same loopback endpoint in the extension, and open `/mobile` and `/mobile-manga`. Remove the forwarding afterwards. Temporary add-on installation requires a development/debugging workflow; the unsigned ZIP is not a normal Android install package.

## Submission context

- Minimum desktop Firefox 140 and Android Firefox 142, with built-in consent for `websiteContent` and `authenticationInfo`. If releasing, submit 0.9.0 as an update to the existing add-on and verify AMO lists Android compatibility as well as desktop. The manifest already declares `gecko_android`; AMO derives its Android range from that declaration ([Mozilla compatibility guidance](https://extensionworkshop.com/documentation/publish/version-compatibility/)). The 0.9.0 preview tests used desktop browsers only. The full Android emulator run was for v0.6.0. Version 0.7.0 was tested on a physical phone with Android 17 and Firefox 162 using a local fixture that served the built content script with a mock runtime. The phone did not run an installed v0.7.0 add-on.
- Broad HTTP(S) host access supports content scripts, user-configurable HTTPS APIs and cross-origin image downloads. Actual remote API and image-download requests require HTTPS; loopback HTTP is allowed for local services. Page content is sent only when translation is enabled or invoked.
- Pixiv request header adjustment is limited to extension-initiated HTTPS GET requests to `pximg.net`; it sends only the constant `https://www.pixiv.net/` origin as Referer and no site cookies.
- No analytics, remote scripts, native messaging, downloaded model execution or image inpainting. Model outputs are validated and inserted as text, never executable HTML.
- Private browsing is disabled for this release to avoid mixing in-memory translation caches across private and normal windows.
- Starting with 0.3.2, the Firefox extension ID is `{cfc2c8e0-b3a6-45b3-9496-56c70387c2bb}`. This is a new add-on identity, not an update identity for 0.3.0/0.3.1. Keep this new ID stable for all subsequent store updates; settings under the previous identity are not migrated automatically.
- The installable ZIP contains runtime files, bundled models, icons and privacy/license resources. Submission instructions, test fixtures, audit material and third-party source snapshots are in the **separate source archive**, not the installed extension.

Official source requirements: https://extensionworkshop.com/documentation/publish/source-code-submission/

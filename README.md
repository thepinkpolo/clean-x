# Clean X

Clean X is a small Chrome extension that removes ads from X and hides a few interface elements that get in the way. It runs only on `x.com` and `twitter.com`, and everything happens locally in the browser.

## What it hides

- Promoted posts in the timeline, replies, search and media sidebars
- Ad cards and labels such as "Ad from …" or "… adresinden reklam"
- Grok buttons on posts
- Hover profile cards and tooltips
- Image edit buttons, plus picture-in-picture, captions and settings controls on videos

Normal posts are left alone, including posts that mention ads or contain the word "reklam".

## Install

1. Download or clone this repository.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode**.
4. Click **Load unpacked** and select this folder.
5. Refresh any open X tabs.

Requires Chrome 111 or newer.

## Usage

Filters run automatically. Click the toolbar icon to see how many items have been hidden and the breakdown by type. The popup follows Chrome's language and is available in English and Turkish.

## Good to know

- The only permission requested is `storage`. Counts are saved locally in Chrome.
- The extension makes no network requests and does not read cookies or account data.
- X changes its page structure from time to time, so a new ad layout can slip through until the rules are updated. The same goes for the opposite case: if a normal post gets hidden, that is a bug worth reporting.
- This is a focused cleanup tool for X, not a general-purpose content blocker.

## Development

Unit and security tests run with Node.js:

```sh
npm run test:unit
```

Browser tests use Playwright and Chromium. They load the real unpacked extension against offline fixtures. Set `PLAYWRIGHT_MODULE` and `CHROMIUM_PATH` if they are not available on your path, then run:

```sh
npm test
```

Türkçe açıklama: [README.tr.md](README.tr.md)

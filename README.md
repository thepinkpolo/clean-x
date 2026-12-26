# Clean X

Clean X is a small Chrome extension that removes ads from X, tidies up the crowded parts of the interface and gives you a few extra controls over what you see. It runs only on `x.com` and `twitter.com`, and everything happens locally in the browser.

![Clean X popup showing the main filters, the sidebar options and the word and account filters](docs/popup-en.png)

## What it does

- Hides promoted posts in the timeline, replies, search and media sidebars
- Hides ad cards and labels such as "Ad from …" or "… adresinden reklam"
- Hides Grok buttons on posts
- Hides hover profile cards and tooltips
- Hides image edit buttons, plus picture-in-picture, captions and settings controls on videos
- Lets you show or hide individual left-sidebar items (Home, Explore, Notifications, Follow, Chat, Calls, Grok, History, Creator Studio, Articles, Premium, Profile, More, Compose)
- Lets you show or hide right-sidebar sections: Trends, Who to follow, Premium promo, Live and the footer
- Optionally hides reposts and/or replies in the timeline (both off by default)
- Lets you mute specific words and accounts, with Turkish-aware matching and an optional whole-words-only mode

Normal posts are left alone unless they match a word/account filter you set up. X's logo, account menu, search box and normal feed links stay visible.

## Install

1. Download the zip from the [latest release](https://github.com/thepinkpolo/clean-x/releases/latest) and extract it, or clone this repository.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode**.
4. Click **Load unpacked** and select the extracted or cloned folder.
5. Refresh any open X tabs.

Requires Chrome 111 or newer.

## Usage

Filters run automatically. Click the toolbar icon to see the total number of hidden items and open the collapsible sections:

- **Filters** — turn the main cleanup categories on or off
- **Sidebar** — choose which left-sidebar items stay visible
- **Right sidebar** — choose which right-sidebar sections stay visible
- **Timeline** — optionally hide reposts or replies
- **Words & accounts** — one muted word or account per line; enable/disable the filter and choose whole-word matching
- **Counts** — breakdown by type
- **Settings and data** — reset counters (two-click confirmation) and export/import your settings as JSON

All toggles take effect immediately in open X tabs and are remembered between sessions. The popup follows Chrome's language and is available in English and Turkish.

## Good to know

- The only permission requested is `storage`. Counters and settings are saved locally in Chrome.
- The extension makes no network requests and does not read cookies or account data.
- X changes its page structure from time to time, so a new ad layout or sidebar change can slip through until the rules are updated. The same goes for the opposite case: if a normal post gets hidden, that is a bug worth reporting.
- Repost and reply detection uses structural markers and is verified against offline fixtures; if X changes those markers, the rules may need a small update.
- Word/account filters apply only to the post's own text and author, not to quoted posts or link cards.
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

## License

[MIT](LICENSE)

Türkçe açıklama: [README.tr.md](README.tr.md)

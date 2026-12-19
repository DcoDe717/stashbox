# Stashbox

A simple bookmark manager that runs entirely in your browser. Save links, add tags and notes, track what you've read, and search everything. There is no server and no account: your bookmarks stay in your browser.

**Live demo:** https://your-username.github.io/stashbox/

## Features

- Save links with an optional title, tags and notes
- Reading status (Unread, Reading, Done) and favorites
- Filter by status, favorites or tag
- Search across titles, links, notes and tags
- Export your bookmarks to a JSON file and import them on another browser or device
- Light and dark themes that follow your system setting
- No build step, no dependencies

## Using it

- **Save:** paste a link, optionally add a title and tags, then press **Save**. Links without `https://` work too.
- **Change status:** press **Mark reading** or **Mark done** on a card.
- **Edit:** press **Edit** to change the title, tags, notes, status or favorite flag.
- **Search:** type in the top bar, or press `/` to focus it.
- **Back up or move:** press **Export** to download a JSON file. On another browser or device, press **Import** and choose that file. Duplicate links are skipped.

## Important: where your data lives

Bookmarks are saved in the browser's local storage, for this site, on this device and browser. That means:

- Bookmarks don't sync between devices or browsers. Use Export and Import to move them.
- Clearing site data or browser storage deletes your bookmarks. Export regularly to keep a backup.
- Each person who opens the live demo gets their own private list.

## Run it locally

No installation is needed. Open `index.html` in your browser, or serve the folder with any static server:

```bash
npx serve .
```

## Deploy on GitHub Pages

1. Push these files to the root of a public repository.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, select **main** and **/ (root)**, then click **Save**.
4. After a minute or two, the site is live at `https://<your-username>.github.io/<repository-name>/`.

## Project structure

```
index.html   Page layout
styles.css   Styles and theme
app.js       Storage, search, filters, import and export
```

## Limitations

- Stashbox doesn't download or archive page content, so it can't search article text. Browsers block most sites from being read by other pages, so this isn't possible in a static app.
- Storage limits depend on the browser, but a few thousand bookmarks are typically fine.

## License

[MIT](LICENSE)

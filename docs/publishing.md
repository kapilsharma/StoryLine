# Publishing a board to the web

Export a project as a **self-contained static site** — a folder you upload
anywhere. No server, no database, no Node runtime on the host.

The published site is **read-only**: the UI stays fully interactive (you can
explore, zoom, collapse groups, open every note, even type in the editor), but
anything that would write to a file is refused with a visible notice. Nothing a
visitor does reaches your files, because the files aren't there — the whole
project is baked into one `snapshot.js`.

## Quick start

```bash
npm run export:static -- --project examples/thettana --out dist-site
```

Then open `dist-site/index.html` in a browser to check it, and upload the
**contents** of `dist-site/` to your host.

## Options

| Option | Description |
| --- | --- |
| `--project <path>` | Project folder (the one with `project.json`). Required. |
| `--out <path>` | Output folder for the site. Required. |
| `--boards a,b` | Board ids to publish, in that order. Default: every board. |
| `--theme dark\|light` | Theme the published site opens in. **Default: dark.** |
| `--date-calendars a,b` | Calendars the date line under card titles shows, by name or short name: `"Gregorian,CR"`. **Default: no date line**, as in Zyx Plot. The hover tip shows every calendar either way. An unknown name stops the export and lists the project's calendars. |
| `--skip-build` | Reuse the existing `out/web` shell instead of rebuilding it. |
| `--force` | Allow writing into a non-empty folder this tool didn't create. |

Published boards default to **dark**, independently of the theme your desktop app
is set to. Visitors can still switch theme themselves under Settings; it applies
for their visit only. To publish a light board:

```bash
npm run export:static -- --project ~/novel --out dist-site --theme light
```

Show card dates in Gregorian and one of the project's own calendars (from its
`calendars.json`, set up in Zyx Plot):

```bash
npm run export:static -- --project ~/novel --out dist-site --date-calendars "Gregorian,CR"
```

Whatever is chosen, a board with dates also gets its timeline band (calendar rows
as thin bars, a Dates row when columns have dates, depends-on lines), and a 🗓
button for the Calendar view, the cards drawn to scale in time.

Publish a subset of boards, in a chosen order:

```bash
npm run export:static -- --project ~/novel --out dist-site --boards main,character-arcs
```

Board ids are folder names under `boards/`. A wrong id fails immediately and
lists the valid ones — it won't quietly publish an empty site.

`--out` refuses to overwrite a non-empty folder unless that folder was produced
by a previous export (it leaves a `.zn-story-line-export` marker), so a mistyped
path can't wipe something else. Re-exporting into the same folder is always fine,
and clears stale asset files rather than piling up new ones.

## What gets published

```
dist-site/
  index.html                  # the app shell
  assets/index-<hash>.js      # app + styles in one file
  assets/<your images>        # the project's assets/ folder, once for every board
  snapshot.js                 # your story data
  .zn-story-line-export       # marker: what was exported, when (safe to delete)
```

Included: the selected boards, their timeline units, cards, and every note **with
its full body** — plus the character/timeline/column-group markdown bodies the editor
shows, and the project's **family trees** with the family colour palette.

Characters are the project's (schema 5), so each is published once: every row of a
selected board, and everyone a family tree draws. A character only on a board you
leave out is not published, nor is one on no board and no tree. The Family tab shows
the project's trees, with no board picker.

Visitors can pan, zoom, fit and re-filter a published tree, and even re-arrange it
— that is how you read one, and it resets on reload. What they cannot do is create,
rename, duplicate or delete a tree, or change a character; those are refused with a
"published read-only" notice.

**Not** included: your recent-projects list. It holds absolute paths from your
machine (`/Users/you/…`) and is deliberately never exported.

Appearance settings (theme, card font size, preview colours) are baked in from the
app's defaults plus `--theme` — not read from your local app config, so an export
is reproducible on any machine. The exporter also stamps `data-theme` and a
one-line background into `index.html`, because the CSS ships inside the deferred
JS bundle and a dark board would otherwise flash white before styles land.

## Two things worth knowing

**The export is a snapshot, not a sync.** Edit in the desktop app, then re-export
to publish the changes. The desktop app stays the single source of truth.

**A plot grid is a complete spoiler map.** For an in-progress series, consider
publishing only some boards (`--boards`), hiding rows/columns with a board preset
before exporting, password-protecting the page in your host or WordPress, or
adding `<meta name="robots" content="noindex">` to the exported `index.html` so
search engines skip it.

## Uploading

### Any static host

Upload the contents of the output folder. Asset paths are **relative**, so the
folder works at the domain root, in a subfolder (`example.com/storyline/`), or on
a subdomain — no configuration and no server rewrites needed.

Works on Netlify, Cloudflare Pages, GitHub Pages, S3, or plain shared hosting
over FTP.

### WordPress

No plugin needed. Two options:

1. **Upload and link.** Put the folder in `wp-content/uploads/storyline/` via FTP
   or your host's file manager, then link to
   `https://yoursite.com/wp-content/uploads/storyline/` from a page or menu.

2. **Embed in a page.** Upload as above, then drop a Custom HTML block into any
   page:

   ```html
   <iframe
     src="/wp-content/uploads/storyline/"
     style="width:100%;height:80vh;border:0"
     title="Story board"
   ></iframe>
   ```

   The board scrolls inside the iframe. Give it plenty of height — a grid needs
   room.

> Some hosts and security plugins block `.js` files under `uploads/`. If the page
> loads but shows "Couldn't load this story board", that's the cause — put the
> folder somewhere else (e.g. a `/storyline/` directory at the web root) instead.

## Linking several published sites together

If you publish more than one project, a visitor on one of the published sites
can jump to the others through a dropdown — useful when several stories share
a universe, or you just want one hub linking all of them.

Put the projects as direct subfolders of one root folder, alongside a
hand-written `projectgroup.json` listing them:

```text
group-root/
  projectgroup.json
  thettana/            # a project folder — has its own project.json
  dracula/
```

```json
{
  "schemaVersion": 1,
  "name": "My Story Universe",
  "projects": ["thettana", "dracula"]
}
```

`projects` lists every member's folder name, including whichever one you're
about to export. Export each member exactly as usual, with `--out` pointing
at a same-named subfolder of one shared output folder:

```bash
npm run export:static -- --project group-root/thettana --out published/thettana
npm run export:static -- --project group-root/dracula  --out published/dracula
```

Because `thettana`'s parent folder has a `projectgroup.json`, the export
notices it, reads `dracula`'s `project.json` for its display name, and writes
one shared `published/group.js` that both sites' pages link to — that's what
draws the dropdown. Upload the whole `published/` folder (not just one
member's subfolder) so `group.js` travels with them.

A typo in `projectgroup.json` — a folder that doesn't exist, or forgetting to
list the project you're exporting — fails the export with a specific message
rather than silently publishing a broken dropdown. A project you export on
its own, with no `projectgroup.json` next to it, publishes exactly as
described above — nothing about a solo export changes.

## How it works

Two phases, because a packaged desktop app can't run Vite:

1. `npm run build:web` builds the **shell** — the app with no story data in it.
   Data-independent, so it's built once and reused for every export.
2. `npm run export:static` reads the project, writes `snapshot.js`, and copies the
   shell alongside it.

The renderer is unchanged between desktop and web. The only difference is which
`AppApi` implementation is installed:
[`src/preload/index.ts`](../src/preload/index.ts) talks to Electron over IPC;
[`src/web/staticApi.ts`](../src/web/staticApi.ts) serves the bundle and refuses
writes. The export itself reuses the app's own data layer — including its schema
migrations — so a published board can't disagree with what the app shows.

`snapshot.js` is a script that assigns `window.__ZN_SNAPSHOT__`, not a `.json`
file, because `fetch()` is blocked on `file://` — that's what lets you open the
exported `index.html` locally to check it before uploading.

# Zoey Nyxx Story Line

A desktop app for **visual story planning**. The core interface is a structured 2D grid — **characters × timeline** — so you can see, at a glance, what happens to whom and when. It's filesystem-first: a project is just a folder of Markdown and JSON, with no database, so your writing stays portable and editable in any tool.

> Built as a personal tool. Not affiliated with any other story-planning software.

> [!IMPORTANT]
> **ZN Story Line is no longer developed for others.** 2.25.0 is the last release.
>
> - **For planning, use [Zyx Plot](https://github.com/kapilsharma/ZyxPlot)**, an Obsidian plugin that grew out of this app. It opens your existing Story Line project folders as they are: same files on disk, nothing to convert. It installs from Obsidian's community plugins, with no security warnings.
> - **This repo stays public for publishing static sites.** The [static-site export](#publishing-a-static-site) still works from a checkout, and reads projects saved by Zyx Plot: `npm install`, `npm run build:web`, then `npm run export:static -- --project <folder> --out <folder>`.
> - Running from source (`npm run dev`) avoids the warnings the unsigned installers show on Windows and macOS.

## Inspiration

ZN Story Line (short for **Zoey Nyxx Story Line**), named after the lead character of my in-progress novel series. It grew out of a few things:

- **J.K. Rowling's plot-grid method**: the hand-drawn spreadsheet approach to plotting a story.
- **My own Google Sheet** for planning the Zoey Nyxx series.
- **Plottr** — I really liked it and wanted to use it for the novel, but it's a paid tool. With a limited persnal budget, I has to be careful about where I invest. Since I'm a developer, learning to build Electron apps, and had Claude to help, I decided to build my own little version instead.

I made this tool for myself, but also publishing as open-source, in case helpful for anyone else.

## Features

- **Character × timeline boards** — place cards in a grid of characters (rows) and timeline units (columns); a card can span multiple columns.
- **Family tree** — draw a board's characters as a family tree on an infinite canvas, coloured by family. Save several trees over the same cast (his side, her side, the joined tree), arrange any of them by hand, and bend the connectors where they read badly.
- **Cast and plot are separate** — a character you add for context (a grandparent on the family tree, say) does not become a row on your board. Each board and each tree has its own list of who is on it, and the Characters tab filters by where each one appears.
- **Multiple independent boards** — each board owns its own characters, timeline and notes. Reorder boards by dragging their tabs.
- **Drag-and-drop everywhere** — reorder boards, timeline units and character rows; group rows, and nest columns into parts, chapters, novels (any depth) with a note on every level.
- **Dedicated Markdown editor** with a live, configurable preview — per-theme colours for headings, emphasis, code, highlights and more (separate light/dark palettes). A small toolbar covers headings, bold, italic, strikethrough and highlight, so you don't have to know the syntax. This editor is meant to write short notes, don't confuse it with writing tool replacement.
- **Images and attachments** — add a picture or PDF with the toolbar button, or just paste or drag one onto the editor. It's copied into the project folder and published with the static site.
- **Rename-safe notes** — notes carry a stable id, so renaming a file (in the app or an external editor) never breaks a card.
- **Live reload** — external edits (e.g. from another Markdown editor) are picked up automatically.
- **Light / dark themes.**
- **Publish to the web** — export a project as a self-contained, read-only static site you can upload anywhere (see [`docs/publishing.md`](./docs/publishing.md)).

## Help

The user manual lives in [`examples/sl-docs`](./examples/sl-docs) — and is itself
a ZN Story Line project. Open it in the app (**Open project** → pick that folder)
and you get four boards covering every feature: *Start here*, *Feature
reference*, *How do I…?* and *Your files on disk*.

Developer-facing docs stay here in the repo: [`docs/publishing.md`](./docs/publishing.md)
for the static export, [`docs/workflow.md`](./docs/workflow.md) for build and
release, and [`docs/llmwiki/`](./docs/llmwiki) for AI agents.

## Screenshots

**Board**

![Board](Screenshots/Thettana-Board.png)

**Card on board**

![Card on Board](Screenshots/Thettana-Board-Card.png)

**Editor**

![Card on Board](Screenshots/Thettana-Editor.png)

**Characters**

![Card on Board](Screenshots/Thettana-Characters.png)

**Chapters**

![Card on Board](Screenshots/Thettana-Chapters.png)

**Notes**

![Card on Board](Screenshots/Thettana-Notes.png)

**Settings 1**

![Card on Board](Screenshots/Thettana-Settings-1.png)

**Settings 2**

![Card on Board](Screenshots/Thettana-Settings-2.png)

## Tech stack

- **Electron + React + TypeScript**, bundled with [electron-vite](https://electron-vite.org/) (Vite).
- **Filesystem-first storage** — no database. A project is a folder:

  ```
  project/
    project.json                     # project metadata + schema version
    characters/<id>.md               # one Markdown file per character, shared by every board
    places/<id>.md                   # one per place a card can happen in, shared by every board
    views/<id>.json                  # one saved family tree per file
    boards/<boardId>/
      board.json                     # card placement, order, presets, zoom, which characters are rows
      timeline/<id>.md               # one Markdown file per timeline unit (a column)
      colgroups/<id>.md              # one per column group — a Part, a Novel… (its body is its note)
      notes/<id>.md                  # note bodies (Markdown + frontmatter)
  ```

- Frontmatter is round-tripped with `gray-matter`; the on-disk schema is versioned and migrates automatically (with a backup) when you open an older project.

## Getting started

If you want to run form source, you will need <a href="https://nodejs.org/en" target="_blank">Node JS</a> installed locally. Once NodeJS is installed, checkout the folder or download source as zip. Go to source folder in terminal and run following commands.

```bash
npm install      # install dependencies
npm run dev      # launch the app in development mode
```

**Want to see it with real data?** Open the sample project in [`examples/thettana`](./examples/thettana) (**Open project** → pick that folder). See [`examples/`](./examples) for details, including how to try the Family tab.

### About the prebuilt installers

2.25.0 is the last release with installers on its GitHub Release page. For a newer build, the repo owner runs the manual **build-installers** workflow (Actions tab), which attaches the installers to the workflow run; see [`docs/workflow.md`](./docs/workflow.md). The installers include a `.dmg` (macOS) and a `.exe` (Windows), but neither is code-signed — code signing costs $99/year on macOS, which isn't worth it for a personal open-source project with no other users yet. As a result:

- **macOS**: opening the installed app shows *"Apple could not verify ... is free of malware"* with only Close / Move to Bin. Fix it by running `xattr -cr "/Applications/ZN Story Line.app"` in Terminal, then open the app normally.
- **Windows**: SmartScreen shows a "Windows protected your PC" warning, but it has a **More info → Run anyway** button, so it can be dismissed without Terminal.

If you'd rather avoid this altogether, run from source instead (see above).

## Publishing a static site

A project can be exported as a self-contained, read-only static site — a
folder you upload anywhere, no app-server or database required. It's a two-step
process: build the app shell once, then export your project's data into it.

```bash
npm run build:web                                                # once
npm run export:static -- --project examples/thettana --out dist-site
```

Open `dist-site/index.html` in a browser to check it, then upload the
**contents** of `dist-site/` to any static host (Netlify, GitHub Pages, S3,
plain FTP, …). Re-run `export:static` whenever the project changes — it's a
snapshot, not a sync.

See [`docs/publishing.md`](./docs/publishing.md) for the full picture:
publishing a subset of boards, choosing the light/dark theme, uploading to
WordPress, and linking several published projects together with a
cross-project dropdown.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Run the app in development (hot reload). |
| `npm run build` | Type-check and build for production. |
| `npm run build:web` | Build the static web shell (no story data) into `out/web`. |
| `npm run export:static -- --project <dir> --out <dir>` | Export a project as an uploadable read-only site. See [publishing](./docs/publishing.md). |
| `npm run typecheck` | Type-check main + renderer. |
| `npm test` | Run unit + component tests (Vitest). |
| `npm run test:coverage` | Run tests with a coverage report (`coverage/`). |
| `npm run test:e2e` | Build, then run end-to-end tests (Playwright) against the built app. |

## Using ZN Story Line with an AI assistant

A project is just JSON and Markdown, so any AI that can read files can work with
it. Give your assistant one of these files and it will know the format:

- [`docs/ai-reading-project-instructions.md`](./docs/ai-reading-project-instructions.md)
  — read an existing project, understand the plot it lays out, and make small
  edits safely. Handy alongside an Obsidian (or similar) vault of novel notes:
  point the AI at both, and it reads the plot from the board.
- [`docs/ai-creating-project-instructions.md`](./docs/ai-creating-project-instructions.md)
  — generate a brand-new project that opens in the app as-is.

## Instructions for AI agents

If you are an AI coding agent (Claude, Copilot, or otherwise) working in this repo, **read [`docs/llmwiki/`](./docs/llmwiki/) before making changes** — start with [`docs/llmwiki/README.md`](./docs/llmwiki/README.md). It's the project's portable knowledge base for AI agents (architecture, data model, versioning/schema policy, issue workflow, and environment gotchas), so context carries across machines and accounts. The most important rule: **never run `git` commit/push — hand off changes for the maintainer to commit.**

## License

The application's source code is licensed under [MIT](./LICENSE) © Zoey Nyxx (Kapil Sharma).

The example story content under [`examples/`](./examples) is **not** MIT-licensed — it is © Kapil Sharma (pen name Zoey Nyxx), all rights reserved, included for demonstration only. See [`examples/README.md`](./examples/README.md).

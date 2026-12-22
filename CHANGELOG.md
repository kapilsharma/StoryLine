# Changelog

## 3.2.0 (unreleased)

Brings StoryLine in line with Zyx Plot's calendars and dates (Zyx Plot 1.8.0–1.8.5 and 2.3.0).

### Features

* **#257:** Calendar dates (Zyx Plot #58–#61, #71–#75, #93, #102–#105). StoryLine reads the project's `calendars.json` and each card's `date` and `end`. The published site shows:
  * dates on cards: a line under the title in the calendars chosen with the new export option `--date-calendars`, every calendar in the hover tip, and ⚠ for a date that can't be read;
  * the timeline band: calendar rows as thin solid bars above the other rows, bars that start and end inside a column, a Dates row when columns have dates, and depends-on lines between bars;
  * a read-only Calendar view (🗓), the board's cards to scale in time, with a ruler per calendar.

  The date and calendar code is copied from Zyx Plot's `src/core/` into `src/shared/calendar/` and `src/renderer/src/lib/calendar/`; the two copies must be kept the same until Zyx Plot uses the shared one.

### Changes

* A card date written without quotes (`end: 1876`) is saved quoted (`end: '1876'`), as Zyx Plot saves it.

## 3.1.0 (unreleased)

Brings StoryLine in line with Zyx Plot 2.5.0: places.

### Features

* **#256:** Places (Zyx Plot #115, #127). StoryLine reads and keeps the project's `places/` folder and each card's `places`. The published site shows a card's place as an icon before its title, with the name in the hover tip, and the board's filter bar has a **Place** filter. The site carries only the places that published cards happen in. The Markdown export can list each scene's places.

## [2.27.0](https://github.com/kapilsharma/StoryLine/compare/2.26.0...2.27.0) (2026-12-17)

Brings StoryLine in line with Zyx Plot 1.8.5: it keeps everything Zyx Plot writes, and the published site shows it.

### Features

* **#244:** Zyx Plot links (`[[Project.zyxp#Board#Item#Heading]]`) open the board, card, chapter or character they name, at the heading; links that lead nowhere show as broken ([d41351d](https://github.com/kapilsharma/StoryLine/commit/d41351d710730629471e701cfe447d82b51fcd61))
* **#245:** Card background colours from the note's `color:` property, as Zyx Plot draws them ([e59990b](https://github.com/kapilsharma/StoryLine/commit/e59990b4bcb72c77b9ef536c90fd3ef7789ee3e8))


### Bug Fixes

* **#246:** New scenes start with no body, without the `## Notes` / `## Research` skeleton ([1b88f24](https://github.com/kapilsharma/StoryLine/commit/1b88f24cc4ed88ddf7db2c74b5e2242250985af1))
* **#247:** Birthdays and deaths in BC (`85000 BC`) are read, shown and kept, instead of deleted on save ([71b9267](https://github.com/kapilsharma/StoryLine/commit/71b92676e33391183493480056fca9b80e8f7fe7))
* **#248:** A board's `progress` is kept in board.json ([d2368d7](https://github.com/kapilsharma/StoryLine/commit/d2368d7009480806ba987f1391e1682efebcdd31))
* **#249, #250:** Card `startAt` / `endAt`, column `date` / `end`, note `dependsOn` and `calendarRow` are kept, also through the column and character forms ([0160320](https://github.com/kapilsharma/StoryLine/commit/016032065c10dd5210c67cec8761eb5ad746ff1d))
* **#251:** Dates in frontmatter are read as text, as in Obsidian, so a save no longer rewrites or deletes them ([35de34a](https://github.com/kapilsharma/StoryLine/commit/35de34a69693086e5ad45802c51b739d0df221cc))

## [2.26.0](https://github.com/kapilsharma/StoryLine/compare/2.25.0...2.26.0) (2026-12-15)


### Features

* **#242:** Board description, shown when the mouse rests on a board's tab ([9cb818f](https://github.com/kapilsharma/StoryLine/commit/9cb818f0f4cd81e8270c81754be4a17f5129fe2b))

## [2.25.0](https://github.com/kapilsharma/StoryLine/compare/2.24.0...2.25.0) (2026-12-06)


### Features

* **#234:** Right-click menu on notes with status and percentage complete ([d23edb5](https://github.com/kapilsharma/StoryLine/commit/d23edb585473c09a561176ed2c777fd38e237df4))
* **#235:** Set image ([9cc2af0](https://github.com/kapilsharma/StoryLine/commit/9cc2af0fd5c6c5359b49b5534140017c6b97068b))

## [2.24.0](https://github.com/kapilsharma/StoryLine/compare/2.23.0...2.24.0) (2026-12-05)


### Features

* **#227:** Frontmatter ([ab5f0be](https://github.com/kapilsharma/StoryLine/commit/ab5f0bebb9977d0a69ba972afb1d29e2c507c30d))
* **#228:** Dont read tags ([5efa6d5](https://github.com/kapilsharma/StoryLine/commit/5efa6d544a812c6ebe3a643b7e0c3f2f8cc3c269))


### Bug Fixes

* **#229:** Link fix for Zyx Plot ([5f58e33](https://github.com/kapilsharma/StoryLine/commit/5f58e330c32028786733a52a11e39eb41690b20b))

## [2.23.0](https://github.com/kapilsharma/StoryLine/compare/2.22.1...2.23.0) (2026-12-05)


### Features

* **#219:** link cards ([2d31df0](https://github.com/kapilsharma/StoryLine/commit/2d31df002ac70fd2c618de3d6f418945cade9c56))
* **#219:** link cards ([7d149be](https://github.com/kapilsharma/StoryLine/commit/7d149bebd9c7bf5e1fc88ba82b72cca3a690907b))

## [2.22.1](https://github.com/kapilsharma/StoryLine/compare/2.22.0...2.22.1) (2026-11-03)


### Bug Fixes

* **#213:** resolve npm audit vulnerabilities ([4d2f2ba](https://github.com/kapilsharma/StoryLine/commit/4d2f2ba9ea499016603fbc3ab72f463aa111cebc))
* **#213:** resolve npm audit vulnerabilities ([9d7e593](https://github.com/kapilsharma/StoryLine/commit/9d7e593debccae75f6fe23b73f9e5503877fe483))

## [2.22.0](https://github.com/kapilsharma/StoryLine/compare/2.21.0...2.22.0) (2026-11-02)


### Features

* **#222:** bordered markdown tables with left-aligned headers ([92412a8](https://github.com/kapilsharma/StoryLine/commit/92412a8059d2ae8c9a450dff71ef15bf6d85040b))
* **#222:** bordered markdown tables with left-aligned headers ([35056c8](https://github.com/kapilsharma/StoryLine/commit/35056c87880b4d06ccdbbe85823c34a543dd32e9))

## [2.21.0](https://github.com/kapilsharma/StoryLine/compare/2.20.0...2.21.0) (2026-10-28)


### Features

* **218:** card with images ([347027c](https://github.com/kapilsharma/StoryLine/commit/347027c7cea01161bfa2dfd262c18d7459699b3a))
* **218:** card with images ([5ca2317](https://github.com/kapilsharma/StoryLine/commit/5ca231731152ab6f44aa145f13e8c9f22a26a2cd))

## [2.20.0](https://github.com/kapilsharma/StoryLine/compare/2.19.0...2.20.0) (2026-10-28)


### Features

* **#210:** split Settings into categories ([7fcf805](https://github.com/kapilsharma/StoryLine/commit/7fcf805ff31db53cb650866f108bd768896f7972))
* **#210:** split Settings into categories ([fee8a1c](https://github.com/kapilsharma/StoryLine/commit/fee8a1c9047fb12cc653c73f60408b24601d5509))

## [2.19.0](https://github.com/kapilsharma/StoryLine/compare/2.18.0...2.19.0) (2026-10-22)


### Features

* **#168:** add a custom app menu ([3e475bd](https://github.com/kapilsharma/StoryLine/commit/3e475bd5290799db0400f54b0d786237435cbc0c))
* **#168:** add a custom app menu ([f0c3f22](https://github.com/kapilsharma/StoryLine/commit/f0c3f2245afcc2c8fe43a8ecabbcec2b2836e88a))

## [2.18.0](https://github.com/kapilsharma/StoryLine/compare/2.17.0...2.18.0) (2026-10-21)


### Features

* **#204:** add a Manuscript row for writing the novel on the board ([4364e49](https://github.com/kapilsharma/StoryLine/commit/4364e49f5b695f8fb1b935ba5d8839a831351862))
* **#204:** add a Manuscript row for writing the novel on the board ([c4f01ba](https://github.com/kapilsharma/StoryLine/commit/c4f01ba11c6263f240a0ca047daf5c040b03df94))

## [2.17.0](https://github.com/kapilsharma/StoryLine/compare/2.16.0...2.17.0) (2026-10-21)


### Features

* **#201:** highlight the cursors paragraph in the editor preview ([58b931d](https://github.com/kapilsharma/StoryLine/commit/58b931d6b0bfb4297d5fe48820c93aa7760b7191))
* **#201:** highlight the cursors paragraph in the editor preview ([d70e789](https://github.com/kapilsharma/StoryLine/commit/d70e789cf61038c984d89e4b3ab5d2ddc7d355d2))

## [2.16.0](https://github.com/kapilsharma/StoryLine/compare/2.15.0...2.16.0) (2026-10-21)


### Features

* **#182:** filter board cards by status and % complete ([14e3036](https://github.com/kapilsharma/StoryLine/commit/14e3036261b9289f796aba08391d9a2211dbc533))
* **#182:** filter board cards by status and % complete ([c8bea01](https://github.com/kapilsharma/StoryLine/commit/c8bea016d1c90111dcfb3e8771ea6fafb42d6fc3))

## [2.15.0](https://github.com/kapilsharma/StoryLine/compare/2.14.1...2.15.0) (2026-10-21)


### Features

* **#193:** Font setting for normal text ([31e0e13](https://github.com/kapilsharma/StoryLine/commit/31e0e13fe70b4d9212bbc6c6d742bf9c7361eb04))
* **#193:** Font setting for normal text ([ed827e6](https://github.com/kapilsharma/StoryLine/commit/ed827e6c81b275502b3619faa3140932967e240d))

## [2.14.1](https://github.com/kapilsharma/StoryLine/compare/2.14.0...2.14.1) (2026-10-21)


### Bug Fixes

* **169:** build before e2e, isolate app config, cover 2.x features ([5e2ad6a](https://github.com/kapilsharma/StoryLine/commit/5e2ad6a840b4239fdf56b84226f247cb7af27d44))
* **169:** build before e2e, isolate app config, cover 2.x features ([c1403db](https://github.com/kapilsharma/StoryLine/commit/c1403db03bb9ba1a82432eaa642a4211c76a219c))

## [2.14.0](https://github.com/kapilsharma/StoryLine/compare/2.13.2...2.14.0) (2026-10-21)


### Features

* **#194:** word count in the editors ([f286d71](https://github.com/kapilsharma/StoryLine/commit/f286d719a060534f3b6b01e314405bb7a6279570))
* **#194:** word count in the editors ([757c68a](https://github.com/kapilsharma/StoryLine/commit/757c68ae4ebb38719e4c85231a179063741abd87))

## [2.13.2](https://github.com/kapilsharma/StoryLine/compare/2.13.1...2.13.2) (2026-10-21)


### Performance Improvements

* **#184:** in-memory project index — edits cost the files they touch ([47d4df5](https://github.com/kapilsharma/StoryLine/commit/47d4df545c054d5ff70deb2c56e74accfebefe56))
* **#184:** in-memory project index — edits cost the files they touch ([bf0bfae](https://github.com/kapilsharma/StoryLine/commit/bf0bfae21e817c5bc957a25459aa9130da4bfc8a))

## [2.13.1](https://github.com/kapilsharma/StoryLine/compare/2.13.0...2.13.1) (2026-10-19)


### Bug Fixes

* **#176:** spawn npm via shell on Windows in export:static ([72b81ab](https://github.com/kapilsharma/StoryLine/commit/72b81ab664936873402d49a03b36249147fd923d))
* **#176:** spawn npm via shell on Windows in export:static ([da78082](https://github.com/kapilsharma/StoryLine/commit/da78082893e9710c51a2f604b9045a9b7d39273d))

## [2.13.0](https://github.com/kapilsharma/StoryLine/compare/2.12.0...2.13.0) (2026-10-19)


### Features

* **#175:** Add multiple characters ([4d0c30e](https://github.com/kapilsharma/StoryLine/commit/4d0c30ee5091a8d0af91e81808ca055e4873fd62))
* **#175:** Add multiple characters ([8e116c1](https://github.com/kapilsharma/StoryLine/commit/8e116c1739710f7399349df8d500bab27df28e6d))

## [2.12.0](https://github.com/kapilsharma/StoryLine/compare/2.11.0...2.12.0) (2026-10-18)


### Features

* **#172:** Add multiple chapters ([8d51f4b](https://github.com/kapilsharma/StoryLine/commit/8d51f4b60667eae475bc49e8b6a8935cd6321fe4))
* **#172:** Add multiple chapters ([2f64575](https://github.com/kapilsharma/StoryLine/commit/2f64575883b295a24ace19fd9020591ca354ded6))

## [2.11.0](https://github.com/kapilsharma/StoryLine/compare/2.10.0...2.11.0) (2026-10-15)


### Features

* **#165:** Percent complete on cards ([85b7d06](https://github.com/kapilsharma/StoryLine/commit/85b7d065aed7aa9835da6aa1cf7ed5d9733bda2e))
* **#165:** Percent complete on cards ([6dde2d2](https://github.com/kapilsharma/StoryLine/commit/6dde2d228d20870197095cc08bb6e83063bb1bb5))

## [2.10.0](https://github.com/kapilsharma/StoryLine/compare/2.9.0...2.10.0) (2026-10-14)


### Features

* **#164:** expand_collapse all ([9a24f8c](https://github.com/kapilsharma/StoryLine/commit/9a24f8cb9c1f8e6f500dd609221760e2cc2f8287))
* **#164:** expand_collapse all ([7fd9da9](https://github.com/kapilsharma/StoryLine/commit/7fd9da9e40ae3040d9b4d4bd6f6d726ba836ddb1))

## [2.9.0](https://github.com/kapilsharma/StoryLine/compare/2.8.4...2.9.0) (2026-10-14)


### Features

* **#161:** Show single Card in collapsed row and col ([da7695c](https://github.com/kapilsharma/StoryLine/commit/da7695c6d0300db428e8b8a982116a5016853897))
* **#161:** Show single Card in collapsed row and col ([4976137](https://github.com/kapilsharma/StoryLine/commit/49761370f44fef625f9ca81dda7d69332f11ca21))

## [2.8.4](https://github.com/kapilsharma/StoryLine/compare/2.8.3...2.8.4) (2026-10-14)


### Performance Improvements

* **#157:** Virtualize rows ([cbecf76](https://github.com/kapilsharma/StoryLine/commit/cbecf76346917b09009dbbe78dff2ee9b4d9bec8))
* **#157:** Virtualize rows ([cd338ed](https://github.com/kapilsharma/StoryLine/commit/cd338ed7cf9d16d900119657f2233ea1d2d8f578))

## [2.8.3](https://github.com/kapilsharma/StoryLine/compare/2.8.2...2.8.3) (2026-10-14)


### Performance Improvements

* **#150:** virtualize the board's column axis ([2e1e133](https://github.com/kapilsharma/StoryLine/commit/2e1e13375fedd05888b6ff948c4cbf715b52e092))
* **#150:** virtualize the board's column axis ([5fb897f](https://github.com/kapilsharma/StoryLine/commit/5fb897f9b4a12fa02b508ec79eda1dda4c60f2bb))

## [2.8.2](https://github.com/kapilsharma/StoryLine/compare/2.8.1...2.8.2) (2026-10-14)


### Performance Improvements

* **#133:** Reduce board size ([453e409](https://github.com/kapilsharma/StoryLine/commit/453e40999b71b78c8b46eb87bdd994e7dab43038))
* **#133:** Reduce board size ([e59b9d1](https://github.com/kapilsharma/StoryLine/commit/e59b9d19e1929210585a525f0e3d30d140abf6be))

## [2.8.1](https://github.com/kapilsharma/StoryLine/compare/2.8.0...2.8.1) (2026-10-13)


### Performance Improvements

* **#131:** reload only the changed entity on external edits ([a882f3f](https://github.com/kapilsharma/StoryLine/commit/a882f3f180ceb4858c746d314f61be1c349ab0bd))
* **#131:** reload only the changed entity on external edits ([c744afd](https://github.com/kapilsharma/StoryLine/commit/c744afd20f01567c32fa87420822f44f4c722af6))

## [2.8.0](https://github.com/kapilsharma/StoryLine/compare/2.7.0...2.8.0) (2026-10-13)


### Features

* **#129:** + [#130](https://github.com/kapilsharma/StoryLine/issues/130),[#132](https://github.com/kapilsharma/StoryLine/issues/132) cut board I/O and layout cost on large projects ([ff4f9db](https://github.com/kapilsharma/StoryLine/commit/ff4f9db6e4284d85d5339ba1fe16b919af47a4aa))


### Performance Improvements

* **#129:** + [#130](https://github.com/kapilsharma/StoryLine/issues/130),[#132](https://github.com/kapilsharma/StoryLine/issues/132) cut board I/O and layout cost on large projects ([d2fd82d](https://github.com/kapilsharma/StoryLine/commit/d2fd82dae7af546d89d1a69a32c94fd9cc3fb32f))

## [2.7.0](https://github.com/kapilsharma/StoryLine/compare/2.6.1...2.7.0) (2026-10-10)


### Features

* **#140:** Add filters on board ([e164e37](https://github.com/kapilsharma/StoryLine/commit/e164e37eb845c58efd1f783abd21ee5044f48ba5))
* **#140:** Add filters on board ([4ab9151](https://github.com/kapilsharma/StoryLine/commit/4ab9151fc74951f97563916afb6c34b4fd2d0374))

## [2.6.1](https://github.com/kapilsharma/StoryLine/compare/2.6.0...2.6.1) (2026-10-09)


### Bug Fixes

* **#137:** handle Google Drive transient errors in watcher, snapshot … ([edf28c6](https://github.com/kapilsharma/StoryLine/commit/edf28c6c3fdc2a27c21cfd1786fa80fdcf7c7088))
* **#137:** handle Google Drive transient errors in watcher, snapshot and live-reload ([2a7eab3](https://github.com/kapilsharma/StoryLine/commit/2a7eab33f15a1d4c18cf8b8dd76eca34c003121b))

## [2.6.0](https://github.com/kapilsharma/StoryLine/compare/2.5.0...2.6.0) (2026-10-09)


### Features

* **#134:** set ZoeyNyxx icon on the Electron BrowserWindow ([e1a279d](https://github.com/kapilsharma/StoryLine/commit/e1a279d205bd6c8dbf6178e1d0b6c758850fc595))
* **#134:** set ZoeyNyxx icon on the Electron BrowserWindow ([ee809ee](https://github.com/kapilsharma/StoryLine/commit/ee809ee1e1c94b0031221514630c54ebbb667c46))

## [2.5.0](https://github.com/kapilsharma/StoryLine/compare/2.4.1...2.5.0) (2026-10-08)


### Features

* **#125:** scene export to markdown and pdf ([ccfbda3](https://github.com/kapilsharma/StoryLine/commit/ccfbda31cb2ab3ec3f9c18e4653fd8f6bf9c9f2f))
* **#125:** scene export to markdown and pdf ([7c53458](https://github.com/kapilsharma/StoryLine/commit/7c5345808fe07829d81a872c8401a478a3b5e8c8))

## [2.4.1](https://github.com/kapilsharma/StoryLine/compare/2.4.0...2.4.1) (2026-10-08)


### Bug Fixes

* **#122:** Fixed create chapter not working on scenes tab ([216a489](https://github.com/kapilsharma/StoryLine/commit/216a489e3ce261586be01a36161c14810f4a0d68))
* **#122:** Fixed create chapter not working on scenes tab ([5731833](https://github.com/kapilsharma/StoryLine/commit/57318339cf90264cbd4549573dd1729d3d309b81))

## [2.4.0](https://github.com/kapilsharma/StoryLine/compare/2.3.0...2.4.0) (2026-10-08)


### Features

* **#119:** plot rows high-level planning threads on the board ([d145b39](https://github.com/kapilsharma/StoryLine/commit/d145b39a4823c2bc1db95f16ce0d516460626710))
* **#119:** plot rows high-level planning threads on the board ([873b9da](https://github.com/kapilsharma/StoryLine/commit/873b9da06a1b9820070c691b02f942b70c9c4481))

## [2.3.0](https://github.com/kapilsharma/StoryLine/compare/2.2.0...2.3.0) (2026-10-07)


### Features

* **#116:** hover text indicator on cards ([1bd8030](https://github.com/kapilsharma/StoryLine/commit/1bd8030fd49939b5ab33fbf0968ef3149c374114))
* **#116:** hover text indicator on cards ([f64346f](https://github.com/kapilsharma/StoryLine/commit/f64346f1671b79b668de4d0abfb5ce927b5f9d4e))

## [2.2.0](https://github.com/kapilsharma/StoryLine/compare/2.1.1...2.2.0) (2026-10-07)


### Features

* **#111:** Card hover ([954a6af](https://github.com/kapilsharma/StoryLine/commit/954a6afaf51bb832caca8d7438b3d49a29f66f15))
* **#111:** Card hover ([0eb8ae6](https://github.com/kapilsharma/StoryLine/commit/0eb8ae6faad78e99697b053ee19db2e286bde523))

## [2.1.1](https://github.com/kapilsharma/StoryLine/compare/2.1.0...2.1.1) (2026-10-07)


### Bug Fixes

* **105:** LLM docs ([aab5aee](https://github.com/kapilsharma/StoryLine/commit/aab5aee948d1513cef61d887ff7c34bb3ff87a98))
* **105:** LLM docs ([62fd6f6](https://github.com/kapilsharma/StoryLine/commit/62fd6f63082b787706302d91690e76dcf1a8b838))

## [2.1.0](https://github.com/kapilsharma/StoryLine/compare/2.0.0...2.1.0) (2026-10-07)


### Features

* **108:** Card status icon on board ([d6a6b1d](https://github.com/kapilsharma/StoryLine/commit/d6a6b1d1d7ab53286d8eeeded0520aa376a10928))
* **108:** Card status icon on board ([ad5491a](https://github.com/kapilsharma/StoryLine/commit/ad5491ac0767393f19ef767a181d9a87628720ec))

## [2.0.0](https://github.com/kapilsharma/StoryLine/compare/1.6.4...2.0.0) (2026-10-07)


### ⚠ BREAKING CHANGES

* **#104:** entity-backed arbitrary-depth column hierarchy with per-level notes

### Features

* **#104:** entity-backed arbitrary-depth column hierarchy with per-level notes ([ec6e5a8](https://github.com/kapilsharma/StoryLine/commit/ec6e5a8721e3fe7799a336e36cb26a9337837c6e))
* **#104:** Merge pull request [#106](https://github.com/kapilsharma/StoryLine/issues/106) from kapilsharma/feat_104-heading-for-book-part-chapter-and-scene ([bb3ec3d](https://github.com/kapilsharma/StoryLine/commit/bb3ec3d7495a9dd206404c687284a1b33bea3f85))


### Bug Fixes

* **105:** Resolved conflicts ([27d7ef4](https://github.com/kapilsharma/StoryLine/commit/27d7ef4517eb7c1ae4ca258b9fd75e312b1a4c32))

## [1.6.4](https://github.com/kapilsharma/StoryLine/compare/1.6.3...1.6.4) (2026-09-23)


### Bug Fixes

* **101:** Multi project export from UI ([0437543](https://github.com/kapilsharma/StoryLine/commit/0437543a12e5c57b367c770609494735c14cedcc))
* **101:** Multi project export from UI ([4439a5f](https://github.com/kapilsharma/StoryLine/commit/4439a5f5354de1ae843cc4ab5a2d4cb2a05e7161))

## [1.6.3](https://github.com/kapilsharma/StoryLine/compare/1.6.2...1.6.3) (2026-09-23)


### Bug Fixes

* **#48:** export from app ([3704ee9](https://github.com/kapilsharma/StoryLine/commit/3704ee9bdf46afc504494e987adc5d36fd2c93ba))
* **#48:** export from app ([a86ee32](https://github.com/kapilsharma/StoryLine/commit/a86ee3250333f5c5f8577c0de176145fefda7d96))
* **48:** fixed failing test case ([086980e](https://github.com/kapilsharma/StoryLine/commit/086980e367a7bf0de1d73bd4266b5c42b1bde4f4))

## [1.6.2](https://github.com/kapilsharma/StoryLine/compare/1.6.1...1.6.2) (2026-09-22)


### Bug Fixes

* **#95:** Add favicon in generated site ([aad7ab4](https://github.com/kapilsharma/StoryLine/commit/aad7ab4e5f2f2f9b8711dc563ee4f0079d761ebf))
* **#95:** Add favicon in generated site ([3f83b9e](https://github.com/kapilsharma/StoryLine/commit/3f83b9ed039a3696b8a7ce2e3049501f0ba7a5a1))

## [1.6.1](https://github.com/kapilsharma/StoryLine/compare/1.6.0...1.6.1) (2026-09-22)


### Bug Fixes

* **#92:** pass --repo to gh release edit so it works without a checkout ([5bdc6c7](https://github.com/kapilsharma/StoryLine/commit/5bdc6c716b12cb9679eb4787e43649ed95cb65b1))
* **#92:** pass --repo to gh release edit so it works without a checkout ([bd19de1](https://github.com/kapilsharma/StoryLine/commit/bd19de1fcfa3ef31a7b0fef10f0c5e410863e10e))

## [1.6.0](https://github.com/kapilsharma/StoryLine/compare/1.5.0...1.6.0) (2026-09-22)


### Features

* **89:** credit line at bottom right on generated fiels ([ba27b51](https://github.com/kapilsharma/StoryLine/commit/ba27b512c74bf3ab6bb368c34a6a65aac3199919))
* **89:** credit line at bottom right on generated fiels ([3872421](https://github.com/kapilsharma/StoryLine/commit/387242174dd5a9dbf65307f21ad42b471919ad7c))

## [1.5.0](https://github.com/kapilsharma/StoryLine/compare/1.4.0...1.5.0) (2026-09-19)


### Features

* **86:** Merge pull request [#87](https://github.com/kapilsharma/StoryLine/issues/87) from kapilsharma/issue-86-static-site-project ([9455f14](https://github.com/kapilsharma/StoryLine/commit/9455f14a37a50c22be84fdb797c13343ddf04d20))
* **86:** Project groups ([9455f14](https://github.com/kapilsharma/StoryLine/commit/9455f14a37a50c22be84fdb797c13343ddf04d20))
* **86:** Project groups ([81c94f7](https://github.com/kapilsharma/StoryLine/commit/81c94f753631beada5867a31e778ba77a4ffd683))

## [1.4.0](https://github.com/kapilsharma/StoryLine/compare/1.3.0...1.4.0) (2026-08-18)


### Features

* **#83:** Editable note at right ([67fbf71](https://github.com/kapilsharma/StoryLine/commit/67fbf71bfdde36f4ec8c7bb94990b6bd675512d9))
* **#83:** Editable note at right ([c34f031](https://github.com/kapilsharma/StoryLine/commit/c34f031d9146037bad260f6b7c99f8e9015a3dee)), closes [#83](https://github.com/kapilsharma/StoryLine/issues/83)
* **#83:** Merge pull request [#84](https://github.com/kapilsharma/StoryLine/issues/84) from kapilsharma/issue-83-editable-note-at-right ([67fbf71](https://github.com/kapilsharma/StoryLine/commit/67fbf71bfdde36f4ec8c7bb94990b6bd675512d9))

## [1.3.0](https://github.com/kapilsharma/StoryLine/compare/1.2.0...1.3.0) (2026-08-17)


### Features

* **#80:** Merge pull request [#81](https://github.com/kapilsharma/StoryLine/issues/81) from kapilsharma/issue-80-multiline-row-title ([a96dcf5](https://github.com/kapilsharma/StoryLine/commit/a96dcf5eb377017237e30c952ece116972c46239))
* **#80:** two-line row headers, expandable names and a resizable hea… ([a96dcf5](https://github.com/kapilsharma/StoryLine/commit/a96dcf5eb377017237e30c952ece116972c46239))
* **#80:** two-line row headers, expandable names and a resizable header column ([8248ee4](https://github.com/kapilsharma/StoryLine/commit/8248ee43fa59d58478af3ac4eb452248da91ede3)), closes [#80](https://github.com/kapilsharma/StoryLine/issues/80)

## [1.2.0](https://github.com/kapilsharma/StoryLine/compare/1.1.0...1.2.0) (2026-08-17)


### Features

* **#77:** Merge pull request [#78](https://github.com/kapilsharma/StoryLine/issues/78) from kapilsharma/issue-77-sl-docs ([789d26c](https://github.com/kapilsharma/StoryLine/commit/789d26c7eea754ebcf63876cd81d7b7ca62b93e5))
* **#77:** SL Docs ([789d26c](https://github.com/kapilsharma/StoryLine/commit/789d26c7eea754ebcf63876cd81d7b7ca62b93e5))
* **#77:** SL Docs ([0b501e2](https://github.com/kapilsharma/StoryLine/commit/0b501e268486c1b694c7aa2c9b9235f999086830))

## [1.1.0](https://github.com/kapilsharma/StoryLine/compare/1.0.0...1.1.0) (2026-08-17)


### Features

* **#71:** Dracula example ([d385430](https://github.com/kapilsharma/StoryLine/commit/d385430aaf53763ac560b4ba717f27770e767288))
* **#71:** Dracula example ([961b401](https://github.com/kapilsharma/StoryLine/commit/961b40165ec8106def5cd82001b7b0ce4310bd48))

## [1.0.0](https://github.com/kapilsharma/StoryLine/compare/0.13.0...1.0.0) (2026-08-16)


### ⚠ BREAKING CHANGES

* **#68:** search, assets, and study-notes support

### Features

* **#68:** search, assets, and study-notes support ([8c87b78](https://github.com/kapilsharma/StoryLine/commit/8c87b78e867c1c1e5be9ac033ce932e1ebd34196))

## [0.13.0](https://github.com/kapilsharma/StoryLine/compare/0.12.0...0.13.0) (2026-08-12)


### Features

* **#55:** show note icon on characters in the Characters tab ([f92575a](https://github.com/kapilsharma/StoryLine/commit/f92575abf5b6d660e0be95659b02061729862f6f))
* **#55:** show note icon on characters in the Characters tab ([9106dc0](https://github.com/kapilsharma/StoryLine/commit/9106dc05c6a0f1003557021377b51404776dcec4)), closes [#55](https://github.com/kapilsharma/StoryLine/issues/55)

## [0.12.0](https://github.com/kapilsharma/StoryLine/compare/0.11.0...0.12.0) (2026-08-12)


### Features

* **#52:** read real settings colours in static-site export ([0481717](https://github.com/kapilsharma/StoryLine/commit/04817173773b299f494ed337dd6b25292080b2dc))
* **#52:** read real settings colours in static-site export ([21e5413](https://github.com/kapilsharma/StoryLine/commit/21e5413db941f9be65f0efa1750cea7e3d0cdf68)), closes [#52](https://github.com/kapilsharma/StoryLine/issues/52)

## [0.11.0](https://github.com/kapilsharma/StoryLine/compare/0.10.0...0.11.0) (2026-08-12)


### Features

* **#46:** Card note indicator ([2e80908](https://github.com/kapilsharma/StoryLine/commit/2e8090853ee5b56117d7e3cf62d70245c21dba1a))
* **#46:** Card note indicator ([bb6c7ea](https://github.com/kapilsharma/StoryLine/commit/bb6c7ead9f717ea6d4119cf4bb811237602b2b2a))
* **#46:** Merge pull request [#50](https://github.com/kapilsharma/StoryLine/issues/50) from kapilsharma/issue-46-card-note-indicator ([2e80908](https://github.com/kapilsharma/StoryLine/commit/2e8090853ee5b56117d7e3cf62d70245c21dba1a))

## [0.10.0](https://github.com/kapilsharma/StoryLine/compare/0.9.0...0.10.0) (2026-08-11)


### Features

* **#41:** Character note on board ([1be7c05](https://github.com/kapilsharma/StoryLine/commit/1be7c059ddd312d416b2208ed0b5ab91994a1d30))
* **#41:** Character note on board ([7c6bf58](https://github.com/kapilsharma/StoryLine/commit/7c6bf5831ca3893720a8ef425bd000bbbbddf654))
* **#41:** Merge pull request [#42](https://github.com/kapilsharma/StoryLine/issues/42) from kapilsharma/issue-41-character-note-on-board ([1be7c05](https://github.com/kapilsharma/StoryLine/commit/1be7c059ddd312d416b2208ed0b5ab91994a1d30))

## [0.9.0](https://github.com/kapilsharma/StoryLine/compare/0.8.0...0.9.0) (2026-08-11)


### Features

* **#33:** Character note ([30e054c](https://github.com/kapilsharma/StoryLine/commit/30e054cff61be35f441a21d911dab748378d41ed))
* **#33:** Character note ([1e86975](https://github.com/kapilsharma/StoryLine/commit/1e86975ac0ddea9d2710b80280f3b7471b35d213))

## [0.8.0](https://github.com/kapilsharma/StoryLine/compare/0.7.0...0.8.0) (2026-08-11)


### Features

* **#36:** LLM Wiki ([0b0cb1c](https://github.com/kapilsharma/StoryLine/commit/0b0cb1c6ebd5af30416b4f29071f3c00d48c99c4))
* **#36:** LLM Wiki ([05273f9](https://github.com/kapilsharma/StoryLine/commit/05273f97359d100a154e15e267b689c10bddd140))

## [0.7.0](https://github.com/kapilsharma/StoryLine/compare/0.6.0...0.7.0) (2026-08-11)


### Features

* **#30:** Family tree timeline ([c6e7810](https://github.com/kapilsharma/StoryLine/commit/c6e7810eb834940608aa65b57f516da8329f61a3))
* **#30:** Family tree timeline ([c4cb0d8](https://github.com/kapilsharma/StoryLine/commit/c4cb0d89fe3cf2a89c099d5d8f453621a47ffa61))
* **#30:** Merge pull request [#34](https://github.com/kapilsharma/StoryLine/issues/34) from kapilsharma/Iss30-family-tree-calendar ([c6e7810](https://github.com/kapilsharma/StoryLine/commit/c6e7810eb834940608aa65b57f516da8329f61a3))

## [0.6.0](https://github.com/kapilsharma/StoryLine/compare/0.5.2...0.6.0) (2026-08-11)


### Features

* **#29:** Integrate family tree ([cb6f75d](https://github.com/kapilsharma/StoryLine/commit/cb6f75db6b74c50d87d3a79eeb4be3a1b1ef355c))
* **#29:** Integrate family tree ([269ad2b](https://github.com/kapilsharma/StoryLine/commit/269ad2b5373bb566141fb2efade15f89b5da5b71))
* **#29:** Merge pull request [#31](https://github.com/kapilsharma/StoryLine/issues/31) from kapilsharma/Iss29-Integrate-Family-Tree ([cb6f75d](https://github.com/kapilsharma/StoryLine/commit/cb6f75db6b74c50d87d3a79eeb4be3a1b1ef355c))

## [0.5.2](https://github.com/kapilsharma/StoryLine/compare/0.5.1...0.5.2) (2026-08-10)


### Bug Fixes

* **#26:** Set dark theme as default for static site ([7a60764](https://github.com/kapilsharma/StoryLine/commit/7a60764930ce391f86cd0ce71135f61ba8727bbc))
* **#26:** Set dark theme as default for static site ([ea86934](https://github.com/kapilsharma/StoryLine/commit/ea8693456dd90a514e5de7b8668b56303105ac35))
* **#27:** Merge pull request [#27](https://github.com/kapilsharma/StoryLine/issues/27) from kapilsharma/issue-26-static-site-default-theme-dark ([7a60764](https://github.com/kapilsharma/StoryLine/commit/7a60764930ce391f86cd0ce71135f61ba8727bbc))

## [0.5.1](https://github.com/kapilsharma/StoryLine/compare/0.5.0...0.5.1) (2026-08-10)


### Bug Fixes

* **#22:** Fix npm audit issue ([4e60cf8](https://github.com/kapilsharma/StoryLine/commit/4e60cf88feb62d2a1ced64f1ae66189379b81177))
* **#22:** Fix npm audit issue ([7cf38b7](https://github.com/kapilsharma/StoryLine/commit/7cf38b7b977e51e8e405b484fb693e9bfd2cce7b))
* **#22:** Merge pull request [#23](https://github.com/kapilsharma/StoryLine/issues/23) from kapilsharma/issue-22-npm-audit-issue ([4e60cf8](https://github.com/kapilsharma/StoryLine/commit/4e60cf88feb62d2a1ced64f1ae66189379b81177))

## [0.5.0](https://github.com/kapilsharma/StoryLine/compare/0.4.0...0.5.0) (2026-08-10)


### Features

* **18:** Merge pull request [#20](https://github.com/kapilsharma/StoryLine/issues/20) from kapilsharma/Issue-18-static-web-export ([50540ba](https://github.com/kapilsharma/StoryLine/commit/50540ba6d7da0272be25197a04f59e68a3a2f798))
* **18:** Static web export ([ae8b66e](https://github.com/kapilsharma/StoryLine/commit/ae8b66ece2807ce51760b1a88bc6f6a8cff99825))

## [0.4.0](https://github.com/kapilsharma/StoryLine/compare/0.3.2...0.4.0) (2026-08-05)


### Features

* **#15:** full add form in a modal on the board ([3a2b3a1](https://github.com/kapilsharma/StoryLine/commit/3a2b3a1d40ee491ef5d5fac38330c86291335bce))
* **#15:** open the full character/timeline form in a modal from the board ([e12d34d](https://github.com/kapilsharma/StoryLine/commit/e12d34da0795c6d18452bc68259c4460321fdd79))
* **#16:** Merge from kapilsharma/feat-board-add-modal ([3a2b3a1](https://github.com/kapilsharma/StoryLine/commit/3a2b3a1d40ee491ef5d5fac38330c86291335bce))

## [0.3.2](https://github.com/kapilsharma/StoryLine/compare/0.3.1...0.3.2) (2026-08-05)


### Bug Fixes

* **#12:** use theme colour for recent project names ([9ace9a3](https://github.com/kapilsharma/StoryLine/commit/9ace9a3356593c9d7217450c0132f2bfe5680039))
* **#12:** use theme colour for recent project names ([20a3847](https://github.com/kapilsharma/StoryLine/commit/20a384731d6297c75842dc33e2c554ff21e8240b))

## [0.3.1](https://github.com/kapilsharma/StoryLine/compare/0.3.0...0.3.1) (2026-08-05)


### Bug Fixes

* **#4:** publish installers to the GitHub release (releaseType: release) ([245c0d8](https://github.com/kapilsharma/StoryLine/commit/245c0d82e87752ace674888a7ce32412ca892146))
* **build issue:** Merge pull request [#10](https://github.com/kapilsharma/StoryLine/issues/10) from kapilsharma/fix-installer-publish ([926b1bc](https://github.com/kapilsharma/StoryLine/commit/926b1bc7f8924d083125a8add83ca8be1aec69b9))

## [0.3.0](https://github.com/kapilsharma/StoryLine/compare/0.2.0...0.3.0) (2026-08-05)


### Features

* **#4:** electron-builder packaging (icons, config, build docs) ([7c92d2e](https://github.com/kapilsharma/StoryLine/commit/7c92d2e253c94052eead0a2ad82e5dfaa06a227d))
* **#4:** electron-builder packaging (icons, config, build docs) ([468fd1d](https://github.com/kapilsharma/StoryLine/commit/468fd1d3d2e43306fc82652adfd8ccb65923d98f))
* **Iss0:** v0.1.0 ([b5d69a0](https://github.com/kapilsharma/StoryLine/commit/b5d69a07567ebe0aacff7030d83e3a5b0e8d97fc))


### Bug Fixes

* **#1:** Added example project ([699b815](https://github.com/kapilsharma/StoryLine/commit/699b815bd5ccd4dadbc07109a2ca8447542b9731))
* **#2:** GirHub Actions ([165ed74](https://github.com/kapilsharma/StoryLine/commit/165ed74f82112d6f2dd87d73eee8c7a0db57ef2b))
* **#2:** GirHub Actions ([fc2e1ee](https://github.com/kapilsharma/StoryLine/commit/fc2e1ee4515bd95793b57d3d17b739ffdb4ebda9))
* **#4:** Merge pull request [#8](https://github.com/kapilsharma/StoryLine/issues/8) from kapilsharma/fix-tag-naming ([b55df1d](https://github.com/kapilsharma/StoryLine/commit/b55df1d3dbeaab176f349bcd7da1890d9b130727))
* **#4:** use bare version tags and align electron-builder publish ([b55df1d](https://github.com/kapilsharma/StoryLine/commit/b55df1d3dbeaab176f349bcd7da1890d9b130727))
* **#4:** use bare version tags and align electron-builder publish ([4bc2806](https://github.com/kapilsharma/StoryLine/commit/4bc28061bbb1735eb191e610cec93e309013a737))

## [0.2.0](https://github.com/kapilsharma/StoryLine/compare/zn-story-line-0.1.0...zn-story-line-0.2.0) (2026-08-05)


### Features

* **#4:** electron-builder packaging (icons, config, build docs) ([7c92d2e](https://github.com/kapilsharma/StoryLine/commit/7c92d2e253c94052eead0a2ad82e5dfaa06a227d))
* **#4:** electron-builder packaging (icons, config, build docs) ([468fd1d](https://github.com/kapilsharma/StoryLine/commit/468fd1d3d2e43306fc82652adfd8ccb65923d98f))
* **Iss0:** v0.1.0 ([b5d69a0](https://github.com/kapilsharma/StoryLine/commit/b5d69a07567ebe0aacff7030d83e3a5b0e8d97fc))


### Bug Fixes

* **#1:** Added example project ([699b815](https://github.com/kapilsharma/StoryLine/commit/699b815bd5ccd4dadbc07109a2ca8447542b9731))
* **#2:** GirHub Actions ([165ed74](https://github.com/kapilsharma/StoryLine/commit/165ed74f82112d6f2dd87d73eee8c7a0db57ef2b))
* **#2:** GirHub Actions ([fc2e1ee](https://github.com/kapilsharma/StoryLine/commit/fc2e1ee4515bd95793b57d3d17b739ffdb4ebda9))

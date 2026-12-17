import type { BoardData } from '@shared/ipc'
import { parseSubpath, resolveLink, type DeepLink, type Resolved } from '@shared/deepLink'

/**
 * Zyx Plot links in notes (#244): `[[Thettana.zyxp#Board#card:Item#Heading]]`.
 * Pure, so it is unit-tested. Reading the subpath and finding what it names is
 * Zyx Plot's own code (`@shared/deepLink`); this is the StoryLine side: telling
 * these links from note links, their label, whether they lead anywhere, and
 * where a heading sits in a note.
 *
 * The `.zyxp` file is Zyx Plot's link file, named after the project folder and
 * kept beside it. StoryLine never reads it: the name is enough.
 */

export interface ZyxTarget {
  /** The link file's name without folders or `.zyxp`: the project folder it stands for. */
  project: string
  /** Everything after the file name, `#Board#Item#Heading`; '' for none. */
  subpath: string
}

/** A wiki-link target that is a Zyx Plot link, or null for an ordinary note link. */
export function zyxTarget(target: string): ZyxTarget | null {
  const hash = target.indexOf('#')
  const file = (hash < 0 ? target : target.slice(0, hash)).trim()
  const m = /(?:^|[\\/])([^\\/]+)\.zyxp$/i.exec(file)
  if (!m) return null
  return { project: m[1], subpath: hash < 0 ? '' : target.slice(hash) }
}

/**
 * What a link shows without a `|label`: its last part, so a heading, else the
 * item, else the board, else the project. Never the raw `X.zyxp#…` text.
 */
export function zyxLabel(t: ZyxTarget): string {
  const link = parseSubpath(t.subpath)
  if (link.heading) return link.heading.split('#').filter(Boolean).pop() ?? link.heading
  if (link.item) return link.item.name
  return link.board ?? t.project
}

/** The project folder's name: the last part of the root path, or null when it isn't known (a published site). */
export function projectFolder(root: string | undefined | null): string | null {
  if (!root || root === '/') return null
  const parts = root.split(/[\\/]+/).filter(Boolean)
  return parts.length ? parts[parts.length - 1] : null
}

export type ZyxResolution =
  | { ok: false }
  | { ok: true; link: DeepLink; resolved: Resolved }

/**
 * Where a link leads in this project, or not ok when it doesn't: another
 * project's link file (only checked when the folder is known), or a board or
 * item that isn't here. A link to the link file alone (`[[Thettana.zyxp]]`)
 * leads to the project, so it is ok.
 */
export function resolveZyx(t: ZyxTarget, boards: readonly BoardData[], folder: string | null): ZyxResolution {
  if (folder !== null && t.project.trim().toLowerCase() !== folder.trim().toLowerCase()) return { ok: false }
  const link = parseSubpath(t.subpath)
  const resolved = resolveLink(boards, link)
  if (resolved.missing !== null) return { ok: false }
  return { ok: true, link, resolved }
}

/**
 * Mark Zyx Plot links that lead nowhere as broken, as {@link markBrokenWikiLinks}
 * does for note links, so they never look live and do nothing.
 */
export function markBrokenZyxLinks(html: string, boards: readonly BoardData[], folder: string | null): string {
  return html.replace(
    /<a href="#" class="wikilink zyx-link" data-zyx-project="([^"]*)" data-zyx-link="([^"]*)">/g,
    (whole, project: string, subpath: string) =>
      resolveZyx({ project: unescapeAttr(project), subpath: unescapeAttr(subpath) }, boards, folder).ok
        ? whole
        : whole.replace('class="wikilink zyx-link"', 'class="wikilink zyx-link broken"')
  )
}

/** Undo the attribute escaping the markdown renderer applies. */
export function unescapeAttr(s: string): string {
  return s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
}

/** A heading in a note's markdown, with where its line starts. */
export interface HeadingAt {
  level: number
  text: string
  offset: number
}

/** The ATX headings (`## Text`) of a note, outside fenced code, with their offsets. */
export function markdownHeadings(md: string): HeadingAt[] {
  const out: HeadingAt[] = []
  let offset = 0
  let fence: string | null = null
  for (const line of md.split('\n')) {
    const f = /^\s{0,3}(`{3,}|~{3,})/.exec(line)
    if (f) {
      if (fence === null) fence = f[1][0]
      else if (f[1][0] === fence) fence = null
    } else if (fence === null) {
      const m = /^\s{0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/.exec(line.replace(/\r$/, ''))
      if (m) out.push({ level: m[1].length, text: m[2], offset })
    }
    offset += line.length + 1
  }
  return out
}

import matter from 'gray-matter'
import { CORE_SCHEMA, safeLoad } from 'js-yaml'

/**
 * Frontmatter parse/serialize. Pure (no filesystem) for testability.
 *
 * Decisions log: round-trip via gray-matter. The markdown body
 * (`## Notes` / `## Research`) is preserved verbatim; only frontmatter is
 * rewritten (see Requirements/CLAUDE.md).
 */

export interface ParsedFile {
  /** Parsed YAML frontmatter as a plain object. */
  data: Record<string, unknown>
  /** Raw markdown body, exactly as it followed the frontmatter block. */
  body: string
}

/**
 * Read YAML as Obsidian does, and so as Zyx Plot does (#251): the YAML 1.2 core
 * schema, with no implicit timestamps. js-yaml's default schema (YAML 1.1) reads
 * an unquoted `created: 2026-12-01` as a Date, which a save then wrote back as
 * `2026-12-01T00:00:00.000Z`, or dropped where only a string was kept. Numbers,
 * true/false and lists read the same either way.
 *
 * gray-matter's own YAML engine is the same `safeLoad` with the default schema.
 * Passing options also turns off gray-matter's parse cache, which shared one
 * `data` object between reads of identical text.
 */
const YAML_OPTIONS = {
  engines: { yaml: (text: string): object => (safeLoad(text, { schema: CORE_SCHEMA }) ?? {}) as object }
}

/** Parse a raw `.md` file into its frontmatter data and body. */
export function parseFrontmatter(raw: string): ParsedFile {
  const parsed = matter(raw, YAML_OPTIONS)
  return { data: parsed.data as Record<string, unknown>, body: parsed.content }
}

/**
 * Serialize frontmatter + body back into a `.md` string.
 * The body is written unchanged; only `data` is re-emitted as YAML.
 */
export function serializeFrontmatter(data: Record<string, unknown>, body: string): string {
  // Drop keys that are undefined so they don't serialize as `null`/`~`.
  const clean: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) clean[k] = v
  }
  return matter.stringify(body, clean)
}

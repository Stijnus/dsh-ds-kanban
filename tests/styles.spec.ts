import { describe, expect, it } from 'vitest'
import { styles } from '../src/client/styles.ts'
import { BOARD_COLUMNS as COLUMNS } from '../src/client/board.ts'

describe('accessible and responsive styles', () => {
  it('keeps narrow-layout, visible-focus, and reduced-motion rules', () => {
    expect(styles).toMatch(/@media\s*\(max-width:/u)
    expect(styles).toMatch(/focus-visible/u)
    expect(styles).toMatch(/prefers-reduced-motion/u)
  })
})

describe('status and progress colors', () => {
  it('gives every card column a status border color from theme tokens', () => {
    for (const column of COLUMNS) {
      expect(styles).toMatch(new RegExp(`\\.dsk-card\\[data-card-column=${column}\\]\\{[^}]*var\\(--dsw-alias-`, 'u'))
    }
  })

  it('colors every status badge through theme tokens', () => {
    for (const column of COLUMNS) {
      expect(styles).toMatch(new RegExp(`\\.dsk-status-${column}\\{[^}]*color:var\\(--dsw-alias-`, 'u'))
    }
  })

  it('colors the context progress bar tones through theme tokens', () => {
    for (const tone of ['ok', 'warn', 'critical'] as const) {
      expect(styles).toMatch(
        new RegExp(`\\.dsk-context-bar>span\\[data-tone=${tone}\\]\\{[^}]*background:var\\(--dsw-alias-`, 'u'),
      )
    }
    // Theme tokens only: no literal color value may leak into the status surface.
    const surface = styles.split('.dsk-card[data-card-column=inbox]')[1]?.split('.dsk-root[data-density')[0] ?? ''
    expect(surface).not.toMatch(/(?:rgb|hsl|#)[0-9a-fA-F(]/u)
  })
})

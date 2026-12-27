import { type BrowserContext, type Page, test as base, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'

const silentAudio = readFileSync('tests/e2e/fixtures/silent.m4a')

/** The statistics of the real site. The tests run the production build, so without this they would count as visitors. */
const STATISTICS = /(^|\.)(mixpanel\.com|googletagmanager\.com|google-analytics\.com)$/
const isLocal = ({ protocol, hostname }: URL) => !protocol.startsWith('http') || hostname === '127.0.0.1'

/** Keeps the pages of a context off the internet, and tells `report` what the user would not see but should not happen. */
async function guard(context: BrowserContext, report: (problem: string) => void) {
  context.on('weberror', (webError) => {
    const error = webError.error()
    const text = error.stack || error.message || 'without a message'
    // WebKit says this when the user leaves a page that still loads something: a sound of the keys, or a count for the statistics.
    const left = /^(?:Fetch API|XMLHttpRequest) cannot load (\S+) due to access control checks/.exec(text)
    if (left && (isLocal(new URL(left[1])) || STATISTICS.test(new URL(left[1]).hostname))) return
    report(`An error that nothing caught: ${text}`)
  })
  await context.route(
    (url) => !isLocal(url),
    (route) => {
      const url = new URL(route.request().url())
      // Prefetch downloads the next word without playing it. Count play() calls.
      if (url.hostname === 'dict.youdao.com') return route.fulfill({ status: 200, contentType: 'audio/mp4', body: silentAudio })
      if (!STATISTICS.test(url.hostname)) report(`A request to a site that the tests do not know: ${url.href}`)
      return route.abort()
    },
  )
}

type Fixtures = {
  /** The errors that a test causes on purpose. Any other error on a page fails the test, also if everything looks right. */
  expectedErrors: RegExp[]
  watchPages: void
  closeWindows: void
}

/** Opens every page on CET-4 chapter 1 with fixed settings and silent pronunciation. */
export const test = base.extend<Fixtures>({
  expectedErrors: [[], { option: true }],

  watchPages: [
    async ({ browser, expectedErrors }, use) => {
      const problems: string[] = []
      const watch = (context: BrowserContext) => {
        // A context that is closed right away cannot be guarded any more, and does not need it.
        guard(context, (problem) => problems.push(problem)).catch(() => undefined)
      }
      // This includes the windows that a test opens with `browser.newContext()`.
      browser.on('context', watch)
      await use()
      browser.off('context', watch)
      expect(problems.filter((problem) => !expectedErrors.some((expected) => expected.test(problem)))).toEqual([])
    },
    { auto: true },
  ],

  // Playwright leaves the contexts of `browser.newContext()` open until its browser closes, which is after hundreds of tests.
  // In WebKit each of them takes a few hundred megabytes, and the machine ran out of memory.
  closeWindows: [
    async ({ browser }, use) => {
      await use()
      await Promise.all(browser.contexts().map((context) => context.close()))
    },
    { auto: true },
  ],

  page: async ({ page }, use, testInfo) => {
    // What the page gets to know, in order. It only listens.
    await page.addInitScript(() => {
      const log: string[] = []
      ;(window as any).__log = log
      const say = (what: string, element: EventTarget | null) => {
        const field = element as HTMLInputElement
        if (!(field instanceof HTMLInputElement)) return
        log.push(`${performance.now().toFixed(1)} ${what} ${field.getAttribute('aria-label')} [${field.value}] ${field.selectionStart},${field.selectionEnd}`)
        if (log.length > 60) log.shift()
      }
      for (const type of ['focusin', 'focusout', 'beforeinput', 'textInput', 'input', 'select', 'change'])
        window.addEventListener(type, (event) => say(`${type} ${(event as InputEvent).inputType ?? ''}`, event.target), true)
      window.addEventListener('input', (event) => say('input end', event.target))
      document.addEventListener('selectionchange', () => say('selectionchange', document.activeElement))
      new MutationObserver((changes) => changes.forEach(({ target, attributeName }) => say(`attribute ${attributeName}`, target))).observe(document, {
        attributes: true,
        subtree: true,
        attributeFilter: ['value', 'class', 'aria-invalid'],
      })
    })
    await page.addInitScript(() => {
      const store = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value))
      store('currentDict', 'cet4')
      store('currentChapter', 0)
      store('randomConfig', { isOpen: false })
      store('pronunciation', {
        isOpen: true,
        volume: 1,
        type: 'us',
        name: '美音',
        isLoop: false,
        isTransRead: false,
        transVolume: 1,
        rate: 1,
      })
      store('wordDictationConfig', { isOpen: false, type: 'hideAll', openBy: 'auto' })
      store('dismissStartCardDate', '2020-01-01T00:00:00.000Z')
      store('hasSeenEnhancedPromotion', true)

      const plays: string[] = []
      ;(window as Window & { __pronPlays?: string[] }).__pronPlays = plays
      const originalPlay = HTMLAudioElement.prototype.play
      HTMLAudioElement.prototype.play = function play(this: HTMLAudioElement) {
        // The current one is still the one before when the source has just changed.
        const src = this.src || this.currentSrc
        // Safari needs a silent one during a key, so that a sound can play later.
        if (src.includes('dictvoice') && !this.muted) {
          plays.push(new URL(src).searchParams.get('audio') ?? '')
        }
        const pending = originalPlay.call(this)
        pending.catch(() => undefined)
        return pending
      }
    })

    await use(page)
    if (testInfo.status !== testInfo.expectedStatus) {
      const read = () =>
        page.evaluate(() => {
          const name = (e: Element | null) => (e ? `${e.tagName} ${e.getAttribute('aria-label') ?? e.textContent?.slice(0, 20)}` : 'none')
          const active = document.activeElement
          return JSON.stringify({
            url: location.pathname,
            active: name(active),
            selection: active instanceof HTMLInputElement ? [active.selectionStart, active.selectionEnd, active.value] : String(getSelection()),
            hasFocus: document.hasFocus(),
            visible: document.visibilityState,
            now: performance.now(),
            log: (window as any).__log.splice(0),
            files: performance.getEntriesByType('resource').filter((e) => e.name.includes('word-library')).map((e) => `${e.name.split('/').pop()} ${e.startTime.toFixed(1)}-${(e as PerformanceResourceTiming).responseEnd.toFixed(1)}`),
            fields: [...document.querySelectorAll('input,textarea')].map((e) => {
              const field = e as HTMLInputElement
              const props = Object.entries(field).find(([key]) => key.startsWith('__reactProps'))?.[1] as { value?: string } | undefined
              const tracker = (field as unknown as { _valueTracker?: { getValue(): string } })._valueTracker
              return `${field.getAttribute('aria-label')}: dom=${field.value} attribute=${field.getAttribute('value')} props=${props?.value} tracker=${tracker?.getValue()}`
            }),
            buttons: [...document.querySelectorAll('button')].map((e) => e.textContent).filter(Boolean),
          })
        })
      const said = [`PROBE ${testInfo.title} | ${testInfo.error?.message?.slice(0, 200).replace(/\s+/g, ' ')}`]
      try {
        said.push(await read())
        await page.keyboard.type('q')
        said.push(`after a key: ${await read()}`)
        const field = page.getByRole('textbox', { name: /^(abandon|large) 的释义$/ })
        await field.fill('第二次', { timeout: 2000 })
        said.push(`after another fill: ${await read()}`)
      } catch (error) {
        said.push(String(error).slice(0, 300))
      }
      console.log(said.join('\nPROBE '))
    }
  },
})

export async function readWord(page: Page): Promise<string> {
  return page.evaluate(() => {
    return [...document.querySelectorAll('span.font-mono')]
      .filter((span) => Number.parseFloat(getComputedStyle(span).fontSize) >= 40)
      .map((span) => (span.textContent === '\u2423' ? ' ' : span.textContent ?? ''))
      .join('')
  })
}

/**
 * Closes the dialog that has just opened, like a person who has seen it. It takes Esc a moment after the focus is inside, and a
 * test can be faster than that.
 */
export async function closeNewDialog(page: Page) {
  await expect(page.locator('[role="dialog"] :focus, [role="dialog"]:focus')).toHaveCount(1)
  await page.waitForTimeout(100)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
}

export { expect, type Page } from '@playwright/test'

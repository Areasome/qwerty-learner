import { expect, test } from '@playwright/test'

/** Does the page get to run something between the change of a field and its input event? */
for (const how of ['fill', 'type'] as const) {
  test(`gap ${how}`, async ({ page }) => {
    test.setTimeout(600_000)
    await page.setContent('<div id=root><input id=a value="old"></div>')
    await page.evaluate(() => {
      const a = document.getElementById('a') as HTMLInputElement
      const w = window as any
      w.gaps = 0
      w.log = {}
      let known = a.value
      const root = document.getElementById('root') as HTMLElement
      root.addEventListener('input', () => { known = a.value }, true)
      const { port1, port2 } = new MessageChannel()
      const look = (from: string) => {
        if (a.value !== known) {
          w.gaps++
          w.log[from] = (w.log[from] ?? 0) + 1
          known = a.value
        }
      }
      port1.onmessage = () => { look('task'); port2.postMessage(0) }
      port2.postMessage(0)
      const frame = () => { look('frame'); requestAnimationFrame(frame) }
      frame()
      new MutationObserver(() => look('mutation')).observe(a, { attributes: true, subtree: true, childList: true })
      document.addEventListener('selectionchange', () => look('selectionchange'))
    })
    const n = how === 'fill' ? 1500 : 3000
    for (let i = 0; i < n; i++) {
      if (how === 'fill') await page.fill('#a', `v${i}`)
      else {
        if (i % 20 === 0) await page.fill('#a', '')
        await page.press('#a', 'q')
      }
    }
    const got = await page.evaluate(() => [(window as any).gaps, JSON.stringify((window as any).log)])
    console.log(`GAP ${test.info().project.name} ${how} ${n}: ${got.join(' ')}`)
  })
}

/** The site: the phonetics come at every moment around the first correction. */
for (const how of ['fill', 'type'] as const) {
  test(`app ${how}`, async ({ page }) => {
    test.setTimeout(900_000)
    let lost = 0
    let done = 0
    const at: number[] = []
    for (let i = 0; i < 150; i++) {
      const delay = (i % 50) * 2
      await page.route(/word-library/, async (route) => {
        const response = await route.fetch()
        await new Promise((resolve) => setTimeout(resolve, delay))
        await route.fulfill({ response })
      })
      await page.goto('http://127.0.0.1:4173/import-dict')
      await page.evaluate(() => sessionStorage.clear())
      await page.getByRole('textbox', { name: '单词表' }).fill('abandon 放弃\nability 能力')
      await page.getByRole('button', { name: '下一步' }).click()
      const field = page.getByRole('textbox', { name: 'abandon 的释义', exact: true })
      if (how === 'fill') await field.fill('改过的')
      else {
        await field.click()
        await page.keyboard.press('End')
        await page.keyboard.type('qwertyuiop')
      }
      await page.waitForTimeout(150)
      const value = await field.inputValue()
      done++
      if (value !== (how === 'fill' ? '改过的' : '放弃qwertyuiop')) { lost++; at.push(delay); if (lost < 5) console.log(`APP lost ${how} at ${delay}: ${value}`) }
      await page.unroute(/word-library/)
    }
    console.log(`APP ${test.info().project.name} ${how}: lost ${lost} of ${done} at ${at}`)
    expect(done).toBe(150)
  })
}

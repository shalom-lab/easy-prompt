// Run with Playwright installed and CHROMIUM_PATH set to a local Chromium executable.
const { chromium } = require('playwright')
const { resolve } = require('node:path')
const assert = require('node:assert/strict')
const { test } = require('node:test')

test('site languages, saved preference, sharing and responsive tour', async t => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--headless=new'] })
  t.after(() => browser.close())
  const base = 'https://site.test/easy-prompt/'
  const page = await browser.newPage({ locale: 'zh-HK' })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.route(base+'**', route => {
    const name = new URL(route.request().url()).pathname.slice('/easy-prompt/'.length)
    return route.fulfill({ path: resolve(__dirname,'../site',name || 'index.html') })
  })
  await page.goto(base)
  for (const [title, href] of [['Prompt Hub', 'https://shalom-lab.github.io/awesome-prompt/'], ['GitHub', 'https://github.com/shalom-lab/easy-prompt']]) {
    const link = page.getByRole('link', { name: title, exact: true })
    assert.equal(await link.getAttribute('title'), title)
    assert.equal(await link.getAttribute('href'), href)
    assert.ok(await link.locator('svg').isVisible())
  }
  const picker = page.locator('#lang')
  assert.equal(await picker.inputValue(), 'zh-Hant')
  const storedLanguage = () => page.evaluate(() => localStorage.getItem('easy-prompt.site.language'))
  assert.equal(await storedLanguage(), 'zh-Hant')
  const codes = await picker.locator('option').evaluateAll(opts => opts.map(o => o.value))
  assert.equal(codes.length, 11)
  await picker.selectOption('ja')
  await page.reload()
  assert.equal(await picker.inputValue(), 'ja')
  await page.goto(base+'?lang=fr&test=ignored')
  assert.equal(await picker.inputValue(), 'fr')
  assert.equal(await storedLanguage(), 'ja')
  await page.click('#share')
  assert.equal(await page.inputValue('#address'), base+'?lang=fr')
  await page.keyboard.press('Escape')
  await page.goto(base+'?lang=unknown')
  assert.equal(await picker.inputValue(), 'ja')
  await page.locator('#preview').evaluate(img => img.decode())
  for (const width of [320,375,570,680,768,960,961,1024,1440]) {
    await page.setViewportSize({width,height:840})
    for (const code of codes) {
      await picker.selectOption(code)
      const issues = await page.evaluate(lang => {
        const problems = []
        if (document.documentElement.lang !== lang) problems.push('language')
        if ([...document.querySelectorAll('[data-i18n]')].some(el => !el.textContent.trim())) problems.push('empty translation')
        if (document.documentElement.scrollWidth > innerWidth) problems.push('overflow')
        if ([...document.querySelectorAll('nav .nav-icon')].some(el => el.offsetWidth < 32)) problems.push('icon size')
        const steps = document.querySelectorAll('#steps button')
        if (steps.length !== 5) problems.push('tour count')
        for (const step of steps) {
          step.click()
          const a = document.querySelector('#preview').getBoundingClientRect()
          const b = document.querySelector('#marker').getBoundingClientRect()
          if (b.left<a.left-1 || b.top<a.top-1 || b.right>a.right+1 || b.bottom>a.bottom+1) problems.push('marker')
        }
        return problems
      },code)
      assert.deepEqual(issues, [], code + ' at ' + width + 'px: ' + issues.join(','))
    }
  }
  assert.deepEqual(errors, [])
})

// Run from the repository root with Playwright installed. Only a temporary profile is used.
const {chromium}=require('playwright')
const {resolve}=require('node:path')
const {pathToFileURL}=require('node:url')
const dir=resolve('.')
async function run(){
  const browser=await chromium.launchPersistentContext('',{
    executablePath:process.env.CHROMIUM_PATH, channel:'chromium',headless:true,
    args:['--headless=new','--disable-extensions-except='+dir,'--load-extension='+dir],
    viewport:{width:360,height:600},deviceScaleFactor:2
  })
  try {
    const worker=browser.serviceWorkers()[0]||await browser.waitForEvent('serviceworker')
    const p=await browser.newPage()
    await p.goto(new URL('popup.html',worker.url()).href)
    const prompts=[
      ['Turn these notes into decisions, action items and open questions.','Work',['meetings','summary']],
      ['Rewrite this paragraph in a warm, concise voice. Keep the original meaning.','Writing',['tone','editing']],
      ['Review this function for edge cases and suggest a test for each one.','Code',['review','tests']],
      ['Explain the idea using a simple example from everyday life.','Learning',['study']],
      ['Translate this email into natural English. Keep names and dates unchanged.','Writing',['email']]
    ].map(([text,category,tags],i)=>({text,category,tags,pinned:i<2,favorite:i===0||i===2,id:'sample-'+i}))
    await p.evaluate(prompts=>chrome.storage.local.set({prompts,categories:['Work','Writing','Code','Learning']}),prompts)
    await p.reload()
    await p.waitForSelector('.prompt-item')
    const shot=async name=>{
      await p.mouse.move(0,0)
      await p.waitForTimeout(250)
      await p.screenshot({path:'site/assets/'+name+'.png'})
    }
    await shot('library')
    await p.fill('#new-prompt','Turn a rough outline into a clear, three-part project brief.')
    await p.keyboard.press('Tab')
    await shot('save')
    await p.fill('#new-prompt','')
    await p.click('#pin-filter')
    await shot('filter')
    await p.keyboard.press('Escape')
    await p.locator('.prompt-item').first().hover()
    await p.locator('.edit-btn').first().click()
    await shot('edit')
    await p.keyboard.press('Escape')
    await p.click('#settings-btn')
    await p.click('#sync-enabled')
    await p.fill('#sync-repo','example/my-prompts')
    await p.locator('#settings').evaluate(el=>el.scrollTop=0)
    await shot('sync')
    if(process.argv.includes('--frames')){
      await p.setViewportSize({width:1500,height:900})
      await p.goto(pathToFileURL(resolve('chrome-web-store/UI.html')).href)
      await p.evaluate(()=>document.fonts.ready)
      for(const frame of await p.locator('.frame').all())
        await frame.screenshot({path:'chrome-web-store/'+await frame.getAttribute('id')+'.png',scale:'css'})
      require('node:fs').copyFileSync('chrome-web-store/promo-marquee-1400x560.png','site/assets/cover.png')
    }
  } finally {await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})

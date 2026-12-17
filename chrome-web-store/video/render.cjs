// Run from easy-prompt/ with Playwright, Chromium and FFmpeg available.
const {chromium}=require('playwright')
const fs=require('node:fs')
const {spawn}=require('node:child_process')
const {resolve}=require('node:path')
const {once}=require('node:events')
const assert=require('node:assert/strict')
const output='chrome-web-store/video/'
const cache='dist/video-stills/'
fs.mkdirSync(cache,{recursive:true})
const text='Turn these notes into action items with owners and deadlines.'
async function capture(ctx){
  const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker')
  const p=await ctx.newPage()
  p.setDefaultTimeout(5000)
  await p.goto(new URL('popup.html',worker.url()).href)
  await p.waitForSelector('.prompt-item')
  const prompts=[
    {text:'Rewrite this email in a warm, concise voice.',tags:['writing'],pinned:false,id:'1'},
    {text:'Explain this code using a short example.',tags:['code'],pinned:false,id:'2'}
  ]
  await p.evaluate(prompts=>chrome.storage.local.set({prompts}),prompts)
  await p.reload()
  const row=p.locator('.prompt-item').last()
  const points={}
  async function shot(name,targets={}){
    await p.waitForTimeout(200)
    for(const [key,el] of Object.entries(targets)){
      const {x,y,width,height}=await el.boundingBox()
      points[key]=[x+width/2,y+height/2]
    }
    await p.screenshot({path:cache+name+'.png'})
  }
  await shot('blank')
  await p.fill('#new-prompt',text)
  await shot('typed')
  await p.fill('#new-tags','meetings ')
  await shot('tagged',{add:p.locator('#add-btn')})
  await p.click('#add-btn')
  await p.waitForFunction(()=>document.querySelectorAll('.prompt-item').length===3)
  await row.hover()
  await shot('added',{star:row.locator('.favorite-btn')})
  await row.locator('.favorite-btn').click()
  await row.locator('.favorite-btn[aria-pressed=true]').waitFor()
  await row.hover()
  await shot('starred',{pin:row.locator('.pin-btn')})
  await row.locator('.pin-btn').click()
  await row.locator('.pin-btn[aria-pressed=true]').waitFor()
  await p.mouse.move(1,1)
  await p.waitForSelector('.toast',{state:'hidden'})
  await shot('pinned',{filter:p.locator('#pin-filter')})
  await p.click('#pin-filter')
  await shot('menu',{only:p.locator('#only-favorites')})
  await p.click('#only-favorites')
  await p.keyboard.press('Escape')
  await p.mouse.move(1,1)
  await p.waitForFunction(()=>document.querySelectorAll('.prompt-item').length===1)
  await shot('filtered')
  await p.click('#settings-btn')
  await p.click('#sync-enabled')
  await p.fill('#sync-repo','example/my-prompts')
  await p.locator('#settings').evaluate(el=>el.scrollTop=0)
  await shot('sync',{scope:p.locator('#sync-scope')})
  console.log(points)
  fs.writeFileSync(cache+'points.json',JSON.stringify(points))
  await p.close()
}
async function run(){
  const dir=resolve('.')
  const ctx=await chromium.launchPersistentContext('',{executablePath:process.env.CHROMIUM_PATH,channel:'chromium',
    args:['--headless=new','--disable-extensions-except='+dir,'--load-extension='+dir],
    viewport:{width:360,height:600},deviceScaleFactor:2})
  try{
    if(!process.argv.includes('--reuse'))await capture(ctx)
    if(process.argv.includes('--capture'))return
    const p=await ctx.newPage()
    const assets={}
    for(const name of fs.readdirSync(cache).filter(n=>n.endsWith('.png'))){
      assets[name.slice(0,-4)]=fs.readFileSync(cache+name,'base64')
    }
    assets.icon=fs.readFileSync('icons/icon128.png','base64')
    await p.addScriptTag({path:output+'film.js'})
    await p.evaluate(args=>init(args),{assets,text,points:JSON.parse(fs.readFileSync(cache+'points.json'))})
    const frames=await p.evaluate(()=>Math.round(duration*30))
    const still=async (t,file)=>fs.writeFileSync(file,Buffer.from(await p.evaluate(t=>draw(t,true),t),'base64'))
    await still(34,output+'thumbnail.png')
    for(const t of [2,6.8,11.7,16.8,19.8,23.3,25.4,29,34])await still(t,'dist/frame-'+t+'.png')
    if(process.argv.includes('--preview'))return
    const ff=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-vcodec','mjpeg','-framerate','30','-i','pipe:0','-an','-c:v','libx264','-threads','4','-preset','veryfast','-crf','16','-vf','scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p','-color_range','tv','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',output+'Easy-Prompt-EN.mp4'],{stdio:['pipe','inherit','inherit']})
    const done=once(ff,'close')
    for(let i=0;i<frames;i++){
      const frame=await p.evaluate(i=>draw(i/30),i)
      if(!ff.stdin.write(Buffer.from(frame,'base64')))await once(ff.stdin,'drain')
      if(i%150===0)console.log(i+'/'+frames)
    }
    ff.stdin.end()
    assert.equal((await done)[0],0)
  }finally{await ctx.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})

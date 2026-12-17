// English, 36 seconds. Coordinates use a 1920 × 1080 canvas.
const canvas=document.createElement('canvas')
canvas.width=1920
canvas.height=1080
const c=canvas.getContext('2d',{alpha:false})
window.duration=36
const ink='#191933',blue='#4645d9',paper='#fbfaf6',gold='#ffda65',muted='#555875'
const images={}
let points,promptText
async function init(data){
  points=data.points
  promptText=data.text
  for(const [key,bytes] of Object.entries(data.assets)){
    const img=new Image()
    img.src='data:image/png;base64,'+bytes
    await img.decode()
    images[key]=img
  }
}
const clamp=x=>Math.min(1,Math.max(0,x))
const ease=x=>1-(1-clamp(x))**3
const smooth=x=>clamp(x)**2*(3-2*clamp(x))
const mix=(a,b,t)=>a+(b-a)*t
const W=1920,H=1080
function box(x,y,w,h,r,color){
  c.beginPath()
  c.roundRect(x,y,w,h,r)
  c.fillStyle=color
  c.fill()
}
function dot(x,y,r,color){
  c.fillStyle=color
  c.beginPath()
  c.arc(x,y,r,0,Math.PI*2)
  c.fill()
}
function shadow(blur=45){
  c.shadowColor='#17134535'
  c.shadowBlur=blur
  c.shadowOffsetY=blur*.46
}
function layer(fn){c.save();fn();c.restore()}
function type(str,x,y,size,color=ink,weight=650,align='left'){
  c.textAlign=align
  c.textBaseline='alphabetic'
  c.fillStyle=color
  c.font=weight+' '+size+'px "Segoe UI",sans-serif'
  c.letterSpacing=(size>80?-size*.05:size>40?-size*.025:0)+'px'
  c.fillText(str,x,y)
}
function appear(t,fn){
  layer(()=>{const v=ease(t/.55);c.globalAlpha*=v;c.translate(0,(1-v)*44);fn()})
}
function brand(x,y,white=false){
  c.drawImage(images.icon,x,y,68,68)
  type('Easy Prompt',x+86,y+52,49,white?'white':ink,750)
}
function pointer(x,y,age){
  layer(()=>{
    c.translate(x,y)
    if(age>=0&&age<.55){
      c.strokeStyle='rgba(69,65,216,'+(1-age/.55)+')'
      c.lineWidth=6
      c.beginPath();c.arc(0,0,20+age*92,0,Math.PI*2);c.stroke()
    }
    const size=age>=0&&age<.26?1-.22*Math.sin(age*Math.PI/.26):1
    c.scale(size,size);shadow(10)
    const p=new Path2D('M0 0L55 36L32 40L19 62Z')
    c.lineJoin='round';c.lineWidth=5;c.strokeStyle='white';c.stroke(p)
    c.fillStyle=ink;c.fill(p)
  })
}
function move(t,keys){
  let [time,x,y]=keys[0]
  for(const [end,u,v] of keys.slice(1)){
    if(t<=end){
      const f=smooth((t-time)/(end-time))
      return [mix(x,u,f),mix(y,v,f)-Math.sin(Math.PI*f)*25]
    }
    time=end;x=u;y=v
  }
  return [x,y]
}
function orbit(t,x,y,accent,pale){
  layer(()=>{
    c.translate(x,y)
    c.rotate(-.45+Math.sin(t*.56)*.08)
    box(-480,-450,960,900,300,pale)
    for(let i=-12;i<=12;i++)for(let j=-11;j<=11;j++)dot(i*34,j*34,2.4,'#24225225')
    c.rotate(.98+.1*Math.cos(t))
    box(-410,-410,820,820,290,accent)
  })
}
function shot(name,x,y,w,h,offset=0){
  layer(()=>{
    shadow(58);box(x,y,w,h,28,'white')
    c.clip();c.shadowColor='transparent'
    c.drawImage(images[name],x,y-offset*w/360,w,w*600/360)
  })
}
function underline(x,y,len,f){
  if(f<=0)return
  layer(()=>{c.translate(x,y);c.rotate(-.025);box(0,0,len*ease(f),16,8,gold)})
}
function intro(t){
  box(0,0,W,H,0,paper)
  brand(128,94)
  const cards=[-1,1,0]
  for(const j of cards)layer(()=>{
    c.translate(1450+j*50,560+j*222+Math.sin(t*1.9+j)*9)
    c.rotate(j*.085-.05)
    const s=.84+.16*ease((t-.25-j*.1)/.65)
    c.scale(s,s)
    shadow(36)
    box(-393,-114,786,228,28,j===0?blue:'white')
    c.shadowColor='transparent'
    const col=j===0?'white':muted
    type('Turn these notes into action items',-345,-21,39,col,600)
    const line='with owners and deadlines.'
    type(j===0?line.slice(0,Math.floor(26*clamp((t-.75)/1.45))):line,-345,45,39,col,600)
    if(j===0&&Math.floor(t*3)%2===0)box(-340+c.measureText(line.slice(0,Math.floor(26*clamp((t-.75)/1.45)))).width,7,3,44,0,gold)
  })
  appear(t,()=>type('Still retyping',126,478,137,ink,800))
  appear(t-.16,()=>type('that prompt?',126,636,137,blue,800))
  underline(145,673,800,(t-.54)/.6)
  appear(t-1.9,()=>type('Save it once with Easy Prompt.',135,813,49,muted,500))
}
function panel(t,n,one,two,desc,accent,pale,name,offset,keys,clicks){
  box(0,0,W,H,0,paper)
  brand(124,88)
  orbit(t,1480,550,accent,pale)
  const zoom=1+.05*smooth(t/4.7)
  const w=716*zoom,h=(n===5?744:804)*zoom
  const x=1438-w/2+120*(1-ease(t/.6)), y=540-h/2
  shot(name,x,y,w,h,offset)
  const pos=point=>[x+point[0]*w/360,y+(point[1]-offset)*w/360]
  const target=n===1?(t>3.7?[8,356,344,36]:[9,202,342,39]):
    n===2?(t<2?[32,357,35,34]:t<3.3?[230,357,36,34]:[8,356,344,36]):
    n===4?(t<1.2?[315,241,38,38]:t<3.35?[195,281,155,36]:[8,281,344,36]):
    [18,240,324,44]
  const [left,top]=pos(target)
  layer(()=>{
    c.globalAlpha=.9*smooth((t-(n===1?2.6:.52))/.35)
    c.lineWidth=5
    c.strokeStyle=accent
    c.beginPath()
    c.roundRect(left,top,target[2]*w/360,target[3]*w/360,15)
    c.stroke()
  })
  if(keys.length){
    const k=keys.map(([at,key])=>[at,...pos(typeof key==='string'?points[key]:key)])
    const last=clicks.filter(time=>time<=t).at(-1)
    const [px,py]=move(t,k)
    if(t>.32)layer(()=>{c.globalAlpha=ease((t-.32)/.35);pointer(px,py,t-last)})
  }
  appear(t,()=>{
    box(128,273,88,54,15,accent)
    type('0'+n,172,312,32,'white',700,'center')
    for(let i=1;i<=5;i++)box(242+(i-1)*60,297,46,7,4,i<=n?accent:'#d9dbe7')
  })
  appear(t-.08,()=>type(one,120,489,121,ink,780))
  appear(t-.19,()=>type(two,120,624,121,accent,780))
  appear(t-.42,()=>desc.forEach((line,i)=>type(line,128,755+i*66,46,muted,500)))
}
function insert(t){
  box(0,0,W,H,0,'#22213f')
  brand(124,80,true)
  appear(t,()=>type('Right-click to ',124,306,112,'white',780))
  appear(t-.12,()=>type('insert.',816,306,112,gold,780))
  appear(t-.12,()=>{
    shadow();box(135,394,1650,495,35,paper);c.shadowColor='transparent'
    dot(198,451,11,'#fa897c');dot(234,451,11,gold);dot(270,451,11,'#71c2af')
    type('New message',954,464,32,muted,600,'center')
    box(189,525,1542,296,22,'#e0e2f4')
    box(193,529,1534,288,20,'#fff')
    if(t<4.48){
      type('Write a message…',244,632,48,'#85879e',400)
      if(t>.83)box(234,578,4,68,1,blue)
    }else{
      appear(t-4.48,()=>{
        type('Turn these notes into action items',240,632,54,ink,600)
        type('with owners and deadlines.',240,709,54,ink,600)
        if(Math.floor(t*3)%2===0)box(246+c.measureText('with owners and deadlines.').width,657,4,62,1,blue)
      })
    }
    dot(1630,724,50,t<4.48?'#d4d5e4':blue)
    type('↑',1630,741,57,'white',600,'center')
    if(t>.95&&t<4.48)appear((t-.95)*2,()=>{
      shadow(25);box(518,485,479,288,21,'white');c.shadowColor='transparent'
      type('Paste',559,553,37,muted,500)
      if(t>1.82)box(531,595,453,78,12,'#e6e9ff')
      type('Insert Prompt',559,648,39,blue,650)
      type('›',937,648,45,blue)
      type('Select all',559,739,37,muted,500)
      if(t>2.3)appear((t-2.3)*2,()=>{
        shadow(18);box(1003,584,361,104,18,'white');c.shadowColor='transparent'
        if(t>3.1)box(1015,595,337,82,11,'#e6e9ff')
        type('meetings',1050,649,39,blue,650)
      })
    })
  })
  if(t>.25&&t<5.4){
    const [x,y]=move(t,[[.2,780,850],[.9,514,605],[1.24,514,605],[2.15,768,635],[2.6,789,635],[3.42,1150,640],[4.5,1150,640],[5.35,1590,850]])
    layer(()=>{c.globalAlpha=clamp((5.4-t)/.6);pointer(x,y,t-(t>4.4?4.4:.95))})
  }
  type('03   /   05',128,994,28,'#c3c0ee',600)
  type('In an editable field',1785,994,32,'#c3c0ee',500,'right')
}
function end(t){
  box(0,0,W,H,0,paper)
  brand(124,94)
  orbit(t,1480,552,blue,'#dfdfff')
  layer(()=>{c.translate(1436,544);c.rotate(.043*Math.sin(t));shot('pinned',-348,-395,696,790)})
  appear(t,()=>type('Save once.',115,431,148,ink,800))
  appear(t-.12,()=>type('Reuse often.',115,597,148,blue,800))
  underline(130,642,786,(t-.48)/.6)
  appear(t-.5,()=>{
    box(128,744,686,108,26,ink)
    type('Get Easy Prompt for Chrome',470,813,43,'white',650,'center')
    type('Free and open source',132,934,42,muted,500)
  })
}
const scenes=[
  [0,intro],
  [4,t=>panel(t,1,'Save a','prompt.',['Add a tag, then click Add.'],'#4546d8','#e1e5ff',t<.85?'blank':t<2?'typed':t<3.7?'tagged':'added',0,[[0,[276,310]],[.83,[116,126]],[1.3,[116,126]],[1.95,[60,179]],[2.6,[60,179]],[3.3,'add'],[3.76,'add'],[4.6,[99,375]]],[.83,1.95,3.7])],
  [9,t=>panel(t,2,'Star it.','Pin it.',['Star to find it later.','Pin to add it to your menu.'],'#663fb6','#ece3ff',t<1.3?'added':t<3.3?'starred':'pinned',88,[[0,[99,375]],[1,'star'],[1.75,'star'],[3,'pin'],[3.45,'pin'],[4.5,[302,430]]],[1.3,3.3])],
  [14,insert],
  [21,t=>panel(t,4,'Find your','favorites.',['Filter your library to see','only the prompts you starred.'],'#146d60','#d5f0e9',t<1.2?'pinned':t<3.35?'menu':'filtered',88,[[0,[150,166]],[.98,'filter'],[1.65,'filter'],[2.7,'only'],[3.4,'only'],[4.45,[216,346]]],[1.2,3.35])],
  [26,t=>panel(t,5,'Keep it','private.',['Save locally by default.','Sync to a private GitHub','repository if you choose.'],'#364abc','#dfe6ff','sync',0,[[0,[148,140]],[1.2,[310,130]],[2,[310,130]],[3.14,'scope'],[4.5,'scope']],[])],
  [31,end]
]
function draw(time,png=false){
  const [start,scene]=scenes.filter(([start])=>time>=start).at(-1)
  layer(()=>scene(time-start))
  for(const [at] of scenes.slice(1)){
    const delta=time-at
    if(Math.abs(delta)<.31){
      const u=smooth((delta+.31)/.62)
      layer(()=>{
        c.transform(1,0,-.12,1,0,0)
        box(-2300+4400*u,0,2300,1080,0,blue)
        box(-2300+4400*u,0,85,1080,0,gold)
      })
    }
  }
  return canvas.toDataURL(png?'image/png':'image/jpeg',.97).split(',')[1]
}

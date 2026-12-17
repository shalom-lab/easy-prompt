const steps = [
  ['save',[8,92,344,147],'保存灵感','选中网页文字，右键选择 Save to Easy Prompt。也可以打开插件，输入提示词后点击 Add。','Save a prompt','Select text and right-click “Save to Easy Prompt”, or type in the extension and click Add.'],
  ['edit',[28,332,304,130],'整理分类和标签','双击提示词修改正文和分类。用空格分隔标签，最多添加三个。','Organize your library','Double-click a prompt to edit it. Choose a category and add up to three space-separated tags.'],
  ['filter',[195,278,156,170],'快速找回收藏','点击星标收藏。打开搜索框右侧的筛选器，组合使用收藏和钉住状态。','Find your favorites','Star frequently used prompts. Use the filter next to search to combine favorites with pin status.'],
  ['library',[9,280,342,74],'右键插入','在插件里钉住常用提示词。右键点击网页输入框，选择 Insert Prompt，再选要插入的内容。','Insert with a right-click','Pin a prompt in the extension. Right-click a text field and choose Insert Prompt to see pinned items.'],
  ['sync',[7,103,346,269],'按需开启私有同步','在设置中连接自己的 GitHub 私有仓库，选择上传范围。同步只合并，不删除已有提示词。','Sync privately','Connect a private GitHub repository in Settings and select what to upload. Sync merges entries without deleting existing prompts.']
]
const $=id=>document.getElementById(id)
const labels=[...document.querySelectorAll('[data-en]')]
labels.forEach(el=>el.dataset.zh=el.textContent)
let english=!navigator.language.startsWith('zh')
let active=0
function select(i){
  active=i
  const [name,,zh,,en]=steps[i]
  $('preview').src='assets/'+name+'.png'
  $('preview').alt=english?en:zh
  Array.from($('steps').children).forEach((button,j)=>button.setAttribute('aria-pressed',String(i===j)))
  highlight()
}
function highlight(){
  const img=$('preview')
  const [x,y,w,h]=steps[active][1]
  const scale=img.offsetWidth/360
  Object.assign($('marker').style,{left:img.offsetLeft+x*scale+'px',top:img.offsetTop+y*scale+'px',width:w*scale+'px',height:h*scale+'px'})
}
function render(){
  document.documentElement.lang=english?'en':'zh-CN'
  document.title=english?'Easy Prompt · Save once, reuse across tabs':'Easy Prompt · 随手保存，右键复用'
  labels.forEach(el=>el.textContent=el.dataset[english?'en':'zh'])
  $('lang').textContent=english?'中文':'EN'
  $('docs').href='https://github.com/shalom-lab/easy-prompt/blob/master/'+(english?'README.md':'README_CN.md')+'#github-sync'
  $('steps').replaceChildren(...steps.map((step,i)=>{
    const button=document.createElement('button')
    const n=english?4:2
    button.innerHTML='<b>0'+(i+1)+'</b>'+step[n]+'<span>'+step[n+1]+'</span>'
    button.onclick=()=>select(i)
    return button
  }))
  select(active)
}
$('lang').onclick=()=>{english=!english;render()}
new ResizeObserver(highlight).observe($('preview'))
render()

const steps = {
  save: [8,92,344,147],
  edit: [28,332,304,130],
  filter: [195,278,156,170],
  library: [9,280,342,74],
  sync: [7,103,346,269]
}
const $ = id => document.getElementById(id)
const picker = $('lang')
const preference = 'easy-prompt.site.language'
const supported = code => Object.hasOwn(messages, code)

function saveLanguage(code) {
  try { localStorage.setItem(preference, code) } catch { /* Storage is optional. */ }
}

function preferredLanguage() {
  try {
    const saved = localStorage.getItem(preference)
    if (supported(saved)) return saved
  } catch { /* Storage is optional. */ }
  const code = browserLanguage()
  saveLanguage(code)
  return code
}

function browserLanguage() {
  for (const locale of navigator.languages?.length ? navigator.languages : [navigator.language]) {
    const [lang, ...parts] = locale.toLowerCase().split('-')
    if (lang === 'zh') {
      const traditional = !parts.includes('hans') && parts.some(part => ['hant','tw','hk','mo'].includes(part))
      return traditional ? 'zh-Hant' : 'zh-CN'
    }
    if (supported(lang)) return lang
  }
  return 'en'
}

let active = 'save'
function highlight() {
  const img = $('preview')
  const [x,y,w,h] = steps[active]
  const scale = img.offsetWidth / 360
  Object.assign($('marker').style, {
    left: img.offsetLeft+x*scale+'px', top: img.offsetTop+y*scale+'px',
    width: w*scale+'px', height: h*scale+'px'
  })
}

function selectStep(name) {
  active = name
  $('preview').src = 'assets/'+name+'.png'
  $('preview').alt = messages[picker.value][name+'Title']
  for (const button of $('steps').children) button.setAttribute('aria-pressed', button.value === name)
  highlight()
}

function render() {
  const code = picker.value
  const t = messages[code]
  document.documentElement.lang = code
  document.title = 'Easy Prompt · ' + t.headline + (code.startsWith('zh') || code === 'ja' ? '' : ' ') + t.accent
  document.querySelector('meta[name=description]').content = t.intro
  for (const node of document.querySelectorAll('[data-i18n]')) node.textContent = t[node.dataset.i18n]
  $('short').textContent = code === 'zh-CN' ? '简中' : code === 'zh-Hant' ? '繁中' : code.toUpperCase()
  for (const [id, label] of [['lang',t.language],['share',t.share],['close',t.close]]) {
    $(id).title = label
    $(id).setAttribute('aria-label', label)
  }
  $('docs').href = 'https://github.com/shalom-lab/easy-prompt/blob/master/' +
    (code.startsWith('zh') ? 'README_CN.md' : 'README.md') + '#github-sync'
  $('steps').replaceChildren(...Object.keys(steps).map((name,i) => {
    const button = document.createElement('button')
    button.value = name
    const number = document.createElement('b')
    number.textContent = '0'+(i+1)
    const description = document.createElement('span')
    description.textContent = t[name+'Text']
    button.append(number,t[name+'Title'],description)
    button.onclick = () => selectStep(name)
    return button
  }))
  selectStep(active)
}

for (const [code, t] of Object.entries(messages)) {
  const option = new Option(t.name,code)
  option.lang = code
  picker.add(option)
}
const preferred = preferredLanguage()
const requested = new URLSearchParams(location.search).get('lang')
picker.value = supported(requested) ? requested : preferred
picker.onchange = () => {
  saveLanguage(picker.value)
  const url = new URL(location.href)
  if (url.protocol.startsWith('http') && url.searchParams.has('lang')) {
    url.searchParams.set('lang', picker.value)
    history.replaceState(null, '', url)
  }
  render()
}
$('share').onclick = () => {
  const link = location.protocol.startsWith('http')
    ? new URL(location.pathname,location.origin)
    : new URL(document.querySelector('link[rel=canonical]').href)
  link.searchParams.set('lang',picker.value)
  $('address').value = link.href
  $('x').href = 'https://twitter.com/intent/tweet?' + new URLSearchParams({url:link.href,text:document.title})
  $('linkedin').href = 'https://www.linkedin.com/sharing/share-offsite/?url='+encodeURIComponent(link.href)
  $('result').textContent = ''
  $('sharing').showModal()
}
$('close').onclick = () => $('sharing').close()
$('copy').onclick = async () => {
  const t = messages[picker.value]
  try {
    await navigator.clipboard.writeText($('address').value)
    $('result').textContent = t.copied
  } catch {
    $('address').select()
    $('result').textContent = t.manual
  }
}
new ResizeObserver(highlight).observe($('preview'))
render()

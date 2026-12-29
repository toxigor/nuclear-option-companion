const locale = document.documentElement.lang
document.title = document.querySelector('h1[lang="' + locale + '"]').textContent + ' · Nuclear Option Companion'

const languageLinks = document.querySelectorAll('.languages a')
for (const link of languageLinks) {
  if (link.hreflang === locale) link.setAttribute('aria-current', 'true')
  else link.removeAttribute('aria-current')
}

const nav = document.querySelector('.nav')
const contents = [...nav.querySelectorAll('a')]
const chapters = contents.map(item => document.querySelector(item.hash))
let current = -2
function updateChapter() {
  const edge = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) + 30
  const next = chapters.filter(chapter => chapter.getBoundingClientRect().top <= edge).length - 1
  if (next === current) return
  current = next
  for (const item of contents) item.removeAttribute('aria-current')
  const item = contents[current]
  if (item) {
    item.setAttribute('aria-current', 'location')
    if (nav.scrollWidth > nav.clientWidth) nav.scrollLeft = item.offsetLeft - (nav.clientWidth - item.offsetWidth) / 2
  }
  for (const link of languageLinks) link.hash = item?.hash || ''
}
addEventListener('scroll', updateChapter, {passive:true})
addEventListener('resize', updateChapter)
addEventListener('pageshow', updateChapter)
updateChapter()

for (const link of document.querySelectorAll('.plate a, .jump a')) {
  const other = document.querySelector((link.closest('.jump') ? '.plate' : '.jump') + ' a[href="' + link.hash + '"]')
  for (const name of ['mouseenter','focus']) link.addEventListener(name, () => other.classList.add('on'))
  for (const name of ['mouseleave','blur']) link.addEventListener(name, () => other.classList.remove('on'))
}

const dialog = document.querySelector('dialog')
if (dialog.showModal) {
  const image = dialog.querySelector('img')
  const label = document.getElementById('zoom-label')
  for (const link of document.querySelectorAll('.detail')) {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      image.src = link.href
      label.textContent = link.nextElementSibling.querySelector('[lang="' + locale + '"]').textContent
      dialog.showModal()
    })
  }
  dialog.querySelector('button').addEventListener('click', () => dialog.close())
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close()
  })
}

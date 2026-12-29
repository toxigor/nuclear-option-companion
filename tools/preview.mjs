// Export the compiled UI for offline layout checks. No server or game is needed.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'

const root = new URL('../panel/dist/', import.meta.url)
const read = path => readFileSync(new URL(path, root), 'utf8')
const html = read('index.html')
const script = html.match(/src="\/(assets\/[\w.-]+\.js)"/)?.[1]
const style = html.match(/href="\/(assets\/[\w.-]+\.css)"/)?.[1]
if (!script || !style) throw new Error('Expected one compiled script and stylesheet')
const output = new URL('../dist/', import.meta.url)
mkdirSync(output, {recursive:true})
const preview = html
  .replace(/<script type="module"[^>]*><\/script>/, () =>
    '<script type="module">\n' + read(script).replace(/<\/script/gi, '<\\/script') + '\n</script>')
  .replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + read(style) + '</style>')
  .replace('<div id="app">', '<div id="app" data-preview>')
writeFileSync(new URL('Companion-demo.html', output), preview)
writeFileSync(new URL('Companion-startup.html', output), preview.replace('id="app" data-preview', 'id="app" data-preview data-startup'))

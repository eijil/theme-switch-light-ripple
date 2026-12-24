import fs from 'node:fs'
const dir = 'dist/'
const read = (name) => fs.readFileSync(dir + name, 'utf8')
const offline = read('index.html')
  .replace(
    /<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g,
    (_, url) => '<style>' + read(url) + '</style>',
  )
  .replace(
    /<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/g,
    (_, url) =>
      '<script type="module">' +
      read(url).replace(/<\/script/gi, '<\\/script') +
      '</script>',
  )
fs.writeFileSync(dir + 'LightRipple.html', offline)

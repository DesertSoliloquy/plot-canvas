// Builds PlotCanvas.html: the whole app in one file, easy to keep in OneDrive or copy to any PC.
// Run from the repository folder:  node tools/build-single.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (m, href) =>
  `<style>\n${fs.readFileSync(path.join(root, href), 'utf8')}</style>`);
html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) =>
  `<script>\n${fs.readFileSync(path.join(root, src), 'utf8').replace(/<\/script/gi, '<\\/script')}</script>`);
html = html.replace('<head>', '<head>\n<!-- Built from index.html by tools/build-single.js. Edit the source files, not this one. -->');
fs.writeFileSync(path.join(root, 'PlotCanvas.html'), html);
console.log('Wrote PlotCanvas.html (' + Math.round(html.length / 1024) + ' KB)');

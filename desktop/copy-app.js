// Copies the web app (../index.html, ../css, ../js) into ./app so it can be bundled.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = path.join(__dirname, 'app');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const f of ['index.html']) fs.copyFileSync(path.join(root, f), path.join(out, f));
for (const d of ['css', 'js']) fs.cpSync(path.join(root, d), path.join(out, d), { recursive: true });
console.log('web app copied to', out);

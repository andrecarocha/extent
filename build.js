import fs from 'node:fs';
const read = f => fs.readFileSync(new URL('./src/' + f, import.meta.url), 'utf8');
const js = ['engine.js', 'touches.js', 'bells.js', 'app.js'].map(f => read(f).replace(/^import .*\n/gm, '').replace(/^export .*\n/gm, '')).join('\n');
fs.writeFileSync(new URL('./extent.html', import.meta.url), read('page.html').replace('/*CSS*/', () => read('style.css')).replace('/*JS*/', () => `(() => {\n'use strict';\n${js}\n})();`));
import vm from 'node:vm'; new vm.Script(js); // refuse to ship a page that does not parse

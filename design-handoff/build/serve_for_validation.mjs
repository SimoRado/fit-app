// Validation helper ONLY (not needed to use the prototype): serves the HTML on localhost so the in-app browser can load it.
import http from 'node:http'; import fs from 'node:fs';
http.createServer((q, r) => { const f = q.url.startsWith('/dump') ? null : 'C:/Fit/design-handoff/Cubyfit-Interactive-Prototype.html'; r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(fs.readFileSync(f)); }).listen(5599, '127.0.0.1', () => console.log('up'));

import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { pipeline } from 'node:stream';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.mp3': 'audio/mpeg',
  '.oga': 'audio/ogg',
};
const GIVE_BACK = '/give-back.mjs';
const SCRIPT = `<script type="module">
  import UI from './app/ui.js';
  import { watchViewer } from '.${GIVE_BACK}';
  watchViewer(UI);
</script>
</head>`;

const headers = (type) => ({ 'content-type': type, 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer' });

/** Serves noVNC from `root`, with the keys that give control back. */
export function viewerFiles(root) {
  return (path, response) => {
    const file = normalize(path);
    const type = TYPES[extname(file)];
    if (type === undefined) return response.writeHead(404).end();
    if (file === '/vnc.html') {
      return void readFile(join(root, file), 'utf8').then(
        (page) => response.writeHead(200, headers(type)).end(page.replace('</head>', SCRIPT)),
        () => response.writeHead(404).end(),
      );
    }
    const content = createReadStream(file === GIVE_BACK ? join(import.meta.dirname, file) : join(root, file));
    content.on('open', () => {
      response.writeHead(200, headers(type));
      pipeline(content, response, () => {});
    });
    content.on('error', () => (response.headersSent ? response.destroy() : response.writeHead(404).end()));
  };
}

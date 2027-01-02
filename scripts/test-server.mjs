// The server for one test run: node scripts/test-server.mjs <port> <outDir>.
// It builds the site into <outDir> and serves that build, or fails if the port is taken.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { preview } from 'astro';

const [port, outDir] = [Number(process.argv[2]), process.argv[3]];
const host = '127.0.0.1';

// Hold the port through the build, which takes minutes. The 503 tells Playwright the server is not ready yet,
// and keeps another server from taking the port and being tested in this one's place.
const hold = createServer((_, res) => res.writeHead(503).end());
hold.listen(port, host);
await once(hold, 'listening');

const build = spawn(`npx astro build --outDir ${outDir} && node scripts/glossary.mjs ${outDir}`, { shell: true, stdio: 'inherit' });
const [code] = await once(build, 'exit');
if (code !== 0) process.exit(code ?? 1);

hold.closeAllConnections();
await new Promise((done) => hold.close(done));
const server = await preview({ outDir, server: { host, port } });
// Astro's preview server moves to the next free port instead of failing.
if (server.server.address().port !== port) {
  console.error(`Port ${port} is already used.`);
  process.exit(1);
}

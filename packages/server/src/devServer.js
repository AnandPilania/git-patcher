import { startServer } from './index.js';

const port = Number(process.env.PORT) || 5177;

startServer({ port }).then(({ port: actualPort }) => {
  console.log(`[git-patcher-server] listening on http://localhost:${actualPort}`);
});

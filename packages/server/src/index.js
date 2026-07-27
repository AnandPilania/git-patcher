import { createApp } from './app.js';

export async function startServer({ port = 5177 } = {}) {
  const app = createApp();

  return new Promise((resolve, reject) => {
    const server = app.listen(port, () => {
      resolve({ app, server, port: server.address().port });
    });
    server.on('error', reject);
  });
}

export { createApp };

import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** En desarrollo, a /api lo atienden las mismas funciones que corren en Vercel. */
const api = (env: Record<string, string>): Plugin => ({
  name: 'api',
  configureServer(server) {
    Object.assign(process.env, env);
    server.middlewares.use(async (req, res, next) => {
      const name = /^\/api\/([a-z]+)$/.exec(req.url ?? '')?.[1];
      if (!name) return next();
      try {
        const answers = await server.ssrLoadModule(`/api/${name}.js`);
        const { method = 'GET' } = req;
        if (!answers[method]) return next();
        const body = method === 'GET' ? undefined : Buffer.concat(await req.toArray());
        const answer: Response = await answers[method](new Request(`http://${req.headers.host}${req.url}`, { method, headers: req.headers as HeadersInit, body }));
        res.writeHead(answer.status, Object.fromEntries(answer.headers));
        for await (const part of answer.body as any) res.write(part);
        res.end();
      } catch (e) {
        next(e);
      }
    });
  },
});

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // Load env file based on `mode` in the current working directory.
  // Set the third parameter to '' to load all env regardless of the `VITE_` prefix.
  const env = loadEnv(mode, (process as any).cwd(), '');
  return {
    plugins: [react(), api(env)]
  };
});
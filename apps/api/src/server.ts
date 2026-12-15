// Local entry point only. On Vercel, api/index.ts exports the app instead of listening.
import './load-env.js';
import { createApp } from './app.js';

const port = Number(process.env.PORT ?? 3001);
createApp().listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});

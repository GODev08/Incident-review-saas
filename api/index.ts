// Vercel Function entry. vercel.json rewrites every /api/* request here;
// Express routes on the original path, which the rewrite preserves in req.url.
import { createApp } from '../apps/api/src/app.js';

export default createApp();

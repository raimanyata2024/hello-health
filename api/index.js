// Vercel runs the whole Express app as one serverless function; vercel.json sends every non-file request here.
import app from '../server.js';
export default app;

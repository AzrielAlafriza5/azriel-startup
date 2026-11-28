import { createApiApp } from '../server/app.ts';

const app = createApiApp({
  enableBackgroundQueue: false,
});

export default app;

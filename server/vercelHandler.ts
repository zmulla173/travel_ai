import 'dotenv/config';
import { createApp } from './createApp.ts';

const app = createApp({ withErrorHandler: true });

export default app;

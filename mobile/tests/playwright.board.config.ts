import { defineConfig } from '@playwright/test';
import base from './playwright.config';

// Board captures only. Same web server and viewport as the gate config, limited to board-capture.spec.ts.
// That spec is not named verify-*, so the default e2e gate (testMatch **/verify-*.spec.ts) does not run it.
export default defineConfig({
  ...base,
  testMatch: '**/board-capture.spec.ts',
});

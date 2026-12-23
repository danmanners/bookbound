// Standalone config for the Firestore rules suite (needs the emulator).
// Run via: bun run test:rules
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/lib/rules.test.ts']
  }
});

import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

// SvelteKit 3: Es gibt keine svelte.config.js mehr, alle Optionen stehen hier.
export default defineConfig({
  plugins: [sveltekit({ adapter: adapter() })],
  test: { include: ['tests/unit/**/*.test.ts'] }
});

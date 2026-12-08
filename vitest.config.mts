import react from '@vitejs/plugin-react'
import {defineConfig} from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  resolve: {tsconfigPaths: true},
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    // DB-backed test files share one Postgres database and clear tables between tests, so
    // run files one at a time to keep them from deleting each other's rows.
    fileParallelism: false,
  },
})

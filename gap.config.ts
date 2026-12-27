import base from './playwright.config'
import { defineConfig } from '@playwright/test'
export default defineConfig({ ...base, testDir: './tests/gap', retries: 0, reporter: 'list', use: { ...base.use, trace: 'off' } })

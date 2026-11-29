import fs from 'node:fs';
import { chromium, defineConfig } from '@playwright/test';

const PORT = 3100;
const BASE_URL = `http://127.0.0.1:${PORT}`;

function resolveBrowserChannel(): 'chrome' | 'msedge' | undefined {
  try {
    if (fs.existsSync(chromium.executablePath())) {
      return undefined;
    }
  } catch {
    // Fall through to system browser checks
  }

  if (process.platform === 'win32') {
    const chromePaths = [
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      process.env.LOCALAPPDATA
        ? `${process.env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe`
        : '',
    ].filter((candidate): candidate is string => candidate.length > 0);

    if (chromePaths.some((candidate) => fs.existsSync(candidate))) {
      return 'chrome';
    }

    const edgePaths = [
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    ];

    if (edgePaths.some((candidate) => fs.existsSync(candidate))) {
      return 'msedge';
    }
  }

  return undefined;
}

const channel = resolveBrowserChannel();
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 30_000,
  expect: {
    timeout: 10_000,
  },
  // Critical for R4: avoid Playwright's default 'html' reporter which binds port 9323 on failure
  reporter: [['list']],
  use: {
    baseURL: BASE_URL,
    browserName: 'chromium',
    ...(channel ? { channel } : {}),
    headless: true,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: `${npmCmd} run start -- -H 127.0.0.1 -p ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
});

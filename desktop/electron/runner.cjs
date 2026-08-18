const { spawn } = require('child_process');
const http = require('http');
const path = require('path');
const electron = require('electron');

const VITE_PORT = 5173;
const DEV_URL = `http://localhost:${VITE_PORT}`;

function waitForServer(url, timeoutMs = 30000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      http.get(url, (res) => {
        resolve();
      }).on('error', (err) => {
        if (Date.now() - start > timeoutMs) {
          reject(new Error(`Timeout waiting for Vite server at ${url}`));
        } else {
          setTimeout(check, 300);
        }
      });
    };
    check();
  });
}

async function start() {
  console.log('[Runner] Waiting for Vite dev server...');
  try {
    await waitForServer(DEV_URL);
    console.log('[Runner] Vite server ready. Launching Electron window...');
    const child = spawn(electron, [path.join(__dirname, 'main.cjs')], {
      stdio: 'inherit',
      env: { ...process.env, NODE_ENV: 'development' }
    });
    child.on('close', (code) => {
      process.exit(code || 0);
    });
  } catch (err) {
    console.error('[Runner] Failed to launch Electron:', err);
    process.exit(1);
  }
}

start();

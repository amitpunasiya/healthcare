import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

export class CdpBrowser {
  constructor(port, userDataDir, viewport = { width: 1280, height: 900, mobile: false }) {
    this.port = port;
    this.userDataDir = userDataDir;
    this.viewport = viewport;
    this.proc = null;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.consoleErrors = [];
    this.pageErrors = [];
    this.httpFailures = [];
    this._requests = new Map();
  }

  async launch() {
    fs.rmSync(this.userDataDir, { recursive: true, force: true });
    fs.mkdirSync(this.userDataDir, { recursive: true });
    const args = [
      `--remote-debugging-port=${this.port}`,
      `--user-data-dir=${this.userDataDir}`,
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      `--window-size=${this.viewport.width},${this.viewport.height}`,
      'about:blank',
    ];
    this.proc = spawn(CHROME_PATH, args, { stdio: 'ignore', detached: false });

    const deadline = Date.now() + 15000;
    let targetWs = null;
    while (Date.now() < deadline) {
      try {
        const res = await fetch(`http://127.0.0.1:${this.port}/json/list`);
        if (res.ok) {
          const pages = await res.json();
          const page = pages.find((p) => p.type === 'page' && p.webSocketDebuggerUrl);
          if (page) {
            targetWs = page.webSocketDebuggerUrl;
            break;
          }
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 200));
    }
    if (!targetWs) {
      await this.close();
      throw new Error(`Chrome CDP failed to start on port ${this.port}`);
    }

    this.ws = new WebSocket(targetWs);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', (e) => reject(new Error(`WS error: ${e?.message || 'unknown'}`)), { once: true });
    });

    this.ws.addEventListener('message', (evt) => {
      const msg = JSON.parse(String(evt.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`CDP ${msg.error.code}: ${msg.error.message}`));
        else resolve(msg.result);
      } else if (msg.method) {
        this._handleEvent(msg.method, msg.params);
      }
    });

    await this.send('Page.enable');
    await this.send('Runtime.enable');
    await this.send('Network.enable');
    await this.send('Emulation.setDeviceMetricsOverride', {
      width: this.viewport.width,
      height: this.viewport.height,
      deviceScaleFactor: this.viewport.mobile ? 2 : 1,
      mobile: Boolean(this.viewport.mobile),
    });
  }

  _handleEvent(method, params) {
    if (method === 'Runtime.consoleAPICalled') {
      if (params.type === 'error') {
        const text = (params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
        this.consoleErrors.push(text);
      }
    } else if (method === 'Runtime.exceptionThrown') {
      const desc = params.exceptionDetails?.exception?.description || params.exceptionDetails?.text || 'Uncaught error';
      this.pageErrors.push(desc);
    } else if (method === 'Network.requestWillBeSent') {
      this._requests.set(params.requestId, {
        url: params.request?.url,
        method: params.request?.method,
      });
    } else if (method === 'Network.responseReceived') {
      const status = params.response?.status;
      if (status >= 400) {
        const req = this._requests.get(params.requestId) || {};
        this.httpFailures.push({
          method: req.method || 'GET',
          url: params.response?.url,
          status,
        });
      }
    }
  }

  clearLogs() {
    this.consoleErrors = [];
    this.pageErrors = [];
    this.httpFailures = [];
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evalJs(expr) {
    const wrapped = `(async () => { return (${expr}); })()`;
    const res = await this.send('Runtime.evaluate', {
      expression: wrapped,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'JS eval failed');
    }
    return res.result?.value;
  }

  async goto(url, waitMs = 900) {
    await this.send('Page.navigate', { url });
    await this.waitForIdle(waitMs);
  }

  async waitForIdle(ms = 700) {
    await new Promise((r) => setTimeout(r, ms));
    await this.evalJs(`new Promise((res) => {
      if (document.readyState === 'complete') setTimeout(res, 150);
      else window.addEventListener('load', () => setTimeout(res, 150), { once: true });
    })`);
  }

  async waitFor(fnExpr, timeoutMs = 10000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const val = await this.evalJs(fnExpr).catch(() => null);
      if (val) return val;
      await new Promise((r) => setTimeout(r, 250));
    }
    throw new Error(`waitFor timed out: ${fnExpr.slice(0, 120)}`);
  }

  async setInput(selector, value) {
    const ok = await this.evalJs(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (setter) setter.call(el, ${JSON.stringify(String(value))});
      else el.value = ${JSON.stringify(String(value))};
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.dispatchEvent(new Event('blur', { bubbles: true }));
      return true;
    })()`);
    if (!ok) throw new Error(`setInput selector not found: ${selector}`);
  }

  async click(selector) {
    const ok = await this.evalJs(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      el.scrollIntoView({ block: 'center' });
      el.click();
      return true;
    })()`);
    if (!ok) throw new Error(`click selector not found: ${selector}`);
  }

  async clickByText(tagSelector, textSubstring) {
    const ok = await this.evalJs(`(() => {
      const list = Array.from(document.querySelectorAll(${JSON.stringify(tagSelector)}));
      const target = list.find((el) => !el.disabled && (el.innerText || el.textContent || '').trim().toLowerCase().includes(${JSON.stringify(textSubstring.toLowerCase())}));
      if (!target) return false;
      target.scrollIntoView({ block: 'center' });
      target.click();
      return (target.innerText || target.textContent || '').trim();
    })()`);
    if (!ok) throw new Error(`clickByText not found: ${tagSelector} "${textSubstring}"`);
    return ok;
  }

  async back() {
    await this.evalJs(`window.history.back()`);
    await new Promise((r) => setTimeout(r, 700));
  }

  async reload() {
    await this.send('Page.reload', { ignoreCache: false });
    await this.waitForIdle(900);
  }

  async screenshot(filePath) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const res = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(filePath, Buffer.from(res.data, 'base64'));
  }

  async close() {
    try {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.close();
    } catch {}
    try {
      if (this.proc && !this.proc.killed) this.proc.kill('SIGKILL');
    } catch {}
  }
}

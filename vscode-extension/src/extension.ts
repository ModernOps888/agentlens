/**
 * AgentLens VS Code Extension
 *
 * Provides a sidebar panel for viewing AI agent traces directly in VS Code.
 * Connects to the AgentLens server via SSE for real-time streaming.
 */

import { randomBytes } from 'crypto';
import * as vscode from 'vscode';

let statusBarItem: vscode.StatusBarItem;

function sanitizeServerUrl(raw: unknown): string {
  const candidate = typeof raw === 'string' ? raw.trim() : '';
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return (parsed.origin + parsed.pathname).replace(/\/+$/, '');
    }
  } catch {
    return 'http://localhost:3000';
  }
  return 'http://localhost:3000';
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function activate(context: vscode.ExtensionContext) {
  console.log('AgentLens extension activated');

  // Status bar
  statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  statusBarItem.text = '$(debug-alt) AgentLens';
  statusBarItem.tooltip = 'Click to open AgentLens panel';
  statusBarItem.command = 'agentlens.openPanel';
  statusBarItem.show();

  // Register tree data providers
  const sessionsProvider = new SessionsTreeProvider();

  vscode.window.registerTreeDataProvider('agentlens.sessions', sessionsProvider);

  // Register commands
  context.subscriptions.push(
    vscode.commands.registerCommand('agentlens.openPanel', () => openPanel(context, sessionsProvider)),
    vscode.commands.registerCommand('agentlens.startCapture', () => startCapture()),
    vscode.commands.registerCommand('agentlens.stopCapture', () => stopCapture()),
    vscode.commands.registerCommand('agentlens.exportTrace', () => exportTrace()),
    vscode.commands.registerCommand('agentlens.connectServer', () => connectServer()),
  );

  // Auto-connect if configured
  const config = vscode.workspace.getConfiguration('agentlens');
  if (config.get('autoConnect')) {
    connectToServer(sanitizeServerUrl(config.get('serverUrl')));
  }
}

function openPanel(context: vscode.ExtensionContext, sessionsProvider?: SessionsTreeProvider) {
  const panel = vscode.window.createWebviewPanel(
    'agentlens',
    'AgentLens Debugger',
    vscode.ViewColumn.Two,
    {
      enableScripts: true,
      retainContextWhenHidden: true,
    }
  );

  const serverUrl = sanitizeServerUrl(
    vscode.workspace.getConfiguration('agentlens').get('serverUrl')
  );

  panel.webview.onDidReceiveMessage(
    (msg: { command?: string; url?: string }) => {
      if (msg.command === 'openExternal' && typeof msg.url === 'string') {
        try {
          const parsed = new URL(msg.url);
          if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            vscode.env.openExternal(vscode.Uri.parse(parsed.toString()));
          }
        } catch (err) {
          console.warn('[AgentLens] Rejected invalid external URL:', err);
        }
      } else if (msg.command === 'newStep' || msg.command === 'newSession') {
        sessionsProvider?.refresh();
      }
    },
    undefined,
    context.subscriptions
  );

  panel.webview.html = getWebviewContent(serverUrl);
}

function getWebviewContent(rawServerUrl: string): string {
  const serverUrl = sanitizeServerUrl(rawServerUrl);
  const serverOrigin = new URL(serverUrl).origin;
  const safeHtmlUrl = escapeHtmlAttr(serverUrl);
  const safeOrigin = escapeHtmlAttr(serverOrigin);
  const safeJsUrl = JSON.stringify(serverUrl);
  const nonce = randomBytes(16).toString('base64');
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; frame-src ${safeOrigin}; connect-src ${safeOrigin}; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>AgentLens</title>
  <style>
    body {
      font-family: var(--vscode-font-family);
      background: var(--vscode-editor-background);
      color: var(--vscode-editor-foreground);
      margin: 0;
      padding: 16px;
    }
    .header {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 16px;
      padding-bottom: 8px;
      border-bottom: 1px solid var(--vscode-widget-border);
    }
    .header h2 { margin: 0; font-size: 16px; }
    .status {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 8px;
      border-radius: 12px;
      font-size: 11px;
      font-weight: 600;
    }
    .status.connected {
      background: rgba(16, 185, 129, 0.15);
      color: #10b981;
    }
    .status.disconnected {
      background: rgba(239, 68, 68, 0.15);
      color: #ef4444;
    }
    .sessions-list { margin-top: 8px; }
    .session-item {
      padding: 8px 12px;
      margin-bottom: 4px;
      border: 1px solid var(--vscode-widget-border);
      border-radius: 6px;
      cursor: pointer;
    }
    .session-item:hover {
      background: var(--vscode-list-hoverBackground);
    }
    .session-name { font-weight: 600; font-size: 13px; }
    .session-meta { font-size: 11px; opacity: 0.7; margin-top: 2px; }
    .step-item {
      padding: 6px 12px;
      margin: 2px 0;
      border-left: 3px solid var(--vscode-widget-border);
      font-size: 12px;
    }
    .step-agent { font-weight: 600; }
    .step-type { opacity: 0.6; font-size: 11px; }
    iframe {
      width: 100%;
      height: calc(100vh - 80px);
      border: none;
      border-radius: 8px;
    }
    .btn {
      padding: 6px 14px;
      border: 1px solid var(--vscode-button-border);
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      border-radius: 4px;
      cursor: pointer;
      font-size: 12px;
    }
    .btn:hover { background: var(--vscode-button-hoverBackground); }
    .controls { display: flex; gap: 8px; margin-bottom: 16px; }
  </style>
</head>
<body>
  <div class="header">
    <h2>🔍 AgentLens</h2>
    <span class="status connected" id="status">● Connected</span>
  </div>
  <div class="controls">
    <button class="btn" id="btn-open-browser" type="button">Open Full UI ↗</button>
    <button class="btn" id="btn-refresh-sessions" type="button">Refresh Sessions</button>
  </div>
  <iframe id="agentlens-frame" src="${safeHtmlUrl}"></iframe>
  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    const serverUrl = ${safeJsUrl};

    function openInBrowser() {
      vscode.postMessage({ command: 'openExternal', url: serverUrl });
    }

    function refreshSessions() {
      document.getElementById('agentlens-frame').src = serverUrl + '?t=' + Date.now();
    }

    document.getElementById('btn-open-browser')?.addEventListener('click', openInBrowser);
    document.getElementById('btn-refresh-sessions')?.addEventListener('click', refreshSessions);

    // Listen for SSE events
    try {
      const statusEl = document.getElementById('status');
      const setConnected = (connected) => {
        if (!statusEl) return;
        statusEl.className = connected ? 'status connected' : 'status disconnected';
        statusEl.textContent = connected ? '● Connected' : '● Disconnected';
      };
      const es = new EventSource(serverUrl + '/api/stream');
      es.onopen = () => setConnected(true);
      es.addEventListener('connected', () => setConnected(true));
      es.addEventListener('step:new', (e) => {
        const data = JSON.parse(e.data);
        vscode.postMessage({ command: 'newStep', data });
      });
      es.addEventListener('session:new', (e) => {
        const data = JSON.parse(e.data);
        vscode.postMessage({ command: 'newSession', data });
      });
      es.onerror = () => {
        setConnected(false);
      };
    } catch (e) {
      console.warn('SSE connection failed:', e);
    }
  </script>
</body>
</html>`;
}

async function connectToServer(url: string) {
  try {
    const response = await fetch(`${url}/api/sessions`);
    if (response.ok) {
      statusBarItem.text = '$(debug-alt) AgentLens ●';
      statusBarItem.color = '#10b981';
      vscode.window.showInformationMessage(`AgentLens: Connected to ${url}`);
    }
  } catch {
    statusBarItem.text = '$(debug-alt) AgentLens ○';
    statusBarItem.color = '#ef4444';
  }
}

function startCapture() {
  statusBarItem.text = '$(record) AgentLens Recording...';
  statusBarItem.color = '#ef4444';
  vscode.window.showInformationMessage('AgentLens: Trace capture started. Run your agent code now.');
}

function stopCapture() {
  statusBarItem.text = '$(debug-alt) AgentLens ●';
  statusBarItem.color = '#10b981';
  vscode.window.showInformationMessage('AgentLens: Trace capture stopped.');
}

async function exportTrace() {
  const config = vscode.workspace.getConfiguration('agentlens');
  const serverUrl = sanitizeServerUrl(config.get('serverUrl'));

  try {
    const response = await fetch(`${serverUrl}/api/sessions`);
    const sessions = await response.json();

    if (Array.isArray(sessions) && sessions.length > 0) {
      const content = JSON.stringify(sessions, null, 2);
      const doc = await vscode.workspace.openTextDocument({
        content,
        language: 'json',
      });
      await vscode.window.showTextDocument(doc);
    }
  } catch {
    vscode.window.showErrorMessage('AgentLens: Failed to export traces');
  }
}

async function connectServer() {
  const url = await vscode.window.showInputBox({
    prompt: 'Enter AgentLens server URL',
    value: 'http://localhost:3000',
    placeHolder: 'http://localhost:3000',
  });

  if (url) {
    const safeUrl = sanitizeServerUrl(url);
    const config = vscode.workspace.getConfiguration('agentlens');
    await config.update('serverUrl', safeUrl, vscode.ConfigurationTarget.Global);
    connectToServer(safeUrl);
  }
}

// ─── Tree Data Providers (Sidebar Panels) ───────────────────────────────────

class SessionsTreeProvider implements vscode.TreeDataProvider<vscode.TreeItem> {
  private readonly _onDidChangeTreeData = new vscode.EventEmitter<vscode.TreeItem | undefined | void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  refresh(): void {
    this._onDidChangeTreeData.fire();
  }

  getTreeItem(element: vscode.TreeItem): vscode.TreeItem { return element; }

  async getChildren(): Promise<vscode.TreeItem[]> {
    try {
      const config = vscode.workspace.getConfiguration('agentlens');
      const serverUrl = sanitizeServerUrl(config.get('serverUrl'));
      const response = await fetch(`${serverUrl}/api/sessions`);
      const sessions = await response.json() as Array<Record<string, unknown>>;

      return sessions.map((s) => {
        const item = new vscode.TreeItem(
          `${s.name}`,
          vscode.TreeItemCollapsibleState.None
        );
        item.description = `${s.total_steps} steps · $${(s.total_cost as number)?.toFixed(4)}`;
        item.tooltip = `Status: ${s.status}\nTokens: ${s.total_tokens}`;
        item.iconPath = new vscode.ThemeIcon(
          s.status === 'failed' ? 'error' : s.status === 'running' ? 'sync~spin' : 'pass'
        );
        return item;
      });
    } catch {
      return [new vscode.TreeItem('Connect to server to see sessions')];
    }
  }
}

export function deactivate() {
  statusBarItem?.dispose();
}

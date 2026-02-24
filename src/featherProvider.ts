import * as vscode from 'vscode';
import * as crypto from 'crypto';

import { FeatherDocument } from './featherDocument';

export class FeatherEditorProvider implements vscode.CustomReadonlyEditorProvider<FeatherDocument> {
  private readonly context: vscode.ExtensionContext;

  constructor(context: vscode.ExtensionContext) {
    this.context = context;
  }

  async openCustomDocument(uri: vscode.Uri): Promise<FeatherDocument> {
    try {
      return await FeatherDocument.create(uri);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      vscode.window.showErrorMessage(`Failed to open Feather file: ${msg}`);
      throw err;
    }
  }

  async resolveCustomEditor(
    document: FeatherDocument,
    webviewPanel: vscode.WebviewPanel,
  ): Promise<void> {
    webviewPanel.webview.options = { enableScripts: true };

    webviewPanel.webview.html = this.getHtml(webviewPanel.webview);

    webviewPanel.webview.onDidReceiveMessage(
      (message) => {
        switch (message.type) {
          case 'ready': {
            const schema = document.parser.getSchema();
            const restoredPage = message.page ?? 0;
            const restoredPageSize = message.pageSize ?? 100;
            const page = document.parser.getPage(restoredPage, restoredPageSize);
            webviewPanel.webview.postMessage({
              type: 'init',
              schema,
              page,
            });
            break;
          }
          case 'requestPage': {
            const page = document.parser.getPage(
              message.page,
              message.pageSize ?? 100,
            );
            webviewPanel.webview.postMessage({
              type: 'pageData',
              page,
            });
            break;
          }
        }
      },
      undefined,
      [],
    );
  }

  private getHtml(webview: vscode.Webview): string {
    const nonce = crypto.randomBytes(16).toString('hex');

    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'webview', 'main.js'),
    );

    const styleUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.context.extensionUri, 'src', 'webview', 'styles.css'),
    );

    return /*html*/ `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy"
    content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';">
  <link rel="stylesheet" href="${styleUri}">
  <title>Feather Viewer</title>
</head>
<body>
  <div id="app">
    <div id="loading">Loading feather file...</div>
  </div>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
  }
}

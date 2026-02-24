import * as vscode from 'vscode';

import { FeatherEditorProvider } from './featherProvider';

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider(
      'featherViewer.featherFile',
      new FeatherEditorProvider(context),
      { webviewOptions: { retainContextWhenHidden: false } },
    ),
  );
}

export function deactivate(): void {}

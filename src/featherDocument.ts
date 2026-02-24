import * as vscode from 'vscode';

import { FeatherParser } from './featherParser';

export class FeatherDocument implements vscode.CustomDocument {
  public readonly uri: vscode.Uri;
  public readonly parser: FeatherParser;

  private constructor(uri: vscode.Uri, parser: FeatherParser) {
    this.uri = uri;
    this.parser = parser;
  }

  /**
   :param uri: The URI of the feather file to open.
   :returns: A new FeatherDocument with the file parsed.
   :raises Error: If the file cannot be read or parsed.
   */
  static async create(uri: vscode.Uri): Promise<FeatherDocument> {
    const data = await vscode.workspace.fs.readFile(uri);
    const parser = new FeatherParser();
    parser.parse(data);
    return new FeatherDocument(uri, parser);
  }

  dispose(): void {
    this.parser.dispose();
  }
}

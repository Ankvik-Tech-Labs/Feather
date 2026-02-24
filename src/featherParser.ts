import { tableFromIPC, Table, Field, compressionRegistry, CompressionType } from 'apache-arrow';
import * as lz4js from 'lz4js';
import { decompress as zstdDecompress } from 'fzstd';

// Register LZ4 and ZSTD decompression codecs so apache-arrow can read compressed Feather files
compressionRegistry.set(CompressionType.LZ4_FRAME, {
  decode(data: Uint8Array): Uint8Array {
    return lz4js.decompress(data);
  },
});

compressionRegistry.set(CompressionType.ZSTD, {
  decode(data: Uint8Array): Uint8Array {
    return zstdDecompress(data);
  },
});

export interface FeatherField {
  name: string;
  type: string;
  nullable: boolean;
}

export interface FeatherSchema {
  fields: FeatherField[];
  rowCount: number;
  columnCount: number;
  metadata: Record<string, string>;
}

export interface FeatherPage {
  rows: Record<string, unknown>[];
  startRow: number;
  totalRows: number;
  pageSize: number;
  currentPage: number;
  totalPages: number;
}

export class FeatherParser {
  private table: Table | null = null;

  /**
   :param buffer: Raw file bytes to parse as Arrow IPC / Feather.
   :raises Error: If the buffer is not a valid Arrow IPC file.
   */
  parse(buffer: Uint8Array): void {
    this.table = tableFromIPC(buffer);
  }

  /**
   :returns: Schema information including fields, row count, and metadata.
   :raises Error: If no file has been parsed yet.
   */
  getSchema(): FeatherSchema {
    if (!this.table) {
      throw new Error('No file parsed. Call parse() first.');
    }

    const fields: FeatherField[] = this.table.schema.fields.map((f: Field) => ({
      name: f.name,
      type: f.type.toString(),
      nullable: f.nullable,
    }));

    const metadata: Record<string, string> = {};
    if (this.table.schema.metadata) {
      for (const [key, value] of this.table.schema.metadata) {
        metadata[key] = value;
      }
    }

    return {
      fields,
      rowCount: this.table.numRows,
      columnCount: this.table.numCols,
      metadata,
    };
  }

  /**
   :param page: Zero-based page number.
   :param pageSize: Number of rows per page.
   :returns: A page of rows as plain objects.
   :raises Error: If no file has been parsed yet.
   */
  getPage(page: number, pageSize: number = 100): FeatherPage {
    if (!this.table) {
      throw new Error('No file parsed. Call parse() first.');
    }

    const totalRows = this.table.numRows;
    const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
    const clampedPage = Math.max(0, Math.min(page, totalPages - 1));
    const startRow = clampedPage * pageSize;
    const endRow = Math.min(startRow + pageSize, totalRows);

    const slice = this.table.slice(startRow, endRow);
    const rows: Record<string, unknown>[] = [];

    for (let i = 0; i < slice.numRows; i++) {
      const row: Record<string, unknown> = {};
      for (const field of this.table.schema.fields) {
        const column = slice.getChild(field.name);
        row[field.name] = column ? column.get(i) : null;
      }
      rows.push(row);
    }

    return {
      rows,
      startRow,
      totalRows,
      pageSize,
      currentPage: clampedPage,
      totalPages,
    };
  }

  dispose(): void {
    this.table = null;
  }
}

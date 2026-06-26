import { parse } from 'csv-parse/sync';
import * as XLSX from 'xlsx';
import AdmZip from 'adm-zip';
import { type FileFormat } from '@shared/types/dataset.types';

export interface PreviewData {
  headers: string[];
  rows: Record<string, unknown>[];
  columnTypes: Record<string, string>;
  nullCounts: Record<string, number>;
  rowCount: number | null;
  columnCount: number | null;
}

const PREVIEW_ROWS = 100;

function inferColumnType(values: unknown[]): string {
  const nonEmpty = values.filter((v) => v !== null && v !== undefined && v !== '');
  if (nonEmpty.length === 0) return 'string';
  if (nonEmpty.every((v) => !isNaN(Number(v)))) return 'number';
  if (nonEmpty.every((v) => v === 'true' || v === 'false' || v === true || v === false))
    return 'boolean';
  return 'string';
}

function buildStats(
  headers: string[],
  rows: Record<string, unknown>[]
): Pick<PreviewData, 'columnTypes' | 'nullCounts'> {
  const columnTypes: Record<string, string> = {};
  const nullCounts: Record<string, number> = {};

  for (const header of headers) {
    const values = rows.map((r) => r[header]);
    columnTypes[header] = inferColumnType(values);
    nullCounts[header] = values.filter((v) => v === null || v === undefined || v === '').length;
  }

  return { columnTypes, nullCounts };
}

function fromCsv(buffer: Buffer): PreviewData {
  const all = parse(buffer, { columns: true, skip_empty_lines: true }) as Record<
    string,
    unknown
  >[];
  const headers = all.length > 0 ? Object.keys(all[0]) : [];
  const rows = all.slice(0, PREVIEW_ROWS);
  return {
    headers,
    rows,
    ...buildStats(headers, rows),
    rowCount: all.length,
    columnCount: headers.length || null,
  };
}

function fromJson(buffer: Buffer): PreviewData {
  const parsed: unknown = JSON.parse(buffer.toString('utf8'));

  let data: Record<string, unknown>[] = [];

  if (Array.isArray(parsed)) {
    data = parsed as Record<string, unknown>[];
  } else if (parsed !== null && typeof parsed === 'object') {
    // Find the first array-valued key, e.g. { "data": [...] }
    const arrayKey = Object.keys(parsed as object).find((k) =>
      Array.isArray((parsed as Record<string, unknown>)[k])
    );
    if (arrayKey) {
      data = (parsed as Record<string, unknown[]>)[arrayKey] as Record<string, unknown>[];
    } else {
      data = [parsed as Record<string, unknown>];
    }
  }

  const headers = data.length > 0 ? Object.keys(data[0]) : [];
  const rows = data.slice(0, PREVIEW_ROWS);
  return {
    headers,
    rows,
    ...buildStats(headers, rows),
    rowCount: data.length,
    columnCount: headers.length || null,
  };
}

function fromXlsx(buffer: Buffer): PreviewData {
  const workbook = XLSX.read(new Uint8Array(buffer), { type: 'array' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const all = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { raw: false });
  const headers = all.length > 0 ? Object.keys(all[0]) : [];
  const rows = all.slice(0, PREVIEW_ROWS);
  return {
    headers,
    rows,
    ...buildStats(headers, rows),
    rowCount: all.length,
    columnCount: headers.length || null,
  };
}

function empty(): PreviewData {
  return { headers: [], rows: [], columnTypes: {}, nullCounts: {}, rowCount: null, columnCount: null };
}

function fromText(buffer: Buffer): PreviewData {
  const text = buffer.toString('utf8');
  const lines = text.split(/\r?\n/);
  const allLines = lines[lines.length - 1] === '' ? lines.slice(0, -1) : lines;
  const preview = allLines.slice(0, PREVIEW_ROWS).join('\n');
  return {
    headers: ['__raw_text__'],
    rows: [{ __raw_text__: preview }],
    columnTypes: { __raw_text__: 'string' },
    nullCounts: { __raw_text__: 0 },
    rowCount: allLines.length,
    columnCount: null,
  };
}

function fromZip(buffer: Buffer): PreviewData {
  const zip = new AdmZip(buffer);
  const entries = zip.getEntries().filter((e) => !e.isDirectory);

  for (const entry of entries) {
    const name = entry.entryName.toLowerCase();
    if (name.endsWith('.csv')) return fromCsv(entry.getData());
    if (name.endsWith('.json')) return fromJson(entry.getData());
    if (name.endsWith('.xlsx')) return fromXlsx(entry.getData());
    if (name.endsWith('.txt')) return fromText(entry.getData());
  }

  return empty();
}

const PREVIEWABLE_EXTS: Record<string, FileFormat> = {
  '.csv': 'csv',
  '.json': 'json',
  '.xlsx': 'xlsx',
  '.txt': 'txt',
};

export function isPreviewableExt(ext: string): boolean {
  return ext in PREVIEWABLE_EXTS;
}

export function parsePreviewByExt(buffer: Buffer, ext: string): PreviewData {
  const format = PREVIEWABLE_EXTS[ext];
  if (!format) return empty();
  return parsePreview(buffer, format);
}

export function parsePreview(buffer: Buffer, format: FileFormat): PreviewData {
  try {
    switch (format) {
      case 'csv':     return fromCsv(buffer);
      case 'json':    return fromJson(buffer);
      case 'xlsx':    return fromXlsx(buffer);
      case 'zip':     return fromZip(buffer);
      case 'txt':     return fromText(buffer);
      case 'parquet': return empty();
    }
  } catch {
    return empty();
  }
}

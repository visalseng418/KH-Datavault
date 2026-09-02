// backend/src/modules/datasets/datasets.upload-guard.ts (new file, or inline in datasets.service.ts)
import { fromBuffer } from 'file-type';
import { ValidationError } from '@utils/errors';
import { EXPECTED_MAGIC_MIME } from '@modules/datasets/datasets.constants';
import { type FileFormat } from '@shared/types/dataset.types';
import logger from '@utils/logger';

// A minimal blocklist of signatures that should never appear regardless of
// claimed extension — catches "malware.exe renamed to data.csv" even though
// csv itself has no positive signature to check against.
const FORBIDDEN_MAGIC_PREFIXES: { bytes: number[]; label: string }[] = [
  { bytes: [0x4d, 0x5a], label: 'Windows executable (MZ header)' },           // MZ
  { bytes: [0x7f, 0x45, 0x4c, 0x46], label: 'Linux executable (ELF header)' }, // \x7fELF
  { bytes: [0xca, 0xfe, 0xba, 0xbe], label: 'Mach-O / Java class binary' },    // macOS/Java binaries
];

function startsWithBytes(buffer: Buffer, prefix: number[]): boolean {
  if (buffer.length < prefix.length) return false;
  return prefix.every((byte, i) => buffer[i] === byte);
}

export async function assertMagicBytesMatch(buffer: Buffer, ext: FileFormat): Promise<void> {
  // Universal check first — reject known executable signatures no matter what
  // extension was claimed, since csv/json/txt have no legitimate binary signature at all.
  const forbidden = FORBIDDEN_MAGIC_PREFIXES.find((f) => startsWithBytes(buffer, f.bytes));
  if (forbidden) {
    logger.warn('Upload rejected — executable signature detected', { ext, signature: forbidden.label });
    throw new ValidationError('File content does not match a supported dataset format');
  }

  const detected = await fromBuffer(buffer);
  const expected = EXPECTED_MAGIC_MIME[ext];

  // No expected signature registered for this extension (csv/json/txt/parquet) —
  // nothing further to check; the forbidden-prefix check above already ran.
  if (!expected) return;

  // Extension claims to be a format with a known signature, but file-type found
  // nothing recognizable, or found something that doesn't match.
  if (!detected || !expected.includes(detected.mime)) {
    logger.warn('Upload rejected — content does not match claimed extension', {
      ext,
      detectedMime: detected?.mime ?? 'undetected',
    });
    throw new ValidationError(`File content does not match its ".${ext}" extension`);
  }
}
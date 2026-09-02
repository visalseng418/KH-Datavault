// backend/src/modules/datasets/datasets.zip-guard.ts
import yauzl from 'yauzl';
import { ValidationError } from '@utils/errors';

const MAX_ENTRIES = 10_000;
const MAX_TOTAL_UNCOMPRESSED = 2 * 1024 * 1024 * 1024;      // 2GB across the whole archive
const MAX_SINGLE_ENTRY_UNCOMPRESSED = 500 * 1024 * 1024;    // 500MB for any one entry

/**
 * Streams every entry and counts ACTUAL decompressed bytes as they're emitted —
 * never trusts the header's claimed size. Aborts the moment either limit is
 * crossed, so a forged-header or overlapping-stream bomb is caught mid-expansion
 * rather than after the fact.
 */
export function assertZipSafeToExpand(buffer: Buffer): Promise<void> {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(buffer, { lazyEntries: true }, (err, zipfile) => {
      if (err || !zipfile) return reject(new ValidationError('Invalid ZIP file'));

      let entryCount = 0;
      let totalUncompressed = 0;
      let settled = false;

      const fail = (msg: string) => {
        if (settled) return;
        settled = true;
        zipfile.close();
        reject(new ValidationError(msg));
      };

      zipfile.readEntry();

      zipfile.on('entry', (entry) => {
        entryCount++;
        if (entryCount > MAX_ENTRIES) return fail('ZIP contains too many entries');

        if (/\/$/.test(entry.fileName)) {
          zipfile.readEntry();
          return;
        }

        zipfile.openReadStream(entry, (err, stream) => {
          if (err || !stream) return fail('Failed to read ZIP entry');

          let entryBytes = 0;
          stream.on('data', (chunk: Buffer) => {
            entryBytes += chunk.length;
            totalUncompressed += chunk.length;
            // Check ACTUAL bytes emitted so far — not the header, not a claim
            if (entryBytes > MAX_SINGLE_ENTRY_UNCOMPRESSED || totalUncompressed > MAX_TOTAL_UNCOMPRESSED) {
              stream.destroy();
              fail('ZIP expands beyond allowed size — possible decompression bomb');
            }
          });

          stream.on('end', () => { if (!settled) zipfile.readEntry(); });
          stream.on('error', () => fail('Error reading ZIP entry'));
        });
      });

      zipfile.on('end', () => { if (!settled) resolve(); });
      zipfile.on('error', () => fail('Invalid or corrupted ZIP file'));
    });
  });
}
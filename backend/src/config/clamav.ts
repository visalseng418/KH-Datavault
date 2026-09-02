// backend/src/config/clamav.ts
import NodeClam from 'clamscan';
import logger from '@utils/logger';
import { AppError } from '@utils/errors';
import { Readable } from 'stream';

let clamPromise: ReturnType<typeof initClam> | null = null;

async function initClam() {
  return new NodeClam().init({
    clamdscan: {
      host: 'clamav',       // docker-compose service name
      port: 3310,
      timeout: 120000,      // 2 min — large files take time to stream+scan
      localFallback: false, // never fall back to a local `clamscan` binary that doesn't exist in this container
    },
    preference: 'clamdscan',
  });
}

// Lazy singleton — avoids reconnecting per request
function getClam() {
  if (!clamPromise) clamPromise = initClam();
  return clamPromise;
}

export interface ScanResult {
  isInfected: boolean;
  viruses: string[];
}


export async function scanBuffer(buffer: Buffer): Promise<ScanResult> {
  const clam = await getClam();
  const stream = Readable.from(buffer);
  const { isInfected, viruses } = await clam.scanStream(stream);
  if (isInfected) {
    logger.warn('Malware scan flagged upload', { viruses });
  }
  return { isInfected: !!isInfected, viruses: viruses ?? [] };
}
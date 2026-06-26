import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '@config/env';

/**
 * Single S3-compatible client for Cloudflare R2.
 * Both buckets (data-files, asset-files) share one client — the bucket
 * name is passed per-operation.
 */
export const r2 = new S3Client({
  region: 'auto',
  endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: env.R2_ACCESS_KEY_ID,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY,
  },
});

/**
 * Stream a buffer directly to R2. Never writes to disk.
 * Called from services after Multer stores the upload in memory.
 */
export async function uploadFile(
  bucket: string,
  key: string,
  body: Buffer,
  contentType: string
): Promise<void> {
  await r2.send(
    new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType })
  );
}

/** Downloads an R2 object and returns its full content as a Buffer. */
export async function downloadFileBuffer(bucket: string, key: string): Promise<Buffer> {
  const { Body } = await r2.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  if (!Body) throw new Error(`Empty body for R2 key: ${key}`);
  const chunks: Uint8Array[] = [];
  for await (const chunk of Body as AsyncIterable<Uint8Array>) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/** Permanently removes an object from R2. Always call on dataset deletion. */
export async function deleteFile(bucket: string, key: string): Promise<void> {
  await r2.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}

/**
 * Returns a short-lived presigned GET URL for a private object.
 * Default TTL is 15 minutes — matches the download flow in CLAUDE.md.
 * The backend is not in the download path after this URL is returned.
 */
export async function getPresignedUrl(
  bucket: string,
  key: string,
  fileName?: string,
  expiresIn = 900
): Promise<string> {
  return getSignedUrl(
    r2,
    new GetObjectCommand({
      Bucket: bucket,
      Key: key,
      // Forces browser to download the file instead of displaying it inline.
      ResponseContentDisposition: fileName
        ? `attachment; filename="${fileName}"`
        : 'attachment',
    }),
    { expiresIn }
  );
}

/**
 * Builds a public CDN URL for objects in a publicly-accessible bucket.
 * Used for serving avatars and other static assets via R2_ASSETS_PUBLIC_URL.
 */
export function getPublicUrl(publicBaseUrl: string, key: string): string {
  return `${publicBaseUrl}/${key}`;
}

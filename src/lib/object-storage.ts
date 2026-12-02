import crypto from 'node:crypto';

export type ObjectStorageProvider = 'r2-s3' | 'vercel-blob' | 'neon-bytea';

const VERCEL_BLOB_POINTER_PREFIX = 'VERCEL_BLOB_URL:';
const R2_S3_POINTER_PREFIX = 'R2_S3_OBJECT:';

interface R2S3Config {
  endpoint: string;
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
}

function getR2S3Config(): R2S3Config | null {
  const endpoint = process.env.OBJECT_STORAGE_ENDPOINT?.trim().replace(/\/+$/, '');
  const bucket = process.env.OBJECT_STORAGE_BUCKET?.trim();
  const accessKeyId = process.env.OBJECT_STORAGE_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.OBJECT_STORAGE_SECRET_ACCESS_KEY?.trim();
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    return null;
  }
  const region = process.env.OBJECT_STORAGE_REGION?.trim() || 'auto';
  return { endpoint, bucket, region, accessKeyId, secretAccessKey };
}

function getVercelBlobToken(): string | null {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  return token ? token : null;
}

export function getActiveObjectStorageProvider(): ObjectStorageProvider {
  if (getR2S3Config()) {
    return 'r2-s3';
  }
  if (getVercelBlobToken()) {
    return 'vercel-blob';
  }
  return 'neon-bytea';
}

function sha256Hex(data: Uint8Array | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function encodeS3PathSegments(key: string): string {
  return key
    .split('/')
    .filter((segment) => segment.length > 0)
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function buildSigV4Headers(options: {
  config: R2S3Config;
  method: 'PUT' | 'GET';
  storageKey: string;
  payloadHash: string;
  contentType?: string;
}): { url: string; headers: Record<string, string> } {
  const { config, method, storageKey, payloadHash, contentType } = options;
  const endpointUrl = new URL(config.endpoint);
  const encodedKey = encodeS3PathSegments(storageKey);
  const basePath = endpointUrl.pathname.replace(/\/+$/, '');
  const canonicalUri = `${basePath}/${encodeURIComponent(config.bucket)}/${encodedKey}`;
  const fullUrl = `${endpointUrl.origin}${canonicalUri}`;

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);

  const rawHeaders: Record<string, string> = {
    host: endpointUrl.host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  if (contentType) {
    rawHeaders['content-type'] = contentType;
  }

  const sortedHeaderNames = Object.keys(rawHeaders).sort();
  const canonicalHeaders = sortedHeaderNames
    .map((name) => `${name}:${rawHeaders[name].trim()}\n`)
    .join('');
  const signedHeaders = sortedHeaderNames.join(';');

  const canonicalRequest = [
    method,
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${config.region}/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${config.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, config.region);
  const kService = hmacSha256(kRegion, 's3');
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto
    .createHmac('sha256', kSigning)
    .update(stringToSign, 'utf8')
    .digest('hex');

  const headers: Record<string, string> = {
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    Authorization: `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
  if (contentType) {
    headers['Content-Type'] = contentType;
  }

  return { url: fullUrl, headers };
}

export interface PutPrivateObjectInput {
  storageKey: string;
  mimeType: string;
  bytes: Uint8Array;
}

export interface PutPrivateObjectResult {
  provider: ObjectStorageProvider;
  storedExternal: boolean;
  bytesForDbPointer: Buffer;
}

export async function putPrivateObject(
  input: PutPrivateObjectInput
): Promise<PutPrivateObjectResult> {
  const r2Config = getR2S3Config();
  if (r2Config) {
    const payloadHash = sha256Hex(input.bytes);
    const signed = buildSigV4Headers({
      config: r2Config,
      method: 'PUT',
      storageKey: input.storageKey,
      payloadHash,
      contentType: input.mimeType,
    });
    const response = await fetch(signed.url, {
      method: 'PUT',
      headers: signed.headers,
      body: Buffer.from(input.bytes),
    });
    if (!response.ok) {
      throw new Error(`Object storage R2/S3 upload failed with status ${response.status}.`);
    }
    return {
      provider: 'r2-s3',
      storedExternal: true,
      bytesForDbPointer: Buffer.from(`${R2_S3_POINTER_PREFIX}${input.storageKey}`, 'utf8'),
    };
  }

  const blobToken = getVercelBlobToken();
  if (blobToken) {
    const uploadUrl = `https://blob.vercel-storage.com/${encodeS3PathSegments(input.storageKey)}`;
    const response = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${blobToken}`,
        'x-api-version': '7',
        'x-content-type': input.mimeType,
        'x-add-random-suffix': '0',
      },
      body: Buffer.from(input.bytes),
    });
    if (!response.ok) {
      throw new Error(`Vercel Blob upload failed with status ${response.status}.`);
    }
    const payload = (await response.json()) as { url?: string };
    if (!payload.url || !payload.url.startsWith('https://')) {
      throw new Error('Vercel Blob upload did not return a valid HTTPS URL.');
    }
    return {
      provider: 'vercel-blob',
      storedExternal: true,
      bytesForDbPointer: Buffer.from(`${VERCEL_BLOB_POINTER_PREFIX}${payload.url}`, 'utf8'),
    };
  }

  return {
    provider: 'neon-bytea',
    storedExternal: false,
    bytesForDbPointer: Buffer.from(input.bytes),
  };
}

export async function getPrivateObject(
  storageKey: string,
  dbBytes?: Uint8Array | null
): Promise<Buffer | null> {
  if (dbBytes && dbBytes.byteLength > 0 && dbBytes.byteLength < 1024) {
    const decoded = Buffer.from(dbBytes).toString('utf8');
    if (decoded.startsWith(VERCEL_BLOB_POINTER_PREFIX)) {
      const targetUrl = decoded.slice(VERCEL_BLOB_POINTER_PREFIX.length).trim();
      if (!targetUrl.startsWith('https://')) {
        return null;
      }
      const token = getVercelBlobToken();
      const response = await fetch(targetUrl, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (!response.ok) {
        return null;
      }
      return Buffer.from(await response.arrayBuffer());
    }

    if (decoded.startsWith(R2_S3_POINTER_PREFIX)) {
      const targetKey = decoded.slice(R2_S3_POINTER_PREFIX.length).trim() || storageKey;
      const r2Config = getR2S3Config();
      if (!r2Config) {
        return null;
      }
      const signed = buildSigV4Headers({
        config: r2Config,
        method: 'GET',
        storageKey: targetKey,
        payloadHash: sha256Hex(''),
      });
      const response = await fetch(signed.url, {
        method: 'GET',
        headers: signed.headers,
      });
      if (!response.ok) {
        return null;
      }
      return Buffer.from(await response.arrayBuffer());
    }
  }

  if (dbBytes && dbBytes.byteLength > 0) {
    return Buffer.from(dbBytes);
  }

  const r2Config = getR2S3Config();
  if (r2Config) {
    const signed = buildSigV4Headers({
      config: r2Config,
      method: 'GET',
      storageKey,
      payloadHash: sha256Hex(''),
    });
    const response = await fetch(signed.url, {
      method: 'GET',
      headers: signed.headers,
    });
    if (response.ok) {
      return Buffer.from(await response.arrayBuffer());
    }
  }

  return null;
}

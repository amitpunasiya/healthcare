import { DeleteObjectCommand, GetObjectCommand, HeadBucketCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Readable } from 'stream';
import { mediaConfig } from '../config';

export class S3StorageService {
  private readonly internalClient: S3Client;
  private readonly signingClient: S3Client;

  constructor() {
    const credentials = {
      accessKeyId: mediaConfig.s3AccessKey,
      secretAccessKey: mediaConfig.s3SecretKey,
    };

    this.internalClient = new S3Client({
      region: mediaConfig.s3Region,
      endpoint: mediaConfig.s3Endpoint,
      forcePathStyle: mediaConfig.s3ForcePathStyle,
      credentials,
    });

    this.signingClient = new S3Client({
      region: mediaConfig.s3Region,
      endpoint: mediaConfig.s3PublicEndpoint,
      forcePathStyle: mediaConfig.s3ForcePathStyle,
      credentials,
    });
  }

  async checkBucketAccessible(bucket: string): Promise<boolean> {
    try {
      // Cap health probe latency so unreachable S3 / unprovisioned keys degrade /health without timing out Docker healthcheck.
      await this.internalClient.send(
        new HeadBucketCommand({ Bucket: bucket }),
        { abortSignal: AbortSignal.timeout(1500) }
      );
      return true;
    } catch {
      return false;
    }
  }

  async uploadPrivateObject(params: {
    bucket: string;
    key: string;
    body: Buffer;
    contentType: string;
    sha256: string;
    metadata?: Record<string, string>;
  }): Promise<void> {
    await this.internalClient.send(
      new PutObjectCommand({
        Bucket: params.bucket,
        Key: params.key,
        Body: params.body,
        ContentType: params.contentType,
        ServerSideEncryption: mediaConfig.nodeEnv === 'production' ? 'AES256' : undefined,
        Metadata: {
          sha256: params.sha256,
          ...(params.metadata || {}),
        },
      })
    );
  }

  async createPresignedDownloadUrl(params: {
    bucket: string;
    key: string;
    fileName: string;
    contentType: string;
    inline?: boolean;
    expiresInSeconds?: number;
  }): Promise<{ signedUrl: string; expiresInSeconds: number }> {
    const expiresInSeconds = Math.min(900, Math.max(30, params.expiresInSeconds || mediaConfig.signedUrlTtlSeconds));
    const disposition = params.inline ? 'inline' : 'attachment';

    const cmd = new GetObjectCommand({
      Bucket: params.bucket,
      Key: params.key,
      ResponseContentType: params.contentType,
      ResponseContentDisposition: `${disposition}; filename="${encodeURIComponent(params.fileName)}"`,
    });

    const signedUrl = await getSignedUrl(this.signingClient, cmd, { expiresIn: expiresInSeconds });
    return { signedUrl, expiresInSeconds };
  }

  async getObjectStream(bucket: string, key: string): Promise<{ stream: Readable; contentLength?: number }> {
    const out = await this.internalClient.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    if (!out.Body) {
      throw new Error('Object body is empty in storage');
    }
    return {
      stream: out.Body as Readable,
      contentLength: out.ContentLength,
    };
  }

  async deleteObject(bucket: string, key: string): Promise<void> {
    await this.internalClient.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  }
}

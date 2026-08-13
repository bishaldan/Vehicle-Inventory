import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { Injectable, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

@Injectable()
export class ObjectStorageService implements OnModuleInit {
  private readonly bucket: string;
  private readonly client: S3Client;
  private readonly uploadTtlSeconds: number;
  private readonly downloadTtlSeconds: number;
  private readonly autoCreateBucket: boolean;

  constructor(config: ConfigService) {
    this.bucket = config.getOrThrow<string>("S3_BUCKET");
    this.uploadTtlSeconds = config.get<number>(
      "S3_UPLOAD_URL_TTL_SECONDS",
      900,
    );
    this.downloadTtlSeconds = config.get<number>(
      "S3_DOWNLOAD_URL_TTL_SECONDS",
      300,
    );
    this.autoCreateBucket = config.get<boolean>(
      "S3_AUTO_CREATE_BUCKET",
      true,
    );
    this.client = new S3Client({
      endpoint: config.getOrThrow<string>("S3_ENDPOINT"),
      region: config.getOrThrow<string>("S3_REGION"),
      forcePathStyle: config.get<boolean>("S3_FORCE_PATH_STYLE", true),
      credentials: {
        accessKeyId: config.getOrThrow<string>("S3_ACCESS_KEY"),
        secretAccessKey: config.getOrThrow<string>("S3_SECRET_KEY"),
      },
    });
  }

  async onModuleInit() {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch (error) {
      if (!this.autoCreateBucket || !isNotFound(error)) {
        throw error;
      }

      await this.client.send(
        new CreateBucketCommand({
          Bucket: this.bucket,
        }),
      );
    }
  }

  async createUploadUrl(input: {
    key: string;
    mimeType: string;
    sizeBytes: number;
    documentId: string;
  }) {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: input.key,
      ContentType: input.mimeType,
      ContentLength: input.sizeBytes,
      Metadata: {
        "document-id": input.documentId,
      },
    });

    return {
      method: "PUT" as const,
      url: await getSignedUrl(this.client, command, {
        expiresIn: this.uploadTtlSeconds,
      }),
      expiresIn: this.uploadTtlSeconds,
      headers: {
        "content-type": input.mimeType,
      },
    };
  }

  async head(key: string) {
    const result = await this.client.send(
      new HeadObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );

    return {
      contentLength: result.ContentLength,
      contentType: result.ContentType,
    };
  }

  async createDownloadUrl(key: string, originalName: string) {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ResponseContentDisposition: `attachment; filename="${safeFileName(originalName)}"`,
    });

    return {
      url: await getSignedUrl(this.client, command, {
        expiresIn: this.downloadTtlSeconds,
      }),
      expiresIn: this.downloadTtlSeconds,
    };
  }
}

function isNotFound(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  const candidate = error as {
    name?: string;
    $metadata?: { httpStatusCode?: number };
  };

  return (
    candidate.name === "NotFound" ||
    candidate.name === "NoSuchBucket" ||
    candidate.$metadata?.httpStatusCode === 404
  );
}

function safeFileName(value: string): string {
  return value.replace(/[\r\n"\\/]/g, "_");
}

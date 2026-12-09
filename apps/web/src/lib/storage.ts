import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const bucket = process.env.S3_BUCKET ?? "clipforge";
const region = process.env.S3_REGION ?? "us-east-1";
const forcePathStyle = (process.env.S3_FORCE_PATH_STYLE ?? "true") === "true";
const internalEndpoint = process.env.S3_ENDPOINT ?? "http://localhost:9000";
const publicEndpoint = process.env.S3_PUBLIC_ENDPOINT || internalEndpoint;

const credentials = {
  accessKeyId: process.env.S3_ACCESS_KEY ?? "clipforge",
  secretAccessKey: process.env.S3_SECRET_KEY ?? "clipforge-secret",
};

// Used for real operations (HEAD) from the server/container network.
const internal = new S3Client({
  region,
  endpoint: internalEndpoint,
  credentials,
  forcePathStyle,
});

// Used only to sign URLs that the *browser* will hit. Never connects by itself.
const signer = new S3Client({
  region,
  endpoint: publicEndpoint,
  credentials,
  forcePathStyle,
});

export async function presignedPut(
  key: string,
  contentType: string,
  expiresIn = 900,
): Promise<string> {
  return getSignedUrl(
    signer,
    new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType }),
    { expiresIn },
  );
}

export async function presignedGet(
  key: string,
  expiresIn = 3600,
  downloadName?: string,
): Promise<string> {
  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: key,
    ResponseContentDisposition: downloadName
      ? `attachment; filename="${downloadName.replace(/"/g, "")}"`
      : undefined,
  });
  return getSignedUrl(signer, command, { expiresIn });
}

export async function objectExists(key: string): Promise<boolean> {
  try {
    await internal.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return true;
  } catch {
    return false;
  }
}

export async function objectUrl(key: string, expiresIn = 3600): Promise<string> {
  const base = process.env.S3_PUBLIC_BASE_URL;
  if (base) {
    return `${base.replace(/\/$/, "")}/${bucket}/${key}`;
  }
  return presignedGet(key, expiresIn);
}

export function projectObjectKey(projectId: string, filename: string): string {
  const extension = filename.includes(".") ? filename.split(".").pop()!.toLowerCase() : "mp4";
  return `projects/${projectId}/source.${extension}`;
}

export const storageBucket = bucket;

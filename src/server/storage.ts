import 'server-only';
import { addMinutes } from 'date-fns';
import { MAX_NOTE_BYTES, NOTE_MIME_TYPE } from '@src/lib/note-files/noteFile';

type GetPostResponse = {
  bucket: string;
  name: string;
  content_type: string;
  size: number;
  content_encoding: '';
  md5: string;
  media_link: string;
  created: string;
  updated: string;
  public_url: string;
};

type DeleteResponse = 1;

type APIResponse<T> =
  | {
      message: 'success';
      status: number;
      data: T;
    }
  | {
      message: 'error';
      status: number;
      data: string;
    };
export async function callStorageAPI(
  method: 'GET',
  objectId: string,
): Promise<APIResponse<GetPostResponse>>;
export async function callStorageAPI(
  method: 'POST',
  objectId: string,
  body: Blob,
): Promise<APIResponse<GetPostResponse>>;
export async function callStorageAPI(
  method: 'DELETE',
  objectId: string,
): Promise<APIResponse<DeleteResponse>>;
export async function callStorageAPI<T>(
  method: 'GET' | 'POST' | 'DELETE',
  objectId: string,
  body?: Blob,
): Promise<APIResponse<T>> {
  const res = await fetch(
    `${process.env.NEBULA_API_URL}/storage/${process.env.NEBULA_API_STORAGE_BUCKET}/${encodeURIComponent(objectId)}`,
    {
      method,
      headers: {
        'x-api-key': process.env.NEBULA_API_KEY as string,
        'x-storage-key': process.env.NEBULA_API_STORAGE_KEY as string,
      },
      ...(body && { body }),
    },
  );

  const data = (await res.json()) as APIResponse<T>;

  return data;
}

export async function getUploadURL(objectId: string, type: string) {
  const res = await fetch(
    `${process.env.NEBULA_API_URL}/storage/${process.env.NEBULA_API_STORAGE_BUCKET}/${encodeURIComponent(objectId)}/url`,
    {
      method: 'PUT',
      headers: {
        'x-api-key': process.env.NEBULA_API_KEY as string,
        'x-storage-key': process.env.NEBULA_API_STORAGE_KEY as string,
      },
      body: JSON.stringify({
        expiration: addMinutes(Date.now(), 5),
        headers: [
          `content-type:${type}`,
          `x-goog-content-length-range:0,5000000`,
        ],
        method: 'PUT',
      }),
    },
  );
  const data = (await res.json()) as APIResponse<string>;

  return data;
}

export type NotePdfResult =
  | { ok: true; pdf: Uint8Array }
  | { ok: false; reason: 'invalid' | 'too-large' | 'not-pdf' };

export async function downloadNotePdf(
  objectId: string,
): Promise<NotePdfResult> {
  const meta = await callStorageAPI('GET', objectId);
  if (meta.message !== 'success' || meta.data.content_type !== NOTE_MIME_TYPE) {
    return { ok: false, reason: 'invalid' };
  }

  // Ignore legacy publicUrl values and never follow redirects to other sites.
  const upstream = await fetch(meta.data.public_url, {
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  });
  const contentType = upstream.headers
    .get('content-type')
    ?.split(';')[0]
    ?.trim();
  if (!upstream.ok || contentType !== NOTE_MIME_TYPE || !upstream.body) {
    await upstream.body?.cancel();
    return { ok: false, reason: 'invalid' };
  }

  // Bound memory even if the storage response omits or lies about its length.
  const reader = upstream.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_NOTE_BYTES) {
      await reader.cancel();
      return { ok: false, reason: 'too-large' };
    }
    chunks.push(value);
  }

  const pdf = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    pdf.set(chunk, offset);
    offset += chunk.byteLength;
  }
  if (new TextDecoder().decode(pdf.subarray(0, 5)) !== '%PDF-') {
    return { ok: false, reason: 'not-pdf' };
  }
  return { ok: true, pdf };
}

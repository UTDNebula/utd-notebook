import { NOTE_MIME_TYPE, noteIdSchema } from '@src/lib/note-files/noteFile';
import { downloadNotePdf } from '@src/server/storage';

const errorResponse = (message: string, status: number) =>
  new Response(message, {
    status,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    },
  });

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const parsed = noteIdSchema.safeParse((await params).id);
  if (!parsed.success) return errorResponse('File not found.', 404);

  if (!process.env.NEBULA_API_STORAGE_BUCKET)
    return errorResponse('File storage is unavailable.', 503);

  try {
    const result = await downloadNotePdf(parsed.data);
    if (!result.ok) {
      if (result.reason === 'too-large') {
        return errorResponse('This note exceeds the file size limit.', 413);
      }
      return errorResponse(
        'This note has no valid PDF. Please upload it again.',
        result.reason === 'not-pdf' ? 415 : 404,
      );
    }
    const { pdf } = result;

    // Stream the validated bytes so files near 5 MB work on serverless hosts.
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent >= pdf.byteLength) {
          controller.close();
          return;
        }
        const end = Math.min(sent + 64 * 1024, pdf.byteLength);
        controller.enqueue(pdf.subarray(sent, end));
        sent = end;
      },
    });
    return new Response(body, {
      headers: {
        'Content-Type': NOTE_MIME_TYPE,
        'Content-Disposition': `inline; filename="${parsed.data}.pdf"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return errorResponse('The PDF is temporarily unavailable.', 502);
  }
}

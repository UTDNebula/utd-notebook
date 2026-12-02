import 'server-only';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { eq } from 'drizzle-orm';
import scribe from 'scribe.js-ocr';
import { env } from '@src/env.mjs';
import { db } from '@src/server/db';
import { file as files } from '@src/server/db/schema/file';
import { downloadNotePdf } from '@src/server/storage';

const GEMINI_MODEL = 'gemini-3.5-flash';

const GEMINI_PROMPT = `Transcribe all text in this PDF of notes exactly as written, page by page.
- Copy words as written, including misspellings and abbreviations. Do not correct, summarize, complete or explain anything.
- If a word is unreadable, write your best guess of its letters; do not skip it or add words that are not there.
- Write math as plain text, e.g. 1/2 mv^2, sqrt(v^2), <x-a>^3, σ1, ∫, Σ.
- Include labels written on diagrams, but do not describe the drawings.
- Keep the reading order of the page, one line of notes per line of output.
- Output only the transcript, with no commentary or Markdown formatting.`;

const RETRYABLE_STATUSES = new Set([429, 500, 503]);
const MAX_ATTEMPTS = 5;

let gemini: GoogleGenAI | undefined;

async function transcribeWithGemini(pdf: Uint8Array) {
  if (!env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not set');
  }
  gemini ??= new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

  for (let attempt = 1; ; attempt++) {
    try {
      const response = await gemini.models.generateContent({
        model: GEMINI_MODEL,
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType: 'application/pdf',
                  data: Buffer.from(pdf).toString('base64'),
                },
              },
              { text: GEMINI_PROMPT },
            ],
          },
        ],
        config: { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } },
      });
      if (!response.text) {
        throw new Error(
          `Empty Gemini response (finish reason: ${response.candidates?.[0]?.finishReason})`,
        );
      }
      return response.text;
    } catch (error) {
      const status = (error as { status?: number }).status;
      if (
        attempt === MAX_ATTEMPTS ||
        status === undefined ||
        !RETRYABLE_STATUSES.has(status)
      ) {
        throw error;
      }
      await new Promise((resolve) =>
        setTimeout(resolve, 5000 * 2 ** (attempt - 1)),
      );
    }
  }
}

export async function extractNoteText(pdf: Uint8Array) {
  const doc = await scribe.openDocument({ pdfFiles: [pdf.slice().buffer] });
  try {
    if (doc.inputData.pdfType === 'text') {
      await doc.recognize({ ocrPages: 'none' });
      return await doc.exportData('txt');
    }
  } finally {
    await doc.close();
  }
  return transcribeWithGemini(pdf);
}

export async function updateNoteTranscript(id: string) {
  await db.update(files).set({ transcript: null }).where(eq(files.id, id));

  try {
    const result = await downloadNotePdf(id);
    if (!result.ok) {
      console.warn(`No transcript for note ${id}: PDF ${result.reason}`);
      return;
    }
    const transcript = await extractNoteText(result.pdf);
    await db.update(files).set({ transcript }).where(eq(files.id, id));
  } catch (error) {
    console.error(`Failed to transcribe note ${id}:`, error);
  }
}

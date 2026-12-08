import { execFile } from 'node:child_process';
import { unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { log } from '../../utils/logger.js';

const execFileAsync = promisify(execFile);

export type OcrResult = {
  rawText: string;
  detectedTxId: string | null;
};

/**
 * Extracts raw text from an image buffer using local Tesseract OCR,
 * and searches for standard Indian UPI transaction reference numbers / UTRs.
 */
export async function extractTextFromImage(imageBuffer: Buffer): Promise<OcrResult> {
  const tempPath = join(tmpdir(), `solupi_ocr_${Date.now()}_${Math.random().toString(36).slice(2)}.png`);
  try {
    writeFileSync(tempPath, imageBuffer);
    const { stdout } = await execFileAsync('tesseract', [tempPath, 'stdout', '-l', 'eng']);
    const rawText = stdout.trim();
    const detectedTxId = parseUpiTransactionId(rawText);
    return { rawText, detectedTxId };
  } catch (err) {
    log.warn('MESSAGE', `OCR failed: ${(err as Error).message}`);
    return { rawText: '', detectedTxId: null };
  } finally {
    try {
      unlinkSync(tempPath);
    } catch {}
  }
}

/**
 * Identifies 12-digit UPI UTR numbers or transaction references from OCR text.
 */
export function parseUpiTransactionId(text: string): string | null {
  if (!text) return null;

  // Pattern 1: Explicit labels like "UPI transaction ID: 123456789012", "UTR: 123456789012", "Ref No: 123456789012"
  const labeledRegex = /(?:UPI\s*(?:transaction\s*id|ref(?:erence)?\s*(?:no|id)?)|UTR|Ref(?:erence)?\s*(?:No|ID)?)[\s:.-]*([A-Za-z0-9]{8,24})/i;
  const labeledMatch = text.match(labeledRegex);
  if (labeledMatch?.[1]) {
    const digitsOnly = labeledMatch[1].replace(/\D/g, '');
    if (digitsOnly.length === 12) return digitsOnly;
    return labeledMatch[1];
  }

  // Pattern 2: Any 12-digit standard UPI UTR number
  const utrMatch = text.match(/\b([0-9]{12})\b/);
  if (utrMatch?.[1]) {
    return utrMatch[1];
  }

  // Pattern 3: Look for 12 digits separated by spaces (e.g. 4123 4567 8901)
  const spacedMatch = text.match(/\b(\d{4}\s+\d{4}\s+\d{4})\b/);
  if (spacedMatch?.[1]) {
    return spacedMatch[1].replace(/\s+/g, '');
  }

  return null;
}

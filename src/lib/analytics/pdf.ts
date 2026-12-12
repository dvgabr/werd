import { Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { reportHtml } from './export';
import type { ReportModel } from './report';

export type PdfResult = { ok: true; uri?: string } | { ok: false; message: string };

/**
 * Build the Arabic report PDF from the same HTML template the printable report
 * uses, then hand it to the share sheet.
 *
 * On web there is no file to write: the browser's own print dialog opens, and
 * "Save as PDF" produces the file. On a device expo-print writes a real PDF.
 */
export async function exportReportPdf(report: ReportModel, lang: 'ar' | 'en'): Promise<PdfResult> {
  const html = reportHtml(report, lang);
  try {
    if (Platform.OS === 'web') {
      await Print.printAsync({ html });
      return { ok: true };
    }
    const { uri } = await Print.printToFileAsync({ html });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        dialogTitle: lang === 'ar' ? 'تقرير التقدم' : 'Progress report',
        UTI: 'com.adobe.pdf',
      });
    }
    return { ok: true, uri };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}

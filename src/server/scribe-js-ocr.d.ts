declare module 'scribe.js-ocr' {
  interface ScribeDoc {
    inputData: {
      pdfType: 'text' | 'ocr' | 'image' | null;
    };
    recognize(options?: {
      ocrPages?: 'all' | 'auto' | 'autoShallow' | 'autoDeep' | 'none';
    }): Promise<void>;
    exportData(format: 'txt'): Promise<string>;
    close(): Promise<void>;
  }

  const scribe: {
    openDocument(files: { pdfFiles: ArrayBuffer[] }): Promise<ScribeDoc>;
    terminate(): Promise<void>;
  };
  export default scribe;
}

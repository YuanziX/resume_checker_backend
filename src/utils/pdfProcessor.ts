import pdfParse from "pdf-parse";

export interface PdfParseResult {
  text: string;
  metadata: {
    pages: number;
    title?: string;
    author?: string;
    creator?: string;
    producer?: string;
    creationDate?: Date;
    modificationDate?: Date;
  };
}

export const parsePdf = async (buffer: Buffer): Promise<PdfParseResult> => {
  try {
    const data = await pdfParse(buffer);

    return {
      text: data.text.trim(),
      metadata: {
        pages: data.numpages,
        title: data.info?.Title,
        author: data.info?.Author,
        creator: data.info?.Creator,
        producer: data.info?.Producer,
        creationDate: data.info?.CreationDate,
        modificationDate: data.info?.ModDate,
      },
    };
  } catch (error) {
    throw new Error(
      `Failed to parse PDF: ${
        error instanceof Error ? error.message : "Unknown error"
      }`
    );
  }
};

export const validatePdf = (buffer: Buffer): boolean => {
  // Check for PDF signature (magic bytes)
  const pdfSignature = Buffer.from([0x25, 0x50, 0x44, 0x46]); // %PDF
  return buffer.subarray(0, 4).equals(pdfSignature);
};

import multer from "multer";
import path from "path";
import { Request } from "express";

// File filter to only allow PDFs
const fileFilter = (
  req: Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  const allowedMimes = ["application/pdf"];
  const allowedExts = [".pdf"];

  const mimeTypeValid = allowedMimes.includes(file.mimetype);
  const extValid = allowedExts.includes(
    path.extname(file.originalname).toLowerCase()
  );

  if (mimeTypeValid && extValid) {
    cb(null, true);
  } else {
    cb(new Error("Only PDF files are allowed"));
  }
};

// Storage configuration
const storage = multer.memoryStorage(); // Store in memory for processing

// Multer configuration
export const uploadConfig = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE || "5242880"), // 5MB default
    files: 1, // Only one file at a time
  },
});

// File validation middleware
export const validateFileUpload = (req: Request, res: any, next: any) => {
  if (!req.file) {
    return res.status(400).json({
      error: "No file uploaded. Please upload a PDF file.",
    });
  }

  // Additional PDF validation
  const buffer = req.file.buffer;
  const pdfSignature = Buffer.from([0x25, 0x50, 0x44, 0x46]); // %PDF

  if (!buffer.subarray(0, 4).equals(pdfSignature)) {
    return res.status(400).json({
      error: "Invalid PDF file. The file does not appear to be a valid PDF.",
    });
  }

  next();
};

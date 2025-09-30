import { Request, Response, NextFunction } from "express";

export interface AppError extends Error {
  statusCode?: number;
  isOperational?: boolean;
}

export const errorHandler = (
  err: AppError,
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const statusCode = err.statusCode || 500;
  const message = err.message || "Internal Server Error";

  // Log error details
  console.error(
    `[${new Date().toISOString()}] Error ${statusCode}: ${message}`
  );
  console.error(err.stack);

  // Don't expose error details in production
  const isDevelopment = process.env.NODE_ENV === "development";

  res.status(statusCode).json({
    error: {
      message: isDevelopment ? message : "Something went wrong",
      ...(isDevelopment && { stack: err.stack }),
      timestamp: new Date().toISOString(),
      path: req.path,
      method: req.method,
    },
  });
};

import type { ErrorRequestHandler, RequestHandler, Response } from "express";

export class HttpError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

const ERROR_CODES: Record<number, string> = {
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  409: "CONFLICT",
  500: "INTERNAL_SERVER_ERROR"
};

function codeFor(status: number): string {
  return ERROR_CODES[status] ?? (status >= 500 ? "INTERNAL_SERVER_ERROR" : "REQUEST_FAILED");
}

// Common JSON error envelope (C-11): {"error":{"status":<HTTP status>,"code":"<stable code>","message":"<safe message>"}}
export function sendError(res: Response, status: number, message: string): void {
  res.status(status).json({ error: { status, code: codeFor(status), message } });
}

export const notFoundHandler: RequestHandler = (_req, res) => {
  sendError(res, 404, "Not Found");
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) { next(error); return; }
  if (error instanceof HttpError) {
    sendError(res, error.status, error.status >= 500 ? "Internal Server Error" : error.message);
    return;
  }
  const status = typeof error?.status === "number" ? error.status : error?.statusCode;
  if (typeof status === "number" && status >= 400 && status < 500 && error?.expose === true) {
    sendError(res, status, error?.type === "entity.parse.failed" ? "Malformed JSON request body" : "Invalid request");
    return;
  }
  console.error("Unhandled server error:", error);
  sendError(res, 500, "Internal Server Error");
};

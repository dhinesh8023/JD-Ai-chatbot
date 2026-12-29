import { buildApiUrl } from '../config/env';

export class ApiClientError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(
    message: string,
    statusCode: number,
    code = 'API_ERROR',
    details?: unknown
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

function parseNonEmptyJsonObject<T>(
  response: Response,
  data: ({ error?: { message?: string; code?: string; details?: unknown } } & T) | null,
  fallbackErrorCode: string
): T {
  if (!response.ok) {
    const message =
      data?.error?.message ?? `Request failed with status ${response.status}.`;
    const code = data?.error?.code ?? fallbackErrorCode;
    throw new ApiClientError(message, response.status, code, data?.error?.details);
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (
    response.status !== 204 &&
    (!contentType.includes('application/json') || data === null || typeof data !== 'object')
  ) {
    throw new ApiClientError(
      'Backend API is not connected (received non-JSON response). Configure VITE_API_URL for production.',
      response.status || 503,
      'API_UNAVAILABLE'
    );
  }

  return data as T;
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(buildApiUrl(path), {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  const data = (await response.json().catch(() => null)) as
    | ({ error?: { message?: string; code?: string; details?: unknown } } & T)
    | null;

  return parseNonEmptyJsonObject(response, data, 'HTTP_ERROR');
}

export async function apiUpload<T>(path: string, formData: FormData): Promise<T> {
  const response = await fetch(buildApiUrl(path), {
    method: 'POST',
    body: formData,
  });

  const data = (await response.json().catch(() => null)) as
    | ({ error?: { message?: string; code?: string; details?: unknown } } & T)
    | null;

  return parseNonEmptyJsonObject(response, data, 'UPLOAD_ERROR');
}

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

  if (!response.ok) {
    const message =
      data?.error?.message ?? `Request failed with status ${response.status}.`;
    const code = data?.error?.code ?? 'HTTP_ERROR';
    throw new ApiClientError(message, response.status, code, data?.error?.details);
  }

  return data as T;
}

export async function apiUpload<T>(path: string, formData: FormData): Promise<T> {
  const response = await fetch(buildApiUrl(path), {
    method: 'POST',
    body: formData,
  });

  const data = (await response.json().catch(() => null)) as
    | ({ error?: { message?: string; code?: string; details?: unknown } } & T)
    | null;

  if (!response.ok) {
    const message =
      data?.error?.message ?? `Upload failed with status ${response.status}.`;
    const code = data?.error?.code ?? 'UPLOAD_ERROR';
    throw new ApiClientError(message, response.status, code, data?.error?.details);
  }

  return data as T;
}

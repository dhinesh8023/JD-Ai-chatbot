import { buildApiUrl } from '../config/env';

export class ApiClientError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode: number, code = 'API_ERROR') {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.code = code;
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
    | ({ error?: { message?: string; code?: string } } & T)
    | null;

  if (!response.ok) {
    const message =
      data?.error?.message ?? `Request failed with status ${response.status}.`;
    const code = data?.error?.code ?? 'HTTP_ERROR';
    throw new ApiClientError(message, response.status, code);
  }

  return data as T;
}

export async function apiUpload<T>(path: string, formData: FormData): Promise<T> {
  const response = await fetch(buildApiUrl(path), {
    method: 'POST',
    body: formData,
  });

  const data = (await response.json().catch(() => null)) as
    | ({ error?: { message?: string; code?: string } } & T)
    | null;

  if (!response.ok) {
    const message =
      data?.error?.message ?? `Upload failed with status ${response.status}.`;
    const code = data?.error?.code ?? 'UPLOAD_ERROR';
    throw new ApiClientError(message, response.status, code);
  }

  return data as T;
}

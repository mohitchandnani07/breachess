export const API_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiRequest<T = any>(
  path: string,
  options?: {
    method?: string;
    body?: unknown;
    isFormData?: boolean;
  }
): Promise<T> {
  const method = options?.method || 'GET';
  const headers: Record<string, string> = {};
  let body: BodyInit | undefined;

  if (options?.body !== undefined) {
    if (options.isFormData && options.body instanceof FormData) {
      body = options.body;
    } else {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(options.body);
    }
  }

  let resp: Response;
  try {
    resp = await fetch(`${API_BASE}${path.startsWith('/') ? path : `/${path}`}`, {
      method,
      headers,
      body,
      credentials: 'include',
    });
  } catch {
    throw new ApiError(
      'Unable to reach the CYBERSHIELD backend server. Check that the API is running and reachable.',
      0,
      'NETWORK_ERROR'
    );
  }

  const contentType = resp.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await resp.json() : null;

  if (!resp.ok) {
    throw new ApiError(
      data?.error || `Request failed with status ${resp.status}.`,
      resp.status,
      data?.code
    );
  }

  return data as T;
}

export function getApiDownloadUrl(path: string): string {
  return `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
}

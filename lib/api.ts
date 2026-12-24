// lib/api.ts

// ============================================
// API CONFIGURATION
// ============================================
// Change this one line to switch the backend the whole app talks to.
const API_BASE_URL = "https://app.amanindia.org";

let cachedToken: string | null = null;

// ============================================
// TOKEN MANAGEMENT
// ============================================
export function setApiToken(token: string | null) {
  cachedToken = token;
}

export function getApiToken(): string | null {
  return cachedToken;
}

// ============================================
// ERROR CLASS
// ============================================
export class ApiError extends Error {
  status: number;
  data?: any;

  constructor(message: string, status: number, data?: any) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

// ============================================
// REQUEST OPTIONS INTERFACE
// ============================================
interface RequestOptions {
  method?: string;
  body?: unknown;
  auth?: boolean;
  timeout?: number;
}

async function requestAt<T>(
  baseUrl: string,
  endpoint: string,
  method: string,
  body: unknown,
  auth: boolean,
  timeout: number,
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };

  if (auth && cachedToken) {
    headers["Authorization"] = `Bearer ${cachedToken}`;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);
  const url = `${baseUrl}${endpoint}`;

  try {
    console.log(` ${method} ${url}`);
    const res = await fetch(url, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    console.log(` Status: ${res.status}`);

    const contentType = res.headers.get("content-type");
    let json: any;
    if (contentType && contentType.includes("application/json")) {
      json = await res.json();
    } else {
      const text = await res.text();
      console.error(" Non-JSON response:", text);
      json = { error: `Server returned non-JSON response: ${res.status}` };
    }

    if (res.status === 401 && auth) {
      cachedToken = null;
      console.warn(" Token expired, clearing cached token");
    }

    if (!res.ok) {
      throw new ApiError(
        json.error ||
          json.message ||
          `Request failed with status ${res.status}`,
        res.status,
        json,
      );
    }

    return json;
  } finally {
    clearTimeout(timeoutId);
  }
}

// ============================================
// API REQUEST FUNCTION WITH TIMEOUT
// ============================================
async function request<T = unknown>(
  endpoint: string,
  options: RequestOptions = {},
): Promise<T> {
  const { method = "GET", body, auth = true, timeout = 30000 } = options;

  try {
    return await requestAt<T>(
      API_BASE_URL,
      endpoint,
      method,
      body,
      auth,
      timeout,
    );
  } catch (error: any) {
    if (error?.name === "AbortError") {
      console.error(" Request timeout:", endpoint);
      throw new ApiError(
        `Could not reach the Aman Foundation server (${API_BASE_URL}). Check the device internet connection and try again.`,
        408,
        { timeout: true, attemptedHosts: [API_BASE_URL] },
      );
    }

    if (
      error instanceof TypeError &&
      /network request failed|failed to fetch|fetch failed/i.test(
        error.message || "",
      )
    ) {
      console.error(" Network error:", endpoint);
      throw new ApiError(
        `Could not connect to the Aman Foundation server (${API_BASE_URL}). Check the device internet connection and try again.`,
        0,
        { networkError: true, attemptedHosts: [API_BASE_URL] },
      );
    }

    if (error instanceof ApiError) throw error;

    console.error(" API request failed:", error);
    throw new ApiError(
      error instanceof Error ? error.message : "Network request failed",
      0,
      { originalError: error },
    );
  }
}

// ============================================
// API CLIENT
// ============================================
export const api = {
  get: <T = unknown>(
    endpoint: string,
    auth: boolean = true,
    timeout?: number,
  ) => request<T>(endpoint, { method: "GET", auth, timeout }),

  post: <T = unknown>(
    endpoint: string,
    body?: unknown,
    auth: boolean = true,
    timeout?: number,
  ) => request<T>(endpoint, { method: "POST", body, auth, timeout }),

  put: <T = unknown>(
    endpoint: string,
    body?: unknown,
    auth: boolean = true,
    timeout?: number,
  ) => request<T>(endpoint, { method: "PUT", body, auth, timeout }),

  del: <T = unknown>(
    endpoint: string,
    auth: boolean = true,
    timeout?: number,
  ) => request<T>(endpoint, { method: "DELETE", auth, timeout }),

  patch: <T = unknown>(
    endpoint: string,
    body?: unknown,
    auth: boolean = true,
    timeout?: number,
  ) => request<T>(endpoint, { method: "PATCH", body, auth, timeout }),

  remove: <T = unknown>(
    endpoint: string,
    body?: unknown,
    auth: boolean = true,
    timeout?: number,
  ) => request<T>(endpoint, { method: "DELETE", body, auth, timeout }),

  upload: <T = unknown>(
    endpoint: string,
    formData: FormData,
    timeout?: number,
    method: "POST" | "PUT" = "POST",
  ) => upload<T>(endpoint, formData, timeout, method),
};

// ============================================
// MULTIPART UPLOAD (attendance selfies / lesson plans)
// ============================================
async function upload<T = unknown>(
  endpoint: string,
  formData: FormData,
  timeout: number = 60000,
  method: "POST" | "PUT" = "POST",
): Promise<T> {
  const headers: Record<string, string> = {};
  if (cachedToken) headers.Authorization = `Bearer ${cachedToken}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      method,
      headers,
      body: formData,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    let json: any = {};
    try {
      json = await response.json();
    } catch {
      json = {};
    }

    if (!response.ok) {
      throw new ApiError(
        json.error ||
          json.message ||
          `Upload failed with status ${response.status}`,
        response.status,
        json,
      );
    }

    return json as T;
  } catch (error: any) {
    clearTimeout(timeoutId);
    if (error.name === "AbortError") {
      throw new ApiError("Upload timed out. Please try again.", 408, {
        timeout: true,
      });
    }
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      error instanceof Error ? error.message : "Upload failed",
      0,
      { originalError: error },
    );
  }
}

export function getApiBaseUrl(): string {
  return API_BASE_URL;
}

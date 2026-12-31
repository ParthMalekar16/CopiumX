export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

export class ApiError extends Error {
  constructor(readonly status: number, message: string, readonly retryAfterSeconds?: number) {
    super(message);
  }
}

function firstIssue(errors: unknown): string | undefined {
  if (Array.isArray(errors) && isRecord(errors[0]) && typeof errors[0].message === "string") {
    return errors[0].message;
  }
  if (isRecord(errors) && isRecord(errors.fieldErrors)) {
    return Object.values(errors.fieldErrors).flat().find((item): item is string => typeof item === "string");
  }
}

export async function apiJson(path: string, options?: RequestInit): Promise<unknown> {
  const response = await fetch(path, { cache: "no-store", ...options });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = isRecord(body) ? firstIssue(body.errors) ?? body.message : undefined;
    const retryAfter = response.headers.get("Retry-After");
    throw new ApiError(response.status, typeof message === "string" && message
      ? message : "The request failed. Try again.", retryAfter && /^\d+$/.test(retryAfter) ? Number(retryAfter) : undefined);
  }
  return body;
}

export function jsonPost(body: unknown): RequestInit {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25_000),
  };
}

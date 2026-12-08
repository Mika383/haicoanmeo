const errors = {
  PERMISSION_DENIED: { status: 403, message: "Permission denied" },
  VALIDATION_ERROR: { status: 400, message: "Invalid input" },
  RESOURCE_NOT_FOUND: { status: 404, message: "Resource not found" },
  RATE_LIMITED: { status: 429, message: "Too many requests" },
  UPLOAD_UNAVAILABLE: { status: 503, message: "Image upload unavailable" },
  INTERNAL_ERROR: { status: 500, message: "Could not complete the request" },
} as const;

export type StoryApiResponse<T> = {
  status: number;
  data: T | null;
  message: string;
  error: {
    code: keyof typeof errors;
    details: unknown | null;
    fieldErrors: Record<string, string[]> | null;
  } | null;
};

const headers = { "Cache-Control": "private, no-store" };

export function storyAnswer<T>(data: T, status = 200) {
  return Response.json(
    { status, data, message: "OK", error: null } satisfies StoryApiResponse<T>,
    { status, headers },
  );
}

export function storyError(
  code: keyof typeof errors,
  status: number = errors[code].status,
) {
  return Response.json(
    {
      status,
      data: null,
      message: errors[code].message,
      error: { code, details: null, fieldErrors: null },
    } satisfies StoryApiResponse<null>,
    { status, headers },
  );
}

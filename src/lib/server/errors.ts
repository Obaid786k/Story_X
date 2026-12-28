export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export const bad = (message: string) => new ApiError(400, "bad-input", message);
export const notFound = (message: string) => new ApiError(404, "not-found", message);
export const forbidden = () => new ApiError(403, "forbidden", "Only an admin can do this.");

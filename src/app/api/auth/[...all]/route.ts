import { handleGoogleCallback } from "@/lib/auth/server";

export async function GET(request: Request) {
  // Linking starts only from the OTP-protected Server Action.
  if (new URL(request.url).pathname !== "/api/auth/callback/google") {
    return new Response(null, { status: 404 });
  }

  return handleGoogleCallback(request);
}

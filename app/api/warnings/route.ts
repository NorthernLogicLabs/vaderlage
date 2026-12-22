import { getWarnings, jsonResponse } from "../../../lib/weather-server";
export async function GET(request: Request): Promise<Response> {
  try {
    return jsonResponse(
      await getWarnings(new URL(request.url).searchParams.get("demo") === "1"),
    );
  } catch {
    return jsonResponse({ error: "warnings_unavailable" }, 503);
  }
}

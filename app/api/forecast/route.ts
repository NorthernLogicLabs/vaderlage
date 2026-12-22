import { coordinates } from "../../../lib/weather";
import { getForecast, jsonResponse } from "../../../lib/weather-server";
export async function GET(request: Request): Promise<Response> {
  const query = new URL(request.url).searchParams;
  let point: { lat: number; lon: number };
  try {
    point = coordinates(query.get("lat"), query.get("lon"));
  } catch {
    return jsonResponse({ error: "invalid_coordinates" }, 400);
  }
  try {
    return jsonResponse(
      await getForecast(point.lat, point.lon, query.get("demo") === "1"),
    );
  } catch {
    return jsonResponse({ error: "forecast_unavailable" }, 503);
  }
}

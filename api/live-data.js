const WEATHER_URL = "https://api.open-meteo.com/v1/forecast";
const STAC_URL = "https://stac.opensearch.dataspace.copernicus.eu/v1/search";
const LAKE_BBOX = [-70.85, -17.35, -68.55, -14.75];

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=300, s-maxage=900, stale-while-revalidate=1800");
  res.end(JSON.stringify(body));
}

module.exports = async function liveData(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return send(res, 405, { error: "Método no permitido." });
  }
  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { body = {}; }
  }
  const input = Array.isArray(body?.stations) ? body.stations.slice(0, 29) : [];
  const stations = input.filter(item => Number.isFinite(Number(item?.lat)) && Number.isFinite(Number(item?.lng)) && Number(item.lat) >= LAKE_BBOX[1] && Number(item.lat) <= LAKE_BBOX[3] && Number(item.lng) >= LAKE_BBOX[0] && Number(item.lng) <= LAKE_BBOX[2]);
  if (!stations.length) return send(res, 400, { error: "No se recibieron coordenadas válidas de las estaciones." });

  const requestedAt = new Date().toISOString();
  const weatherUrl = new URL(WEATHER_URL);
  weatherUrl.search = new URLSearchParams({
    latitude: stations.map(item => Number(item.lat).toFixed(5)).join(","),
    longitude: stations.map(item => Number(item.lng).toFixed(5)).join(","),
    current: "temperature_2m,relative_humidity_2m,precipitation,rain,wind_speed_10m,wind_direction_10m,cloud_cover",
    hourly: "temperature_2m,precipitation_probability,precipitation,wind_speed_10m",
    past_days: "1", forecast_days: "2", timezone: "America/Lima", timeformat: "iso8601", wind_speed_unit: "kmh"
  }).toString();

  const since = new Date(Date.now() - 45 * 86400000).toISOString();
  const until = new Date().toISOString();
  const stacRequest = {
    collections: ["sentinel-2-l2a"], bbox: LAKE_BBOX,
    datetime: `${since}/${until}`, limit: 1,
    sortby: [{ field: "properties.datetime", direction: "desc" }],
    query: { "eo:cloud_cover": { lte: 90 } },
    fields: { include: ["id", "collection", "properties.datetime", "properties.eo:cloud_cover", "properties.platform"] }
  };

  const [weatherResult, satelliteResult] = await Promise.allSettled([
    fetch(weatherUrl, { signal:AbortSignal.timeout(12000), headers: { Accept: "application/json" } }).then(async response => {
      if (!response.ok) throw new Error(`Open-Meteo respondió ${response.status}.`);
      const json = await response.json();
      const payloads = Array.isArray(json) ? json : [json];
      return stations.map((station, index) => {
        const item = payloads[index] || {};
        return {
          id: String(station.id || ""), code: String(station.code || ""),
          current: item.current || null, currentUnits: item.current_units || {},
          hourly: item.hourly || null, hourlyUnits: item.hourly_units || {}, timezone: item.timezone || "America/Lima"
        };
      });
    }),
    fetch(STAC_URL, { signal:AbortSignal.timeout(12000), method: "POST", headers: { "Content-Type": "application/json", Accept: "application/geo+json" }, body: JSON.stringify(stacRequest) }).then(async response => {
      if (!response.ok) throw new Error(`Catálogo STAC respondió ${response.status}.`);
      const catalog = await response.json();
      const item = catalog.features?.[0];
      if (!item) return null;
      return {
        collection: item.collection || "sentinel-2-l2a", product: item.id || "",
        acquiredAt: item.properties?.datetime || item.properties?.start_datetime || null,
        cloudCover: Number.isFinite(item.properties?.["eo:cloud_cover"]) ? item.properties["eo:cloud_cover"] : null,
        platform: item.properties?.platform || "Sentinel-2"
      };
    })
  ]);

  return send(res, 200, {
    requestedAt,
    weather: weatherResult.status === "fulfilled" ? { source: "Open-Meteo · modelo meteorológico", values: weatherResult.value, error: "" } : { source: "Open-Meteo · modelo meteorológico", values: [], error: weatherResult.reason?.name === "TimeoutError" ? "Open-Meteo excedió el tiempo de espera." : weatherResult.reason?.message || "No se pudo consultar el pronóstico." },
    sentinel2: satelliteResult.status === "fulfilled" ? { source: "Copernicus STAC · Sentinel-2 L2A", item: satelliteResult.value, error: "" } : { source: "Copernicus STAC · Sentinel-2 L2A", item: null, error: satelliteResult.reason?.name === "TimeoutError" ? "El catálogo Copernicus excedió el tiempo de espera." : satelliteResult.reason?.message || "No se pudo consultar el catálogo." },
    ana: { source: "ANA0003029 · II Crucero Hidroquímico", from: "2013-10-23", to: "2013-11-06", campaign: "II Crucero Hidroquímico 2013" },
    satelliteWindow: { from: since.slice(0, 10), to: until.slice(0, 10) }
  });
};

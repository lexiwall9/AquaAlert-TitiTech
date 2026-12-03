const TOKEN_URL = "https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token";
const PROCESS_URL = "https://sh.dataspace.copernicus.eu/process/v1";
const LAKE_BBOX = [-70.85, -17.35, -68.55, -14.75];

const layers = {
  "s2-true": {
    type: "sentinel-2-l2a",
    bands: ["B02", "B03", "B04", "dataMask"],
    mosaickingOrder: "leastCC",
    script: `//VERSION=3
function setup(){return {input:["B02","B03","B04","dataMask"],output:{bands:4,sampleType:"UINT8"}}}
function evaluatePixel(s){return [Math.min(255,2.5*s.B04*255),Math.min(255,2.5*s.B03*255),Math.min(255,2.5*s.B02*255),s.dataMask*255]}`
  },
  "s2-water": {
    type: "sentinel-2-l2a",
    bands: ["B03", "B08", "dataMask"],
    mosaickingOrder: "leastCC",
    script: `//VERSION=3
function setup(){return {input:["B03","B08","dataMask"],output:{bands:4,sampleType:"UINT8"}}}
function evaluatePixel(s){let x=(s.B03-s.B08)/(s.B03+s.B08+1e-6);let water=x>0.05;let t=Math.max(0,Math.min(1,(x-0.05)/0.55));return water?[20+30*t,90+130*t,190+55*t,230]:[0,0,0,0]}`
  },
  "s2-turbidity": {
    type: "sentinel-2-l2a",
    bands: ["B03", "B04", "dataMask"],
    mosaickingOrder: "leastCC",
    script: `//VERSION=3
function setup(){return {input:["B03","B04","dataMask"],output:{bands:4,sampleType:"UINT8"}}}
function evaluatePixel(s){let x=(s.B04-s.B03)/(s.B04+s.B03+1e-6);let t=Math.max(0,Math.min(1,(x+0.1)/0.45));return [255,Math.round(235-170*t),Math.round(80-55*t),s.dataMask*220]}`
  },
  "s2-chlorophyll": {
    type: "sentinel-2-l2a",
    bands: ["B04", "B05", "dataMask"],
    mosaickingOrder: "leastCC",
    script: `//VERSION=3
function setup(){return {input:["B04","B05","dataMask"],output:{bands:4,sampleType:"UINT8"}}}
function evaluatePixel(s){let x=(s.B05-s.B04)/(s.B05+s.B04+1e-6);let t=Math.max(0,Math.min(1,(x+0.05)/0.35));return [Math.round(35+210*t),Math.round(190-130*t),Math.round(100-65*t),s.dataMask*220]}`
  },
  "s3-chlorophyll": {
    type: "sentinel-3-olci-l2",
    bands: ["CHL_OC4ME", "dataMask"],
    mosaickingOrder: "mostRecent",
    script: `//VERSION=3
function setup(){return {input:["CHL_OC4ME","dataMask"],output:{bands:4,sampleType:"UINT8"}}}
function evaluatePixel(s){let v=s.CHL_OC4ME;let t=Math.max(0,Math.min(1,(v+1.8)/3.8));return [Math.round(40+215*t),Math.round(210-180*t),Math.round(100-70*t),s.dataMask*230]}`
  },
  "s3-turbidity": {
    type: "sentinel-3-olci-l2",
    bands: ["TSM_NN", "dataMask"],
    mosaickingOrder: "mostRecent",
    script: `//VERSION=3
function setup(){return {input:["TSM_NN","dataMask"],output:{bands:4,sampleType:"UINT8"}}}
function evaluatePixel(s){let v=s.TSM_NN;let t=Math.max(0,Math.min(1,(v+2.5)/5.5));return [Math.round(30+225*t),Math.round(190-145*t),Math.round(110-90*t),s.dataMask*230]}`
  },
  "s3-temperature": {
    type: "byoc-401ca642-a169-4783-b1cf-cbd33e98eccb",
    bands: ["LSWT", "dataMask"],
    mosaickingOrder: "mostRecent",
    script: `//VERSION=3
function setup(){return {input:["LSWT","dataMask"],output:{bands:4,sampleType:"UINT8"}}}
function evaluatePixel(s){let c=s.LSWT*0.01;let t=Math.max(0,Math.min(1,c/25));return [Math.round(25+225*t),Math.round(125+45*(1-Math.abs(t-.5)*2)),Math.round(255-220*t),s.dataMask*220]}`
  }
};

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

module.exports = async function copernicus(req, res) {
  if (req.method === "GET") {
    res.setHeader("Cache-Control", "no-store");
    return json(res, 200, { configured: Boolean(process.env.COPERNICUS_CLIENT_ID && process.env.COPERNICUS_CLIENT_SECRET) });
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return json(res, 405, { error: "Método no permitido." });
  }
  const clientId = process.env.COPERNICUS_CLIENT_ID;
  const clientSecret = process.env.COPERNICUS_CLIENT_SECRET;
  if (!clientId || !clientSecret) return json(res, 503, { error: "Falta configurar las credenciales de Copernicus en Vercel." });

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { body = {}; }
  }
  const layer = layers[body?.layer];
  if (!layer) return json(res, 400, { error: "Capa satelital no reconocida." });
  const width = Math.max(320, Math.min(1200, Number(body?.width) || 900));
  const height = Math.max(260, Math.min(900, Number(body?.height) || 520));
  const to = new Date();
  const from = new Date(to.getTime() - 45 * 24 * 60 * 60 * 1000);

  try {
    const tokenResponse = await fetch(TOKEN_URL, {
      signal:AbortSignal.timeout(12000),
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "client_credentials", client_id: clientId, client_secret: clientSecret })
    });
    if (!tokenResponse.ok) return json(res, 502, { error: "Copernicus rechazó la autenticación. Revisa las credenciales de Sentinel Hub." });
    const { access_token: token } = await tokenResponse.json();
    const request = {
      input: {
        bounds: { properties: { crs: "http://www.opengis.net/def/crs/OGC/1.3/CRS84" }, bbox: LAKE_BBOX },
        data: [{ type: layer.type, dataFilter: { timeRange: { from: from.toISOString(), to: to.toISOString() }, mosaickingOrder: layer.mosaickingOrder, ...(layer.type.startsWith("sentinel-") ? { maxCloudCoverage: 80 } : {}) } }]
      },
      output: { width, height, responses: [{ identifier: "default", format: { type: "image/png" } }] },
      evalscript: layer.script
    };
    const imageResponse = await fetch(PROCESS_URL, {
      signal:AbortSignal.timeout(18000),
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "image/png" },
      body: JSON.stringify(request)
    });
    if (!imageResponse.ok) {
      const detail = await imageResponse.text();
      console.error("Copernicus Process API error", imageResponse.status, detail.slice(0, 500));
      return json(res, 502, { error: "Copernicus no pudo generar esta capa. Intenta con otra fecha o revisa la disponibilidad del producto." });
    }
    res.statusCode = 200;
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cache-Control", "public, max-age=600, s-maxage=600");
    res.setHeader("X-Copernicus-Period", `${from.toISOString().slice(0, 10)}/${to.toISOString().slice(0, 10)}`);
    res.end(Buffer.from(await imageResponse.arrayBuffer()));
  } catch (error) {
    console.error("Copernicus request failed", error);
    return json(res, 502, { error: "No se pudo conectar con Copernicus en este momento." });
  }
};

/** Datos públicos actuales separados de los análisis químicos históricos ANA. */
export class LiveDataView {
  render(model, data, loading = false, error = "", satelliteLayer = "base") {
    const weather = data?.weather?.values || [];
    const selectedId = model.state.selectedStation;
    const focus = weather.find(item => item.id === selectedId) || weather[0];
    const current = focus?.current;
    const date = value => {
      if (!value) return "Sin fecha publicada";
      const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
      const parsed = new Date(dateOnly ? `${value}T12:00:00-05:00` : value);
      return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString("es-PE", dateOnly ? { dateStyle: "medium", timeZone: "America/Lima" } : { dateStyle: "medium", timeStyle: "short", timeZone: "America/Lima" });
    };
    const num = (value, digits = 1) => Number.isFinite(Number(value)) ? Number(value).toLocaleString("es-PE", { maximumFractionDigits: digits }) : "—";
    const chart = focus?.hourly ? this.forecastChart(focus.hourly, focus.hourlyUnits, num, current?.time) : "<p class=\"live-empty\">Pronóstico horario no disponible para esta consulta.</p>";
    const rows = weather.map(item => {
      const values = item.current || {};
      return `<tr><td><b>${this.escape(item.code)}</b></td><td>${date(values.time)}</td><td>${num(values.temperature_2m)} °C</td><td>${num(values.relative_humidity_2m, 0)} %</td><td>${num(values.precipitation)} mm</td><td>${num(values.wind_speed_10m)} km/h</td><td>${num(values.cloud_cover, 0)} %</td></tr>`;
    }).join("");
    const scene = data?.sentinel2?.item;
    const ana = data?.ana;
    return `<section class="page page-live-data">
      <header class="page-hero compact"><div><div class="eyebrow-row"><span class="eyebrow teal-ink">ESCENARIO REAL · FUENTES PUBLICADAS</span><span class="muted">Datos meteorológicos, satelitales e históricos separados</span></div><h1>Datos actuales del Titicaca</h1><p>Consulta fuentes reales independientes. La meteorología es una salida de modelo, no una medición de calidad del agua. ANA conserva su periodo histórico original.</p></div><div class="hero-actions"><button class="button primary" data-action="refresh-live-data">↻ Actualizar fuentes</button></div></header>
      ${loading ? `<aside class="live-state info">Consultando Open-Meteo y el catálogo Copernicus…</aside>` : ""}${error ? `<aside class="live-state error">${this.escape(error)}</aside>` : ""}
      <section class="live-source-grid">
        <article class="panel live-source-card"><span class="eyebrow blue-soft">ANA · QUÍMICA DEL AGUA</span><h2>${ana?.campaign || model.analysis.campaign}</h2><b>${ana ? `${date(ana.from)} – ${date(ana.to)}` : model.analysis.period}</b><small>29 estaciones · histórico de campaña. No es dato en vivo.</small></article>
        <article class="panel live-source-card"><span class="eyebrow teal-ink">OPEN-METEO · MODELO</span><h2>${focus?.code || "Estaciones del lago"}</h2><b>${current?.time ? date(current.time) : (data?.weather?.error ? this.escape(data.weather.error) : "Esperando datos")}</b><small>Pronóstico meteorológico cercano a las coordenadas CHB; no mide agua.</small></article>
        <article class="panel live-source-card"><span class="eyebrow blue-soft">COPERNICUS · SENTINEL-2</span><h2>${scene?.platform || "Catálogo satelital"}</h2><b>${scene?.acquiredAt ? date(scene.acquiredAt) : (data?.sentinel2?.error ? this.escape(data.sentinel2.error) : "Sin escena reciente disponible")}</b><small>${scene ? `${scene.collection} · nubosidad ${scene.cloudCover === null ? "sin dato" : `${num(scene.cloudCover)} %`}` : "Escena más reciente del catálogo sobre el lago, últimos 45 días."}</small></article>
        <article class="panel live-source-card"><span class="eyebrow amber-bg">CONSULTA</span><h2>${data?.requestedAt ? date(data.requestedAt) : "Sin actualizar"}</h2><b>Datos consultados</b><small>Las marcas de tiempo por parámetro se muestran en la tabla.</small></article>
      </section>
      <section class="panel live-map-panel"><header><div><span class="eyebrow blue-soft">MAPA · PUNTOS ANA SIN SIMULACIÓN</span><h2>Estaciones y capa Copernicus</h2></div><span class="tag soft">${model.realStations.length || model.stations.length} puntos</span></header><div class="client-satellite-toolbar"><label>Capa del mapa<select data-action="live-satellite-layer"><option value="base" ${satelliteLayer==='base'?'selected':''}>Mapa base</option><option value="s2-true" ${satelliteLayer==='s2-true'?'selected':''}>Sentinel‑2 · color natural</option><option value="s2-water" ${satelliteLayer==='s2-water'?'selected':''}>Sentinel‑2 · extensión del agua (NDWI)</option><option value="s2-turbidity" ${satelliteLayer==='s2-turbidity'?'selected':''}>Sentinel‑2 · turbidez proxy</option><option value="s2-chlorophyll" ${satelliteLayer==='s2-chlorophyll'?'selected':''}>Sentinel‑2 · clorofila proxy</option><option value="s3-chlorophyll" ${satelliteLayer==='s3-chlorophyll'?'selected':''}>Sentinel‑3 · clorofila OLCI</option><option value="s3-turbidity" ${satelliteLayer==='s3-turbidity'?'selected':''}>Sentinel‑3 · sólidos suspendidos</option><option value="s3-temperature" ${satelliteLayer==='s3-temperature'?'selected':''}>Copernicus · temperatura del agua LSWT</option></select></label><span id="live-satellite-status" role="status">${scene?.acquiredAt ? `Última adquisición catalogada Sentinel‑2: ${date(scene.acquiredAt)}.` : "La fecha Sentinel‑2 más reciente aparece al consultar las fuentes."} El raster se genera con la ventana de 45 días.</span></div><div id="live-map" class="leaflet-map live-map" aria-label="Mapa de estaciones ANA en escenario real"></div><small>La capa satelital es un producto espacial; las marcas ANA conservan su fecha histórica. El mapa no convierte los valores meteorológicos en mediciones de agua.</small></section>
      <section class="panel live-forecast-panel"><header><div><span class="eyebrow blue-soft">PRÓXIMAS 24 HORAS</span><h2>Pronóstico meteorológico · ${focus?.code || "Titicaca"}</h2></div><small>Datos horarios del modelo · fuente Open-Meteo</small></header>${chart}<small class="live-footnote">${current?.time ? `Hora válida más reciente: ${date(current.time)} (${focus?.timezone || "America/Lima"}).` : "Sin hora válida disponible."} El modelo meteorológico puede actualizarse varias veces al día; sus horas representan validez del pronóstico, no una lectura instrumental.</small></section>
      <section class="panel live-weather-table"><header><div><span class="eyebrow blue-soft">ESTACIONES CON REFERENCIA METEOROLÓGICA</span><h2>Condiciones actuales modeladas en puntos ANA</h2></div><span class="tag soft">${weather.length} / ${model.realStations.length || model.stations.length} puntos</span></header><div class="table-scroll"><table><thead><tr><th>Punto</th><th>Hora válida local</th><th>Temperatura aire</th><th>Humedad</th><th>Precipitación</th><th>Viento</th><th>Nubosidad</th></tr></thead><tbody>${rows || `<tr><td colspan="7">${data?.weather?.error ? this.escape(data.weather.error) : loading ? "Cargando datos…" : "Pulsa “Actualizar fuentes” para consultar los modelos."}</td></tr>`}</tbody></table></div><small>Ubicaciones aproximadas en las coordenadas cartográficas del conjunto ANA. No se presentan estos valores como calidad del agua observada.</small></section>
      <section class="panel live-provenance"><header><div><span class="eyebrow amber-bg">FUENTES Y ALCANCE</span><h2>Qué se puede contrastar</h2></div></header><ul><li><b>ANA:</b> mediciones hidroquímicas publicadas de 2013; fechas exactas arriba.</li><li><b>Open-Meteo:</b> meteorología de modelo con hora válida por punto; no equivale a una estación física local. Su endpoint gratuito es para uso no comercial.</li><li><b>Copernicus:</b> la fecha de adquisición Sentinel‑2 se obtiene del catálogo STAC. Capas Sentinel‑3 y LSWT muestran el intervalo de consulta si el producto no entrega una fecha de adquisición individual.</li><li><b>IMARPE, ALT, SENAMHI, OEFA y DAHITI:</b> los boletines o portales existen, pero esta versión no los marca como conectados ni mezcla sus datos con ANA hasta disponer de un acceso o descarga verificable.</li></ul><small>Los datos del informe y las imágenes satelitales no se alteran al activar este apartado.</small></section>
    </section>`;
  }

  forecastChart(hourly, units, num, afterTime) {
    const times = hourly.time || [];
    const start = afterTime ? Math.max(0, times.findIndex(time => time >= afterTime)) : 0;
    const upcoming = times.map((time, index) => ({ time, temperature: hourly.temperature_2m?.[index], rainChance: hourly.precipitation_probability?.[index], rain: hourly.precipitation?.[index], wind: hourly.wind_speed_10m?.[index] })).slice(start, start + 24);
    const step = Math.max(1, Math.ceil(upcoming.length / 8));
    const rows = upcoming.filter((_, index) => index % step === 0).slice(0, 8);
    if (!rows.length) return "<p class=\"live-empty\">Pronóstico horario no disponible para esta consulta.</p>";
    return `<div class="live-forecast-grid">${rows.map(item => `<article><small>${new Date(item.time).toLocaleString("es-PE", { weekday:"short", hour:"2-digit", minute:"2-digit", timeZone:"America/Lima" })}</small><b>${num(item.temperature)} °C</b><span>${num(item.rainChance, 0)} % lluvia</span><span>${num(item.rain)} mm · ${num(item.wind)} km/h</span></article>`).join("")}</div>`;
  }

  escape(value = "") { return String(value).replace(/[&<>"']/g, char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[char]); }
}

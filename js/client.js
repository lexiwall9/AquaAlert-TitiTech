import { AquaModel } from "./models/AquaModel.js";
import { STATISTICAL_PARAMETERS } from "./views/StatisticsView.js";
import { downloadBarChartPng } from "./StatisticsExport.js";
import { LiveDataView } from "./views/LiveDataView.js";

const STORAGE_KEY="aquaalert-client-watchlist-v1";
const TRIAL_KEY="aquaalert-client-trial-v1";
const PLAN_CATALOG={
  academic:{name:"Académico",monthly:49,annual:490,onboarding:50,users:5,points:10,features:["Carga CSV y visualización en mapa","Series y exportación de datos"]},
  institutional:{name:"Institucional",monthly:99,annual:990,onboarding:100,users:15,points:50,features:["Roles y alertas operativas","Acceso a API básica"]},
  regional:{name:"Regional",monthly:199,annual:1990,onboarding:200,users:40,points:200,features:["Múltiples proyectos","Soporte prioritario"]}
};
const TRIAL_DAYS=7;
const model=new AquaModel();
const root=document.querySelector("#client-root");
let route="overview";
let selectedStationId="";
let savedPointIds=readWatchlist();
let draftPointIds=new Set(savedPointIds);
let clientMap=null;
let satelliteOverlay=null;
let satelliteRequest=null;
let selectedSatelliteLayer="base";
let clientLiveData=null;
let clientLiveLoading=false;
let clientLiveError="";
let clientTrial=readTrial();
let selectedPlanPeriod="monthly";
let checkoutBusy=false;
const liveDataView=new LiveDataView();
await model.initializeHistoricalData();
const stations=model.realStations.length?model.realStations:model.stations;
selectedStationId=stations[0]?.id||"";
savedPointIds=savedPointIds.filter(id=>stations.some(station=>station.id===id));
draftPointIds=new Set(savedPointIds);

function readWatchlist(){try{const value=JSON.parse(localStorage.getItem(STORAGE_KEY)||"[]");return Array.isArray(value)?value.filter(id=>typeof id==="string"):[];}catch{return[];}}
function readTrial(){try{const value=JSON.parse(localStorage.getItem(TRIAL_KEY)||"null");return value&&PLAN_CATALOG[value.plan]&&Number.isFinite(Date.parse(value.startedAt))&&Number.isFinite(Date.parse(value.endsAt))?value:null;}catch{return null;}}
function trialStatus(){if(!clientTrial)return "none";return Date.now()<Date.parse(clientTrial.endsAt)?"active":"expired";}
function formatDate(value){return new Date(value).toLocaleDateString("es-PE",{dateStyle:"long",timeZone:"America/Lima"});}
function watchedStations(){return savedPointIds.map(id=>stations.find(station=>station.id===id)).filter(Boolean);}
function pointAlerts(ids=savedPointIds){return model.alerts.filter(alert=>ids.includes(alert.station));}
function paramList(station){return STATISTICAL_PARAMETERS.filter(item=>!item.unavailable&&Number.isFinite(station?.[item.field]));}
function goTo(next){route=next;render();window.scrollTo({top:0,behavior:"smooth"});}

function render(){
  satelliteRequest?.abort();satelliteRequest=null;
  clientMap?.remove();clientMap=null;
  satelliteOverlay=null;
  const activeAlerts=pointAlerts();
  const currentTrial=trialStatus();
  const accessLabel=currentTrial==="active"?`PRUEBA ${PLAN_CATALOG[clientTrial.plan]?.name||"ACTIVA"}`:currentTrial==="expired"?"PRUEBA FINALIZADA":"ACCESO DE DEMOSTRACIÓN";
  root.innerHTML=`<header class="client-header"><a class="client-brand" href="client.html" aria-label="AquaAlert Titicaca, portal de clientes"><img class="client-brand-logo" src="assets/images/aquaalert-titicaca-logo.png" alt="AquaAlert Titicaca"></a><div class="client-header-right"><span>${accessLabel}</span><small>Campaña ANA · ${model.analysis.period}</small><a class="client-return-home" href="/">Cambiar portal ↗</a></div></header>
    <div class="client-workspace"><aside class="client-sidebar"><div class="client-side-label">MI ESPACIO</div>${nav("overview","▦","Resumen")}${nav("real","◉","Escenario real · datos actuales")}${nav("map","⌖","Mapa de puntos")}${nav("station","◉","Detalle de estación")}${nav("watchlist","☆","Mis puntos",savedPointIds.length)}${nav("alerts","♢","Alertas",activeAlerts.length)}${nav("plans","◇","Planes y acceso")}${trialStatus()==="active"?`<div class="client-sidebar-trial"><b>Prueba activa</b><small>Hasta ${formatDate(clientTrial.endsAt)}</small></div>`:""}<div class="client-sidebar-note"><b>Fuente</b><p>ANA0003029<br>II Crucero Hidroquímico</p><small>${model.analysis.period} · profundidad 20%</small></div></aside>
      <main class="client-main">${pageContent(activeAlerts)}</main></div>
    <footer class="client-footer">AquaAlert Titicaca · Datos históricos ANA · El portal no genera avisos en tiempo real.</footer><div id="client-toast" class="client-toast" role="status" aria-live="polite"></div>`;
  if(root.querySelector("#client-map"))requestAnimationFrame(initializeMap);
}
function nav(key,icon,label,count=0){return `<button class="client-nav-link ${route===key?"active":""}" data-action="client-route" data-route="${key}"><span>${icon}</span><span>${label}</span>${count?`<b>${count}</b>`:""}</button>`;}
function pageContent(activeAlerts){
  if(route==="plans")return renderPlansPage();
  if(route==="real")return renderRealPage();
  if(route==="map")return renderMapPanel("Mapa de estaciones","Las 29 estaciones del ANA. Abre un marcador para consultar el punto o añadirlo a tu selección.");
  if(route==="station")return renderStationPage();
  if(route==="watchlist")return renderWatchlistPage();
  if(route==="alerts")return renderAlertsPage(activeAlerts);
  return renderSummaryPage(activeAlerts);
}
function renderPlansPage(){
  const status=trialStatus();
  const trialBanner=status==="active"?`<aside class="client-trial-banner active"><b>Tu prueba gratuita está activa</b><span>Plan ${xml(PLAN_CATALOG[clientTrial.plan]?.name||"")} · acceso hasta ${formatDate(clientTrial.endsAt)}.</span></aside>`:status==="expired"?`<aside class="client-trial-banner expired"><b>Tu periodo de prueba terminó</b><span>Puedes elegir un plan para continuar con el servicio.</span></aside>`:`<aside class="client-trial-banner"><b>Prueba gratuita de ${TRIAL_DAYS} días</b><span>Actívala para probar AquaAlert. La solicitud se guarda en este navegador.</span></aside>`;
  const prices=Object.entries(PLAN_CATALOG).map(([key,plan],index)=>{const price=selectedPlanPeriod==="annual"?plan.annual:plan.monthly;const period=selectedPlanPeriod==="annual"?"año":"mes";const selected=clientTrial?.plan===key;const locked=status!=="none";return `<article class="client-plan-card ${index===1?"featured":""}"><div class="client-plan-kicker">${["01 / EDUCACIÓN","02 / ORGANIZACIONES","03 / CUENCAS"][index]}</div><h2>${plan.name}</h2><p>${plan.users} usuarios · ${plan.points} puntos</p><div class="client-plan-price">S/ ${price.toLocaleString("es-PE")} <small>/ ${period}</small></div><small class="client-plan-setup">+ S/ ${plan.onboarding} de incorporación única</small><ul>${plan.features.map(item=>`<li>${xml(item)}</li>`).join("")}</ul><button class="button primary client-plan-buy" data-action="buy-client-plan" data-plan="${key}" ${checkoutBusy?"disabled":""}>${checkoutBusy?"Abriendo pago…":"Comprar plan"}</button><button class="button soft client-plan-trial" data-action="claim-client-trial" data-plan="${key}" ${locked?"disabled":""}>${selected&&status==="active"?"Prueba activa":status==="expired"?"Prueba ya utilizada":"Probar gratis 7 días"}</button></article>`;}).join("");
  return `<section class="client-page-heading"><div><span class="eyebrow blue-bg">SUSCRIPCIÓN DE USUARIO</span><h1>Planes AquaAlert</h1><p>Elige el acceso que mejor se ajuste a tu equipo. Puedes iniciar una prueba gratuita o continuar al pago seguro del plan.</p></div></section>${trialBanner}<div class="client-plan-period" role="group" aria-label="Periodo de pago"><button class="${selectedPlanPeriod==="monthly"?"selected":""}" data-action="set-plan-period" data-period="monthly">Mensual</button><button class="${selectedPlanPeriod==="annual"?"selected":""}" data-action="set-plan-period" data-period="annual">Anual · 2 meses menos</button></div><section class="client-plans-grid">${prices}</section><p class="client-plans-note">Los precios son referenciales. El pago se procesa únicamente si el administrador configuró el enlace seguro de cada plan. La prueba de este prototipo queda guardada en el navegador y no solicita pago.</p>`;
}
function renderRealPage(){
  const weather=clientLiveData?.weather?.values||[];
  const focus=weather.find(item=>item.id===savedPointIds[0])||weather[0];
  const current=focus?.current;
  const date=value=>{if(!value)return "Sin fecha publicada";const isDate=/^\d{4}-\d{2}-\d{2}$/.test(value);const parsed=new Date(isDate?`${value}T12:00:00-05:00`:value);return Number.isNaN(parsed.getTime())?value:parsed.toLocaleString("es-PE",{dateStyle:"medium",timeStyle:"short",timeZone:"America/Lima"});};
  const num=(value,digits=1)=>Number.isFinite(Number(value))?Number(value).toLocaleString("es-PE",{maximumFractionDigits:digits}):"—";
  const scene=clientLiveData?.sentinel2?.item;
  const stationIds=savedPointIds.length?savedPointIds:stations.map(item=>item.id);
  const visibleWeather=weather.filter(item=>stationIds.includes(item.id));
  const rows=visibleWeather.map(item=>{const value=item.current||{};return `<tr><td><b>${xml(item.code)}</b></td><td>${date(value.time)}</td><td>${num(value.temperature_2m)} °C</td><td>${num(value.relative_humidity_2m,0)} %</td><td>${num(value.precipitation)} mm</td><td>${num(value.wind_speed_10m)} km/h</td></tr>`;}).join("");
  const forecast=focus?.hourly?liveDataView.forecastChart(focus.hourly,focus.hourlyUnits,num,current?.time):"<p class=\"live-empty\">Pronóstico horario no disponible.</p>";
  return `<section class="page client-real-page"><header class="client-page-heading"><div><span class="eyebrow blue-bg">FUENTES REALES PUBLICADAS</span><h1>Escenario real del lago</h1><p>Open-Meteo aporta clima de modelo; Copernicus aporta imágenes satelitales; ANA conserva sus mediciones históricas sin alteración.</p></div><button class="button primary" data-action="refresh-client-live">↻ Actualizar fuentes</button></header>
    ${clientLiveLoading?`<aside class="live-state info">Consultando Open-Meteo y el catálogo Copernicus…</aside>`:""}${clientLiveError?`<aside class="live-state error">${xml(clientLiveError)}</aside>`:""}
    ${renderMapPanel("Puntos ANA y mapa satelital","Puntos conservados como referencias del informe. Selecciona una capa Copernicus; los marcadores de tus puntos siguen visibles.")}
    <section class="live-source-grid"><article class="panel live-source-card"><span class="eyebrow blue-soft">ANA · HISTÓRICO</span><h2>Química del agua</h2><b>23 oct – 6 nov 2013</b><small>29 estaciones · II Crucero Hidroquímico. No es dato en vivo.</small></article><article class="panel live-source-card"><span class="eyebrow teal-ink">OPEN-METEO · MODELO</span><h2>${xml(focus?.code||"Lago Titicaca")}</h2><b>${current?.time?date(current.time):clientLiveData?.weather?.error?xml(clientLiveData.weather.error):"Esperando consulta"}</b><small>Temperatura del aire, lluvia, humedad y viento; no mide calidad del agua.</small></article><article class="panel live-source-card"><span class="eyebrow blue-soft">COPERNICUS · SENTINEL-2</span><h2>${xml(scene?.platform||"Catálogo STAC")}</h2><b>${scene?.acquiredAt?date(scene.acquiredAt):clientLiveData?.sentinel2?.error?xml(clientLiveData.sentinel2.error):"Sin escena reciente"}</b><small>${scene?`${xml(scene.collection)} · nubosidad ${scene.cloudCover===null?"sin dato":`${num(scene.cloudCover)} %`}`:"Últimos 45 días consultados."}</small></article></section>
    <section class="panel live-forecast-panel"><header><div><span class="eyebrow blue-soft">PRÓXIMAS 24 HORAS</span><h2>Pronóstico del modelo · ${xml(focus?.code||"Titicaca")}</h2></div><small>Horas válidas en America/Lima</small></header>${forecast}<small class="live-footnote">Hora válida más reciente: ${current?.time?date(current.time):"sin dato"}. La previsión puede cambiar con la actualización de los modelos.</small></section>
    <section class="panel live-weather-table"><header><div><span class="eyebrow blue-soft">${savedPointIds.length?"MIS PUNTOS SEGUIDOS":"TODOS LOS PUNTOS ANA"}</span><h2>Clima modelado por coordenada</h2></div><span class="tag soft">${visibleWeather.length} puntos</span></header><div class="table-scroll"><table><thead><tr><th>Punto</th><th>Fecha/hora válida</th><th>Temperatura aire</th><th>Humedad</th><th>Precipitación</th><th>Viento</th></tr></thead><tbody>${rows||`<tr><td colspan="6">${clientLiveLoading?"Cargando…":"No hay datos actuales disponibles. Usa Actualizar fuentes."}</td></tr>`}</tbody></table></div><small>La consulta de fuente se realizó ${clientLiveData?.requestedAt?date(clientLiveData.requestedAt):"aún no se ha realizado"}. La fecha/hora de cada fila es la hora válida del modelo.</small></section>
    <aside class="live-provenance"><b>Importante:</b> Las alertas de calidad siguen usando reglas AquaAlert sobre la campaña histórica ANA de 2013. Las fuentes actuales de clima y satélite se muestran aparte y no alteran el pH, oxígeno u otros valores ANA.</aside></section>`;
}
function renderSummaryPage(activeAlerts){
  const followed=watchedStations();
  if(!followed.length)return renderMapPanel("Tus 29 puntos de interés","Aún no guardaste puntos. Explora el mapa y añade estaciones a tu selección para personalizar el resumen.");
  const observationCount=activeAlerts.length;
  return `${renderMapPanel("Mapa de mis puntos","Se muestran las 29 estaciones. Tus puntos seguidos aparecen destacados; pulsa un marcador para abrir su ficha.")}<section class="client-page-heading"><div><span class="eyebrow blue-bg">RESUMEN PERSONAL</span><h1>Resumen de mis puntos</h1><p>Mediciones y observaciones históricas de las estaciones que guardaste.</p></div><span class="client-period">Campaña ANA<br><b>${model.analysis.period}</b></span></section>
    <section class="client-kpis"><article><small>PUNTOS SEGUIDOS</small><b>${followed.length}</b><span>En tu lista personal</span></article><article><small>OBSERVACIONES</small><b>${observationCount}</b><span>Coincidencias con umbrales históricos</span></article><article><small>CAMPAÑA</small><b>2013</b><span>II Crucero Hidroquímico</span></article></section>
    <section class="client-summary-stations">${followed.map(station=>`<article class="panel client-summary-card"><header><div><span class="eyebrow blue-soft">${station.code}</span><h2>${station.name}</h2></div><button class="button soft" data-action="open-station" data-id="${station.id}">Ver mediciones</button></header><div class="client-summary-values"><div><small>pH</small><b>${model.formatMeasurement(station.ph,"unidad")}</b></div><div><small>Oxígeno disuelto</small><b>${model.formatMeasurement(station.oxygen,"mg/L")}</b></div><div><small>Temperatura</small><b>${model.formatMeasurement(station.temp,"°C")}</b></div><div><small>Índice AquaAlert operativo</small><b>${station.ica}/100</b></div></div></article>`).join("")}</section>
    <section class="panel client-summary-observations"><header><div><span class="eyebrow red-bg">OBSERVACIONES HISTÓRICAS</span><h2>En tus puntos seguidos</h2></div><button class="button soft" data-action="client-route" data-route="alerts">Ver alertas</button></header>${observationCount?`<ul>${activeAlerts.slice(0,5).map(alert=>`<li><b>${alert.stationCode} · ${alert.title}</b><span>${model.formatNumber(alert.value,4)} ${alert.unit} · umbral ${alert.threshold}</span></li>`).join("")}</ul>`:"<p>No hay coincidencias con los umbrales de revisión para tus puntos guardados.</p>"}<small>Son observaciones históricas del informe; no representan avisos actuales.</small></section>`;
}
function renderMapPanel(title,description){
  return `<section class="panel client-map-panel client-map-page"><header><div><span class="eyebrow blue-soft">MAPA DE ESTACIONES</span><h1>${title}</h1><p>${description}</p></div><span class="tag soft">${stations.length} puntos ANA</span></header><div class="client-satellite-toolbar"><label>Fondo del mapa<select data-action="satellite-layer"><option value="base" ${selectedSatelliteLayer==="base"?"selected":""}>Mapa base</option><optgroup label="Sentinel‑2 · 10–20 m"><option value="s2-true" ${selectedSatelliteLayer==="s2-true"?"selected":""}>Color natural</option><option value="s2-water" ${selectedSatelliteLayer==="s2-water"?"selected":""}>Extensión de agua · NDWI</option><option value="s2-turbidity" ${selectedSatelliteLayer==="s2-turbidity"?"selected":""}>Turbidez · índice proxy</option><option value="s2-chlorophyll" ${selectedSatelliteLayer==="s2-chlorophyll"?"selected":""}>Clorofila · índice proxy</option></optgroup><optgroup label="Sentinel‑3 · resolución más gruesa"><option value="s3-chlorophyll" ${selectedSatelliteLayer==="s3-chlorophyll"?"selected":""}>Clorofila · producto OLCI</option><option value="s3-turbidity" ${selectedSatelliteLayer==="s3-turbidity"?"selected":""}>Sólidos suspendidos · OLCI</option></optgroup><optgroup label="Copernicus Land Monitoring Service"><option value="s3-temperature" ${selectedSatelliteLayer==="s3-temperature"?"selected":""}>Temperatura del agua · LSWT (1 km, 10 días)</option></optgroup></select></label><button class="button soft" data-action="refresh-satellite">↻ Actualizar imagen</button><span id="client-satellite-status" role="status">Consulta escenas recientes (últimos 45 días).</span></div><div id="client-map" class="client-map" role="application" aria-label="Mapa interactivo de las 29 estaciones ANA"></div><div class="client-map-legend"><span><i class="selected"></i> Estación seleccionada</span><span><i class="followed"></i> En mi selección</span><span><i class="other"></i> Otra estación</span></div><small class="client-map-note">Las imágenes dependen de la pasada, nubosidad y disponibilidad del satélite; no son vídeo ni tiempo real continuo. Los índices Sentinel‑2 son proxies visuales y no sustituyen muestras de laboratorio. La temperatura LSWT es un producto Copernicus de 1 km/10 días. Contiene datos modificados Copernicus Sentinel, procesados por Sentinel Hub.</small></section>`;
}
function renderStationPage(){
  const station=stations.find(item=>item.id===selectedStationId)||stations[0];
  if(!station)return "<section class=\"panel\"><p>No hay estaciones disponibles.</p></section>";
  const values=paramList(station);
  const following=draftPointIds.has(station.id);
  return `<section class="client-page-heading"><div><span class="eyebrow blue-bg">FICHA DE ESTACIÓN</span><h1>${station.code} · ${station.name}</h1><p>${station.period} · Campaña ${station.campaign} · profundidad relativa ${station.depth}%</p></div><label class="client-station-select">Elegir estación<select data-action="client-station">${stations.map(item=>`<option value="${item.id}" ${item.id===station.id?"selected":""}>${item.code} · ${item.name}</option>`).join("")}</select></label></section>
    <article class="panel client-station-panel"><header class="client-panel-heading"><div><span class="eyebrow blue-soft">DATOS ANA ORIGINALES</span><h2>Mediciones de ${station.code}</h2></div><span class="client-status ${station.status}">Índice AquaAlert ${station.ica}/100</span></header>
      <div class="client-station-facts"><div><small>pH</small><b>${model.formatMeasurement(station.ph,"unidad")}</b></div><div><small>Oxígeno disuelto</small><b>${model.formatMeasurement(station.oxygen,"mg/L")}</b></div><div><small>Temperatura</small><b>${model.formatMeasurement(station.temp,"°C")}</b></div><div><small>Conductividad</small><b>${model.formatMeasurement(station.conductivity,"µS/cm")}</b></div><div><small>Coordenada</small><b>${Number.isFinite(station.lat)?`${station.lat.toFixed(4)}, ${station.lng.toFixed(4)}`:"Sin dato"}</b></div><div><small>Mediciones disponibles</small><b>${values.length}</b></div></div>
      <div class="client-chart-heading"><div><h2>Parámetros medidos</h2><small>Barras relativas al máximo de cada parámetro entre las 29 estaciones.</small></div><div class="client-export-actions"><button class="button secondary" data-action="export-point-chart">⇩ PNG</button><button class="button soft" data-action="export-point-csv">⇩ CSV</button></div></div>${renderPointChart(station,values)}
      <div class="client-station-actions"><button class="button ${following?"soft":"primary"}" data-action="toggle-current-point">${following?"Quitar de mis puntos":"Seguir este punto"}</button><button class="button secondary" data-action="client-route" data-route="watchlist">Gestionar mis puntos</button></div>
      <footer class="client-data-note">El índice y su clasificación son cálculos operativos AquaAlert, no categorías oficiales de ANA. No se modifican los valores originales.</footer></article>
      <aside class="client-data-limits"><b>Disponibilidad:</b> CO₂ y carbonatos no están publicados individualmente para las 29 estaciones; no se estiman ni se completan artificialmente.</aside>`;
}
function renderPointChart(station,values){
  const top=28,rowHeight=25,left=205,plotWidth=590,height=top+values.length*rowHeight+28;
  return `<div class="client-point-chart-scroll"><svg id="client-point-chart" viewBox="0 0 920 ${height}" role="img" aria-label="Parámetros medidos en ${station.code}"><rect width="100%" height="100%" fill="#fff"/>${values.map((parameter,index)=>{const value=station[parameter.field];const max=Math.max(0,...stations.map(item=>item[parameter.field]).filter(Number.isFinite));const width=max>0?value/max*plotWidth:0;const y=top+index*rowHeight;return `<g><text x="8" y="${y+13}" fill="#4b5c70" font-size="11">${xml(parameter.label)}</text><rect x="${left}" y="${y}" width="${Math.max(width,2)}" height="15" rx="4" fill="#0d91a0"/><text x="${left+Math.max(width,2)+8}" y="${y+12}" fill="#20374d" font-size="10">${model.formatNumber(value,4)} ${xml(parameter.unit)}</text></g>`;}).join("")}</svg></div>`;
}
function renderWatchlistPage(){
  return `<section class="client-page-heading"><div><span class="eyebrow blue-bg">PREFERENCIAS</span><h1>Mis puntos de interés</h1><p>Selecciona las estaciones que quieres consultar en tu resumen y en la página de alertas.</p></div><span class="tag soft">${draftPointIds.size} seleccionados</span></section>
    <article class="panel client-watchlist-page"><div class="client-watchlist-toolbar"><b>Estaciones CHB (${stations.length})</b><span>Selección guardada: ${savedPointIds.length}</span></div><div class="client-watchlist-grid">${stations.map(item=>`<label class="client-watch-card"><input type="checkbox" data-action="watch-point" data-id="${item.id}" ${draftPointIds.has(item.id)?"checked":""}><span><b>${item.code}</b><small>${item.name}</small><em>pH ${model.formatMeasurement(item.ph,"")} · O₂ ${model.formatMeasurement(item.oxygen,"mg/L")}</em></span><button type="button" class="link-button" data-action="open-station" data-id="${item.id}">Ver ficha</button></label>`).join("")}</div><footer><small>La selección se guarda en este navegador y no cambia las mediciones ANA.</small><div><button class="button soft" data-action="clear-watchlist">Limpiar</button><button class="button primary" data-action="save-watchlist">Guardar mis puntos</button></div></footer></article>`;
}
function renderAlertsPage(alerts){
  const followed=watchedStations();
  return `<section class="client-page-heading"><div><span class="eyebrow red-bg">REGLAS DE REVISIÓN</span><h1>Alertas de mis puntos</h1><p>Observaciones que superan los umbrales operativos AquaAlert en la campaña ANA seleccionada.</p></div><span class="tag soft">${alerts.length} coincidencias</span></section>
    <aside class="client-alert-disclaimer">Se aplican los umbrales de revisión definidos en AquaAlert. Son hallazgos históricos, no avisos en tiempo real ni declaraciones de incumplimiento normativo.</aside>
    ${!followed.length?`<section class="panel client-empty-alerts"><h2>Aún no sigues puntos</h2><p>Elige estaciones en “Mis puntos” para filtrar sus observaciones.</p><button class="button primary" data-action="client-route" data-route="watchlist">Elegir puntos</button></section>`:alerts.length?`<section class="client-alert-list">${alerts.map(alert=>`<article class="panel client-alert-card ${alert.level}"><header><div><span class="eyebrow ${alert.level==="critical"?"red-bg":"amber-bg"}">${alert.level==="critical"?"CRÍTICO":"ADVERTENCIA"}</span><h2>${alert.stationCode} · ${alert.title}</h2></div><button class="button soft" data-action="open-station" data-id="${alert.station}">Ver punto</button></header><p>${alert.location}</p><div class="client-alert-values"><span><small>Valor ANA</small><b>${model.formatNumber(alert.value,4)} ${alert.unit}</b></span><span><small>Umbral AquaAlert</small><b>${alert.threshold}</b></span><span><small>Periodo</small><b>${alert.time}</b></span></div></article>`).join("")}</section>`:`<section class="panel client-empty-alerts"><h2>Sin umbrales superados</h2><p>Para esta campaña, tus puntos seguidos no presentan coincidencias con las reglas de revisión AquaAlert.</p></section>`}`;
}

function initializeMap(){
  if(!window.L||!root.querySelector("#client-map"))return;
  clientMap?.remove();clientMap=null;
  const L=window.L;
  const bounds=L.latLngBounds([[-17.35,-70.85],[-14.75,-68.55]]);
  clientMap=L.map("client-map",{zoomControl:true,scrollWheelZoom:false,maxBounds:bounds,maxBoundsViscosity:1,minZoom:7,maxZoom:12}).setView([-15.82,-69.75],9);
  L.tileLayer("assets/map/tiles/{z}/{x}/{y}.png",{minZoom:7,maxZoom:10,maxNativeZoom:10,attribution:"&copy; OpenStreetMap contributors · ANA0003029",bounds,noWrap:true}).addTo(clientMap);
  if(selectedSatelliteLayer!=="base")requestSatelliteLayer(selectedSatelliteLayer);
  stations.filter(item=>Number.isFinite(item.lat)&&Number.isFinite(item.lng)).forEach(item=>{
    const isSelected=item.id===selectedStationId;
    const isFollowed=draftPointIds.has(item.id);
    const color=isSelected?"#142b45":isFollowed?"#d68a00":"#087e91";
    const marker=L.circleMarker([item.lat,item.lng],{radius:isSelected?9:isFollowed?8:6,color:"#ffffff",weight:2,fillColor:color,fillOpacity:.96}).addTo(clientMap);
    const followLabel=isFollowed?"Quitar de mi selección":"Seguir punto";
    marker.bindTooltip(`${xml(item.code)}${isFollowed?" · Mi punto":""}`,{direction:"top",offset:[0,-4]});
    marker.bindPopup(`<strong>${xml(item.code)} · ${xml(item.name)}</strong><br>pH: ${model.formatMeasurement(item.ph,"unidad")} · DO₂: ${model.formatMeasurement(item.oxygen,"mg/L")}<br><button class="client-map-popup-action" data-action="map-select-point" data-id="${item.id}">Ver ficha</button><button class="client-map-popup-action" data-action="map-toggle-follow" data-id="${item.id}">${followLabel}</button>`);
    marker.on("popupopen",event=>{const popup=event.popup.getElement();popup.querySelector('[data-action="map-select-point"]')?.addEventListener("click",()=>handleMapPopupAction("map-select-point",item.id));popup.querySelector('[data-action="map-toggle-follow"]')?.addEventListener("click",()=>handleMapPopupAction("map-toggle-follow",item.id));});
  });
  const coordinates=stations.filter(item=>Number.isFinite(item.lat)&&Number.isFinite(item.lng)).map(item=>[item.lat,item.lng]);
  if(coordinates.length)clientMap.fitBounds(L.latLngBounds(coordinates),{padding:[25,25],maxZoom:9});
  setTimeout(()=>clientMap?.invalidateSize(false),100);
}
async function requestSatelliteLayer(layer){
  if(!clientMap)return;
  const status=root.querySelector("#client-satellite-status");
  if(satelliteRequest)satelliteRequest.abort();
  satelliteRequest=new AbortController();
  if(satelliteOverlay){clientMap.removeLayer(satelliteOverlay);satelliteOverlay=null;}
  if(layer==="base"){if(status)status.textContent="Mapa base local.";return;}
  if(status)status.textContent="Consultando Copernicus…";
  try{
    const response=await fetch("/api/copernicus",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({layer,width:1100,height:650}),signal:satelliteRequest.signal});
    if(!response.ok){const detail=await response.json().catch(()=>({}));throw new Error(detail.error||"No se pudo cargar la capa satelital.");}
    const period=response.headers.get("X-Copernicus-Period")||"ventana de 45 días";
    const blob=await response.blob();
    if(!clientMap||selectedSatelliteLayer!==layer)return;
    const imageUrl=URL.createObjectURL(blob);
    const lakeBounds=[[-17.35,-70.85],[-14.75,-68.55]];
    satelliteOverlay=window.L.imageOverlay(imageUrl,lakeBounds,{opacity:.78,interactive:false,alt:"Imagen procesada con datos Copernicus Sentinel"}).addTo(clientMap);
    satelliteOverlay.once("remove",()=>URL.revokeObjectURL(imageUrl));
    if(status)status.textContent=`Escenas disponibles dentro de ${period}.`;
  }catch(error){
    if(error.name==="AbortError")return;
    if(status)status.textContent=error.message||"No se pudo consultar Copernicus.";
  }
}
function handleMapPopupAction(action,id){if(action==="map-select-point"){selectedStationId=id;goTo("station");return;}toggleDraftPoint(id);render();notify("Actualiza la lista con Guardar mis puntos.");}
function renderPointCsv(selection,filename){
  const parameters=STATISTICAL_PARAMETERS.filter(item=>!item.unavailable);
  const header=["codigo_estacion","ubicacion","campana","periodo","profundidad_pct",...parameters.map(item=>`${item.label} (${item.unit})`),"indice_aquaalert_operativo"];
  const quote=value=>{const text=value===null||value===undefined?"":String(value);return /[";\r\n]/.test(text)?`"${text.replaceAll('"','""')}"`:text;};
  const rows=[header,...selection.map(station=>[station.code,station.name,station.campaign,station.period,station.depth,...parameters.map(item=>Number.isFinite(station[item.field])?station[item.field]:""),station.ica])];
  const blob=new Blob(["\ufeff"+rows.map(row=>row.map(quote).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"});const url=URL.createObjectURL(blob);const link=document.createElement("a");link.href=url;link.download=filename;link.click();window.setTimeout(()=>URL.revokeObjectURL(url),1500);
}
function toggleDraftPoint(id){if(draftPointIds.has(id))draftPointIds.delete(id);else draftPointIds.add(id);}
function xml(value){return String(value).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll(String.fromCharCode(34),"&quot;").replaceAll(String.fromCharCode(39),"&apos;");}
function notify(message){const toast=root.querySelector("#client-toast");if(!toast)return;toast.textContent=message;toast.classList.add("show");window.setTimeout(()=>toast.classList.remove("show"),2500);}

root.addEventListener("change",event=>{
  if(event.target.matches('[data-action="satellite-layer"]')){selectedSatelliteLayer=event.target.value;requestSatelliteLayer(selectedSatelliteLayer);return;}
  if(event.target.matches('[data-action="client-station"]')){selectedStationId=event.target.value;render();return;}
  if(event.target.matches('[data-action="watch-point"]')){toggleDraftPoint(event.target.dataset.id);render();}
});
root.addEventListener("click",event=>{
  const target=event.target.closest("[data-action]");if(!target)return;
  if(target.dataset.action==="client-route"){const next=target.dataset.route;goTo(next);if(next==="real"&&!clientLiveData)loadClientLiveData();return;}
  if(target.dataset.action==="set-plan-period"){if(["monthly","annual"].includes(target.dataset.period)){selectedPlanPeriod=target.dataset.period;render();}return;}
  if(target.dataset.action==="claim-client-trial"){claimClientTrial(target.dataset.plan);return;}
  if(target.dataset.action==="buy-client-plan"){buyClientPlan(target.dataset.plan);return;}
  if(target.dataset.action==="refresh-client-live"){loadClientLiveData();return;}
  if(target.dataset.action==="refresh-satellite"){requestSatelliteLayer(selectedSatelliteLayer);return;}
  if(target.dataset.action==="open-station"){selectedStationId=target.dataset.id;goTo("station");return;}
  if(target.dataset.action==="save-watchlist"){savedPointIds=[...draftPointIds];try{localStorage.setItem(STORAGE_KEY,JSON.stringify(savedPointIds));notify("Tus puntos quedaron guardados.");}catch{notify("No se pudo guardar en este navegador.");}render();return;}
  if(target.dataset.action==="clear-watchlist"){draftPointIds.clear();savedPointIds=[];try{localStorage.removeItem(STORAGE_KEY);}catch{}render();notify("Se limpió tu lista de puntos.");return;}
  if(target.dataset.action==="toggle-current-point"){toggleDraftPoint(selectedStationId);render();notify("Actualiza Mis puntos para guardar el cambio.");return;}
  if(target.dataset.action==="map-select-point"){selectedStationId=target.dataset.id;goTo("station");return;}
  if(target.dataset.action==="map-toggle-follow"){toggleDraftPoint(target.dataset.id);render();notify("Actualiza Mis puntos para guardar el cambio.");return;}
  if(target.dataset.action==="export-point-chart"){const svg=root.querySelector("#client-point-chart");if(svg)downloadBarChartPng(svg,`aquaalert-${selectedStationId}-mediciones.png`);return;}
  if(target.dataset.action==="export-point-csv"){const station=stations.find(item=>item.id===selectedStationId);if(station)renderPointCsv([station],"aquaalert-estacion-seleccionada.csv");return;}
  if(target.dataset.action==="export-watchlist"){const selected=stations.filter(item=>savedPointIds.includes(item.id));if(selected.length)renderPointCsv(selected,"aquaalert-mis-puntos-ANA.csv");}
});
function claimClientTrial(plan){
  if(!PLAN_CATALOG[plan])return;
  if(clientTrial){notify(trialStatus()==="active"?`Tu prueba ya está activa hasta ${formatDate(clientTrial.endsAt)}.`:"La prueba gratuita de este navegador ya fue utilizada.");return;}
  const startedAt=new Date();
  const trial={plan,startedAt:startedAt.toISOString(),endsAt:new Date(startedAt.getTime()+TRIAL_DAYS*24*60*60*1000).toISOString()};
  try{localStorage.setItem(TRIAL_KEY,JSON.stringify(trial));clientTrial=trial;render();notify(`Prueba de ${TRIAL_DAYS} días activada para el plan ${PLAN_CATALOG[plan].name}.`);}
  catch{notify("No se pudo guardar la prueba en este navegador. Revisa el espacio disponible y vuelve a intentarlo.");}
}
async function buyClientPlan(plan){
  if(!PLAN_CATALOG[plan]||checkoutBusy)return;
  checkoutBusy=true;render();
  try{
    const response=await fetch("/api/checkout",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({plan,period:selectedPlanPeriod})});
    const result=await response.json();
    if(!response.ok||!result.url)throw new Error(result.message||"El pago en línea aún no está configurado para este plan.");
    const paymentUrl=new URL(result.url);
    if(paymentUrl.protocol!=="https:")throw new Error("El enlace de pago no es seguro.");
    window.location.assign(paymentUrl.href);
  }catch(error){checkoutBusy=false;render();notify(error.message||"No se pudo abrir el medio de pago. Inténtalo más tarde.");}
}
async function loadClientLiveData(){
  if(clientLiveLoading)return;
  clientLiveLoading=true;clientLiveError="";render();
  const points=stations.map(({id,code,lat,lng})=>({id,code,lat,lng}));
  try{const response=await fetch("/api/live-data",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({stations:points})});const payload=await response.json();if(!response.ok)throw new Error(payload.error||"No se pudieron consultar las fuentes actuales.");clientLiveData=payload;clientLiveError=[payload.weather?.error,payload.sentinel2?.error].filter(Boolean).join(" ");}
  catch(error){clientLiveError=error.message||"No fue posible consultar las fuentes.";}
  finally{clientLiveLoading=false;render();}
}
render();

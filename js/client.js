import { AquaModel } from "./models/AquaModel.js";
import { STATISTICAL_PARAMETERS } from "./views/StatisticsView.js";
import { downloadBarChartPng } from "./StatisticsExport.js";

const STORAGE_KEY="aquaalert-client-watchlist-v1";
const model=new AquaModel();
const root=document.querySelector("#client-root");
let selectedStationId="";
let savedPointIds=readWatchlist();
let draftPointIds=new Set(savedPointIds);
let clientMap=null;
await model.initializeHistoricalData();
const stations=model.realStations.length?model.realStations:model.stations;
selectedStationId=stations[0]?.id||"";
savedPointIds=savedPointIds.filter(id=>stations.some(station=>station.id===id));
draftPointIds=new Set(savedPointIds);

function readWatchlist(){try{const value=JSON.parse(localStorage.getItem(STORAGE_KEY)||"[]");return Array.isArray(value)?value.filter(id=>typeof id==="string"):[];}catch{return[];}}
function paramList(station){return STATISTICAL_PARAMETERS.filter(item=>!item.unavailable&&Number.isFinite(station?.[item.field]));}
function render(){
  clientMap?.remove();clientMap=null;
  const station=stations.find(item=>item.id===selectedStationId)||stations[0];
  if(!station){root.innerHTML='<main class="client-empty"><h1>No se pudieron cargar los datos</h1><p>Intenta actualizar la página.</p></main>';return;}
  selectedStationId=station.id;
  const values=paramList(station);
  const chart=renderPointChart(station,values);
  const watched=savedPointIds.map(id=>stations.find(item=>item.id===id)).filter(Boolean);
  const watchedAlerts=model.alerts.filter(alert=>savedPointIds.includes(alert.station));
  root.innerHTML=`<header class="client-header"><a class="client-brand" href="client.html"><span class="brand-mark">≋</span><span><b>AquaAlert <em>TITICACA</em></b><small>Panel de consulta para clientes</small></span></a><div class="client-header-right"><span>SOLO LECTURA</span><small>Datos históricos ANA · ${model.analysis.period}</small></div></header>
    <div class="client-workspace"><aside class="client-sidebar"><div class="client-side-label">MI ESPACIO</div><a href="#client-dashboard" class="client-nav-link active">▦ <span>Resumen</span></a><a href="#client-map-panel" class="client-nav-link">⌖ <span>Mapa de puntos</span></a><a href="#client-station" class="client-nav-link">◉ <span>Estación seleccionada</span></a><a href="#client-follow" class="client-nav-link">☆ <span>Mis puntos seguidos</span><b>${savedPointIds.length}</b></a><div class="client-sidebar-note"><b>Fuente de información</b><p>ANA0003029<br>II Crucero Hidroquímico</p><small>${model.analysis.period} · profundidad 20%</small></div></aside>
    <main class="client-main"><section id="client-dashboard" class="client-welcome"><div><span class="eyebrow blue-bg">PORTAL PERSONAL</span><h1>Panel del Lago Titicaca</h1><p>Consulta una estación, revisa sus mediciones originales y guarda los puntos sobre los que quieres recibir información dentro de este portal.</p></div><span class="client-period">Campaña ANA<br><b>${model.analysis.period}</b></span></section>
      <section class="client-kpis"><article><small>ESTACIONES DISPONIBLES</small><b>${stations.length}</b><span>Puntos CHB de la campaña</span></article><article><small>MIS PUNTOS SEGUIDOS</small><b>${savedPointIds.length}</b><span>Guardados en este navegador</span></article><article><small>PARÁMETROS EN EL PUNTO</small><b>${values.length}</b><span>Mediciones publicadas disponibles</span></article></section>
      <section id="client-map-panel" class="panel client-map-panel"><header><div><span class="eyebrow blue-soft">MAPA DE ESTACIONES</span><h2>Ubica tus puntos de interés</h2><p>Pulsa un marcador para ver la ficha o añadirlo a tu lista de seguimiento.</p></div><span class="tag soft">${stations.length} puntos ANA</span></header><div id="client-map" class="client-map" role="application" aria-label="Mapa interactivo de puntos de muestreo ANA"></div><div class="client-map-legend"><span><i class="selected"></i> Estación seleccionada</span><span><i class="followed"></i> En mi selección</span><span><i class="other"></i> Otras estaciones</span></div></section>
      <section class="client-dashboard-grid"><article id="client-station" class="panel client-station-panel"><header class="client-panel-heading"><div><span class="eyebrow blue-soft">DETALLE DE ESTACIÓN</span><h2>${station.code} · ${station.name}</h2></div><span class="client-status ${station.status}">${station.status==="critical"?"Prioridad AquaAlert":station.status==="regular"?"Atención AquaAlert":"Seguimiento AquaAlert"}</span></header>
        <label class="client-station-select">Elegir estación<select data-action="client-station">${stations.map(item=>`<option value="${item.id}" ${item.id===station.id?"selected":""}>${item.code} · ${item.name}</option>`).join("")}</select></label>
        <div class="client-station-facts"><div><small>pH</small><b>${model.formatMeasurement(station.ph,"")}</b></div><div><small>Oxígeno disuelto</small><b>${model.formatMeasurement(station.oxygen,"mg/L")}</b></div><div><small>Temperatura</small><b>${model.formatMeasurement(station.temp,"°C")}</b></div><div><small>Índice AquaAlert</small><b>${station.ica}/100</b></div><div><small>Coordenada</small><b>${Number.isFinite(station.lat)?`${station.lat.toFixed(4)}, ${station.lng.toFixed(4)}`:"Sin dato"}</b></div><div><small>Profundidad</small><b>${station.depth??"—"}%</b></div></div>
        <div class="client-chart-heading"><div><h3>Parámetros medidos</h3><small>Valores ANA del punto seleccionado · barras relativas al máximo de cada parámetro entre estaciones</small></div><div class="client-export-actions"><button class="button secondary" data-action="export-point-chart">⇩ PNG</button><button class="button soft" data-action="export-point-csv">⇩ CSV</button></div></div>${chart}
        <footer class="client-data-note">El estado e índice AquaAlert son cálculos operativos del prototipo; las mediciones mostradas provienen de la campaña histórica ANA indicada.</footer></article>
        <aside class="client-follow-column"><section id="client-follow" class="panel client-follow-panel"><header><div><span class="eyebrow blue-soft">SEGUIMIENTO PERSONAL</span><h2>Elige tus puntos</h2></div><b>${draftPointIds.size} seleccionados</b></header><p>Marca las estaciones sobre las que quieres consultar hallazgos en este portal.</p><div class="client-station-list">${stations.map(item=>`<label class="client-station-option"><input type="checkbox" data-action="watch-point" data-id="${item.id}" ${draftPointIds.has(item.id)?"checked":""}><span><b>${item.code}</b><small>${item.name}</small></span></label>`).join("")}</div><div class="client-follow-actions"><button class="button primary" data-action="save-watchlist">Guardar mis puntos</button><button class="button soft" data-action="clear-watchlist">Limpiar</button></div><small class="client-local-note">La selección queda guardada en este navegador.</small></section>
        <section class="panel client-alert-panel"><header><div><span class="eyebrow red-bg">INFORMACIÓN DE MIS PUNTOS</span><h2>Hallazgos de revisión</h2></div><b>${watchedAlerts.length}</b></header>${savedPointIds.length?watchedAlerts.length?`<ul>${watchedAlerts.slice(0,8).map(alert=>`<li><b>${alert.stationCode} · ${alert.title}</b><span>${model.formatNumber(alert.value,4)} ${alert.unit} · ${alert.threshold}</span></li>`).join("")}</ul><small>Señales históricas del informe, no alertas en tiempo real.</small>`:'<p>No hay hallazgos operativos en los puntos guardados para esta campaña.</p>':'<p>Guarda al menos un punto para ver aquí sus hallazgos de revisión.</p>'}</section>
        <button class="button secondary wide client-watch-export" data-action="export-watchlist" ${watched.length?"":"disabled"}>⇩ Exportar mediciones de mis puntos (CSV)</button></aside></section>
      <aside class="client-data-limits"><b>Disponibilidad de datos:</b> CO₂ y carbonatos no están publicados de forma individual para las 29 estaciones de esta campaña; no se estiman ni se completan artificialmente.</aside>
    </main></div><footer class="client-footer">AquaAlert Titicaca · Consulta de datos ANA históricos · Sin datos en tiempo real.</footer><div id="client-toast" class="client-toast" role="status" aria-live="polite"></div>`;
  requestAnimationFrame(initializeMap);
}

function initializeMap(){
  if(!window.L||!root.querySelector("#client-map"))return;
  const L=window.L;
  const bounds=L.latLngBounds([[-17.35,-70.85],[-14.75,-68.55]]);
  clientMap=L.map("client-map",{zoomControl:true,scrollWheelZoom:false,maxBounds:bounds,maxBoundsViscosity:1,minZoom:7,maxZoom:12}).setView([-15.82,-69.75],9);
  L.tileLayer("assets/map/tiles/{z}/{x}/{y}.png",{minZoom:7,maxZoom:10,maxNativeZoom:10,attribution:"&copy; OpenStreetMap contributors · ANA0003029",bounds,noWrap:true}).addTo(clientMap);
  stations.filter(item=>Number.isFinite(item.lat)&&Number.isFinite(item.lng)).forEach(item=>{
    const isSelected=item.id===selectedStationId;
    const isFollowed=draftPointIds.has(item.id);
    const color=isSelected?"#142b45":isFollowed?"#d68a00":"#087e91";
    const marker=L.circleMarker([item.lat,item.lng],{radius:isSelected?9:isFollowed?8:6,color:"#ffffff",weight:2,fillColor:color,fillOpacity:.96}).addTo(clientMap);
    const followLabel=isFollowed?"Quitar de mi selección":"Añadir a mi selección";
    marker.bindTooltip(`${xml(item.code)}${isFollowed?" · Mi punto":""}`,{direction:"top",offset:[0,-4]});
    marker.bindPopup(`<strong>${xml(item.code)} · ${xml(item.name)}</strong><br>pH: ${model.formatMeasurement(item.ph,"")} · DO₂: ${model.formatMeasurement(item.oxygen,"mg/L")}<br><button class="client-map-popup-action" data-action="map-select-point" data-id="${item.id}">Ver ficha</button><button class="client-map-popup-action" data-action="map-toggle-follow" data-id="${item.id}">${followLabel}</button>`);
    marker.on("popupopen",event=>{
      const popup=event.popup.getElement();
      popup.querySelector('[data-action="map-select-point"]')?.addEventListener("click",()=>handleMapPopupAction("map-select-point",item.id));
      popup.querySelector('[data-action="map-toggle-follow"]')?.addEventListener("click",()=>handleMapPopupAction("map-toggle-follow",item.id));
    });
  });
  const coordinates=stations.filter(item=>Number.isFinite(item.lat)&&Number.isFinite(item.lng)).map(item=>[item.lat,item.lng]);
  if(coordinates.length)clientMap.fitBounds(L.latLngBounds(coordinates),{padding:[25,25],maxZoom:9});
  setTimeout(()=>clientMap?.invalidateSize(false),100);
}
function handleMapPopupAction(action,id){
  if(action==="map-select-point"){selectedStationId=id;render();root.querySelector("#client-station")?.scrollIntoView({behavior:"smooth",block:"start"});return;}
  if(draftPointIds.has(id))draftPointIds.delete(id);else draftPointIds.add(id);
  render();root.querySelector("#client-follow")?.scrollIntoView({behavior:"smooth",block:"start"});notify("Actualiza la lista con Guardar mis puntos.");
}

function renderPointChart(station,values){
  const top=28,rowHeight=25,left=205,plotWidth=590,height=top+values.length*rowHeight+28;
  return `<div class="client-point-chart-scroll"><svg id="client-point-chart" viewBox="0 0 920 ${height}" role="img" aria-label="Parámetros medidos en ${station.code}"><rect width="100%" height="100%" fill="#fff"/>${values.map((parameter,index)=>{const value=station[parameter.field];const max=Math.max(0,...stations.map(item=>item[parameter.field]).filter(Number.isFinite));const width=max>0?value/max*plotWidth:0;const y=top+index*rowHeight;return `<g><text x="8" y="${y+13}" fill="#4b5c70" font-size="11">${xml(parameter.label)}</text><rect x="${left}" y="${y}" width="${Math.max(width,2)}" height="15" rx="4" fill="#0d91a0"/><text x="${left+Math.max(width,2)+8}" y="${y+12}" fill="#20374d" font-size="10">${model.formatNumber(value,4)} ${xml(parameter.unit)}</text></g>`;}).join("")}</svg></div>`;
}
function xml(value){return String(value).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&apos;");}

root.addEventListener("change",event=>{
  if(event.target.matches('[data-action="client-station"]')){selectedStationId=event.target.value;render();return;}
  if(event.target.matches('[data-action="watch-point"]')){const id=event.target.dataset.id;if(event.target.checked)draftPointIds.add(id);else draftPointIds.delete(id);render();}
});
root.addEventListener("click",event=>{
  const target=event.target.closest("[data-action]");if(!target)return;
  if(target.dataset.action==="save-watchlist"){savedPointIds=[...draftPointIds];try{localStorage.setItem(STORAGE_KEY,JSON.stringify(savedPointIds));notify("Tus puntos seleccionados quedaron guardados en este navegador.");}catch{notify("No se pudo guardar la selección en este navegador.");}render();return;}
  if(target.dataset.action==="clear-watchlist"){draftPointIds.clear();savedPointIds=[];try{localStorage.removeItem(STORAGE_KEY);}catch{}render();notify("Se limpió tu lista de puntos.");return;}
  if(target.dataset.action==="map-select-point"){selectedStationId=target.dataset.id;render();root.querySelector("#client-station")?.scrollIntoView({behavior:"smooth",block:"start"});return;}
  if(target.dataset.action==="map-toggle-follow"){const id=target.dataset.id;if(draftPointIds.has(id))draftPointIds.delete(id);else draftPointIds.add(id);render();root.querySelector("#client-follow")?.scrollIntoView({behavior:"smooth",block:"start"});notify("Actualiza la lista con Guardar mis puntos.");return;}
  if(target.dataset.action==="export-point-chart"){const svg=root.querySelector("#client-point-chart");if(svg)downloadBarChartPng(svg,`aquaalert-${selectedStationId}-mediciones.png`);return;}
  if(target.dataset.action==="export-point-csv"){downloadClientCsv([stations.find(item=>item.id===selectedStationId)].filter(Boolean),"aquaalert-estacion-seleccionada.csv");return;}
  if(target.dataset.action==="export-watchlist"){const selected=stations.filter(item=>savedPointIds.includes(item.id));if(selected.length)downloadClientCsv(selected,"aquaalert-mis-puntos-ANA.csv");}
});

function downloadClientCsv(selected,filename){
  const parameters=STATISTICAL_PARAMETERS.filter(item=>!item.unavailable);
  const header=["codigo_estacion","ubicacion","campana","periodo","profundidad_pct",...parameters.map(item=>`${item.label} (${item.unit})`),"indice_aquaalert_operativo"];
  const quote=value=>{const text=value===null||value===undefined?"":String(value);return /[";\r\n]/.test(text)?`"${text.replaceAll('"','""')}"`:text;};
  const rows=[header,...selected.map(station=>[station.code,station.name,station.campaign,station.period,station.depth,...parameters.map(item=>Number.isFinite(station[item.field])?station[item.field]:""),station.ica])];
  const blob=new Blob(["\ufeff"+rows.map(row=>row.map(quote).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob);const link=document.createElement("a");link.href=url;link.download=filename;link.click();window.setTimeout(()=>URL.revokeObjectURL(url),1500);
}
function notify(message){const toast=root.querySelector("#client-toast");if(!toast)return;toast.textContent=message;toast.classList.add("show");window.setTimeout(()=>toast.classList.remove("show"),2500);}
render();

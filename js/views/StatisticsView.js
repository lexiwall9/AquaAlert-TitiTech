export const STATISTICAL_PARAMETERS=[
  {key:"ph",field:"ph",label:"pH",unit:"unidad"},
  {key:"oxygen",field:"oxygen",label:"Oxígeno disuelto (DO₂)",unit:"mg/L"},
  {key:"temp",field:"temp",label:"Temperatura",unit:"°C"},
  {key:"conductivity",field:"conductivity",label:"Conductividad eléctrica",unit:"µS/cm"},
  {key:"tds",field:"tds",label:"Sólidos totales disueltos",unit:"mg/L"},
  {key:"salinity",field:"salinity",label:"Salinidad",unit:"%"},
  {key:"turbidity",field:"turbidity",label:"Turbiedad",unit:"NTU"},
  {key:"oxygenSaturation",field:"oxygenSaturation",label:"Oxígeno saturado",unit:"%"},
  {key:"dbo",field:"dbo",label:"DBO5",unit:"mg/L"},
  {key:"cod",field:"cod",label:"DQO",unit:"mg/L"},
  {key:"phosphorus",field:"phosphorus",label:"Fosfatos",unit:"mg/L"},
  {key:"nitrate",field:"nitrate",label:"Nitratos",unit:"mg/L"},
  {key:"nitrite",field:"nitrite",label:"Nitritos",unit:"mg/L"},
  {key:"sulfate",field:"sulfate",label:"Sulfatos",unit:"mg/L"},
  {key:"lead",field:"lead",label:"Plomo",unit:"mg/L"},
  {key:"cadmium",field:"cadmium",label:"Cadmio",unit:"mg/L"},
  {key:"copper",field:"copper",label:"Cobre",unit:"mg/L"},
  {key:"iron",field:"iron",label:"Hierro",unit:"mg/L"},
  {key:"nickel",field:"nickel",label:"Níquel",unit:"mg/L"},
  {key:"chromium",field:"chromium",label:"Cromo",unit:"mg/L"},
  {key:"co2",field:"co2",label:"CO₂",unit:"mg/L",unavailable:"El informe no publica CO₂ por separado para las 29 estaciones del II Crucero."},
  {key:"carbonates",field:"carbonates",label:"Carbonatos",unit:"mg/L",unavailable:"No hay valores de carbonatos por estación en esta tabla ANA."},
  {key:"alkalinity",field:"alkalinity",label:"Alcalinidad total (como CaCO₃)",unit:"mg/L",unavailable:"La alcalinidad aparece en resúmenes limnológicos por zona, no como medición de cada una de las 29 estaciones."}
];

export function getChartData(model){
  const sourceStations=model.realStations?.length?model.realStations:model.stations;
  const available=STATISTICAL_PARAMETERS.filter(parameter=>!parameter.unavailable&&sourceStations.some(station=>Number.isFinite(station[parameter.field])));
  const parameter=available.find(item=>item.key===model.state.selectedStatsParameter)||available.find(item=>item.key==="ph")||available[0];
  const values=parameter?sourceStations.map(station=>({station,value:Number.isFinite(station[parameter.field])?station[parameter.field]:null})):[];
  return {parameter,values,available};
}

export class StatisticsView {
  render(model,{client=false}={}){
    const {parameter,values,available}=getChartData(model);
    const disabled=STATISTICAL_PARAMETERS.filter(item=>item.unavailable);
    const max=Math.max(0,...values.map(item=>item.value).filter(Number.isFinite));
    const width=1080,left=145,plotWidth=770,rowHeight=24,top=44,height=top+values.length*rowHeight+56;
    const chart=parameter?`<svg id="stats-chart" class="statistics-chart" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Gráfica de barras de ${parameter.label} en ${values.length} estaciones CHB">
      <rect width="100%" height="100%" fill="#ffffff"/>
      <text x="${left}" y="22" font-size="12" fill="#536579">Valor (${parameter.unit}) · escala hasta ${model.formatNumber(max,4)}</text>
      ${values.map(({station,value},index)=>{const y=top+index*rowHeight;const barWidth=Number.isFinite(value)&&max>0?value/max*plotWidth:0;return `<g><text x="16" y="${y+14}" font-size="11" fill="#42536a">${this.xml(station.code)}</text><rect x="${left}" y="${y}" width="${Math.max(0,barWidth)}" height="15" rx="4" fill="#0d91a0"/><text x="${left+Math.max(0,barWidth)+8}" y="${y+12}" font-size="10" fill="#26394e">${Number.isFinite(value)?`${model.formatNumber(value,4)} ${parameter.unit}`:"Sin dato"}</text></g>`;}).join("")}
      <line x1="${left}" y1="${top-8}" x2="${left}" y2="${height-32}" stroke="#c8d3df"/><text x="${left}" y="${height-10}" font-size="10" fill="#697a8c">0</text><text x="${left+plotWidth-40}" y="${height-10}" font-size="10" fill="#697a8c">${model.formatNumber(max,4)}</text></svg>`:'<div class="empty-state">No hay parámetros numéricos disponibles para graficar.</div>';
    return `<section class="page page-statistics">
      <header class="page-hero compact"><div><div class="eyebrow-row"><span class="eyebrow blue-bg">${client?"PORTAL DE CLIENTES · SOLO LECTURA":"EXPORTACIÓN ESTADÍSTICA"}</span><span class="muted">Base ANA0003029 · ${model.analysis.period}</span></div><h1>${client?"Indicadores de calidad del lago":"Estadísticas de los 29 puntos"}</h1><p>Compara los valores originales publicados por la ANA para cada estación CHB. La gráfica y la exportación usan siempre los datos reales, aunque esté activo un escenario de simulación en el panel técnico.</p></div></header>
      <article class="panel statistics-panel"><div class="statistics-controls"><label>Parámetro<select data-action="stats-parameter"><optgroup label="Mediciones disponibles en estaciones">${available.map(item=>`<option value="${item.key}" ${item.key===parameter?.key?"selected":""}>${item.label}</option>`).join("")}</optgroup><optgroup label="Sin medición individual para las 29 estaciones">${disabled.map(item=>`<option value="${item.key}" disabled>${item.label} · no disponible</option>`).join("")}</optgroup></select></label><div class="statistics-export"><button class="button secondary" data-action="export-chart" ${parameter?"":"disabled"}>⇩ Exportar gráfica PNG</button><button class="button soft" data-action="export-chart-csv" ${parameter?"":"disabled"}>⇩ Exportar datos CSV</button></div></div>
        <div class="statistics-chart-scroll">${chart}</div><p class="statistics-source">${parameter?`${parameter.label} · ${values.filter(item=>Number.isFinite(item.value)).length} de ${values.length} estaciones con dato · ${parameter.unit||"sin unidad"}`:"Sin datos"} · Fuente ANA0003029, ${model.analysis.period}.</p>
        <aside class="statistics-availability"><strong>Parámetros solicitados sin valores individuales para las 29 estaciones</strong><p>${disabled.map(item=>`${item.label}: ${item.unavailable}`).join(" ")}</p><p>El informe sí contiene DO₂ como oxígeno disuelto; no se sustituyen los faltantes con estimaciones.</p></aside></article>
    </section>`;
  }
  xml(value){return String(value).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&apos;");}
}

/** Vista analítica: KPIs regulatorios, filtros y matriz de estaciones. */
import { UI } from './AppView.js';

export class QualityView {
  render(model) {
    const currentClimate=model.state.scenario==='current';
    const currentValues=new Map((model.currentData?.weather?.values||[]).map(item=>[item.id,item.current]));
    return `<section class="page page-quality">
      <header class="page-hero panel">
        <div><div class="eyebrow-row"><span class="eyebrow blue-soft">BASE HISTÓRICA ANA0003029</span><span class="muted">• Cálculo local reproducible</span></div><h1>Matriz Analítica de<br>Calidad del Agua</h1><p>Consulta de mediciones históricas de 2011 y 2013. Los índices y reglas del prototipo son operativos y no equivalen a una evaluación legal vigente.</p></div>
        <div class="hero-actions quality-actions"><button class="button soft">▣ ${model.analysis.period}</button><button class="button soft">Profundidad 20%</button><button class="button primary" data-action="export-historical">⇩ Exportar resultados CSV</button></div>
      </header>
      <section class="kpi-row">
        ${this.kpi('ÍNDICE OPERATIVO PROMEDIO',model.analysis.averageIca,'/ 100',this.statusLabel(model.analysis.averageIca),'Derivado de seis parámetros','No es índice normativo','blue')}
        ${this.kpi('PUNTOS CRÍTICOS',model.analysis.statusCounts.critical,`de ${model.stations.length}`,'Prioridad histórica',`${model.alerts.length} alertas por reglas`,'II Crucero 2013','red')}
        ${this.kpi('COMPLETITUD DE LA CAMPAÑA',model.analysis.completeness.toFixed(1),'%',model.analysis.completeness>90?'Alta':'Parcial','Vacíos conservados como nulos','Sin imputación automática','teal')}
        ${this.kpi('RESULTADOS NORMALIZADOS',model.historicalMetadata.result_count.toLocaleString('es-PE'),'filas','Base integrada',`${model.historicalMetadata.available_count.toLocaleString('es-PE')} valores disponibles`,'SQLite + IndexedDB','blue')}
      </section>
      <article class="panel analytics-table-panel">
        <header class="analytics-header"><div><h2>Resumen derivado por estación CHB</h2><p>II Crucero Hidroquímico 2013, profundidad relativa 20%; datos publicados en los gráficos 79–98.</p></div><div class="table-filters"><label>⌕<input type="search" value="${model.state.query}" placeholder="Filtrar por código o punto..."></label><select data-action="station-filter"><option value="all" ${model.state.stationFilter==='all'?'selected':''}>Estado: Todos</option><option value="good" ${model.state.stationFilter==='good'?'selected':''}>Óptimo</option><option value="regular" ${model.state.stationFilter==='regular'?'selected':''}>Regular</option><option value="critical" ${model.state.stationFilter==='critical'?'selected':''}>Crítico</option></select></div></header>
        <div class="table-scroll"><table><thead><tr><th>CÓDIGO & ESTACIÓN</th><th>ICA OPERATIVO</th><th>O₂ DISUELTO</th><th>pH</th><th>DBO₅</th><th>FOSFATO / NO₃⁻</th><th>COLIFORMES</th><th>CALIBRACIÓN SONDA</th>${currentClimate?'<th>CLIMA MODELADO · HORA VÁLIDA</th>':''}<th>ACCIONES</th></tr></thead><tbody>${model.filteredStations.map(station=>this.row(station,currentClimate,currentValues.get(station.id))).join('') || `<tr><td colspan="${currentClimate?10:9}" class="empty-state">No hay estaciones que coincidan con el filtro.</td></tr>`}</tbody></table></div>
        <footer class="table-footer"><span>Mostrando ${model.filteredStations.length} de ${model.stations.length} estaciones ANA • Periodo de agua: ${model.analysis.period}${currentClimate?' · clima presentado aparte':''}</span><div><button class="active">Base ANA</button></div></footer>
      </article>
      ${this.historicalPanel(model)}
      <article class="panel prediction-panel">
        <header class="panel-title-row"><div><h2>Diagnóstico histórico orientativo</h2><p>Resumen calculado desde la campaña seleccionada, sin pretender pronóstico ni condición actual.</p></div><div><span class="tag soft">${model.stations.length} estaciones</span><span class="tag danger">${model.analysis.statusCounts.critical} prioritarias</span></div></header>
        <div class="prediction-grid"><div class="plume-card"><span class="eyebrow">PUNTO DE MENOR ÍNDICE</span><b>${model.criticalZones[0]?.name||'Sin datos'}</b><p>${model.criticalZones[0]?.subtitle||''}</p><footer>Índice operativo: <strong>${model.stations.slice().sort((a,b)=>a.ica-b.ica)[0]?.ica||'—'}/100</strong></footer></div><div class="forcing-card"><h3>VARIABLES UTILIZADAS</h3><dl><dt>Oxígeno disuelto</dt><dd>Gráfico 85</dd><dt>DBO5</dt><dd>Gráfico 87</dd><dt>Fosfatos y nitratos</dt><dd>Gráficos 89 y 91</dd><dt>pH y turbiedad</dt><dd>Gráficos 80 y 84</dd></dl><small>Los vacíos no se sustituyen por cero.</small></div><div class="actions-card"><div><h3>SIGUIENTES PASOS RECOMENDADOS</h3><span class="tag warning">VALIDAR EN CAMPO</span></div><ul><li>Confirmar coordenadas, datum y zona UTM.</li><li>Realizar una campaña actual con métodos y límites de detección documentados.</li><li>Aplicar la normativa vigente según la categoría del cuerpo de agua.</li></ul><button class="button dark wide" data-route="alerts">Revisar reglas y alertas</button></div></div>
      </article>
    </section>`;
  }

  kpi(label,value,unit,badge,left,right,tone) { return `<article class="panel kpi-card"><div><span>${label}</span><em class="tag ${tone}">${badge}</em></div><strong>${value}<small>${unit}</small></strong><footer><span class="${tone}">${left}</span><span>${right}</span></footer><i><b style="width:${tone==='red'?'62':tone==='teal'?'78':'68'}%" class="${tone}-bg"></b></i></article>`; }
  row(s,currentClimate=false,climate=null) { const danger=s.status==='critical'; const climateCell=currentClimate?`<td class="current-climate-cell">${climate?`<b>${this.number(climate.temperature_2m)} °C aire</b><small>${this.number(climate.precipitation)} mm lluvia · ${climate.time||'sin hora'}</small>`:'<small>Sin valor actual disponible</small>'}</td>`:''; return `<tr data-station-id="${s.id}"><td><div class="station-name"><i class="${s.status==='critical'?'red-bg':s.status==='regular'?'blue-bg':'green-bg'}"></i><span><b>${s.code} ${s.name}</b><small>Lat ${s.lat.toFixed(4)}° • Lon ${s.lng.toFixed(4)}°</small></span></div></td><td><div class="ica-value ${danger?'red':s.status==='regular'?'blue':'teal'}"><b>${s.ica}</b><i><span style="width:${s.ica}%"></span></i></div></td><td class="${s.oxygen<5?'cell-danger':''}">${this.number(s.oxygen)} mg/L</td><td>${this.number(s.ph)}${s.ph>9?'<small class="red"> ▲</small>':''}</td><td class="${s.dbo>10?'red strong':''}">${this.number(s.dbo)} mg/L</td><td>${this.number(s.phosphorus)} / ${this.number(s.nitrate)}</td><td>${s.coliforms}</td><td><span class="tag warning">No informado</span></td>${climateCell}<td><button class="table-action" data-action="view-station" data-id="${s.id}" aria-label="Ver ${s.name}">⌁</button><button class="table-action" data-action="export-data" data-station="${s.id}" aria-label="Exportar ${s.name}">⇩</button></td></tr>`; }

  historicalPanel(model) {
    if (!model.state.historicalReady) {
      return `<article class="panel historical-panel historical-error"><h2>Base histórica ANA0003029</h2><p>No fue posible cargar los datos: ${this.escape(model.state.historicalError || 'fuente no disponible')}.</p></article>`;
    }
    const meta = model.historicalMetadata;
    const filtered = model.filteredHistoricalResults;
    const visible = filtered.slice(0, 100);
    const datasetOptions = model.historicalDatasets.map(value => this.option(value, value, model.state.historicalDataset)).join('');
    const parameterOptions = model.historicalParameters.map(item => this.option(item.key, `${item.name} (${item.unit})`, model.state.historicalParameter)).join('');
    return `<article class="panel historical-panel">
      <header class="historical-header">
        <div><div class="eyebrow-row"><span class="eyebrow teal">BASE HISTÓRICA IMPORTADA</span><span class="tag success">IndexedDB activa</span></div><h2>Resultados reales del informe ANA0003029</h2><p>${this.escape(meta.title)}. Periodo histórico: ${this.escape(meta.historical_period)}.</p></div>
        <div class="historical-actions"><a class="button soft" href="outputs/datos_completos_documento_ANA0003029/Base_completa_calidad_agua_Lago_Titicaca_ANA0003029.xlsx" download>⇩ Excel calidad</a><a class="button soft" href="outputs/datos_completos_documento_ANA0003029/Presiones_ambientales_cuenca_Lago_Titicaca_ANA0003029.xlsx" download>⇩ Excel presiones</a><button class="button primary" data-action="export-historical">⇩ Exportar filtro CSV</button></div>
      </header>
      <section class="historical-kpis">
        <div><small>RESULTADOS</small><strong>${meta.result_count.toLocaleString('es-PE')}</strong><span>filas normalizadas</span></div>
        <div><small>VALORES DISPONIBLES</small><strong>${meta.available_count.toLocaleString('es-PE')}</strong><span>${((meta.available_count/meta.result_count)*100).toFixed(1)}% recuperado</span></div>
        <div><small>MUESTRAS</small><strong>${meta.sample_count}</strong><span>campañas y profundidades</span></div>
        <div><small>PUNTOS</small><strong>${meta.point_count}</strong><span>estaciones catalogadas</span></div>
        <div><small>PASIVOS MINEROS</small><strong>${meta.pressure_counts.mining_liabilities}</strong><span>registros georreferenciados</span></div>
      </section>
      <div class="historical-warning"><b>Uso correcto:</b> ${this.escape(meta.warning)} Los vacíos se muestran como “Sin dato publicado” y no como cero.</div>
      <section class="pressure-summary"><header><div><span class="eyebrow blue-soft">PRESIONES AMBIENTALES INTEGRADAS</span><h3>Fuentes potenciales registradas en el informe</h3></div><span>${model.environmentalPressures.length.toLocaleString('es-PE')} registros en IndexedDB</span></header><div><article><small>DBO GENERADA</small><b>${meta.pressure_counts.wastewater_generated}</b><span>fuentes</span></article><article><small>DBO DISPUESTA</small><b>${meta.pressure_counts.wastewater_disposed}</b><span>fuentes</span></article><article><small>DERECHOS DE AGUA</small><b>${meta.pressure_counts.water_rights}</b><span>ALA</span></article><article><small>RESIDUOS SÓLIDOS</small><b>${meta.pressure_counts.solid_waste}</b><span>distritos</span></article><article><small>PASIVOS MINEROS</small><b>${meta.pressure_counts.mining_liabilities}</b><span>registros</span></article></div></section>
      <div class="historical-filters">
        <label>Conjunto<select data-action="historical-dataset"><option value="all">Todos los conjuntos</option>${datasetOptions}</select></label>
        <label>Parámetro<select data-action="historical-parameter"><option value="all">Todos los parámetros</option>${parameterOptions}</select></label>
        <label>Disponibilidad<select data-action="historical-status"><option value="all" ${model.state.historicalStatus==='all'?'selected':''}>Todos</option><option value="available" ${model.state.historicalStatus==='available'?'selected':''}>Con valor</option><option value="missing" ${model.state.historicalStatus==='missing'?'selected':''}>Sin valor publicado</option></select></label>
      </div>
      <div class="table-scroll historical-table"><table><thead><tr><th>CAMPAÑA</th><th>ESTACIÓN</th><th>PROF.</th><th>PARÁMETRO</th><th>VALOR</th><th>UNIDAD</th><th>ESTADO</th><th>FUENTE</th></tr></thead><tbody>${visible.map(row=>this.historicalRow(row)).join('') || '<tr><td colspan="8" class="empty-state">No hay resultados que coincidan con los filtros.</td></tr>'}</tbody></table></div>
      <footer class="historical-footer"><span>Mostrando ${visible.length.toLocaleString('es-PE')} de ${filtered.length.toLocaleString('es-PE')} resultados filtrados.</span><span>Base local: <b>data/aquaalert.db</b> · Fuente web: <b>assets/data/ana0003029.json</b></span></footer>
    </article>`;
  }

  historicalRow(row) {
    const hasValue = row.value !== null && row.value !== undefined;
    const depth = row.depth_pct === null || row.depth_pct === undefined ? '—' : `${this.escape(row.depth_pct)}%`;
    const source = row.source_graph ? `Gráfico ${row.source_graph} · pág. ${row.source_pdf_page}` : `Pág. ${row.source_pdf_page || '—'}`;
    return `<tr><td><b>${this.escape(row.campaign || 'Sin fecha precisa')}</b><small>${this.escape(row.dataset)}</small></td><td><b>${this.escape(row.station)}</b><small>${this.escape(row.location || '')}</small></td><td>${depth}</td><td>${this.escape(row.parameter)}</td><td class="${hasValue?'strong':'muted'}">${hasValue?this.formatValue(row.value):'Sin dato publicado'}</td><td>${this.escape(row.unit || '')}</td><td><span class="tag ${hasValue?'success':'warning'}">${hasValue?'Disponible':'Sin etiqueta'}</span></td><td>${this.escape(source)}</td></tr>`;
  }

  option(value, label, selected) { return `<option value="${this.escape(value)}" ${value===selected?'selected':''}>${this.escape(label)}</option>`; }
  statusLabel(value) { return value < 50 ? 'Crítico' : value < 75 ? 'Regular' : 'Óptimo'; }
  number(value) { return Number.isFinite(value) ? Number(value).toLocaleString('es-PE',{maximumFractionDigits:4}) : '—'; }
  formatValue(value) { return Number(value).toLocaleString('es-PE', { maximumFractionDigits:4 }); }
  escape(value='') { return String(value).replace(/[&<>'"]/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[char])); }
}

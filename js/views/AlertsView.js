/** Hallazgos históricos calculados con reglas operativas transparentes. */
export class AlertsView {
  render(model) {
    const counts=model.alertCounts;
    const simulated=['improvement','worst'].includes(model.state.scenario);
    const scenarioName=model.state.scenario==='worst'?'peor caso':'mejora';
    const valueLabel=simulated?'Valor simulado sobre la base ANA':'Valor ANA histórico';
    return `<section class="page page-alerts">
      <header class="page-hero compact"><div><div class="eyebrow-row"><span class="eyebrow red-bg">${simulated?`SIMULACIÓN · ${scenarioName.toUpperCase()}`:model.state.scenario==='current'?'ALERTAS ANA · CONTEXTO CLIMÁTICO ACTUAL':'DATOS ANA HISTÓRICOS'}</span><span class="muted">Fuente base ANA0003029 · ${model.analysis.period}</span></div><h1>Alertas de calidad del agua</h1><p>${simulated?`Valores hipotéticos del escenario ${scenarioName}, calculados sobre una copia de las mediciones ANA. El archivo y los valores históricos originales se conservan.`:model.state.scenario==='current'?'Las alertas de agua siguen calculadas exclusivamente con los datos y reglas ANA del periodo indicado. El clima actual no se interpreta como medición de calidad.':'Se muestran las mediciones históricas originales de ANA. Las reglas de revisión son criterios operativos de AquaAlert, no reglas normativas atribuidas a la ANA.'}</p></div><div class="hero-actions"><button class="button soft" data-route="quality">Consultar resultados fuente</button><button class="button primary" data-action="export-historical">⇩ Exportar datos filtrados</button></div></header>
      <section class="alert-kpis">${this.timeKpi('ALERTAS GENERADAS',model.alerts.length,'reglas activadas','▣','Cálculo local reproducible','Campaña histórica')}${this.timeKpi('ESTACIONES EVALUADAS',model.stations.length,'puntos CHB','◉',`${model.analysis.completeness.toFixed(1)}% completitud`,'Profundidad 20%')}<article class="panel alert-kpi danger-kpi"><div><span>ALERTAS CRÍTICAS</span><b>△</b></div><strong>${counts.critical}<small>Registros prioritarios</small></strong><footer>${counts.warning} observaciones adicionales <b>No normativo</b></footer></article></section>
      <nav class="incident-tabs" aria-label="Filtros de alertas"><button data-incident-filter="all" class="${model.state.incidentFilter==='all'?'active':''}">Todas <b>${model.alerts.length}</b></button><button data-incident-filter="critical" class="${model.state.incidentFilter==='critical'?'active':''}"><i class="red-bg"></i> Críticas <b>${counts.critical}</b></button><button data-incident-filter="warning" class="${model.state.incidentFilter==='warning'?'active':''}">Advertencias <b>${counts.warning}</b></button></nav>
      <p class="filter-caption">${simulated?`Umbrales AquaAlert evaluados sobre el escenario ${scenarioName} · base ${model.analysis.campaign}.`:`Umbrales AquaAlert evaluados sobre datos ANA originales · ${model.analysis.campaign}.`} Profundidad relativa 20%.</p>
      <section class="incidents-layout"><div class="incident-list">${model.filteredAlerts.map(alert=>this.incident(alert,valueLabel,model)).join('')||'<article class="panel empty-state">No hay alertas con este filtro.</article>'}</div>${this.rules(model)}</section>
    </section>`;
  }
  timeKpi(label,value,unit,icon,left,right){return `<article class="panel alert-kpi"><div><span>${label}</span><b>${icon}</b></div><strong>${value}<small>${unit}</small></strong><footer><span>${left}</span><b>${right}</b></footer></article>`;}
  incident(alert,valueLabel,model){
    const critical=alert.level==='critical';
    const climate=model.state.scenario==='current'?(model.currentData?.weather?.values||[]).find(item=>item.id===alert.station)?.current:null;
    const climateNote=model.state.scenario==='current'?`<small class="incident-climate-context">Contexto meteorológico del punto (${climate?.time||'sin hora'}): ${climate?`${model.formatNumber(climate.temperature_2m,1)} °C aire · ${model.formatNumber(climate.precipitation,1)} mm precipitación · Open‑Meteo modelo`:'sin dato actual disponible'}. No modifica esta alerta de agua ANA.</small>`:'';
    return `<article class="panel incident-card ${critical?'featured':'warning'}"><header><strong>${critical?'⊗ ALERTA CRÍTICA':'△ ALERTA PREVENTIVA'} · ${alert.title.toUpperCase()}</strong><span>#${alert.id}</span></header><div class="incident-body"><div class="incident-meta"><span>ESTACIÓN: ${alert.stationCode}</span><small>${alert.campaign}</small><em>● ${alert.status}</em></div><h2>${alert.location}</h2><div class="trigger-card simple"><div><span>REGLA OPERATIVA AQUAALERT</span><b>${alert.threshold}</b><p>${valueLabel}: <strong>${Number(alert.value).toLocaleString('es-PE',{maximumFractionDigits:4})} ${alert.unit}</strong>. ${alert.detail}</p><small>Periodo de referencia: ${alert.time}</small></div><div><strong>${Number(alert.value).toLocaleString('es-PE',{maximumFractionDigits:4})}</strong><small>${alert.unit||'unidad'}</small></div></div>${climateNote}<footer class="incident-actions"><span>Fuente base: ANA0003029</span><button class="button secondary" data-action="view-station" data-id="${alert.station}">Ver punto en mapa</button></footer></div></article>`;
  }
  rules(model){
    const rules=[['OXÍGENO DISUELTO','OD < 5 mg/L','Señal operativa de posible hipoxia.'],['DBO5','DBO5 > 10 mg/L','Señal de carga orgánica elevada.'],['FOSFATOS','PO₄ > 0.1 mg/L','Señal de presión por nutrientes.'],['NITRATOS','NO₃ > 1 mg/L','Señal de enriquecimiento de nitrógeno.'],['TURBIEDAD','Turbiedad > 10 NTU','Señal de material suspendido elevado.'],['pH','Fuera de 6.5–9','Señal de acidez o alcalinidad extrema para revisión.']];
    return `<aside class="panel rules-panel"><header><h2>Reglas AquaAlert</h2><b>${rules.length} UMBRALES</b></header><p>Son criterios de revisión del prototipo. La ANA es la fuente de las mediciones; estos umbrales no son reglas normativas de ANA ni escenarios.</p>${rules.map(rule=>`<article class="rule-card"><div><strong>${rule[0]}</strong><i class="green-bg"></i></div><b>${rule[1]}</b><p>${rule[2]}</p><footer>Aplicación: tamizaje operativo</footer></article>`).join('')}<a class="button soft wide" href="outputs/datos_completos_documento_ANA0003029/Base_completa_calidad_agua_Lago_Titicaca_ANA0003029.xlsx" download>Descargar base completa</a></aside>`;
  }
}

const renderBaseRules=AlertsView.prototype.rules;
AlertsView.prototype.rules=function(model){
  const html=renderBaseRules.call(this,model);
  const total=6+model.state.customRules.length;
  return html.replace("<h2>Reglas AquaAlert</h2><b>6 UMBRALES</b>",`<h2>Reglas aplicadas</h2><b>${total} REGLAS</b>`).replace("</header>",`</header>${this.ruleForm(model)}`);
};
AlertsView.prototype.ruleForm=function(model){
  const fields=[["ph","pH",""],["oxygen","Oxígeno disuelto","mg/L"],["dbo","DBO5","mg/L"],["phosphorus","Fosfato","mg/L"],["nitrate","Nitrato","mg/L"],["nitrite","Nitrito","mg/L"],["turbidity","Turbiedad","NTU"],["temp","Temperatura","°C"],["conductivity","Conductividad","µS/cm"],["tds","Sólidos disueltos","mg/L"],["salinity","Salinidad","‰"],["cod","DQO","mg/L"],["oxygenSaturation","Saturación de oxígeno","%"],["coliformValue","Coliformes termotolerantes","NMP/100 mL"],["sulfate","Sulfato","mg/L"],["lead","Plomo","mg/L"],["copper","Cobre","mg/L"],["cadmium","Cadmio","mg/L"],["nickel","Níquel","mg/L"],["chromium","Cromo","mg/L"],["iron","Hierro","mg/L"]];
  const available=fields.filter(([key])=>model.stations.some(station=>Number.isFinite(station[key])));
  const parameter=available.some(([key])=>key===model.state.selectedRuleParameter)?model.state.selectedRuleParameter:available[0]?.[0];
  return `<section class="inline-rule-form" aria-label="Agregar regla personalizada"><h3>＋ Agregar regla personalizada</h3>
    <label>Parámetro<select data-action="rule-parameter" ${available.length?"":"disabled"}>${available.map(([key,label])=>`<option value="${key}" ${key===parameter?"selected":""}>${label}</option>`).join("")}</select></label>
    <small class="rule-current-value">Alcance: todas las estaciones con un valor publicado de este parámetro.</small>
    <div class="rule-input-row"><label>Condición<select data-action="rule-operator"><option value="gt">Mayor que (&gt;)</option><option value="lt">Menor que (&lt;)</option></select></label><label>Umbral<input data-action="rule-threshold" type="number" step="any" value="${model.state.ruleThreshold??8}" aria-label="Umbral numérico"></label></div>
    <button class="button primary wide add-rule-button" data-action="add-rule" ${available.length?"":"disabled"}><span class="add-rule-icon" aria-hidden="true">+</span> Aplicar regla</button>
    ${model.state.customRules.length?`<h3>Reglas personalizadas (${model.state.customRules.length})</h3><ul class="custom-rule-list">${model.state.customRules.map(rule=>`<li><span>Todas las estaciones · ${rule.label} ${rule.operator==="gt"?">":"<"} ${rule.threshold} ${rule.unit}</span><button data-action="remove-rule" data-id="${rule.id}" aria-label="Eliminar regla">×</button></li>`).join("")}</ul>`:""}
  </section>`;
};

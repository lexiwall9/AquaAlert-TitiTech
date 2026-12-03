/**
 * /js/views transforma datos en HTML accesible. AppView dibuja el marco persistente
 * (sidebar, topbar y galería), mientras las vistas de página aportan el contenido central.
 */
export class AppView {
  constructor(root) { this.root = root; }

  render(model, pageHtml) {
    const { state } = model;
    this.root.innerHTML = `
      <aside class="sidebar ${state.mobileMenuOpen ? 'is-open' : ''}" aria-label="Navegación principal">
        <a class="brand" href="#dashboard" data-route="dashboard" aria-label="AquaAlert inicio">
          <span class="brand-mark">≋</span>
          <span><strong>AquaAlert <em>TITICACA</em></strong><small>IoT & GIS Telemetry</small></span>
        </a>
        <p class="brand-caption">Titicaca Monitor Tech · Datos para un lago vivo</p>
        <nav class="main-nav">
          ${this.navItem('dashboard','▦','Resumen',state.route)}
          ${this.navItem('map','◉','Mapa histórico GIS',state.route,'GIS')}
          ${this.navItem('quality','♧','Calidad del agua',state.route)}
          ${this.navItem('alerts','♢','Alertas',state.route,state.notifications ? String(state.notifications) : '')}
          ${this.navItem('zones','△','Puntos prioritarios',state.route,String(model.criticalZones.length || ''))}
          ${this.navItem('statistics','▤','Reportes',state.route)}
        </nav>
        <section class="sidebar-scenario"><strong>SIMULACIONES ANA</strong><label><input type="radio" name="scenario-mode" data-action="scenario" value="real" ${state.scenario==='real'?'checked':''}> ANA histórico (2013)</label><label><input type="radio" name="scenario-mode" data-action="scenario" value="current" ${state.scenario==='current'?'checked':''}> Datos actuales por ubicación</label><label><input type="radio" name="scenario-mode" data-action="scenario" value="improvement" ${state.scenario==='improvement'?'checked':''}> Mejora simulada</label><label><input type="radio" name="scenario-mode" data-action="scenario" value="worst" ${state.scenario==='worst'?'checked':''}> Peor caso simulado</label><small>${this.scenarioDescription(model)}</small></section>
        <div class="sidebar-spacer"></div>
        <section class="bio-card">
          <strong>◒ COMPROMISO BIÓSFERA</strong>
          <p>Un Titicaca más sano es posible.</p>
          <small>Monitoreo autónomo binacional Bolivia - Perú</small>
        </section>
        <div class="sidebar-footer"><span>♜ ALT / PELT / SENAMHI</span><b>v2.4-IoT</b></div>
      </aside>
      <div class="app-stage">
        <header class="topbar">
          <button class="icon-button menu-button" data-action="toggle-menu" aria-label="Abrir menú">☰</button>
          <div class="network-pill"><i></i><strong>Base histórica: ${model.stations.length} puntos<br>ANA0003029</strong></div>
          <div class="sync-info">▣ <span>Campaña analizada:<br>${model.analysis.period || 'cargando…'}</span></div>
          <label class="global-search"><span>⌕</span><input type="search" value="${this.escape(state.query)}" placeholder="Buscar estación o parámetro..." aria-label="Buscar datos históricos"></label>
          <div class="alert-notification-wrap"><button class="alert-notification-button" data-action="toggle-alert-notifications" aria-expanded="${state.notificationOpen?'true':'false'}" aria-label="Abrir notificaciones de alertas"><span class="notification-bell" aria-hidden="true">♧</span><span class="notification-copy"><strong>Notificaciones</strong><small>${model.alerts.length?`${model.alerts.length} alertas`:'Sin alertas'}</small></span>${model.alerts.length?`<b class="notification-count">${model.alerts.length>99?'99+':model.alerts.length}</b>`:''}</button>${state.notificationOpen?this.alertNotificationPanel(model):''}</div>
        </header>
        <main class="main-content" tabindex="-1">${state.scenario==='current'?this.currentDataBanner(model):['improvement','worst'].includes(state.scenario)?`<div class="simulation-banner" role="status"><strong>SIMULACIÓN · ${state.scenario==='worst'?'PEOR CASO':'MEJORA'}</strong> Valores hipotéticos calculados sobre una copia de ANA0003029. Los datos reales siguen intactos y vuelven al seleccionar “ANA histórico (2013)”.</div>`:''}${pageHtml}</main>
      </div>
      <button class="mobile-backdrop ${state.mobileMenuOpen ? 'show' : ''}" data-action="toggle-menu" aria-label="Cerrar menú"></button>
      ${state.referenceOpen ? this.referenceGallery(model.references, state.route) : ''}
      <div id="toast-region" class="toast-region" aria-live="assertive"></div>`;
  }

  navItem(route, icon, label, active, badge='') {
    return `<a href="#${route}" data-route="${route}" class="nav-item ${active === route ? 'active' : ''}"><span class="nav-icon">${icon}</span><span>${label}</span>${badge ? `<b class="nav-badge ${badge === 'GIS' ? 'gis' : ''}">${badge}</b>` : ''}</a>`;
  }

  scenarioDescription(model) {
    if(model.state.scenario==='current')return model.currentDataLoading?'Consultando fuentes por ubicación…':model.currentData?.requestedAt?`Contexto meteorológico actual · ${model.currentData.weather?.values?.filter(item=>item.current).length||0}/${model.stations.length} puntos`:'Datos actuales seleccionados · esperando consulta';
    if(model.state.scenario==='real')return 'Base original ANA · 2013 · sin modificar';
    return `Simulación sobre copia de ANA · ${model.stations.length} puntos`;
  }

  currentDataBanner(model) {
    const items=model.currentData?.weather?.values||[];
    const available=items.filter(item=>item.current).length;
    const date=model.currentData?.requestedAt?new Date(model.currentData.requestedAt).toLocaleString('es-PE',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Lima'}):'';
    const satelliteDate=model.currentData?.sentinel2?.item?.acquiredAt?new Date(model.currentData.sentinel2.item.acquiredAt).toLocaleDateString('es-PE',{dateStyle:'medium',timeZone:'America/Lima'}):'sin escena reciente';
    const state=model.currentDataLoading?'Consultando Open‑Meteo para las 29 ubicaciones…':model.currentDataError?`Consulta incompleta: ${this.escape(model.currentDataError)}`:date?`Consulta: ${date} · ${available}/${model.stations.length} ubicaciones con valores`:'Aún no hay una consulta actual disponible.';
    return `<div class="simulation-banner current-data-banner" role="status"><strong>CONTEXTO ACTUAL ACTIVO</strong><span>${state}</span><small>Clima de modelo por ubicación · Sentinel‑2: ${satelliteDate}. Los parámetros del agua, alertas y reportes conservan su fuente ANA y periodo histórico; Open‑Meteo no mide pH ni calidad del agua.</small><button class="current-data-details" data-route="live">Abrir mapa satelital y fuentes ↗</button></div>`;
  }

  referenceGallery(items, activeRoute) {
    return `<div class="modal-backdrop" data-action="close-references">
      <section class="reference-modal" role="dialog" aria-modal="true" aria-labelledby="reference-title">
        <header><div><span class="eyebrow">REFERENCIAS ORIGINALES</span><h2 id="reference-title">Galería del diseño AquaAlert</h2></div><button class="icon-button" data-action="close-references" aria-label="Cerrar">×</button></header>
        <p>Las cinco imágenes adjuntas se conservan sin modificaciones en <code>/assets/images</code>.</p>
        <div class="reference-grid">
          ${items.map(item => `<button class="reference-card ${item.route === activeRoute ? 'active' : ''}" data-reference-src="assets/images/${encodeURI(item.file)}"><img src="assets/images/${item.file}" alt="Referencia ${item.title}" loading="lazy"><span>${item.title}</span></button>`).join('')}
        </div>
      </section>
    </div>`;
  }

  alertNotificationPanel(model) {
    const simulated=['improvement','worst'].includes(model.state.scenario);
    const inLivePage=model.state.route==='live';
    const items=model.alerts.slice(0,7);
    const subtitle=simulated?'Escenario aplicado sobre una copia de ANA0003029':`Agua: ANA histórica · ${model.analysis.period}${model.state.scenario==='current'?' · clima actual aparte':''}${inLivePage?' · no son alertas meteorológicas actuales':''}`;
    return `<section class="alert-notification-panel" aria-label="Notificaciones de alertas"><header><div><strong>${simulated?'Alertas simuladas':'Alertas de calidad ANA'}</strong><small>${subtitle}</small></div><button type="button" data-action="close-alert-notifications" aria-label="Cerrar notificaciones">×</button></header>${items.length?`<div class="notification-items">${items.map(alert=>`<article class="notification-item ${alert.level}"><span class="notification-level">${alert.level==='critical'?'!':'△'}</span><div><b>${this.escape(alert.stationCode)} · ${this.escape(alert.title)}</b><p>${this.escape(alert.detail||alert.location||'Alerta operativa')}</p><small>${this.escape(alert.location||'Ubicación no disponible')} · ${this.escape(alert.time||'Fecha no publicada')}</small></div></article>`).join('')}</div>`:`<p class="notification-empty">No hay coincidencias con las reglas operativas para el conjunto activo.</p>`}<button class="notification-all" data-route="alerts">Ver todas las alertas <span>→</span></button></section>`;
  }

  showToast(message, tone='success') {
    const region = document.querySelector('#toast-region');
    if (!region) return;
    const toast = document.createElement('div');
    toast.className = `toast ${tone}`;
    toast.textContent = message;
    region.append(toast);
    window.setTimeout(() => toast.remove(), 3200);
  }

  escape(value='') { return String(value).replace(/[&<>'"]/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[char])); }
}

export const UI = {
  statusLabel(status) { return ({critical:'Crítico',regular:'Regular',good:'Óptimo'})[status] || status; },
  statusColor(status) { return ({critical:'#c72026',regular:'#f0a500',good:'#007c72'})[status] || '#087caf'; },
  lineChart(values, color='#1677ff', width=280, height=80) {
    const max = Math.max(...values), min = Math.min(...values), span = Math.max(max-min, 1);
    const points = values.map((v,i) => `${(i/(values.length-1))*width},${height-((v-min)/span)*(height-18)-9}`).join(' ');
    return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Gráfico de tendencia"><polyline points="${points}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${values.map((v,i)=>`<circle cx="${(i/(values.length-1))*width}" cy="${height-((v-min)/span)*(height-18)-9}" r="3" fill="${color}"/>`).join('')}</svg>`;
  },
  miniChart(color='#08b68d') { return `<svg viewBox="0 0 72 28" aria-hidden="true"><polyline points="1,20 14,17 26,19 40,10 52,12 71,6" fill="none" stroke="${color}" stroke-width="2"/></svg>`; }
};

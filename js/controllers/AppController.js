/**
 * /js/controllers conecta Modelo y Vistas: escucha navegación/eventos, solicita cambios
 * al modelo y crea integraciones imperativas (Leaflet, descargas y notificaciones).
 */
import { DashboardView } from '../views/DashboardView.js';
import { MapView } from '../views/MapView.js';
import { QualityView } from '../views/QualityView.js';
import { AlertsView } from '../views/AlertsView.js';
import { ZonesView } from '../views/ZonesView.js';
import { StatisticsView, getChartData } from '../views/StatisticsView.js';
import { downloadBarChartPng, downloadStatisticsCsv } from '../StatisticsExport.js';

export class AppController {
  constructor(model, appView) {
    this.model = model;
    this.appView = appView;
    this.views = { dashboard:new DashboardView(), map:new MapView(), quality:new QualityView(), alerts:new AlertsView(), zones:new ZonesView(), statistics:new StatisticsView() };
    this.maps = [];
  }

  init() {
    const hashRoute = location.hash.replace('#','');
    if (this.views[hashRoute]) this.model.state.route = hashRoute;
    this.model.subscribe(() => this.render());
    this.appView.root.addEventListener('click', event => this.handleClick(event));
    this.appView.root.addEventListener('input', event => this.handleInput(event));
    this.appView.root.addEventListener('change', event => this.handleChange(event));
    window.addEventListener('hashchange', () => {
      const route = location.hash.replace('#','');
      if (this.views[route] && route !== this.model.state.route) this.model.setRoute(route);
    });
    window.addEventListener('keydown', event => { if (event.key === 'Escape') this.model.toggleReferences(false); });
    this.render();
  }

  render() {
    this.maps.forEach(map => map.remove()); this.maps = [];
    const pageView = this.views[this.model.state.route] || this.views.dashboard;
    this.appView.render(this.model, pageView.render(this.model));
    requestAnimationFrame(() => this.initMaps());
  }

  handleClick(event) {
    const routeTarget = event.target.closest('[data-route]');
    if (routeTarget) { event.preventDefault(); const route=routeTarget.dataset.route; history.pushState(null,'',`#${route}`); this.model.setRoute(route); return; }
    const filterTarget = event.target.closest('[data-incident-filter]');
    if (filterTarget) { this.model.setIncidentFilter(filterTarget.dataset.incidentFilter); return; }
    const stationRow = event.target.closest('[data-action="view-station"]');
    if (stationRow) { this.model.selectStation(stationRow.dataset.id); history.pushState(null,'','#map'); this.model.setRoute('map'); return; }
    const reference = event.target.closest('[data-reference-src]');
    if (reference) { window.open(reference.dataset.referenceSrc, '_blank', 'noopener'); return; }
    const actionTarget = event.target.closest('[data-action]');
    if (!actionTarget) return;
    const action = actionTarget.dataset.action;
    if (action === 'toggle-menu') this.model.toggleMobileMenu();
    else if (action === 'add-rule') {
      const selected = selector => this.appView.root.querySelector(selector)?.value;
      const ok=this.model.addRule({parameter:selected('[data-action="rule-parameter"]'),operator:selected('[data-action="rule-operator"]'),threshold:selected('[data-action="rule-threshold"]')});
      this.appView.showToast(ok?'Regla general agregada para todas las estaciones con ese dato.':'No hay mediciones ANA disponibles para ese parámetro, o revisa el umbral.',ok?'success':'error');
    }
    else if (action === 'remove-rule') this.model.removeRule(actionTarget.dataset.id);
    else if (action === 'export-chart') this.exportStatisticsChart();
    else if (action === 'export-chart-csv') this.exportStatisticsCsv();
    else if (action === 'select-rule-station') this.model.setState({ selectedRuleStation:actionTarget.dataset.id });
    else if (action === 'open-references') this.model.toggleReferences(true);
    else if (action === 'close-references' && (event.target === actionTarget || actionTarget.matches('button'))) this.model.toggleReferences(false);
    else if (action === 'export-data') this.exportData(actionTarget.dataset.station);
    else if (action === 'export-historical') this.exportHistoricalData();
    else if (action === 'refresh-map') { this.appView.showToast('Base histórica recargada desde IndexedDB.'); this.render(); }
  }

  handleInput(event) {
    if (event.target.matches('[data-action="rule-threshold"]')) {
      this.model.state.ruleThreshold = event.target.value;
      return;
    }
    if (event.target.matches('.global-search input') || event.target.matches('.table-filters input')) {
      const value = event.target.value;
      window.clearTimeout(this.searchTimer);
      const selector = event.target.matches('.global-search input') ? '.global-search input' : '.table-filters input';
      this.searchTimer = window.setTimeout(() => {
        this.model.setSearch(value);
        const replacement = document.querySelector(selector);
        replacement?.focus(); replacement?.setSelectionRange(value.length, value.length);
      }, 180);
    }
  }

  handleChange(event) {
    if (event.target.matches('[data-action="scenario"]')) { this.model.setScenario(event.target.value); return; }
    if (event.target.matches('[data-action="rule-station"]')) { this.model.setState({ selectedRuleStation:event.target.value }); return; }
    if (event.target.matches('[data-action="chart-station"]')) { this.model.setState({ selectedRuleStation:event.target.value }); return; }
    if (event.target.matches('[data-action="stats-parameter"]')) { this.model.setState({ selectedStatsParameter:event.target.value }); return; }
    if (event.target.matches('[data-action="rule-parameter"]')) { this.model.setState({ selectedRuleParameter:event.target.value }); return; }
    if (event.target.matches('[data-action="station-filter"]')) this.model.setState({ stationFilter:event.target.value });
    else if (event.target.matches('[data-action="historical-dataset"]')) this.model.setHistoricalDataset(event.target.value);
    else if (event.target.matches('[data-action="historical-parameter"]')) this.model.setHistoricalParameter(event.target.value);
    else if (event.target.matches('[data-action="historical-status"]')) this.model.setHistoricalStatus(event.target.value);
    else if (event.target.matches('[data-action="map-layer"]')) this.model.setState({ mapLayer:event.target.value });
  }

  initMaps() {
    if (!window.L) return;
    if (document.querySelector('#dashboard-map')) this.createMap('dashboard-map', [-15.95,-69.68], 9, true);
    if (document.querySelector('#main-map')) this.createMap('main-map', [-15.75,-69.55], 9, true);
    if (document.querySelector('#zones-map')) this.createMap('zones-map', [-15.82,-69.75], 9, true, false);
  }

  exportStatisticsChart() {
    const { parameter }=getChartData(this.model);
    const svg=this.appView.root.querySelector('#stats-chart');
    if (!parameter||!svg) return;
    downloadBarChartPng(svg,`aquaalert-${parameter.key}-29-estaciones.png`);
    this.appView.showToast('Preparando gráfica estadística en PNG.','success');
  }

  exportStatisticsCsv() {
    const { parameter, values }=getChartData(this.model);
    if (!parameter) return;
    downloadStatisticsCsv(values,parameter,`aquaalert-${parameter.key}-29-estaciones.csv`);
    this.appView.showToast('Datos de las estaciones exportados en CSV.','success');
  }

  createMap(id, center, zoom, interactive, criticalOnly=false) {
    const punoBounds = L.latLngBounds([[-17.35,-70.85],[-14.75,-68.55]]);
    const map = L.map(id, {
      zoomControl:interactive,
      dragging:interactive,
      scrollWheelZoom:interactive,
      doubleClickZoom:interactive,
      attributionControl:true,
      minZoom:7,
      maxZoom:12,
      maxBounds:punoBounds,
      maxBoundsViscosity:1
    }).setView(center, zoom);
    L.tileLayer('assets/map/tiles/{z}/{x}/{y}.png', { minZoom:7, maxZoom:10, maxNativeZoom:10, attribution:'&copy; OpenStreetMap contributors · mapa local Puno/Titicaca', bounds:punoBounds, noWrap:true }).addTo(map);
    const stations = criticalOnly ? this.model.stations.filter(s=>s.status==='critical') : this.model.stations;
    stations.forEach(station => {
      const color = station.status==='critical'?'#c72026':station.status==='regular'?'#168bc0':'#007c72';
      const icon = L.divIcon({ className:'aqua-marker-wrap', html:`<button class="aqua-marker" data-action="select-rule-station" data-id="${station.id}" style="--marker:${color}" title="${station.name} · ICA ${station.ica}">${station.code}</button>`, iconSize:[40,40], iconAnchor:[20,20] });
      const marker = L.marker([station.lat,station.lng], { icon }).addTo(map).bindPopup(`<strong>${station.code}</strong><br>${station.name}<br>Índice operativo: ${station.ica}/100<br>${station.period}`);
      marker.on('click', () => { if (id === 'main-map') this.model.selectStation(station.id); });
      if (criticalOnly && station.status === 'critical') L.circle([station.lat,station.lng], { radius:2200, color:'#c72026', fillColor:'#e74348', fillOpacity:.16, weight:2 }).addTo(map);
    });
    if (stations.length) map.fitBounds(L.latLngBounds(stations.map(station => [station.lat,station.lng])), { padding:[32,32], maxZoom:9 });
    this.maps.push(map);
    setTimeout(() => {
      map.invalidateSize(false);
    }, 120);
  }

  exportData(stationId) {
    const stations = stationId ? this.model.stations.filter(station=>station.id===stationId) : this.model.stations;
    const payload = { generatedAt:new Date().toISOString(), mode:this.model.state.scenario, simulated:this.model.state.scenario!=='real', source:this.model.historicalMetadata, analysis:this.model.analysis, stations, alerts:this.model.alerts.filter(alert=>!stationId||alert.station===stationId), criticalZones:this.model.criticalZones.filter(zone=>!stationId||zone.stationId===stationId) };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)], { type:'application/json' }));
    const link = document.createElement('a'); link.href=url; link.download=stationId?'aquaalert-estacion.json':'aquaalert-analisis-historico-ANA0003029.json'; link.click(); window.setTimeout(()=>URL.revokeObjectURL(url),1000);
    this.appView.showToast('Resumen histórico generado correctamente.');
  }

  exportHistoricalData() {
    const rows = this.model.filteredHistoricalResults;
    const headers = ['conjunto','campaña','inicio','fin','estación','ubicación','profundidad_pct','parámetro','valor','calificador','unidad','estado','gráfico','página_pdf','nota'];
    const fields = ['dataset','campaign','period_start','period_end','station','location','depth_pct','parameter','value','qualifier','unit','status','source_graph','source_pdf_page','note'];
    const escapeCsv = value => {
      if (value === null || value === undefined) return '';
      const text = String(value);
      return /[",\r\n;]/.test(text) ? `"${text.replaceAll('"','""')}"` : text;
    };
    const csv = [headers.join(';'), ...rows.map(row => fields.map(field => escapeCsv(row[field])).join(';'))].join('\r\n');
    const blob = new Blob([`\ufeff${csv}`], { type:'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'aquaalert-historico-ANA0003029.csv';
    link.click();
    URL.revokeObjectURL(url);
    this.appView.showToast(`${rows.length.toLocaleString('es-PE')} resultados históricos exportados.`);
  }
}

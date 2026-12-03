import { PARAMETER_DEFINITIONS } from "../data/Parameters.js";
import { AquaDatabase } from '../data/AquaDatabase.js';

/** Estado y cálculos derivados de la base histórica ANA0003029. */
export class AquaModel {
  constructor() {
    this.state = {
      route:'dashboard', query:'', stationFilter:'all', incidentFilter:'all',
      selectedStation:'', notifications:0, notificationOpen:false, referenceOpen:false, mobileMenuOpen:false,
      historicalDataset:'all', historicalParameter:'all', historicalStatus:'all',
      historicalReady:false, historicalError:'', scenario:'real', mapLayer:'ica', historicalPage:1, selectedRuleStation:'', selectedRuleParameter:'ph', selectedStatsParameter:'ph', ruleThreshold:'8', ruleOperator:'gt', customRules:this.readSavedRules()
    };
    this.currentData = null;
    this.currentDataLoading = false;
    this.currentDataError = '';
    this.database = new AquaDatabase();
    this.historicalMetadata = null;
    this.historicalResults = [];
    this.historicalPoints = [];
    this.environmentalPressures = [];
    this.historicalAuxiliary = {};
    this.stations = [];
    this.realStations = [];
    this.metrics = [];
    this.alerts = [];
    this.criticalZones = [];
    this.analysis = { statusCounts:{ good:0, regular:0, critical:0 }, averageIca:0, completeness:0, campaign:'' };
    this.references = [
      { route:'dashboard', title:'Resumen', file:'AquaAlert Titicaca - Web Dashboard Desktop.png' },
      { route:'map', title:'Mapa GIS', file:'AquaAlert - Mapa en tiempo real GIS.png' },
      { route:'quality', title:'Calidad del agua', file:'AquaAlert - Calidad del Agua Analítica.png' },
      { route:'alerts', title:'Alertas e incidentes', file:'AquaAlert - Gestión de Alertas e Incidentes.png' },
      { route:'zones', title:'Zonas críticas', file:'AquaAlert - Zonas Críticas y Ecosistemas.png' }
    ];
    this.listeners = new Set();
  }

  subscribe(listener) { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  notify() { this.listeners.forEach(listener => listener(this.state)); }
  setState(patch) { this.state = { ...this.state, ...patch }; this.notify(); }
  setRoute(route) { this.setState({ route, mobileMenuOpen:false }); }
  setSearch(query) { this.setState({ query }); }
  setStationFilter(filter) { this.setState({ stationFilter:filter }); }
  setIncidentFilter(filter) { this.setState({ incidentFilter:filter }); }
  setHistoricalDataset(filter) { this.setState({ historicalDataset:filter }); }
  setHistoricalParameter(filter) { this.setState({ historicalParameter:filter }); }
  setHistoricalStatus(filter) { this.setState({ historicalStatus:filter }); }
  selectStation(id) { this.setState({ selectedStation:id }); }
  toggleReferences(open = !this.state.referenceOpen) { this.setState({ referenceOpen:open }); }
  toggleMobileMenu(open = !this.state.mobileMenuOpen) { this.setState({ mobileMenuOpen:open }); }

  async initializeHistoricalData() {
    try {
      const imported = await this.database.initialize();
      this.historicalMetadata = imported.metadata;
      this.historicalResults = imported.results;
      this.historicalPoints = imported.points;
      this.environmentalPressures = imported.pressures;
      this.historicalAuxiliary = imported.auxiliary;
      this.buildHistoricalPlatform();
      this.state = { ...this.state, historicalReady:true, historicalError:'' };
    } catch (error) {
      console.error('No se pudo inicializar la base histórica ANA0003029.', error);
      this.state = { ...this.state, historicalReady:false, historicalError:error.message || String(error) };
      this.historicalMetadata ||= { result_count:0, available_count:0, sample_count:0, point_count:0, historical_period:'No disponible', pressure_counts:{mining_liabilities:0,wastewater_generated:0,wastewater_disposed:0,water_rights:0,solid_waste:0}, warning:'No se pudo cargar la base.' };
      this.buildHistoricalPlatform();
    }
  }

  buildHistoricalPlatform() {
    const campaign = 'II Crucero Hidroquímico 2013';
    const rows = this.historicalResults.filter(row => row.dataset === 'Lago Titicaca - Cruceros Hidroquímicos' && row.campaign === campaign && row.depth_pct === 20);
    const groups = new Map();
    rows.forEach(row => {
      if (!groups.has(row.station)) groups.set(row.station, { station:row.station, location:row.location, values:{}, rows:[] });
      const group = groups.get(row.station);
      group.rows.push(row);
      if (row.value !== null && row.value !== undefined) group.values[row.parameter_key] = Number(row.value);
    });
    const pointMap = new Map(this.historicalPoints.map(point => [point.station, point]));
    this.stations = [...groups.values()].map(group => {
      const point = pointMap.get(group.station) || {};
      const coordinate = point.utm_east && point.utm_north ? this.utmToWgs84(point.utm_east, point.utm_north, 19, true) : { lat:null, lng:null };
      const v = group.values;
      const ica = this.calculateOperationalIndex(v);
      const status = ica < 50 ? 'critical' : ica < 75 ? 'regular' : 'good';
      return {
        id:`ANA-${group.station}`, code:group.station, name:group.location || point.reference || group.station,
        basin:this.inferBasin(group.location || ''), lat:coordinate.lat, lng:coordinate.lng,
        utmEast:point.utm_east, utmNorth:point.utm_north,
        coordinateAssumption:'UTM WGS84 zona 19S (supuesto solo para visualización)',
        ica:Number(ica.toFixed(1)), temp:v.temperature, ph:v.ph, oxygen:v.do, dbo:v.bod5,
        phosphorus:v.phosphate, nitrate:v.nitrate, nitrite:v.nitrite, conductivity:v.conductivity,
        tds:v.tds, salinity:v.salinity, cod:v.cod, oxygenSaturation:v.oxygen_saturation,
        coliformValue:v.thermotolerant_coliforms, coliforms:this.formatMeasurement(v.thermotolerant_coliforms, 'NMP'),
        turbidity:v.turbidity, sulfate:v.sulfate, lead:v.lead, copper:v.copper, cadmium:v.cadmium,
        nickel:v.nickel, chromium:v.chromium, iron:v.iron, status, calibration:'Dato histórico verificado',
        campaign, period:'23 oct–6 nov 2013', depth:20,
        available:group.rows.filter(row => row.value !== null).length, expected:group.rows.length
      };
    }).filter(station => Number.isFinite(station.lat) && Number.isFinite(station.lng));
    this.stations.sort((a,b) => Number(a.code.replace(/\D/g,'')) - Number(b.code.replace(/\D/g,'')));
    this.realStations = this.stations.map(station => ({ ...station }));
    this.state.selectedStation = (this.stations.find(station => station.status === 'critical') || this.stations[0])?.id || '';
    this.buildMetrics();
    this.buildAlerts();
    this.buildCriticalZones();
    const statusCounts = this.stations.reduce((counts, station) => ({ ...counts, [station.status]:counts[station.status] + 1 }), { good:0, regular:0, critical:0 });
    const averageIca = this.average(this.stations.map(station => station.ica));
    const available = this.stations.reduce((sum, station) => sum + station.available, 0);
    const expected = this.stations.reduce((sum, station) => sum + station.expected, 0);
    this.analysis = {
      campaign, period:'23 de octubre–6 de noviembre de 2013', depth:20,
      statusCounts, averageIca:Number(averageIca.toFixed(1)), completeness:expected ? (available / expected) * 100 : 0,
      coordinateNote:'Las coordenadas UTM del cuadro se muestran como WGS84 zona 19S únicamente para visualización; confirme datum y zona antes de uso técnico.',
      series:{
        temperature:this.stations.map(station => station.temp).filter(Number.isFinite),
        ph:this.stations.map(station => station.ph).filter(Number.isFinite),
        oxygen:this.stations.map(station => station.oxygen).filter(Number.isFinite),
        dbo:this.stations.map(station => station.dbo).filter(Number.isFinite)
      }
    };
    this.applyScenario();
  }

  setScenario(scenario) {
    this.state.scenario = ['real','current','improvement','worst'].includes(scenario) ? scenario : 'real';
    this.applyScenario();
    this.notify();
  }

  addRule({ parameter, operator, threshold }) {
    const definition=PARAMETER_DEFINITIONS[parameter], limit=Number(threshold);
    this.ruleError='';
    if(!definition||!this.stations.some(station=>Number.isFinite(station[parameter]))||threshold===null||threshold===undefined||String(threshold).trim()===''||!Number.isFinite(limit)||!['gt','lt'].includes(operator)){
      this.ruleError='Selecciona un parámetro disponible y un umbral numérico válido.';return false;
    }
    if(this.state.customRules.some(rule=>rule.parameter===parameter&&rule.operator===operator&&rule.threshold===limit)){
      this.ruleError='Esta regla ya existe. No se agregó un duplicado.';return false;
    }
    const id=globalThis.crypto?.randomUUID?.()||`CUSTOM-${Date.now()}-${Math.random().toString(36).slice(2,8)}`;
    const previous=this.state.customRules;
    this.state.customRules=[...previous,{id:`CUSTOM-${id}`,parameter,label:definition.label,unit:definition.unit,operator,threshold:limit,scope:'all'}];
    if(!this.persistSavedRules()){this.state.customRules=previous;return false;}
    this.buildAlerts();
    this.refreshPriorities();
    this.notify();
    return true;
  }

  removeRule(id) {
    const previous=this.state.customRules;
    this.state.customRules=previous.filter(rule=>rule.id!==id);
    if(!this.persistSavedRules()){this.state.customRules=previous;return false;}
    this.buildAlerts();this.refreshPriorities();this.notify();return true;
  }

  readSavedRules() {
    try {
      const raw=globalThis.localStorage?.getItem('aquaalert-custom-rules-v1');
      const stored=raw?JSON.parse(raw):[];
      if(!Array.isArray(stored))return [];
      const seen=new Set();
      return stored.filter(rule=>rule&&typeof rule.id==='string'&&/^[A-Za-z0-9_-]{1,120}$/.test(rule.id)&&Object.hasOwn(PARAMETER_DEFINITIONS,rule.parameter)&&['gt','lt'].includes(rule.operator)&&rule.threshold!==null&&String(rule.threshold).trim()!==''&&Number.isFinite(Number(rule.threshold)))
        .filter(rule=>{const key=`${rule.parameter}:${rule.operator}:${Number(rule.threshold)}`;if(seen.has(key))return false;seen.add(key);return true;})
        .map(({id,parameter,operator,threshold})=>({id,parameter,label:PARAMETER_DEFINITIONS[parameter].label,unit:PARAMETER_DEFINITIONS[parameter].unit,operator,threshold:Number(threshold),scope:'all'}));
    } catch { return []; }
  }

  persistSavedRules() {
    try { globalThis.localStorage.setItem('aquaalert-custom-rules-v1',JSON.stringify(this.state.customRules));return true; } catch {this.ruleError='No se pudo guardar la regla en este navegador.';return false;}
  }

  refreshPriorities() {
    this.stations=this.stations.map(station=>({ ...station, status:station.ica<50?'critical':station.ica<75?'regular':'good' }));
    this.analysis.statusCounts=this.stations.reduce((c,s)=>({ ...c,[s.status]:c[s.status]+1 }),{good:0,regular:0,critical:0});
    this.buildCriticalZones();
  }

  applyScenario() {
    if (!this.realStations.length) return;
    const factor = this.state.scenario === 'improvement' ? 0.55 : this.state.scenario === 'worst' ? 1.7 : 1;
    this.stations = this.realStations.map(real => {
      const station = { ...real };
      if (['improvement','worst'].includes(this.state.scenario)) {
        station.oxygen = Number.isFinite(real.oxygen) ? Math.max(0, Math.min(16, 8 + (real.oxygen - 8) * factor)) : real.oxygen;
        for (const key of ['dbo','phosphorus','nitrate','turbidity']) if (Number.isFinite(real[key])) station[key] = Math.max(0, real[key] * factor);
        station.ica = Number(this.calculateOperationalIndex({ do:station.oxygen, bod5:station.dbo, ph:station.ph, phosphate:station.phosphorus, nitrate:station.nitrate, turbidity:station.turbidity }).toFixed(1));
        station.status = station.ica < 50 ? 'critical' : station.ica < 75 ? 'regular' : 'good';
      }
      return station;
    });
    this.buildMetrics(); this.buildAlerts(); this.buildCriticalZones();
    this.analysis.statusCounts = this.stations.reduce((c,s)=>({ ...c,[s.status]:c[s.status]+1 }),{good:0,regular:0,critical:0});
    this.analysis.averageIca = Number(this.average(this.stations.map(s=>s.ica)).toFixed(1));
    this.analysis.series = { temperature:this.stations.map(s=>s.temp).filter(Number.isFinite), ph:this.stations.map(s=>s.ph).filter(Number.isFinite), oxygen:this.stations.map(s=>s.oxygen).filter(Number.isFinite), dbo:this.stations.map(s=>s.dbo).filter(Number.isFinite) };
  }

  buildMetrics() {
    const definitions = [
      ['Temperatura','temp','°C','♨','blue'], ['pH','ph','','◉','teal'],
      ['Oxígeno disuelto','oxygen','mg/L','O₂','teal'], ['DBO5','dbo','mg/L','△','red'],
      ['Fosfatos','phosphorus','mg/L','✥','amber'], ['Turbiedad','turbidity','NTU','≋','teal']
    ];
    this.metrics = definitions.map(([label,key,unit,symbol,tone]) => {
      const values = this.stations.map(station => station[key]).filter(Number.isFinite);
      const average = this.average(values);
      return { label, value:this.formatNumber(average,2), unit, trend:`Rango ${this.formatNumber(Math.min(...values),2)}–${this.formatNumber(Math.max(...values),2)}`, tone, symbol, source:'II Crucero 2013' };
    });
  }

  buildAlerts() {
    const rules = [
      { key:'oxygen', label:'Oxígeno disuelto bajo', unit:'mg/L', test:value => value < 5, level:value => value < 4.5 ? 'critical' : 'warning', threshold:'< 5 mg/L' },
      { key:'dbo', label:'DBO5 elevada', unit:'mg/L', test:value => value > 10, level:value => value > 15 ? 'critical' : 'warning', threshold:'> 10 mg/L' },
      { key:'phosphorus', label:'Fosfatos elevados', unit:'mg/L', test:value => value > 0.1, level:value => value > 0.3 ? 'critical' : 'warning', threshold:'> 0.1 mg/L' },
      { key:'nitrate', label:'Nitratos elevados', unit:'mg/L', test:value => value > 1, level:value => value > 2 ? 'critical' : 'warning', threshold:'> 1 mg/L' },
      { key:'turbidity', label:'Turbiedad elevada', unit:'NTU', test:value => value > 10, level:() => 'warning', threshold:'> 10 NTU' },
      { key:'ph', label:'pH fuera del intervalo operativo', unit:'', test:value => value < 6.5 || value > 9, level:() => 'warning', threshold:'fuera de 6.5–9' }
    ];
    const alerts = [];
    this.stations.forEach(station => rules.forEach(rule => {
      const value = station[rule.key];
      if (!Number.isFinite(value) || !rule.test(value)) return;
      const level = rule.level(value);
      alerts.push({
        id:`HIST-${station.code}-${rule.key.toUpperCase()}`, level, title:rule.label,
        detail:`${rule.label}: ${this.formatNumber(value,4)} ${rule.unit} (regla ${rule.threshold})`,
        time:station.period, status:'Hallazgo histórico para revisión', station:station.id,
        stationCode:station.code, location:station.name, parameter:rule.key, value, unit:rule.unit,
        threshold:rule.threshold, campaign:station.campaign
      });
    }));
    this.state.customRules.forEach(rule=>{
      this.stations.forEach(station=>{
        const value=station[rule.parameter]; if(!Number.isFinite(value))return;
        const triggered=rule.operator==='gt'?value>rule.threshold:value<rule.threshold; if(!triggered)return;
        alerts.push({id:`${rule.id}-${station.code}`,level:'critical',title:`Regla general: ${rule.label}`,detail:`${rule.label}: ${this.formatNumber(value,4)} ${rule.unit} ${rule.operator==='gt'?'>':'<'} ${this.formatNumber(rule.threshold,4)} ${rule.unit}`,time:station.period,status:'Coincide con regla personalizada',station:station.id,stationCode:station.code,location:station.name,parameter:rule.parameter,value,unit:rule.unit,threshold:`${rule.operator==='gt'?'>':'<'} ${rule.threshold} ${rule.unit}`,campaign:station.campaign,customRuleId:rule.id});
      });
    });
    const order = { critical:0, warning:1, info:2 };
    this.state.notifications=alerts.filter(alert=>alert.level==='critical').length;
    this.alerts = alerts.sort((a,b) => order[a.level] - order[b.level] || a.stationCode.localeCompare(b.stationCode, undefined, { numeric:true }));
  }

  buildCriticalZones() {
    this.criticalZones = [...this.stations].sort((a,b) => a.ica - b.ica).slice(0, 4).map(station => ({
      name:`${station.code} · ${station.name}`,
      level:station.status === 'critical' ? 'Nivel crítico histórico' : 'Observación histórica',
      subtitle:`ICA operativo ${station.ica}/100 · ${station.period} · profundidad ${station.depth}%`,
      color:station.status === 'critical' ? 'red' : 'teal', stationId:station.id, lat:station.lat, lng:station.lng,
      facts:[
        ['Oxígeno disuelto',this.formatMeasurement(station.oxygen,'mg/L')],
        ['DBO5',this.formatMeasurement(station.dbo,'mg/L')],
        ['Fosfatos',this.formatMeasurement(station.phosphorus,'mg/L')],
        ['Turbiedad',this.formatMeasurement(station.turbidity,'NTU')]
      ]
    }));
  }

  calculateOperationalIndex(values) {
    let score = 100;
    if (Number.isFinite(values.do)) score -= values.do < 5 ? Math.min(35, (5 - values.do) * 18) : values.do < 6 ? (6 - values.do) * 4 : 0; else score -= 8;
    if (Number.isFinite(values.bod5) && values.bod5 > 5) score -= Math.min(25, (values.bod5 - 5) * 2.2);
    if (Number.isFinite(values.ph)) score -= values.ph < 6.5 ? Math.min(20, (6.5 - values.ph) * 12) : values.ph > 9 ? Math.min(20, (values.ph - 9) * 12) : 0;
    if (Number.isFinite(values.phosphate) && values.phosphate > 0.1) score -= Math.min(18, (values.phosphate - 0.1) * 35);
    if (Number.isFinite(values.nitrate) && values.nitrate > 1) score -= Math.min(12, (values.nitrate - 1) * 5);
    if (Number.isFinite(values.turbidity) && values.turbidity > 5) score -= Math.min(12, (values.turbidity - 5) * 0.8);
    return Math.max(0, Math.min(100, score));
  }

  utmToWgs84(easting, northing, zone, southernHemisphere) {
    const a=6378137, eccSquared=0.00669438, k0=0.9996;
    const x=Number(easting)-500000; let y=Number(northing); if (southernHemisphere) y-=10000000;
    const longOrigin=(zone-1)*6-180+3, eccPrimeSquared=eccSquared/(1-eccSquared), M=y/k0;
    const mu=M/(a*(1-eccSquared/4-3*eccSquared**2/64-5*eccSquared**3/256));
    const e1=(1-Math.sqrt(1-eccSquared))/(1+Math.sqrt(1-eccSquared));
    const phi1=mu+(3*e1/2-27*e1**3/32)*Math.sin(2*mu)+(21*e1**2/16-55*e1**4/32)*Math.sin(4*mu)+(151*e1**3/96)*Math.sin(6*mu);
    const N1=a/Math.sqrt(1-eccSquared*Math.sin(phi1)**2), T1=Math.tan(phi1)**2, C1=eccPrimeSquared*Math.cos(phi1)**2;
    const R1=a*(1-eccSquared)/(1-eccSquared*Math.sin(phi1)**2)**1.5, D=x/(N1*k0);
    const lat=phi1-(N1*Math.tan(phi1)/R1)*(D**2/2-(5+3*T1+10*C1-4*C1**2-9*eccPrimeSquared)*D**4/24+(61+90*T1+298*C1+45*T1**2-252*eccPrimeSquared-3*C1**2)*D**6/720);
    const lon=(D-(1+2*T1+C1)*D**3/6+(5-2*C1+28*T1-3*C1**2+8*eccPrimeSquared+24*T1**2)*D**5/120)/Math.cos(phi1);
    return { lat:lat*180/Math.PI, lng:longOrigin+lon*180/Math.PI };
  }

  inferBasin(location) {
    const text=location.toLowerCase();
    if (text.includes('bahía')) return 'Bahías del Titicaca';
    if (text.includes('lago menor')) return 'Lago Menor';
    if (text.includes('lago mayor')) return 'Lago Mayor';
    if (text.includes('río') || text.includes('rio')) return 'Zona de influencia fluvial';
    return 'Cuenca del Titicaca';
  }
  average(values) { const valid=values.filter(Number.isFinite); return valid.length ? valid.reduce((sum,value)=>sum+value,0)/valid.length : 0; }
  formatNumber(value,digits=2) { return Number.isFinite(value) ? Number(value).toLocaleString('es-PE',{ maximumFractionDigits:digits }) : '—'; }
  formatMeasurement(value,unit) { return Number.isFinite(value) ? `${this.formatNumber(value,4)} ${unit}` : 'Sin dato publicado'; }

  get selectedStation() { return this.stations.find(station=>station.id===this.state.selectedStation) || this.stations[0] || {}; }
  get filteredStations() {
    const query=this.state.query.trim().toLowerCase();
    return this.stations.filter(station => (!query || `${station.id} ${station.code} ${station.name} ${station.basin}`.toLowerCase().includes(query)) && (this.state.stationFilter==='all' || station.status===this.state.stationFilter));
  }
  get filteredAlerts() { return this.state.incidentFilter==='all' ? this.alerts : this.alerts.filter(alert=>alert.level===this.state.incidentFilter); }
  get alertCounts() { return this.alerts.reduce((counts,alert)=>({ ...counts,[alert.level]:(counts[alert.level]||0)+1 }),{ critical:0,warning:0,info:0 }); }
  get historicalDatasets() { return [...new Set(this.historicalResults.map(row=>row.dataset))].sort((a,b)=>a.localeCompare(b,'es')); }
  get historicalParameters() {
    const byKey=new Map(); this.historicalResults.forEach(row=>byKey.set(row.parameter_key,{ key:row.parameter_key,name:row.parameter,unit:row.unit }));
    return [...byKey.values()].sort((a,b)=>a.name.localeCompare(b.name,'es'));
  }
  get filteredHistoricalResults() {
    const query=this.state.query.trim().toLowerCase();
    return this.historicalResults.filter(row => {
      const matchesDataset=this.state.historicalDataset==='all'||row.dataset===this.state.historicalDataset;
      const matchesParameter=this.state.historicalParameter==='all'||row.parameter_key===this.state.historicalParameter;
      const matchesStatus=this.state.historicalStatus==='all'||(this.state.historicalStatus==='available'?row.value!==null:row.value===null);
      const text=`${row.station} ${row.location||''} ${row.parameter} ${row.campaign||''}`.toLowerCase();
      return matchesDataset&&matchesParameter&&matchesStatus&&(!query||text.includes(query));
    });
  }
}

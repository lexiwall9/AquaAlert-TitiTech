import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { AquaModel } from '../js/models/AquaModel.js';
import { AquaDatabase } from '../js/data/AquaDatabase.js';
import { getChartData } from '../js/views/StatisticsView.js';
import { formatLiveNumber, sourceDate } from '../js/data/Formatting.js';
import { loadLiveData, loadSatellite } from '../js/data/RemoteData.js';
import { googleMapsUrl } from '../js/MapConfig.js';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const liveApi=require('../api/live-data.js');
const source=JSON.parse(await readFile(new URL('../assets/data/ana0003029.json',import.meta.url),'utf8'));
const storage=new Map();
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value)}});
async function model(){
  storage.clear();
  const model=new AquaModel();
  model.database.fetchSource=async()=>structuredClone(source);
  model.database.getMetadata=async()=>{throw new Error('Storage blocked');};
  await model.initializeHistoricalData();
  return model;
}
test('ANA: 29 stations, 3580 original records and exact restoration after simulations',async()=>{
  const m=await model();assert.equal(m.state.historicalReady,true);
  assert.equal(m.stations.length,29);assert.equal(m.historicalResults.length,3580);
  const original=structuredClone(m.stations), originalRows=structuredClone(m.historicalResults);
  m.setScenario('worst');assert.notDeepEqual(m.stations,original);
  assert.deepEqual(m.realStations,original);
  m.setScenario('improvement');assert.notDeepEqual(m.stations,original);
  m.setScenario('current');assert.deepEqual(m.stations,original);
  m.setScenario('real');assert.deepEqual(m.stations,original);
  assert.deepEqual(m.historicalResults,originalRows);
  m.setScenario('worst');m.state.selectedStatsParameter='dbo';
  assert.deepEqual(getChartData(m).values.map(row=>row.value),original.map(s=>s.dbo));
});
test('Rules: reject empty and duplicate limits, apply globally and update notification counts',async()=>{
  const m=await model(), original=structuredClone(m.realStations);
  for(const threshold of ['', ' ', null, undefined, NaN])assert.equal(m.addRule({parameter:'ph',operator:'gt',threshold}),false);
  assert.equal(m.addRule({parameter:'ph',operator:'gt',threshold:'8'}),true);
  assert.equal(m.addRule({parameter:'ph',operator:'gt',threshold:8}),false);
  const custom=m.alerts.filter(a=>a.customRuleId);
  assert.equal(custom.length,m.stations.filter(s=>s.ph>8).length);
  assert.equal(m.state.notifications,m.alerts.filter(a=>a.level==='critical').length);
  assert.deepEqual(m.realStations,original);
  assert.equal(m.removeRule(m.state.customRules[0].id),true);
  assert.equal(m.alerts.filter(a=>a.customRuleId).length,0);
  assert.equal(m.state.notifications,m.alerts.filter(a=>a.level==='critical').length);
});
test('Rules: invalid saved values and HTML labels cannot enter the interface',async()=>{
  const m=await model();
  storage.set('aquaalert-custom-rules-v1',JSON.stringify([
    {id:'CUSTOM-safe',parameter:'ph',operator:'lt',threshold:7,label:'<img src=x onerror=alert(1)>'},
    {id:'CUSTOM-copy',parameter:'ph',operator:'lt',threshold:7},
    {id:'invalid"',parameter:'ph',operator:'lt',threshold:7},
    {id:'CUSTOM-blank',parameter:'ph',operator:'gt',threshold:''}
  ]));
  const rules=m.readSavedRules();assert.equal(rules.length,1);assert.equal(rules[0].label,'pH');
});
test('Rules: storage failure rolls back the operation',async()=>{
  const m=await model(), save=localStorage.setItem;
  localStorage.setItem=()=>{throw new Error('quota');};
  try{assert.equal(m.addRule({parameter:'ph',operator:'gt',threshold:8}),false);assert.equal(m.state.customRules.length,0);}
  finally{localStorage.setItem=save;}
});
test('Database: blocked persistence and offline cached readings remain usable',async()=>{
  const db=new AquaDatabase();db.fetchSource=async()=>source;db.getMetadata=async()=>{throw new Error('blocked');};
  const data=await db.initialize();assert.equal(data.results.length,3580);assert.ok(Array.isArray(data.pressures));
  db.fetchSource=async()=>{throw new Error('offline');};db.readAll=async()=>data;
  assert.deepEqual(await db.initialize(),data);
});
test('Current data: null is missing, and Lima timestamps are independent of the browser zone',()=>{
  assert.equal(formatLiveNumber(null),'—');assert.equal(formatLiveNumber(undefined),'—');assert.equal(formatLiveNumber(0),'0');
  assert.equal(sourceDate('2026-12-03T10:00').toISOString(),'2026-12-03T15:00:00.000Z');
});
test('Google Maps link keeps the selected location, opens satellite and bounds its zoom',()=>{
  const url=new URL(googleMapsUrl(-15.8402,-70.0219,30));
  assert.equal(url.origin,'https://www.google.com');
  assert.equal(url.searchParams.get('center'),'-15.840200,-70.021900');
  assert.equal(url.searchParams.get('zoom'),'21');
  assert.equal(url.searchParams.get('basemap'),'satellite');
  assert.equal(url.searchParams.has('key'),false);
});
test('Remote resources: concurrent requests deduplicate, successful results cache, refresh bypasses cache',async()=>{
  const original=globalThis.fetch;let requests=0;
  globalThis.fetch=async()=>{requests++;return new Response(JSON.stringify({weather:{values:[]},sentinel2:{item:null}}),{headers:{'Content-Type':'application/json'}});};
  try{
    const stations=[{id:'cache-test',lat:-16,lng:-69}];
    await Promise.all([loadLiveData(stations),loadLiveData(stations)]);assert.equal(requests,1);
    await loadLiveData(stations);assert.equal(requests,1);
    await loadLiveData(stations,{force:true});assert.equal(requests,2);
    globalThis.fetch=async()=>{requests++;return new Response(JSON.stringify({error:'unavailable'}),{status:503});};
    await assert.rejects(loadSatellite('test-failure'),/unavailable/);
    await assert.rejects(loadSatellite('test-failure'),/unavailable/);assert.equal(requests,4);
  }finally{globalThis.fetch=original;}
});
test('Live API: partial upstream failure keeps the weather values with an explicit error',async()=>{
  const original=globalThis.fetch;
  globalThis.fetch=async(url,options)=>{
    assert.ok(options.signal);
    if(String(url).includes('open-meteo'))return new Response(JSON.stringify({current:{time:'2026-12-03T10:00',temperature_2m:12}}));
    throw new Error('STAC unavailable');
  };
  const res={setHeader(){},end(value){this.body=JSON.parse(value);}};
  try{
    await liveApi({method:'POST',body:{stations:[{id:'ANA-CHB-1',code:'CHB-1',lat:-16,lng:-69}]}},res);
    assert.equal(res.statusCode,200);assert.equal(res.body.weather.values[0].current.temperature_2m,12);
    assert.match(res.body.sentinel2.error,/STAC unavailable/);
    await liveApi({method:'POST',body:{stations:[{lat:0,lng:0}]}},res);assert.equal(res.statusCode,400);
  }finally{globalThis.fetch=original;}
});

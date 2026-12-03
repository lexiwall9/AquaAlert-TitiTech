// Shared Leaflet lifecycle. Keep the map DOM and tiles when the surrounding UI changes.
import { MAX_MAP_ZOOM, LOCAL_NATIVE_ZOOM, STREET_MIN_ZOOM, STREET_NATIVE_ZOOM, STREET_TILES, OSM_ATTRIBUTION, googleMapsUrl } from './MapConfig.js';
export { MAX_MAP_ZOOM };
export const LAKE_BOUNDS = [[-17.35,-70.85],[-14.75,-68.55]];
const tileLatitude = (y,z=10) => Math.atan(Math.sinh(Math.PI*(1-2*y/2**z)))*180/Math.PI;
// Intersection of the complete local tile rectangles at zooms 7–10.
export const TILE_BOUNDS = [[tileLatitude(563),-71.015625],[tileLatitude(554),-68.203125]];
const REGION_BOUNDS=[[tileLatitude(71,7),-73.125],[tileLatitude(69,7),-67.5]];

export class MapHost {
  prepare() { this.map?.getContainer().remove(); }
  mount(id, stations) {
    const placeholder=document.getElementById(id);
    if(!placeholder||!window.L)return null;
    const L=window.L;
    if(this.map?.getContainer().id===id){
      placeholder.replaceWith(this.map.getContainer());
      this.map.invalidateSize({pan:false});
      this.constrain();
      this.terrainView?.resize();
      return this.map;
    }
    this.dispose();
    const bounds=L.latLngBounds(REGION_BOUNDS);
    this.map=L.map(placeholder,{minZoom:7,maxZoom:MAX_MAP_ZOOM,maxBounds:bounds,maxBoundsViscosity:1,scrollWheelZoom:true,wheelDebounceTime:80,wheelPxPerZoomLevel:100,zoomSnap:1,preferCanvas:true,fadeAnimation:false,zoomAnimation:false,markerZoomAnimation:false}).setView([-15.82,-69.75],9);
    // Four low-resolution regional tiles fill the margins of wide screens.
    // The detailed local tiles are layered above them around the lake.
    // Inset tile bounds slightly: Leaflet includes touching edges, which would request a missing neighbouring tile.
    L.tileLayer('assets/map/tiles/{z}/{x}/{y}.png',{minZoom:7,maxZoom:MAX_MAP_ZOOM,minNativeZoom:7,maxNativeZoom:7,bounds:bounds.pad(-0.000001),noWrap:true,keepBuffer:0,updateWhenIdle:true,updateWhenZooming:false}).addTo(this.map);
    L.tileLayer('assets/map/tiles/{z}/{x}/{y}.png',{minZoom:7,maxZoom:MAX_MAP_ZOOM,maxNativeZoom:LOCAL_NATIVE_ZOOM,bounds:L.latLngBounds(TILE_BOUNDS).pad(-0.000001),noWrap:true,keepBuffer:1,updateWhenIdle:true,updateWhenZooming:false,attribution:`${OSM_ATTRIBUTION} · ANA0003029`}).addTo(this.map);
    // Request only the visible street tiles when the user zooms beyond the local imagery.
    // Browser caching and referrer headers are preserved; no bulk downloads or prefetch.
    this.streetLayer=L.tileLayer(STREET_TILES,{minZoom:STREET_MIN_ZOOM,maxZoom:MAX_MAP_ZOOM,maxNativeZoom:STREET_NATIVE_ZOOM,bounds,noWrap:true,keepBuffer:0,updateWhenIdle:true,updateWhenZooming:false}).addTo(this.map);
    this.streetLayer.on('loading',()=>{this.streetFailed=false;this.updateStreetStatus('Cargando detalle de calles…');});
    this.streetLayer.on('tileerror',()=>{this.streetFailed=true;this.updateStreetStatus('Detalle en línea no disponible; se conserva la base local ampliada.');});
    this.streetLayer.on('load',()=>this.updateStreetStatus(this.streetFailed?'Detalle parcial; se conserva la base local donde falta cobertura.':'Calles y construcciones · OpenStreetMap'));
    this.markers=L.layerGroup().addTo(this.map);
    this.constrain();
    const coordinates=stations.filter(s=>Number.isFinite(s.lat)&&Number.isFinite(s.lng)).map(s=>[s.lat,s.lng]);
    if(coordinates.length)this.map.fitBounds(coordinates,{padding:[28,28],maxZoom:9,animate:false});
    this.addModeControl();
    this.map.on('layeradd layerremove',event=>{if(event.layer instanceof L.ImageOverlay)this.terrainView?.syncImage();});
    this.map.on('moveend',()=>{this.terrainView?.alignWith2D();this.refreshGoogleLink();});
    this.map.on('zoomend',()=>{if(this.map.getZoom()<STREET_MIN_ZOOM)this.updateStreetStatus('');});
    let size=this.map.getSize();
    this.resizeObserver=new ResizeObserver(()=>{
      if(!this.map?.getContainer().isConnected)return;
      this.map.invalidateSize({pan:false});this.constrain();
      const next=this.map.getSize();
      if(!next.equals(size)&&coordinates.length)this.map.fitBounds(coordinates,{padding:[28,28],maxZoom:9,animate:false});
      this.terrainView?.resize();
      size=next;
    });
    this.resizeObserver.observe(placeholder);
    return this.map;
  }
  constrain() {
    const map=this.map;if(!map)return;
    const bounds=window.L.latLngBounds(REGION_BOUNDS);
    const extent=map.project(bounds.getSouthEast(),0).subtract(map.project(bounds.getNorthWest(),0));
    const size=map.getSize();
    const zoom=Math.min(MAX_MAP_ZOOM,Math.max(7,Math.ceil(Math.log2(Math.max(size.x/extent.x,size.y/extent.y)))));
    map.setMinZoom(zoom);
    map.panInsideBounds(bounds,{animate:false});
  }
  update(signature, draw) {
    if(this.signature===signature)return;
    this.signature=signature;
    this.markers.clearLayers();
    draw(this.markers);
    this.terrainView?.syncMarkers();
  }
  addModeControl() {
    this.mode='2d';
    this.modeControl=document.createElement('div');
    this.modeControl.className='aqua-map-mode';
    this.modeControl.setAttribute('role','group');
    this.modeControl.setAttribute('aria-label','Vista del mapa');
    this.modeControl.innerHTML='<button type="button" data-map-mode="2d" aria-pressed="true">2D</button><button type="button" data-map-mode="3d" aria-pressed="false">3D</button><a data-google-map target="_blank" rel="noopener" aria-label="Abrir esta zona en Google Maps, en otra pestaña" title="Abrir esta zona en Google Maps (otra pestaña)">Google ↗</a>';
    this.map.getContainer().append(this.modeControl);
    L.DomEvent.disableClickPropagation(this.modeControl);
    L.DomEvent.disableScrollPropagation(this.modeControl);
    this.modeControl.addEventListener('click',event=>{
      const button=event.target.closest('[data-map-mode]');
      if(button){event.stopPropagation();this.setMode(button.dataset.mapMode);}
    });
    this.modeStatus=document.createElement('div');
    this.modeStatus.className='aqua-map-mode-status';
    this.modeStatus.setAttribute('role','status');
    this.modeStatus.hidden=true;
    this.map.getContainer().append(this.modeStatus);
    this.streetStatus=document.createElement('div');this.streetStatus.className='aqua-map-street-status';
    this.streetStatus.setAttribute('role','status');this.streetStatus.hidden=true;
    this.map.getContainer().append(this.streetStatus);
    this.refreshGoogleLink();
  }
  updateStreetStatus(message){
    if(!this.streetStatus||!this.map)return;
    this.streetStatus.textContent=message;
    this.streetStatus.hidden=!message||this.map.getZoom()<STREET_MIN_ZOOM;
  }
  refreshGoogleLink(){
    if(!this.map)return;
    const terrain=this.mode==='3d'?this.terrainView?.map:null;
    const center=terrain?terrain.getCenter():this.map.getCenter();
    const zoom=terrain?terrain.getZoom()+1:this.map.getZoom();
    const link=this.modeControl?.querySelector('[data-google-map]');
    if(link)link.href=googleMapsUrl(center.lat,center.lng,zoom);
  }
  showModeStatus(message) {
    if(!this.modeStatus)return;
    this.modeStatus.textContent=message;this.modeStatus.hidden=!message;
  }
  async setMode(mode) {
    if(!this.map)return;
    const token=this.modeRequest={};
    this.mode=mode;
    this.modeControl.querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.mapMode===mode)));
    if(mode==='2d'){
      this.terrainView?.hide();this.showModeStatus('');return;
    }
    if(this.terrainView){this.terrainView.show();return;}
    this.showModeStatus('Cargando relieve 3D…');
    try{
      const {Map3D,loadMapLibre}=await import('./Map3D.js');
      await loadMapLibre();
      if(token!==this.modeRequest||!this.map)return;
      this.terrainView=new Map3D(this,REGION_BOUNDS,TILE_BOUNDS);
    }catch{
      if(token!==this.modeRequest||!this.map)return;
      this.setMode('2d');this.showModeStatus('La vista 3D no está disponible en este navegador. Puedes seguir usando el mapa 2D.');
    }
  }
  finish() { if(this.map&&!this.map.getContainer().isConnected)this.dispose(); }
  dispose() {
    this.modeRequest=null;
    this.terrainView?.dispose();this.terrainView=null;
    this.resizeObserver?.disconnect();
    this.map?.remove();this.map=null;this.markers=null;this.signature=null;
  }
}

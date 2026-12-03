// Shared Leaflet lifecycle. Keep the map DOM and tiles when the surrounding UI changes.
export const MAX_MAP_ZOOM = 10;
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
      return this.map;
    }
    this.dispose();
    const bounds=L.latLngBounds(REGION_BOUNDS);
    this.map=L.map(placeholder,{minZoom:7,maxZoom:MAX_MAP_ZOOM,maxBounds:bounds,maxBoundsViscosity:1,scrollWheelZoom:false,zoomSnap:1,preferCanvas:true,fadeAnimation:false,zoomAnimation:false,markerZoomAnimation:false}).setView([-15.82,-69.75],9);
    // Four low-resolution regional tiles fill the margins of wide screens.
    // The detailed local tiles are layered above them around the lake.
    // Inset tile bounds slightly: Leaflet includes touching edges, which would request a missing neighbouring tile.
    L.tileLayer('assets/map/tiles/{z}/{x}/{y}.png',{minZoom:7,maxZoom:MAX_MAP_ZOOM,minNativeZoom:7,maxNativeZoom:7,bounds:bounds.pad(-0.000001),noWrap:true,keepBuffer:0,updateWhenIdle:true,updateWhenZooming:false}).addTo(this.map);
    L.tileLayer('assets/map/tiles/{z}/{x}/{y}.png',{minZoom:7,maxZoom:MAX_MAP_ZOOM,maxNativeZoom:MAX_MAP_ZOOM,bounds:L.latLngBounds(TILE_BOUNDS).pad(-0.000001),noWrap:true,keepBuffer:1,updateWhenIdle:true,updateWhenZooming:false,attribution:'&copy; OpenStreetMap contributors · ANA0003029'}).addTo(this.map);
    this.markers=L.layerGroup().addTo(this.map);
    this.constrain();
    const coordinates=stations.filter(s=>Number.isFinite(s.lat)&&Number.isFinite(s.lng)).map(s=>[s.lat,s.lng]);
    if(coordinates.length)this.map.fitBounds(coordinates,{padding:[28,28],maxZoom:9,animate:false});
    let size=this.map.getSize();
    this.resizeObserver=new ResizeObserver(()=>{
      if(!this.map?.getContainer().isConnected)return;
      this.map.invalidateSize({pan:false});this.constrain();
      const next=this.map.getSize();
      if(!next.equals(size)&&coordinates.length)this.map.fitBounds(coordinates,{padding:[28,28],maxZoom:9,animate:false});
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
  }
  finish() { if(this.map&&!this.map.getContainer().isConnected)this.dispose(); }
  dispose() {
    this.resizeObserver?.disconnect();
    this.map?.remove();this.map=null;this.markers=null;this.signature=null;
  }
}

export const MAX_MAP_ZOOM=20;
export const LOCAL_NATIVE_ZOOM=10;
export const STREET_MIN_ZOOM=11;
export const STREET_NATIVE_ZOOM=19;
export const MAX_3D_ZOOM=MAX_MAP_ZOOM-1; // MapLibre uses a 512px world, Leaflet 256px.
export const STREET_TILES='https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const BUILDING_TILES='https://tiles.openfreemap.org/planet';
export const OSM_ATTRIBUTION='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';
export function googleMapsUrl(lat,lng,zoom){
  const url=new URL('https://www.google.com/maps/@');
  url.search=new URLSearchParams({api:'1',map_action:'map',center:`${lat.toFixed(6)},${lng.toFixed(6)}`,zoom:String(Math.max(0,Math.min(21,Math.round(zoom)))),basemap:'satellite'});
  return url.href;
}

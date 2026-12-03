// The WebGL renderer and local DEM are loaded only after the user selects 3D.
let library;
export function loadMapLibre(){
  if(library)return library;
  library=new Promise((resolve,reject)=>{
    const script=document.createElement('script'),css=document.createElement('link');
    script.src='assets/vendor/maplibre/maplibre-gl.js';script.async=true;
    css.rel='stylesheet';css.href='assets/vendor/maplibre/maplibre-gl.css';
    let loaded=0;
    const timeout=setTimeout(fail,15000);
    function fail(){clearTimeout(timeout);script.remove();css.remove();library=null;reject(new Error('3D resources unavailable'));}
    const ready=()=>{if(++loaded===2){clearTimeout(timeout);resolve();}};
    script.onload=ready;css.onload=ready;script.onerror=fail;css.onerror=fail;
    document.head.append(css,script);
  });
  return library;
}
const bbox=bounds=>[bounds[0][1]+0.00001,bounds[0][0]+0.00001,bounds[1][1]-0.00001,bounds[1][0]-0.00001];
const asset=path=>new URL(path,document.baseURI).href.replaceAll('%7B','{').replaceAll('%7D','}');

export class Map3D {
  constructor(host,regionBounds,detailBounds){
    this.host=host;this.markers=[];this.visible=true;
    this.container=document.createElement('div');this.container.className='aqua-map-3d';
    this.container.setAttribute('aria-label','Mapa 3D del relieve del Titicaca y estaciones ANA');
    host.map.getContainer().append(this.container);
    L.DomEvent.disableClickPropagation(this.container);
    L.DomEvent.disableScrollPropagation(this.container);
    const center=host.map.getCenter();
    const gl=window.maplibregl;
    gl.setWorkerCount(1);
    try{
      this.map=new gl.Map({
        container:this.container,center:[center.lng,center.lat],zoom:Math.min(9,host.map.getZoom()-1),
        minZoom:7,maxZoom:9,maxPitch:55,pitch:45,bearing:-15,
        maxBounds:[[-71.0,-18.0],[-68.0,-14.2]],renderWorldCopies:false,
        maxTileCacheSize:64,pixelRatio:Math.min(window.devicePixelRatio||1,1.5),
        attributionControl:false,
        style:{version:8,sources:{
          region:{type:'raster',tiles:[asset('assets/map/tiles/{z}/{x}/{y}.png')],tileSize:256,minzoom:7,maxzoom:7,bounds:bbox(regionBounds),attribution:'© OpenStreetMap contributors'},
          lake:{type:'raster',tiles:[asset('assets/map/tiles/{z}/{x}/{y}.png')],tileSize:256,minzoom:7,maxzoom:10,bounds:bbox(detailBounds)},
          terrain:{type:'raster-dem',tiles:[asset('assets/map/terrain/{z}/{x}/{y}.png')],tileSize:256,minzoom:7,maxzoom:7,bounds:bbox(regionBounds),encoding:'terrarium',attribution:'Relieve: Mapzen · USGS / NOAA'}
        },layers:[
          {id:'background',type:'background',paint:{'background-color':'#dcebf0'}},
          {id:'region',type:'raster',source:'region',paint:{'raster-fade-duration':0}},
          {id:'lake',type:'raster',source:'lake',paint:{'raster-fade-duration':0}},
          {id:'hillshade',type:'hillshade',source:'terrain',paint:{'hillshade-exaggeration':0.25}}
        ],terrain:{source:'terrain',exaggeration:1}}
      });
    }catch(error){this.container.remove();throw error;}
    this.map.addControl(new gl.NavigationControl({visualizePitch:true}),'top-left');
    this.map.addControl(new gl.AttributionControl({compact:true}),'bottom-right');
    this.map.on('load',()=>{this.loaded=true;this.syncMarkers();this.syncImage();this.showHelp();});
    this.map.on('error',()=>this.host.showModeStatus('No se pudo cargar parte del relieve. Puedes volver a 2D.'));
    this.map.on('webglcontextlost',()=>{
      this.host.setMode('2d');this.host.showModeStatus('El navegador interrumpió la vista 3D. El mapa 2D sigue disponible.');
      this.dispose();this.host.terrainView=null;
    });
    this.hint=document.createElement('div');this.hint.className='aqua-map-3d-hint';
    this.hint.textContent='Rueda: zoom · arrastrar: mover · clic derecho y arrastrar: girar e inclinar. Relieve regional; no muestra la profundidad del lago.';
    this.container.append(this.hint);
  }
  showHelp(){if(this.visible)this.host.showModeStatus('');}
  alignWith2D(){
    if(!this.visible||this.syncing||!this.map)return;
    const center=this.host.map.getCenter();
    this.map.jumpTo({center:[center.lng,center.lat],zoom:Math.min(9,this.host.map.getZoom()-1)});
  }
  syncMarkers(){
    if(!this.loaded)return;
    this.popup?.remove();
    this.markers.forEach(marker=>marker.remove());this.markers=[];
    this.host.markers.eachLayer(marker=>{
      const station=marker.options.aquaStation;if(!station)return;
      const button=document.createElement('button');button.type='button';button.className='aqua-3d-marker';
      button.textContent=station.code;button.style.backgroundColor=station.color;
      button.setAttribute('aria-label',`Consultar ${station.code}`);
      const point=marker.getLatLng();
      const pin=new maplibregl.Marker({element:button,anchor:'center',pitchAlignment:'viewport'}).setLngLat([point.lng,point.lat]).addTo(this.map);
      button.addEventListener('click',event=>{
        event.stopPropagation();
        marker.options.aquaSelect?.();
        if(!this.map)return;
        this.popup?.remove();
        this.popup=new maplibregl.Popup({maxWidth:'300px',offset:18}).setLngLat([point.lng,point.lat]).setHTML(marker.getPopup()?.getContent()||station.code).addTo(this.map);
      });
      this.markers.push(pin);
    });
  }
  syncImage(){
    if(!this.loaded)return;
    let image;
    this.host.map.eachLayer(layer=>{if(layer instanceof L.ImageOverlay)image=layer;});
    const url=image?.getElement()?.src;
    if(url===this.imageUrl)return;
    if(this.map.getLayer('satellite'))this.map.removeLayer('satellite');
    if(this.map.getSource('satellite'))this.map.removeSource('satellite');
    this.imageUrl=url;
    if(!image||!url)return;
    const b=image.getBounds();
    this.map.addSource('satellite',{type:'image',url,coordinates:[[b.getWest(),b.getNorth()],[b.getEast(),b.getNorth()],[b.getEast(),b.getSouth()],[b.getWest(),b.getSouth()]]});
    this.map.addLayer({id:'satellite',type:'raster',source:'satellite',paint:{'raster-opacity':0.78,'raster-fade-duration':0}});
  }
  resize(){if(this.visible)this.map?.resize();}
  show(){this.visible=true;this.container.hidden=false;this.resize();this.alignWith2D();this.showHelp();}
  hide(){
    this.visible=false;this.container.hidden=true;this.popup?.remove();
    if(!this.map||!this.host.map)return;
    const center=this.map.getCenter();this.syncing=true;
    this.host.map.setView([center.lat,center.lng],Math.min(10,Math.round(this.map.getZoom()+1)),{animate:false});
    this.syncing=false;
  }
  dispose(){this.popup?.remove();this.markers.forEach(marker=>marker.remove());this.map?.remove();this.map=null;this.container.remove();}
}

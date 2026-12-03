// POST responses need an explicit cache; keep only a bounded number of recent resources.
const cache=new Map(), pending=new Map();
async function resource(key, url, body, ttl, image=false, force=false) {
  const stored=cache.get(key);
  if(!force&&stored&&stored.expires>Date.now())return stored.value;
  if(pending.has(key))return pending.get(key);
  const task=(async()=>{
    const abort=new AbortController();
    const timeout=setTimeout(()=>abort.abort(),35000);
    try{
      const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:abort.signal});
      if(!response.ok){const error=await response.json().catch(()=>({}));throw new Error(error.error||error.message||`La fuente respondió ${response.status}.`);}
      const value=image?{blob:await response.blob(),period:response.headers.get('X-Copernicus-Period')||'últimos 45 días'}:await response.json();
      if(image||(!value.weather?.error&&!value.sentinel2?.error)){
        cache.delete(key);cache.set(key,{value,expires:Date.now()+ttl});
        if(cache.size>5)cache.delete(cache.keys().next().value);
      }
      return value;
    }catch(error){if(error.name==='AbortError')throw new Error('La fuente tardó demasiado. Puedes volver a actualizar.');throw error;}
    finally{clearTimeout(timeout);pending.delete(key);}
  })();
  pending.set(key,task);return task;
}
export function loadLiveData(stations,{force=false}={}) {
  return resource(`weather:${JSON.stringify(stations)}`,'/api/live-data',{stations},300000,false,force);
}
export function loadSatellite(layer,{force=false}={}) {
  return resource(`satellite:${layer}`,'/api/copernicus',{layer,width:1100,height:650},600000,true,force);
}

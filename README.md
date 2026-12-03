# AquaAlert Titicaca — despliegue en Vercel

Versión estática y autocontenida del prototipo AquaAlert Titicaca.

## Contenido publicado

- Aplicación HTML, CSS y JavaScript vanilla.
- Mapas Leaflet y mosaicos regionales incluidos localmente.
- Base histórica ANA0003029 en `assets/data/ana0003029.json`.
- 3.580 resultados que se importan en IndexedDB al abrir la aplicación.

No necesita servidor, variables de entorno ni base de datos externa.

## Capas satelitales Copernicus

El portal de clientes incluye capas Sentinel‑2 (color natural, extensión de agua y proxies visuales de turbidez/clorofila), Sentinel‑3 OLCI (clorofila y sólidos suspendidos) y temperatura del agua LSWT de Copernicus Land Monitoring Service (1 km, cada 10 días). Los marcadores de las estaciones ANA se dibujan sobre la capa seleccionada. La cobertura satelital no es continua: la aplicación consulta una ventana de los últimos 45 días y la disponibilidad depende de las pasadas, nubes y producto.

Para habilitar imágenes en Vercel, crea un OAuth client de Sentinel Hub en Copernicus Data Space y agrega estas variables en **Project → Settings → Environment Variables**. Luego vuelve a desplegar:

- `COPERNICUS_CLIENT_ID`
- `COPERNICUS_CLIENT_SECRET`

Las credenciales solo se usan en la función de servidor `api/copernicus.js`; no se envían al navegador. Sin ellas, el mapa base y sus estaciones siguen funcionando y la capa satelital muestra el estado de configuración.

El apartado **Escenario real · datos actuales** consulta meteorología modelada de Open-Meteo para las coordenadas de los 29 puntos y la última adquisición Sentinel-2 encontrada en el catálogo STAC. Muestra además el periodo histórico ANA (23 oct–6 nov 2013). Las fechas de Open-Meteo son horas válidas del modelo, no observaciones de sensores. El producto meteorológico gratuito de Open-Meteo es solo para uso no comercial; revisa sus [términos](https://open-meteo.com/en/terms) antes de usarlo en un producto comercial. Los boletines IMARPE, ALT, SENAMHI, OEFA y DAHITI aún no se presentan como conectados, ya que requieren integraciones o permisos específicos.

## Despliegue

1. Importe este repositorio desde el panel de Vercel.
2. Deje **Framework Preset** en `Other`.
3. No configure comandos de compilación ni directorio de salida.
4. Pulse **Deploy**.

Para probarlo localmente:

```powershell
python -m http.server 8080 --bind 127.0.0.1
```

Después abra `http://127.0.0.1:8080`.

# AquaAlert Titicaca — despliegue en Vercel

Versión estática y autocontenida del prototipo AquaAlert Titicaca.

## Contenido publicado

- Aplicación HTML, CSS y JavaScript vanilla.
- Mapas Leaflet y mosaicos regionales incluidos localmente.
- Base histórica ANA0003029 en `assets/data/ana0003029.json`.
- 3.580 resultados que se importan en IndexedDB al abrir la aplicación.

La portada, el panel y el portal pueden desplegarse como sitio estático en Vercel. Las capas satelitales y los enlaces de compra son integraciones opcionales que requieren variables de entorno.

## Portada y planes

La raíz (`/`) presenta el mapa regional, las dos entradas de portal y los planes piloto. El panel de administración está en `/admin`; el portal de clientes permanece en `/client`.

Los planes presentan precios mensuales/anuales y una incorporación inicial. Para habilitar compras, crea enlaces de pago alojados seguros en tu proveedor y guárdalos en Vercel como variables de entorno:

- `CHECKOUT_ACADEMICO_MENSUAL_URL` / `CHECKOUT_ACADEMICO_ANUAL_URL`
- `CHECKOUT_INSTITUCIONAL_MENSUAL_URL` / `CHECKOUT_INSTITUCIONAL_ANUAL_URL`
- `CHECKOUT_REGIONAL_MENSUAL_URL` / `CHECKOUT_REGIONAL_ANUAL_URL`

Cada enlace debe cobrar la tarifa del plan y su incorporación inicial correspondiente. Sin esos enlaces, la ventana de compra explica que el pago está pendiente de configuración y no intenta cobrar.

En **Portal de clientes → Planes y acceso**, el usuario puede elegir modalidad mensual/anual, iniciar una prueba de 7 días o continuar al checkout seguro del plan. En esta versión de prototipo, la prueba se conserva una vez en el `localStorage` de ese navegador para demostrar el flujo; no es una cuenta ni una suscripción verificada en servidor y no se sincroniza entre dispositivos. Para habilitar suscripciones reales con acceso ligado a la cuenta, hace falta agregar autenticación, almacenamiento de suscripciones y confirmación del proveedor de pagos (webhook).

## Capas satelitales Copernicus

El portal de clientes incluye capas Sentinel‑2 (color natural, extensión de agua y proxies visuales de turbidez/clorofila), Sentinel‑3 OLCI (clorofila y sólidos suspendidos) y temperatura del agua LSWT de Copernicus Land Monitoring Service (1 km, cada 10 días). Los marcadores de las estaciones ANA se dibujan sobre la capa seleccionada. La cobertura satelital no es continua: la aplicación consulta una ventana de los últimos 45 días y la disponibilidad depende de las pasadas, nubes y producto.

Para habilitar imágenes en Vercel, crea un OAuth client de Sentinel Hub en Copernicus Data Space y agrega estas variables en **Project → Settings → Environment Variables**. Luego vuelve a desplegar:

- `COPERNICUS_CLIENT_ID`
- `COPERNICUS_CLIENT_SECRET`

Las credenciales solo se usan en la función de servidor `api/copernicus.js`; no se envían al navegador. Sin ellas, el mapa base y sus estaciones siguen funcionando y la capa satelital muestra el estado de configuración.

En **SIMULACIONES ANA → Datos actuales por ubicación**, Open-Meteo consulta meteorología modelada para las coordenadas de los 29 puntos; el contexto aparece en el resumen, en los mapas, en la matriz de calidad y junto a las alertas. Los parámetros de agua, sus umbrales, prioridades y reportes siguen basados en la campaña ANA del 23 de octubre al 6 de noviembre de 2013: Open-Meteo no mide pH ni química del agua y no reemplaza mediciones ANA. La opción conserva las estaciones en sus colores ANA y muestra el clima aparte para no confundir ambos orígenes. Las fechas de Open-Meteo son horas válidas del modelo, no observaciones instrumentales. El producto meteorológico gratuito de Open-Meteo es solo para uso no comercial; revisa sus [términos](https://open-meteo.com/en/terms) antes de usarlo en un producto comercial. Los boletines IMARPE, ALT, SENAMHI, OEFA y DAHITI aún no se presentan como conectados, ya que requieren integraciones o permisos específicos.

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

## Validación y funcionamiento del mapa

- Los mapas comparten un único gestor de Leaflet: conservan su instancia, vista y mosaicos al actualizar controles, notificaciones y fichas. Al cambiar el tamaño de pantalla se encuadran los 29 puntos.
- El zoom llega a 20 en Leaflet (escala equivalente a 19 en MapLibre). Hasta nivel 10 se usan los mosaicos locales; desde 11 se cargan calles de OpenStreetMap, cuya resolución nativa llega a 19. El último nivel amplía esa imagen. La rueda y los botones conservan los mismos límites. Si no hay conexión, permanece la base local ampliada y se informa que el detalle no está disponible.
- Las consultas meteorológicas se reutilizan durante cinco minutos y las imágenes satelitales durante diez. Las solicitudes simultáneas se agrupan; “Actualizar” fuerza una consulta. Los errores se muestran y permiten reintentar, sin generar solicitudes en cada cambio de interfaz.
- La base ANA se revalida por HTTP y puede abrirse en memoria si IndexedDB está bloqueado. Si la descarga falla, se intenta leer la copia previamente guardada. La huella del JSON completo detecta correcciones de datos aunque no cambie el PDF fuente.
- Los parámetros y unidades de reglas, gráficas y reportes proceden de un catálogo compartido. Las reglas generales rechazan umbrales vacíos o duplicados. Un fallo al guardar no se presenta como una operación exitosa.

Pruebas reproducibles con Node 22 o posterior:

```powershell
node --test tests/core.mjs
node tests/browser.cjs
```

La segunda prueba requiere Playwright y un navegador instalado (Edge en Windows; Chromium en otros sistemas). Puede seleccionarse otro canal con `PLAYWRIGHT_CHANNEL`. Inicia y cierra un servidor local, utiliza respuestas de prueba para las APIs y comprueba los portales, reglas, escenarios, exportaciones CSV/PNG, navegación, mapas móviles y recursos ausentes. Las capturas quedan en `tests/artifacts/`, excluidas del repositorio. Las pruebas no certifican la disponibilidad de proveedores externos ni la configuración de pagos o credenciales de producción.

## Vista 3D opcional

El botón 2D/3D aparece en todos los mapas de administrador y clientes. La vista 3D carga MapLibre GL JS 5.12.0 y cuatro mosaicos de [relieve público Mapzen](https://registry.opendata.aws/terrain-tiles/) únicamente al activarla. El relieve regional se sirve localmente. Permite zoom con rueda, desplazamiento, giro e inclinación (botón derecho y arrastrar), conserva los 29 puntos y sus fichas y refleja los colores del escenario activo. Si el navegador no dispone de WebGL, permanece disponible el mapa 2D. La imagen Copernicus seleccionada también puede proyectarse sobre el relieve.

El terreno es un modelo regional, con exageración vertical 1 y resolución aproximada de 1,2 km: no representa la profundidad ni el nivel actual del lago. Fuentes y atribución en `assets/map/terrain/README.md` y `ATTRIBUTION.md`.

## Calles, edificios y Google Maps

El detalle urbano necesita conexión. Los mosaicos de OpenStreetMap se piden solo para la vista actual, sin descargas masivas ni precarga; se respetan los encabezados HTTP de caché y Referer y se mantiene la atribución visible. Los proveedores están centralizados en `js/MapConfig.js`. [Política del servicio](https://operations.osmfoundation.org/policies/tiles/).

Al acercarse en 3D (zoom MapLibre 14 o superior), se carga la capa vectorial de edificios de [OpenFreeMap](https://openfreemap.org/quick_start/). Se dibujan las huellas y alturas disponibles en OpenStreetMap, siguiendo el [ejemplo de MapLibre](https://maplibre.org/maplibre-gl-js/docs/examples/display-buildings-in-3d/). Son volúmenes cartográficos, no fotografías de fachadas; la cobertura y exactitud de las alturas varían. No se inventan edificios ausentes. Esta capa no modifica las mediciones ANA.

El botón **Google ↗** abre la misma zona y nivel de acercamiento en la vista satélite de Google Maps, en otra pestaña, mediante [Maps URLs](https://developers.google.com/maps/documentation/urls/get-started), que no necesita una clave. No se ha integrado el SDK de Google dentro del panel: para ello se requiere una clave y facturación habilitada de Google Maps Platform. Las fotografías y edificios 3D que muestre Google dependen de su cobertura.

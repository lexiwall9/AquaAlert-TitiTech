# AquaAlert Titicaca — despliegue en Vercel

Versión estática y autocontenida del prototipo AquaAlert Titicaca.

## Contenido publicado

- Aplicación HTML, CSS y JavaScript vanilla.
- Mapas Leaflet y mosaicos regionales incluidos localmente.
- Base histórica ANA0003029 en `assets/data/ana0003029.json`.
- 3.580 resultados que se importan en IndexedDB al abrir la aplicación.

No necesita servidor, variables de entorno ni base de datos externa.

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

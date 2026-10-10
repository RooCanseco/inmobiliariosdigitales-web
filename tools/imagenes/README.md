# Imágenes para anuncios

Dos pasos: **generar** fotos de Rodrigo en distintas escenas (KIE, Nano Banana Pro, con sus fotos de referencia) y **componer** los anuncios en PNG listos para Meta.

## Una sola vez
1. Llave de KIE: copia `.env.example` como `.env` en esta carpeta y pega tu llave (`KIE_API_KEY=…`, de https://kie.ai/api-key). El archivo `.env` no se sube al repositorio.
2. Fotos de referencia: de 4 a 8 fotos tuyas en `persona/` (ver `persona/LEEME.md`). Tampoco se suben al repositorio.

## Generar una escena
```
node tools/imagenes/generar.mjs --lista
node tools/imagenes/generar.mjs celular-oficina
```
Deja `salida/<escena>-4x5.jpg` (y `-9x16.jpg` si la escena lo pide). Las escenas se editan en `escenas.json`: una descripción en inglés de qué hace Rodrigo y dónde. Evitar pantallas con texto legible (la IA escribe mal); el chat va encima, en el diseño.

## Componer los anuncios
```
node tools/imagenes/componer.mjs
```
Lee `docs/anuncios/anuncios-clase-15.tpl.html` y deja:
- `docs/anuncios/anuncios-clase-15.html`: página de revisión (se publica como artifact).
- `docs/anuncios/png/<creativo>-<landing|whatsapp>-<4x5|9x16>.png`: 1080 × 1350 (feed) y 1080 × 1920 (historias y reels, con el contenido dentro de las zonas seguras). La versión WhatsApp cambia el botón de la imagen a "Escríbenos".

En la plantilla, `__FOTO__` es la foto fija de Rodrigo y `__IMG:<escena>__` una foto generada. Cada creativo va entre `<!--ad:nombre-->` y `<!--/ad-->`.

Requiere Node 18+, Google Chrome (modo headless) y `sips` (macOS).

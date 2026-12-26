# Plantilla de clase

Una clase = un archivo `src/content/clases/AAAA-MM-DD-nombre-corto-DD-mes.md`. El nombre sin la fecha es la dirección de la página.

- **Se repite el tema:** copia la clase anterior y cambia solo `fecha` y el nombre del archivo.
- **Cambia el tema:** copia el bloque de abajo y llena todo. Si falta una sección, `npm run build` se detiene y dice cuál.

El diseño, el formulario, la hora por país y la trayectoria de Rodrigo salen solos (la trayectoria está en `TRAYECTORIA`, en `src/data/site.ts`).

## Orden de la página

1. Título, resumen y formulario
2. Un caso real (4 números)
3. Ponente y trayectoria
4. ¿Te suena? (4 escenas)
5. Acerca de la clase (el texto del final del archivo)
6. Qué vas a aprender (4 puntos)
7. Si no vas / Si vas (4 y 4)
8. Para quién es

## Archivo

```md
---
titulo: 'Cómo [resultado] con IA: [el método o los pasos]'
fecha: 'AAAA-MM-DD'
# resumen y aprenderas se usan en el inicio, las tarjetas y el agente de WhatsApp.
resumen: '[Qué se ve en la clase, máximo 220 caracteres]'
tema: 'Ventas' # Agentes de IA, Pauta digital, Seguimiento y CRM, Atribución, Contenido con IA, Mercado o Ventas
nivel: 'Básico' # Básico, Intermedio o Avanzado
aprenderas:
  - '[Punto 1]'
  - '[Punto 2]'
  - '[Punto 3]'
  - '[Punto 4]'
paraQuien: '[A quién le sirve]'
escenas: # una por punto de la clase, con un momento concreto del día a día
  - { tag: '[Título corto]', d: '[Qué pasa]' }
  - { tag: '[Título corto]', d: '[Qué pasa]' }
  - { tag: '[Título corto]', d: '[Qué pasa]' }
  - { tag: '[Título corto]', d: '[Qué pasa]' }
registro: # solo para la página de registro
  resumen: '[Creencia que rompes]. [Qué va a conocer]. [Objeción que quitas].'
  aprenderas:
    - 'El error que [problema], y cómo corregirlo'
    - 'Cómo [resultado] que no [lo que hacen todos]'
    - 'Qué [decisión] y cuándo [siguiente paso]'
    - 'Qué hacer [momento] para que no [objeción]'
  teSuena: '[Frase que resume el problema]'
  siNoVas:
    - '[Lo que sigue igual 1]'
    - '[Lo que sigue igual 2]'
    - '[Lo que sigue igual 3]'
    - '[Lo que sigue igual 4]'
  siVas:
    - '[Lo que ve o se lleva 1]'
    - '[Lo que ve o se lleva 2]'
    - '[Lo que ve o se lleva 3]'
    - 'Haces tus preguntas en vivo.'
  paraQuien:
    - { t: '[Perfil]', d: 'que quieren [resultado].' }
    - { t: '[Perfil]', d: 'que quieren [resultado].' }
    - { t: '[Perfil]', d: 'que quieren [resultado].' }
  caso: # solo datos reales y confirmados
    pasos:
      - { n: '[número]', t: '[qué es]' }
      - { n: '[número]', t: '[qué es]' }
      - { n: '[número]', t: '[qué es]' }
      - { n: '[número]', t: '[qué es, con su plazo]' }
    nota: '[Contexto]. Caso real, no una promesa.'
---

### El problema

[Dos frases cortas: qué hace hoy la persona y por qué no le funciona.]

### Los [N] pasos que vamos a ver

1. **[Paso]:** [qué ve, en una línea].
2. **[Paso]:** [qué ve, en una línea].
3. **[Paso]:** [qué ve, en una línea].
4. **[Paso]:** [qué ve, en una línea].

Al final, preguntas en vivo. Trae las tuyas.
```

## Lectura

Frases cortas, una idea por renglón y listas en lugar de párrafos largos.

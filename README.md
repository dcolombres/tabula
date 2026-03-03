# Tabula App - Demostración de TimeSinceBadge

Se ha inicializado un entorno completo de Electron + React + Vite + Tailwind CSS preparado para ejecutar el componente `TimeSinceBadge`.

## Estructura del Proyecto

- `src/main/`: Código del proceso principal (Electron). Incluye `index.js` y `store.js` (persistencia IPC).
- `src/preload/`: Script de puenteo seguro (`index.js`). Exponiendo `getCases`, `addCase`, `deleteCase` y `markUpdated`.
- `src/renderer/`: Código de la interfaz de usuario (React y Tailwind). Aquí se encuentran `App.jsx` y `components/TimeSinceBadge.jsx`.
- `data/`: Datos de prueba en `sample-cases.json`.

## Funcionalidades Incluidas

- **Listado y TimeBadge:** Listado de los casos con actualización automática cada 30 segundos.
- **Interacción:** Botón para "tocar" un caso que renueva su marca de tiempo (`updatedAt`) probando el TimeSinceBadge dinámico.
- **ABM de Casos:** Botón "+ Nuevo Caso" para agregar persistencia JSON desde un formulario, y botón "Eliminar" para dar de baja casos utilizando funciones puras IPC.

## Cómo ejecutar la aplicación

Ya están instaladas todas las dependencias (`npm install`).

Solo necesitas ejecutar el siguiente comando en esta carpeta para abrir la ventana de la aplicación en modo desarrollo (con auto-recarga):

```bash
npm run dev
```

## Construir para Producción (macOS)

Para compilar y crear el ejecutable `.app` o el instalador `.dmg` para macOS:

```bash
npm run package:mac
```

_(El instalador generado quedará en la carpeta `dist/`)_

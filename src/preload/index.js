const { contextBridge, ipcRenderer } = require('electron');

console.log('Preload script STARTING!'); // DIAGNOSTICO

// Exponer de forma segura los métodos IPC al Renderer Process
console.log('Exposing API to main world!'); // DIAGNOSTICO
contextBridge.exposeInMainWorld('api', {
  // Obtener la lista completa de casos
  getCases: () => ipcRenderer.invoke('getCases'),
  
  // Agregar caso
  addCase: (newCase) => ipcRenderer.invoke('addCase', newCase),

  // Eliminar caso
  deleteCase: (caseId) => ipcRenderer.invoke('deleteCase', caseId),
  
  // Actualizar un caso y devolver el caso actualizado
  updateCase: (updatedCase) => ipcRenderer.invoke('updateCase', updatedCase),

  // Marcar un caso como actualizado (actualiza la marca de tiempo)
  markUpdated: (caseId) => ipcRenderer.invoke('markUpdated', caseId),

  // Exportar casos a CSV
  exportCasesToCsv: (filePath) => ipcRenderer.invoke('exportCasesToCsv', filePath),

  // Exponer el directorio HOME del usuario para construir rutas de archivo
  homeDir: process.env.HOME
});

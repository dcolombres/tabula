const { app, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

// Ruta al archivo JSON persistente en los datos de la app
const STORE_PATH = path.join(app.getPath('userData'), 'cases.json');

// Función auxiliar para leer los datos
const readData = () => {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      // Usar archivo de muestra si no existe el store persistente
      const initialData = path.join(__dirname, '..', '..', 'data', 'sample-cases.json');
      if (fs.existsSync(initialData)) {
        fs.copyFileSync(initialData, STORE_PATH);
      } else {
        return [];
      }
    }
    const rawData = fs.readFileSync(STORE_PATH, 'utf-8');
    return JSON.parse(rawData);
  } catch (error) {
    console.error('Error al leer datos persistentes:', error);
    return [];
  }
};

// Función auxiliar para escribir los datos
const writeData = (data) => {
  try {
    fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), 'utf-8');
    return true;
  } catch (error) {
    console.error('Error al guardar datos persistentes:', error);
    return false;
  }
};

// Helper function to convert JSON array to CSV string
const jsonToCsv = (data) => {
  if (!data || data.length === 0) return '';

  const headers = Object.keys(data[0]);
  const csvRows = [];

  // Add headers
  csvRows.push(headers.map(header => `"${header.replace(/"/g, '""')}"`).join(','));

  // Add data rows
  for (const row of data) {
    const values = headers.map(header => {
      const value = row[header] === null || row[header] === undefined ? '' : String(row[header]);
      // Escape double quotes and wrap in double quotes if value contains comma or double quote
      return `"${value.replace(/"/g, '""')}"`;
    });
    csvRows.push(values.join(','));
  }
  return csvRows.join('\n');
};

// Configurar manejadores IPC
function setupIpcHandlers() {
  // Obtener todos los casos
  ipcMain.handle('getCases', async () => {
    return readData();
  });

  // Agregar un caso
  ipcMain.handle('addCase', async (event, newCase) => {
    const cases = readData();
    const caseToAdd = {
      ...newCase,
      id: Date.now(), // Generar un ID simple
      updatedAt: new Date().toISOString()
    };
    cases.push(caseToAdd);
    writeData(cases);
    return caseToAdd;
  });

  // Eliminar un caso
  ipcMain.handle('deleteCase', async (event, caseId) => {
    let cases = readData();
    const initialLength = cases.length;
    cases = cases.filter(c => c.id !== caseId);
    
    if (cases.length < initialLength) {
      writeData(cases);
      return true;
    }
    return false;
  });

  // Actualizar un caso completo
  ipcMain.handle('updateCase', async (event, updatedCase) => {
    const cases = readData();
    const index = cases.findIndex(c => c.id === updatedCase.id);
    
    if (index !== -1) {
      cases[index] = {
        ...cases[index],
        ...updatedCase,
        updatedAt: new Date().toISOString()
      };
      writeData(cases);
      return cases[index];
    }
    return null;
  });

  // Marcar un caso como actualizado (solo actualiza el updatedAt)
  ipcMain.handle('markUpdated', async (event, caseId) => {
    const cases = readData();
    const index = cases.findIndex(c => c.id === caseId);
    
    if (index !== -1) {
      cases[index].updatedAt = new Date().toISOString();
      writeData(cases);
      return cases[index];
    }
    return null;
  });

  // Export cases to CSV
  ipcMain.handle('exportCasesToCsv', async (event, filePath) => {
    try {
      const cases = readData();
      const csvContent = jsonToCsv(cases);
      fs.writeFileSync(filePath, csvContent, 'utf-8');
      return { success: true, message: 'Casos exportados a CSV correctamente.' };
    } catch (error) {
      console.error('Error al exportar casos a CSV:', error);
      return { success: false, message: `Error al exportar: ${error.message}` };
    }
  });
}

export { setupIpcHandlers };

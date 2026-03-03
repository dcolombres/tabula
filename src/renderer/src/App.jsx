import React, { useState, useEffect } from "react";
import TimeSinceBadge from "../components/TimeSinceBadge";
import { DndContext, useDraggable, useDroppable, closestCorners, DragOverlay } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { SortableContext, verticalListSortingStrategy, arrayMove, useSortable } from '@dnd-kit/sortable';

// Helper function to convert JSON array to CSV string (for web fallback)
const jsonToCsv = (data) => {
  if (!data || data.length === 0) return '';

  const headers = Object.keys(data[0]);
  const csvRows = [];

  // Add headers
  csvRows.push(headers.map(header => `"${String(header).replace(/"/g, '""')}"`).join(','));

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

// Helper function to convert CSV string to JSON array (for web fallback)
const csvToJson = (csv) => {
  const lines = csv.split('\\n');
  const result = [];
  const headers = lines[0].split(',').map(header => header.trim().replace(/^"|"$/g, '')); // Clean headers

  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue; // Skip empty lines
    const obj = {};
    const currentline = lines[i].split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/); // Split by comma, ignoring commas inside quotes

    for (let j = 0; j < headers.length; j++) {
      let value = currentline[j] ? currentline[j].trim().replace(/^"|"$/g, '') : ''; // Clean value
      obj[headers[j]] = value;
    }
    result.push(obj);
  }
  return result;
};

function App() {
  const [cases, setCases] = useState([]);
  const [assignees, setAssignees] = useState([]); // Array de strings (Nombres)
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState("board"); // 'list', 'grid', 'masonry', 'board'
  const [sortOrder, setSortOrder] = useState('newest'); // 'newest', 'oldest'
  const [activeId, setActiveId] = useState(null); // ID del caso que se está arrastrando


  // Filtros
  const [selectedTag, setSelectedTag] = useState(null);
  const [selectedAssignee, setSelectedAssignee] = useState("");
  const [selectedStatus, setSelectedStatus] = useState(''); // Nuevo estado para filtro por estado

  // Form states principales
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);

  // Form states responsables
  const [showAssigneeManager, setShowAssigneeManager] = useState(false);
  const [newAssigneeName, setNewAssigneeName] = useState("");

  const [formData, setFormData] = useState({
    title: "",
    description: "",
    status: "abierto",
    tags: "", // Etiquetas separadas por comas
    assignee: "", // Nuevo campo Responsable
  });

  const [exportMessage, setExportMessage] = useState(''); // Estado para mensajes de exportación

  const handleExport = async () => {
    setExportMessage('Exportando...');
    try {
      if (window.api && window.api.exportCasesToCsv) {
        // Modo Electron: Usar IPC para guardar el archivo
        const defaultFilePath = window.api.homeDir + '/Downloads/casos_exportados.csv';
        const result = await window.api.exportCasesToCsv(defaultFilePath);
        if (result.success) {
          setExportMessage(`✅ ${result.message} Archivo: ${defaultFilePath}`);
        } else {
          setExportMessage(`❌ Error: ${result.message}`);
        }
      } else {
        // Modo Web (Fallback): Generar y descargar CSV en el navegador
        if (cases.length === 0) {
          setExportMessage('⚠️ No hay casos para exportar.');
          return;
        }
        const csvContent = jsonToCsv(cases);
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.setAttribute('download', 'casos_exportados_web.csv');
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setExportMessage('✅ Casos exportados a "casos_exportados_web.csv" en el navegador.');
      }
    } catch (error) {
      console.error('Error al invocar la exportación:', error);
      setExportMessage(`❌ Error al invocar la exportación: ${error.message}`);
    }
  };

  const handleExportJson = () => {
    if (cases.length === 0) {
      setExportMessage('⚠️ No hay casos para exportar.');
      return;
    }
    const jsonContent = JSON.stringify(cases, null, 2);
    const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', 'casos_exportados_web.json');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setExportMessage('✅ Casos exportados a "casos_exportados_web.json" en el navegador.');
  };

  useEffect(() => {
    // Configurar fallback API para la Web (localhost:5173 sin Electron)
    if (!window.api) {
      console.warn(
        "API IPC (Electron) no encontrada. Usando modo Web (LocalStorage) como Fallback.",
      );
      const WEBCASES = "tabula_web_cases";
      window.api = {
        getCases: async () => {
          const stored = localStorage.getItem(WEBCASES);
          return stored ? JSON.parse(stored) : [];
        },
        addCase: async (newCase) => {
          const stored = JSON.parse(localStorage.getItem(WEBCASES) || "[]");
          const caseToAdd = {
            ...newCase,
            id: Date.now(),
            updatedAt: new Date().toISOString(),
          };
          localStorage.setItem(
            WEBCASES,
            JSON.stringify([...stored, caseToAdd]),
          );
          return caseToAdd;
        },
        deleteCase: async (id) => {
          const stored = JSON.parse(localStorage.getItem(WEBCASES) || "[]");
          const filtered = stored.filter((c) => c.id !== id);
          localStorage.setItem(WEBCASES, JSON.stringify(filtered));
          return filtered.length !== stored.length;
        },
        updateCase: async (updatedCase) => {
          const stored = JSON.parse(localStorage.getItem(WEBCASES) || "[]");
          const index = stored.findIndex((c) => c.id === updatedCase.id);
          if (index !== -1) {
            stored[index] = {
              ...stored[index],
              ...updatedCase,
              updatedAt: new Date().toISOString(),
            };
            localStorage.setItem(WEBCASES, JSON.stringify(stored));
            return stored[index];
          }
          return null;
        },
      };

      // Sembrar responsables de prueba
      const WEBASSIGNEES = "tabula_web_assignees";
      if (!localStorage.getItem(WEBASSIGNEES)) {
        localStorage.setItem(
          WEBASSIGNEES,
          JSON.stringify(["Diego", "Sistemas", "Soporte N1", "Mantenimiento"]),
        );
      }

      // Injectar api mock de responsables
      window.api.getAssignees = async () =>
        JSON.parse(localStorage.getItem(WEBASSIGNEES) || "[]");
      window.api.saveAssignees = async (newList) =>
        localStorage.setItem(WEBASSIGNEES, JSON.stringify(newList));

      // Sembrar datos de prueba iniciales en Web para poder probarlo al instante
      if (!localStorage.getItem(WEBCASES)) {
        const initial = [
          {
            id: 1,
            title: "Caso Demo Web 1",
            description: "Prueba sin Electron",
            status: "abierto",
            tags: ["frontend", "bug"],
            assignee: "Diego",
            updatedAt: new Date().toISOString(),
          },
          {
            id: 2,
            title: "Caso Demo Web 2",
            description: "Mock en LocalStorage",
            status: "en_progreso",
            tags: ["backend"],
            assignee: "Sistemas",
            updatedAt: new Date(Date.now() - 3600000).toISOString(),
          },
        ];
        localStorage.setItem(WEBCASES, JSON.stringify(initial));
      }
    }

    // Cargar casos inicialmente
    loadCases();
  }, []);

  const loadCases = async () => {
    setLoading(true);
    try {
      const loadedCases = await window.api.getCases();
      setCases(loadedCases);

      if (window.api.getAssignees) {
        const loadedAssignees = await window.api.getAssignees();
        setAssignees(loadedAssignees);
      }
    } catch (error) {
      console.error("Error cargando casos:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (caso) => {
    setFormData({
      title: caso.title,
      description: caso.description,
      status: caso.status,
      tags: caso.tags ? caso.tags.join(", ") : "",
      assignee: caso.assignee || "",
    });
    setEditingId(caso.id);
    setShowForm(true);
  };

  const handleCancelForm = () => {
    setShowForm(false);
    setEditingId(null);
    setFormData({
      title: "",
      description: "",
      status: "abierto",
      tags: "",
      assignee: "",
    });
  };

  const handleImport = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const imported = JSON.parse(event.target.result);
        if (Array.isArray(imported)) {
          // Agregar cada caso importado
          let newCases = [...cases];
          const newAssignees = new Set(assignees); // Usar un Set para eficiencia y unicidad

          for (const caso of imported) {
            // Verificar si el caso ya existe (duplicado por title y description)
            const isDuplicate = newCases.some(
              (existingCase) =>
                existingCase.title === caso.title &&
                existingCase.description === caso.description,
            );

            if (isDuplicate) {
              console.warn(`Caso duplicado omitido (JSON): ${caso.title}`);
              continue; // Saltar este caso
            }

            if (window.api && window.api.addCase) {
              const saved = await window.api.addCase(caso);
              newCases.push(saved);
              if (saved.assignee && !newAssignees.has(saved.assignee)) {
                newAssignees.add(saved.assignee);
              }
            }
          }
          setCases(newCases);
          
          // Actualizar y persistir la lista de responsables si hay cambios
          if (newAssignees.size > assignees.length) {
            const updatedAssignees = Array.from(newAssignees).sort();
            setAssignees(updatedAssignees);
            if (window.api && window.api.saveAssignees) {
              await window.api.saveAssignees(updatedAssignees);
            }
          }
          alert("Importación exitosa");
        } else {
          alert("El formato del archivo JSON no es un array válido.");
        }
      } catch (err) {
        alert("Error leyendo el archivo JSON.");
        console.error(err);
      }
    };
    reader.readAsText(file);
    e.target.value = null; // Resetear el input
  };

  const handleImportCsv = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const importedCsv = event.target.result;
        const imported = csvToJson(importedCsv);

                  if (Array.isArray(imported) && imported.length > 0) {
                    let newCases = [...cases];
                    const newAssignees = new Set(assignees); // Usar un Set para eficiencia y unicidad
        
                                for (const casoCsv of imported) {
                                  // Mapear campos CSV a la estructura de casos de la aplicación
                                  const mappedCase = {
                                    title: casoCsv['Nombre de tarea'] || casoCsv.title || 'Sin título',
                                    description: casoCsv['Descripción'] || casoCsv.description || '',
                                    status: (casoCsv['Estado'] || casoCsv.status || 'Sin empezar').toLowerCase().replace(' ', '_'), // Normalizar estado
                                    tags: casoCsv['Etiquetas'] ? casoCsv['Etiquetas'].split(',').map(t => t.trim()).filter(t => t !== '') : [],
                                    assignee: casoCsv['Responsable'] || casoCsv.assignee || '',
                                    updatedAt: casoCsv['Fecha límite'] ? new Date(casoCsv['Fecha límite']).toISOString() : new Date().toISOString(),
                                  };
                    
                                  // Verificar si el caso ya existe (duplicado por title y description)
                                  const isDuplicate = newCases.some(
                                    (existingCase) =>
                                      existingCase.title === mappedCase.title &&
                                      existingCase.description === mappedCase.description,
                                  );
                    
                                  if (isDuplicate) {
                                    console.warn(`Caso duplicado omitido (CSV): ${mappedCase.title}`);
                                    continue; // Saltar este caso
                                  }
                    
                                  if (window.api && window.api.addCase) {
                                    const saved = await window.api.addCase(mappedCase);
                                    newCases.push(saved);
                                    if (saved.assignee && !newAssignees.has(saved.assignee)) {
                                      newAssignees.add(saved.assignee);
                                    }
                                  } else {
                                    // Fallback para modo web (LocalStorage)
                                    const stored = JSON.parse(localStorage.getItem("tabula_web_cases") || "[]");
                                    const caseToAdd = {
                                      ...mappedCase,
                                      id: Date.now() + Math.random(), // Generar ID único para web
                                      updatedAt: new Date().toISOString(),
                                    };
                                    localStorage.setItem("tabula_web_cases", JSON.stringify([...stored, caseToAdd]));
                                    newCases.push(caseToAdd);
                                    if (caseToAdd.assignee && !newAssignees.has(caseToAdd.assignee)) {
                                      newAssignees.add(caseToAdd.assignee);
                                    }
                                  }
                                }                    setCases(newCases);
        
                    // Actualizar y persistir la lista de responsables si hay cambios
                    if (newAssignees.size > assignees.length) {
                      const updatedAssignees = Array.from(newAssignees).sort();
                      setAssignees(updatedAssignees);
                      if (window.api && window.api.saveAssignees) {
                        await window.api.saveAssignees(updatedAssignees);
                      }
                    }
                    alert("Importación CSV exitosa");
                  } else {
                    alert("El formato del archivo CSV no es válido o está vacío.");
                  }      } catch (err) {
        alert("Error leyendo el archivo CSV.");
        console.error(err);
      }
    };
    reader.readAsText(file);
    e.target.value = null; // Resetear el input
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDelete = async (id) => {
    if (!window.confirm("¿Seguro que deseas eliminar este caso?")) return;
    try {
      if (window.api && window.api.deleteCase) {
        const success = await window.api.deleteCase(id);
        if (success) {
          setCases(cases.filter((c) => c.id !== id));
        }
      }
    } catch (error) {
      console.error("Error al eliminar:", error);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.title.trim()) return;

    try {
      const casePayload = {
        ...formData,
        tags: formData.tags
          .split(",")
          .map((t) => t.trim())
          .filter((t) => t !== ""),
      };

      if (editingId) {
        // Modo Edición
        if (window.api && window.api.updateCase) {
          const updatedCase = await window.api.updateCase({
            id: editingId,
            ...casePayload,
          });
          setCases(cases.map((c) => (c.id === editingId ? updatedCase : c)));
        }
      } else {
        // Modo Creación
        if (window.api && window.api.addCase) {
          const newCase = await window.api.addCase(casePayload);
          setCases([...cases, newCase]);
        }
      }
      handleCancelForm();
    } catch (err) {
      console.error("Error guardando caso:", err);
    }
  };

  const handleAddAssignee = async (e) => {
    e.preventDefault();
    if (!newAssigneeName.trim()) return;
    if (assignees.includes(newAssigneeName.trim())) {
      alert("El responsable ya existe");
      return;
    }

    const updated = [...assignees, newAssigneeName.trim()].sort();
    setAssignees(updated);
    if (window.api && window.api.saveAssignees)
      await window.api.saveAssignees(updated);
    setNewAssigneeName("");
  };

  const handleDeleteAssignee = async (name) => {
    if (
      !window.confirm(
        `¿Eliminar al responsable "${name}"? Los casos actuales no se modificarán, pero dejará de ser una opción.`,
      )
    )
      return;
    const updated = assignees.filter((a) => a !== name);
    setAssignees(updated);
    if (window.api && window.api.saveAssignees)
      await window.api.saveAssignees(updated);
  };

  const handleDragStart = (event) => {
    setActiveId(event.active.id);
  };

  const handleDragCancel = () => {
    setActiveId(null);
  };

  const handleDragEnd = async (event) => {
    const { active, over } = event;
    setActiveId(null); // Resetear al final del drag

    if (!over) return;

    const activeId = active.id.toString();
    const overId = over.id.toString();

    // Si el item se suelta sobre sí mismo o en un área no válida
    if (activeId === overId && !over.data.current?.isColumn) return;

    const activeCase = cases.find(c => c.id.toString() === activeId);
    
    // Determinar el contenedor de inicio y el de destino
    const sourceContainer = activeCase.status;
    // El destino puede ser una columna (droppable) o una tarjeta (sortable)
    const destinationContainer = over.data.current?.isColumn ? over.id : cases.find(c => c.id.toString() === overId)?.status;

    if (!destinationContainer) return;

    if (sourceContainer !== destinationContainer) {
      // --- MOVER A OTRA COLUMNA ---
      const updatedCase = { ...activeCase, status: destinationContainer };
      
      setCases(prevCases => {
        const newCases = prevCases.filter(c => c.id.toString() !== activeId);
        newCases.push(updatedCase);
        return newCases;
      });

      if (window.api && window.api.updateCase) {
        await window.api.updateCase(updatedCase);
      }

    } else {
      // --- REORDENAR EN LA MISMA COLUMNA ---
      const itemsInColumn = cases.filter(c => c.status === sourceContainer);
      const oldIndex = itemsInColumn.findIndex(c => c.id.toString() === activeId);
      const newIndex = itemsInColumn.findIndex(c => c.id.toString() === overId);

      if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return;

      // Reordenar solo los items de la columna afectada
      const reorderedItems = arrayMove(itemsInColumn, oldIndex, newIndex);
      
      setCases(prevCases => {
        // Quitar los items viejos de la columna
        const otherCases = prevCases.filter(c => c.status !== sourceContainer);
        // Crear un nuevo array con los items reordenados y los de las otras columnas
        const newCases = [...otherCases, ...reorderedItems];
        return newCases;
      });
      
      // Aquí podrías guardar el nuevo orden en el backend si fuera necesario
      // Por ahora, el cambio es solo en el frontend.
    }
  };

  // --------------------------------------------------------
  // LOGICA DE FILTRADO
  // --------------------------------------------------------

  // Extraer todos los tags unicos de los casos actuales
  const allTags = Array.from(
    new Set(cases.flatMap((c) => c.tags || [])),
  ).sort();

  // Aplicar filtros
  const filteredCases = cases.filter((c) => {
    if (selectedTag && (!c.tags || !c.tags.includes(selectedTag))) return false;
    if (selectedAssignee && c.assignee !== selectedAssignee) return false;
    if (selectedStatus && c.status !== selectedStatus) return false; // Nuevo filtro por estado
    return true;
  }).sort((a, b) => {
    const dateA = new Date(a.updatedAt);
    const dateB = new Date(b.updatedAt);
    if (sortOrder === 'oldest') {
      return dateA.getTime() - dateB.getTime();
    } else { // 'newest'
      return dateB.getTime() - dateA.getTime();
    }
  });

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col py-8 px-4 sm:px-6 lg:px-8 w-full max-w-[1600px] mx-auto print:bg-white print:p-0">
      <div className="w-full">
        {/* Cabecera (Oculta en impresión para centrarse en los datos) */}
        <div className="flex justify-between items-center mb-8 print:hidden">
          <h1 className="text-4xl font-black text-gray-900 tracking-tight">
            TABULA
          </h1>
          <div className="flex gap-3 items-center">
            {/* Botón de importar oculto tras un label amigable */}
            <label className="cursor-pointer bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 px-4 py-2 rounded-md text-sm font-medium transition-colors shadow-sm">
              📥 Importar JSON
              <input
                type="file"
                accept=".json"
                className="hidden"
                onChange={handleImport}
              />
            </label>

            <label className="cursor-pointer bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 px-4 py-2 rounded-md text-sm font-medium transition-colors shadow-sm">
              📥 Importar CSV
              <input
                type="file"
                accept=".csv"
                className="hidden"
                onChange={handleImportCsv}
              />
            </label>

            <button
              onClick={handleExport}
              className="bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 px-4 py-2 rounded-md text-sm font-medium transition-colors shadow-sm cursor-pointer"
            >
              📤 Exportar CSV
            </button>

            <button
              onClick={handleExportJson}
              className="bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 px-4 py-2 rounded-md text-sm font-medium transition-colors shadow-sm cursor-pointer"
            >
              📤 Exportar JSON
            </button>

            <button
              onClick={handlePrint}
              className="bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 px-4 py-2 rounded-md text-sm font-medium transition-colors shadow-sm cursor-pointer"
            >
              🖨️ Imprimir
            </button>

            <button
              onClick={() => {
                if (showForm) handleCancelForm();
                else setShowForm(true);
              }}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md text-sm font-medium transition-colors cursor-pointer shadow-sm ml-2"
            >
              {showForm
                ? editingId
                  ? "Cancelar Edición"
                  : "Cancelar"
                : "+ Nuevo Caso"}
            </button>
          </div>
          {exportMessage && (
            <p className="text-sm mt-2 text-center font-medium text-gray-600 print:hidden">
              {exportMessage}
            </p>
          )}
        </div>

        {/* Banner de impresión (Solo visible al imprimir) */}
        <div className="hidden print:block mb-8 border-b-2 border-gray-800 pb-4">
          <h1 className="text-3xl font-black text-black">
            TABULA - Reporte de Casos
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            Generado el {new Date().toLocaleDateString()} a las{" "}
            {new Date().toLocaleTimeString()}
          </p>
        </div>

        {/* MODAL / SECCION ABM DE RESPONSABLES (Oculto en Impresión) */}
        {showAssigneeManager && (
          <div className="bg-white p-6 rounded-lg shadow-md border border-gray-200 mb-8 print:hidden">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold">Gestión de Responsables</h2>
              <button
                onClick={() => setShowAssigneeManager(false)}
                className="text-gray-400 hover:text-gray-600 cursor-pointer text-sm font-medium"
              >
                ✕ Cerrar
              </button>
            </div>

            <form onSubmit={handleAddAssignee} className="flex gap-2 mb-4">
              <input
                type="text"
                required
                placeholder="Nombre del nuevo responsable..."
                className="flex-1 rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm px-3 py-2 border outline-none"
                value={newAssigneeName}
                onChange={(e) => setNewAssigneeName(e.target.value)}
              />
              <button
                type="submit"
                className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md text-sm font-medium transition-colors cursor-pointer"
              >
                Añadir
              </button>
            </form>

            <div className="flex flex-wrap gap-2">
              {assignees.map((a) => (
                <span
                  key={a}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-medium bg-gray-100 text-gray-800 border border-gray-200"
                >
                  👤 {a}
                  <button
                    type="button"
                    onClick={() => handleDeleteAssignee(a)}
                    className="text-gray-400 hover:text-red-600 cursor-pointer transition-colors bg-white rounded-full w-4 h-4 flex items-center justify-center font-bold text-xs ml-1"
                    title="Eliminar responsable"
                  >
                    ✕
                  </button>
                </span>
              ))}
              {assignees.length === 0 && (
                <p className="text-sm text-gray-500 italic">
                  No hay responsables definidos.
                </p>
              )}
            </div>
          </div>
        )}

        {showForm && (
          <div className="bg-white p-6 rounded-lg shadow-md border border-gray-200 mb-8 print:hidden">
            <h2 className="text-lg font-bold mb-4">
              {editingId ? "Editar Caso Existente" : "Agregar Nuevo Caso"}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Título
                </label>
                <input
                  type="text"
                  required
                  className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm px-3 py-2 border outline-none"
                  value={formData.title}
                  onChange={(e) =>
                    setFormData({ ...formData, title: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Descripción
                </label>
                <textarea
                  rows="3"
                  className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm px-3 py-2 border outline-none"
                  value={formData.description}
                  onChange={(e) =>
                    setFormData({ ...formData, description: e.target.value })
                  }
                ></textarea>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Etiquetas (separadas por coma)
                </label>
                <input
                  type="text"
                  placeholder="ej: bug, frontend, urgente"
                  className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm px-3 py-2 border outline-none text-gray-600"
                  value={formData.tags}
                  onChange={(e) =>
                    setFormData({ ...formData, tags: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Estado
                </label>
                <select
                  className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm px-3 py-2 border outline-none"
                  value={formData.status}
                  onChange={(e) =>
                    setFormData({ ...formData, status: e.target.value })
                  }
                >
                  <option value="abierto">Abierto</option>
                  <option value="en_progreso">En Progreso</option>
                  <option value="completado">Completado</option>
                </select>
              </div>
              <div>
                <div className="flex justify-between">
                  <label className="block text-sm font-medium text-gray-700">
                    Responsable
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowAssigneeManager(true)}
                    className="text-xs text-blue-600 hover:underline"
                  >
                    Modificar o Agregar lista de Responsables
                  </button>
                </div>
                <select
                  className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm px-3 py-2 border outline-none bg-white"
                  value={formData.assignee}
                  onChange={(e) =>
                    setFormData({ ...formData, assignee: e.target.value })
                  }
                >
                  <option value="">-- Sin Asignar --</option>
                  {assignees.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end pt-2 gap-3">
                <button
                  type="button"
                  onClick={handleCancelForm}
                  className="bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 px-4 py-2 rounded-md text-sm font-medium transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-md text-sm font-medium transition-colors cursor-pointer shadow-sm"
                >
                  {editingId ? "Guardar Cambios" : "Crear Caso"}
                </button>
              </div>
            </form>
          </div>
        )}

        {loading ? (
          <p className="text-center text-gray-500 mt-8">Cargando casos...</p>
        ) : (
          <>
            {/* Controles Principales (Filtros y Vistas) */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 bg-white p-3 rounded-lg shadow-sm border border-gray-200 print:hidden">
              {/* Filtros */}
              <div className="flex flex-wrap gap-2 sm:gap-4 items-center flex-1 w-full">
                <span className="text-sm font-medium text-gray-500 ml-1">
                  Filtros:
                </span>

                <select
                  value={selectedTag || ""}
                  onChange={(e) => setSelectedTag(e.target.value || null)}
                  className="text-sm border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 py-1.5 pl-3 pr-8 border bg-gray-50 outline-none"
                >
                  <option value="">Todas las Etiquetas</option>
                  {allTags.map((t) => (
                    <option key={t} value={t}>
                      #{t}
                    </option>
                  ))}
                </select>

                <select
                  value={selectedAssignee}
                  onChange={(e) => setSelectedAssignee(e.target.value)}
                  className="text-sm border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 py-1.5 pl-3 pr-8 border bg-gray-50 outline-none"
                >
                  <option value="">Todos los Responsables</option>
                  <option value="unassigned">-- Sin Asignar --</option>
                  {assignees.map((a) => (
                    <option key={a} value={a}>
                      👤 {a}
                    </option>
                  ))}
                </select>

                <select
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                  className="text-sm border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 py-1.5 pl-3 pr-8 border bg-gray-50 outline-none"
                >
                  <option value="newest">Más Reciente</option>
                  <option value="oldest">Más Antiguo</option>
                </select>

                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="text-sm border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 py-1.5 pl-3 pr-8 border bg-gray-50 outline-none"
                >
                  <option value="">Todos los Estados</option>
                  <option value="abierto">Abierto</option>
                  <option value="en_progreso">En Progreso</option>
                  <option value="completado">Completado</option>
                </select>

                {(selectedTag || selectedAssignee || selectedStatus) && (
                  <button
                    onClick={() => {
                      setSelectedTag(null);
                      setSelectedAssignee("");
                      setSelectedStatus(""); // Resetear el nuevo filtro de estado
                    }}
                    className="text-xs text-rose-600 hover:underline px-2 font-medium cursor-pointer"
                  >
                    Limpiar Filtros
                  </button>
                )}
              </div>

              {/* Selector de vistas */}
              <div className="flex shrink-0 gap-1 bg-gray-100 p-1 rounded-md border border-gray-200">
                <button
                  onClick={() => setViewMode("board")}
                  className={`px-4 py-1.5 text-sm font-medium rounded transition-colors cursor-pointer ${viewMode === "board" ? "bg-white text-blue-800 shadow-sm" : "text-gray-600 hover:bg-gray-200"}`}
                >
                  Kanban
                </button>
                <button
                  onClick={() => setViewMode("grid")}
                  className={`px-4 py-1.5 text-sm font-medium rounded transition-colors cursor-pointer ${viewMode === "grid" ? "bg-white text-blue-800 shadow-sm" : "text-gray-600 hover:bg-gray-200"}`}
                >
                  Mosaico
                </button>
                <button
                  onClick={() => setViewMode("list")}
                  className={`px-4 py-1.5 text-sm font-medium rounded transition-colors cursor-pointer ${viewMode === "list" ? "bg-white text-blue-800 shadow-sm" : "text-gray-600 hover:bg-gray-200"}`}
                >
                  Líneas
                </button>
              </div>
            </div>

            {filteredCases.length === 0 && cases.length > 0 && (
              <div className="bg-white shadow overflow-hidden sm:rounded-md border border-gray-200 p-8 text-center text-gray-500">
                No hay casos que coincidan con los filtros actuales.
              </div>
            )}

            {cases.length === 0 && (
              <div className="bg-white shadow overflow-hidden sm:rounded-md border border-gray-200 p-8 text-center text-gray-500">
                No hay casos cargados. Probá creando uno nuevo o importando.
              </div>
            )}

            {/* VISTA BOARD (KANBAN AGRUPADO) */}
            {viewMode === "board" && filteredCases.length > 0 && (
              <DndContext 
                onDragStart={handleDragStart}
                onDragEnd={handleDragEnd} 
                onDragCancel={handleDragCancel}
                collisionDetection={closestCorners}
              >
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start print:grid-cols-1 print:gap-8">
                  {["abierto", "en_progreso", "completado"].map((statusGroup) => {
                    const groupCases = filteredCases.filter(
                      (c) => c.status === statusGroup,
                    );
                    const statusNames = {
                      abierto: "Abiertos",
                      en_progreso: "En Progreso",
                      completado: "Completados",
                    };
                    const statusColors = {
                      abierto: "bg-red-50 border-red-200",
                      en_progreso: "bg-yellow-50 border-yellow-200",
                      completado: "bg-green-50 border-green-200",
                    };

                    // Durante la impresión si una columna está vacía se oculta para ahorrar papel
                    if (groupCases.length === 0)
                      return (
                        <div
                          key={statusGroup}
                          className={`rounded-xl border p-4 ${statusColors[statusGroup]} print:hidden`}
                        >
                          <h2 className="font-bold text-gray-700 text-sm mb-3 uppercase tracking-wider flex justify-between items-center">
                            {statusNames[statusGroup]}{" "}
                            <span className="bg-white text-gray-500 px-2 py-0.5 rounded-full text-xs shadow-sm">
                              0
                            </span>
                          </h2>
                          <p className="text-sm text-gray-400 text-center py-4">
                            No hay casos
                          </p>
                        </div>
                      );

                    return (
                      <DroppableColumn key={statusGroup} id={statusGroup}>
                        <div
                          className={`rounded-xl border p-4 ${statusColors[statusGroup]} print:break-inside-avoid print:bg-white print:border-gray-300`}
                        >
                          <h2 className="font-bold text-gray-700 text-sm mb-4 uppercase tracking-wider flex justify-between items-center border-b pb-2 print:border-black print:text-black">
                            {statusNames[statusGroup]}
                            <span className="bg-white text-gray-500 px-2 py-0.5 rounded-full text-xs shadow-sm print:border print:border-gray-200">
                              {groupCases.length}
                            </span>
                          </h2>
                          <div className="space-y-4 print:space-y-6">
                              <SortableContext items={groupCases.map(c => c.id.toString())} strategy={verticalListSortingStrategy}>
                                {groupCases.map((caso) => (
                                  <DraggableCaseCard key={caso.id} id={caso.id.toString()} isDragging={activeId === caso.id.toString()}>
                                    <CaseCard
                                      caso={caso}
                                      onEdit={() => handleEdit(caso)}
                                      onDelete={() => handleDelete(caso.id)}
                                      selectedTag={selectedTag}
                                      setSelectedTag={setSelectedTag}
                                      selectedAssignee={selectedAssignee}
                                      setSelectedAssignee={setSelectedAssignee}
                                    />
                                  </DraggableCaseCard>
                                ))}
                              </SortableContext>
                           </div>
                        </div>
                      </DroppableColumn>
                    );
                  })}
                </div>
                <DragOverlay>
                  {activeId ? 
                    <div style={{ transform: 'scale(1.03)', boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)' }}>
                      <CaseCard caso={cases.find(c => c.id.toString() === activeId)} />
                    </div>
                  : null}
                </DragOverlay>
              </DndContext>
            )}

            {/* VISTAS MOSAICO / LISTA (COMPARTEN EL MISMO CARD REUTILIZABLE o LISTA CLASICA) */}
            {viewMode === "grid" && filteredCases.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 print:grid-cols-2 print:gap-4">
                {filteredCases.map((caso) => (
                  <CaseCard
                    key={caso.id}
                    caso={caso}
                    onEdit={() => handleEdit(caso)}
                    onDelete={() => handleDelete(caso.id)}
                    selectedTag={selectedTag}
                    setSelectedTag={setSelectedTag}
                    selectedAssignee={selectedAssignee}
                    setSelectedAssignee={setSelectedAssignee}
                  />
                ))}
              </div>
            )}

            {/* VISTA LISTA */}
            {viewMode === "list" && filteredCases.length > 0 && (
              <div className="bg-white shadow overflow-hidden sm:rounded-md border border-gray-200">
                <ul className="divide-y divide-gray-200">
                  {filteredCases.map((caso) => (
                    <li
                      key={caso.id}
                      className="p-4 hover:bg-gray-50 transition-colors"
                    >
                      <div className="flex items-center justify-between">
                        <div className="truncate flex-1">
                          <div className="flex items-center text-sm gap-2">
                            <p className="font-semibold text-blue-700 truncate text-base">
                              {caso.title}
                            </p>
                            <span
                              className={`px-2 py-0.5 rounded text-xs font-medium ${caso.status === "abierto" ? "bg-red-100 text-red-800" : caso.status === "en_progreso" ? "bg-yellow-100 text-yellow-800" : "bg-green-100 text-green-800"}`}
                            >
                              {caso.status.replace("_", " ").toUpperCase()}
                            </span>
                          </div>
                          <div className="mt-2 text-sm text-gray-600">
                            {caso.description}
                          </div>
                          {((caso.tags && caso.tags.length > 0) ||
                            caso.assignee) && (
                            <div className="mt-2 flex flex-wrap gap-2 items-center">
                              {caso.assignee && (
                                <span
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedAssignee(
                                      selectedAssignee === caso.assignee
                                        ? ""
                                        : caso.assignee,
                                    );
                                  }}
                                  className={`text-xs font-medium px-2 py-0.5 rounded cursor-pointer transition-colors ${selectedAssignee === caso.assignee ? "bg-blue-100 text-blue-800 ring-1 ring-blue-300" : "bg-gray-100 text-gray-500 hover:bg-gray-200"}`}
                                >
                                  👤 {caso.assignee}
                                </span>
                              )}
                              {caso.tags &&
                                caso.tags.map((tag) => (
                                  <span
                                    key={tag}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedTag(
                                        selectedTag === tag ? null : tag,
                                      );
                                    }}
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium cursor-pointer transition-colors border ${selectedTag === tag ? "bg-indigo-100 text-indigo-800 border-indigo-300 shadow-sm" : "bg-gray-200 text-gray-700 border-gray-300 hover:bg-gray-300"}`}
                                  >
                                    #{tag}
                                  </span>
                                ))}
                            </div>
                          )}
                        </div>

                        <div className="ml-4 flex-shrink-0 flex flex-col items-end gap-2">
                          <TimeSinceBadge updatedAt={caso.updatedAt} />
                          <div className="flex gap-2.5 mt-1">
                            <button
                              onClick={() => handleEdit(caso)}
                              title="Abrir y Editar"
                              className="inline-flex items-center px-3 py-1 border border-gray-300 shadow-sm text-xs font-medium rounded text-gray-700 bg-white hover:bg-gray-50 transition-colors cursor-pointer"
                            >
                              ✏️ Editar
                            </button>
                            <button
                              onClick={() => handleDelete(caso.id)}
                              title="Eliminar"
                              className="inline-flex items-center px-3 py-1 border border-rose-200 shadow-sm text-xs font-medium rounded text-rose-700 bg-rose-50 hover:bg-rose-100 transition-colors cursor-pointer"
                            >
                              ❌
                            </button>
                          </div>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}

        <div className="mt-8 text-center text-sm text-gray-400 print:hidden">
          <p>La vista se actualiza automáticamente cada 30 segundos.</p>
        </div>
      </div>
    </div>
  );
}

// Componente para hacer la tarjeta de caso arrastrable y ordenable
const DraggableCaseCard = ({ id, children, isDragging }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id: id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1, // Ocultar el original mientras se arrastra
    zIndex: isDragging ? 0 : 'auto',
  };

  return (
    <div ref={setNodeRef} style={style} {...attributes}>
      {React.cloneElement(children, { dragHandleListeners: listeners })}
    </div>
  );
};

// Componente para hacer la columna de estado soltable
const DroppableColumn = ({ id, children }) => {
  const { setNodeRef } = useDroppable({
    id: id,
    data: {
      isColumn: true, // Identificador para saber que es una columna
    }
  });

  return (
    <div ref={setNodeRef}>
      {children}
    </div>
  );
};

// Subcomponente reutilizable para la tarjeta
const CaseCard = ({
  caso,
  onEdit,
  onDelete,
  selectedTag,
  setSelectedTag,
  selectedAssignee,
  setSelectedAssignee,
  dragHandleListeners // Listeners para el handle de arrastre
}) => (
  <div className="bg-white rounded-xl shadow-sm border border-gray-200 hover:shadow-md transition-shadow overflow-hidden flex flex-col h-full print:border-2 print:border-gray-800 print:shadow-none print:break-inside-avoid">
    <div className="p-4 flex-1 flex flex-col">
      <div className="flex justify-between items-start mb-2">
        <h3 className="font-bold text-gray-900 leading-tight break-words print:text-black print:text-lg">
          {caso?.title}
        </h3>
        <div {...dragHandleListeners} className="cursor-grab text-gray-400 hover:text-gray-600 p-1 -mr-2 -mt-1">
            ⠿
        </div>
      </div>

      <div className="mb-3 flex justify-between items-center">
        <span
          className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase ${caso?.status === "abierto" ? "bg-red-100 text-red-800 border-red-200 print:border-gray-400 print:text-black print:bg-white" : caso?.status === "en_progreso" ? "bg-yellow-100 text-yellow-800 border-yellow-200 print:border-gray-400 print:text-black print:bg-white" : caso?.status === "completado" ? "bg-green-100 text-green-800 border-green-200 print:border-gray-400 print:text-black print:bg-white" : ""} border`}
        >
          {caso?.status.replace("_", " ")}
        </span>
        {caso?.assignee && (
          <span
            onClick={(e) => {
              e.stopPropagation();
              setSelectedAssignee(
                selectedAssignee === caso?.assignee ? "" : caso?.assignee,
              );
            }}
            className={`text-xs font-medium truncate max-w-[150px] print:text-black print:font-bold px-1.5 py-0.5 rounded cursor-pointer transition-colors ${selectedAssignee === caso?.assignee ? "bg-blue-100 text-blue-800 ring-1 ring-blue-300" : "text-gray-500 hover:bg-gray-100"}`}
            title={caso?.assignee}
          >
            👤 {caso?.assignee}
          </span>
        )}
      </div>

      <p className="text-gray-600 text-sm mb-4 flex-1 whitespace-pre-line print:text-black print:text-base">
        {caso?.description}
      </p>

      {caso?.tags && caso?.tags.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-4 mt-auto">
          {caso?.tags.map((tag) => (
            <span
              key={tag}
              onClick={(e) => {
                e.stopPropagation();
                setSelectedTag(selectedTag === tag ? null : tag);
              }}
              className={`inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-medium print:border-dashed print:border-gray-400 print:bg-white print:text-gray-800 cursor-pointer border transition-colors ${selectedTag === tag ? "bg-indigo-100 text-indigo-800 border-indigo-300 shadow-sm" : "bg-indigo-50 text-indigo-700 border-indigo-100 hover:bg-indigo-100"}`}
            >
              #{tag}
            </span>
          ))}
        </div>
      )}

      <div className="mt-auto pt-3 border-t border-gray-100 flex justify-between items-center print:border-gray-300">
        <TimeSinceBadge updatedAt={caso?.updatedAt} />
        <div className="flex gap-1 print:hidden">
          <button
            onClick={onEdit}
            className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors cursor-pointer"
            title="Editar Caso"
          >
            ✏️
          </button>
          <button
            onClick={onDelete}
            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
            title="Eliminar Caso"
          >
            ❌
          </button>
        </div>
      </div>
    </div>
  </div>
);

export default App;

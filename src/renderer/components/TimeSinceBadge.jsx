import React, { useState, useEffect } from "react";

// Función auxiliar para calcular el tiempo transcurrido
const getTimeSince = (dateString) => {
  const now = new Date();
  const date = new Date(dateString);
  const seconds = Math.floor((now - date) / 1000);

  let interval = seconds / 31536000;
  if (interval > 1) return `hace ${Math.floor(interval)} años`;

  interval = seconds / 2592000;
  if (interval > 1) return `hace ${Math.floor(interval)} meses`;

  interval = seconds / 86400;
  if (interval > 1) return `hace ${Math.floor(interval)} días`;

  interval = seconds / 3600;
  if (interval >= 1) return `hace ${Math.floor(interval)} horas`;

  interval = seconds / 60;
  if (interval >= 1) return `hace ${Math.floor(interval)} min`;

  return "hace segundos";
};

// Función auxiliar para obtener la clase de color basada en la antigüedad
const getColorClass = (dateString) => {
  const now = new Date();
  const date = new Date(dateString);
  const hours = (now - date) / (1000 * 60 * 60);

  if (hours < 1) return "bg-emerald-100 text-emerald-800 border-emerald-200"; // Menos de 1 hora
  if (hours < 24) return "bg-amber-100 text-amber-800 border-amber-200"; // Menos de 24 horas
  return "bg-rose-100 text-rose-800 border-rose-200"; // Más de 24 horas
};

const TimeSinceBadge = ({ updatedAt }) => {
  const [timeText, setTimeText] = useState(getTimeSince(updatedAt));
  const [colorClass, setColorClass] = useState(getColorClass(updatedAt));

  useEffect(() => {
    // Actualización inicial
    setTimeText(getTimeSince(updatedAt));
    setColorClass(getColorClass(updatedAt));

    // Configurar intervalo para actualizar cada 30 segundos
    const intervalId = setInterval(() => {
      setTimeText(getTimeSince(updatedAt));
      setColorClass(getColorClass(updatedAt));
    }, 30000);

    // Limpiar intervalo al desmontar el componente
    return () => clearInterval(intervalId);
  }, [updatedAt]);

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border sm:text-sm sm:px-3 sm:py-1 transition-colors duration-300 ${colorClass}`}
    >
      {timeText}
    </span>
  );
};

export default TimeSinceBadge;

"use client";

import { useState } from "react";
import { FormularioReserva } from "@/components/FormularioReserva";

interface HeaderProps {
  verHuespedes: boolean;
  setVerHuespedes: (v: boolean) => void;
  soloOcupadas: boolean;
  setSoloOcupadas: (v: boolean) => void;
  usuarioNombre: string;
  cantidadHuespedes: number;
  onConfigClick: () => void;
  onHistorialesClick?: () => void;
  onRegistrosClick?: () => void;
  onReservasClick?: () => void;
  onReservaCreada?: () => void;
  // Props opcionales para buscador y filtro de disponibilidad
  busquedaHab?: string;
  setBusquedaHab?: (val: string) => void;
  filtroEstadoHab?: string;
  setFiltroEstadoHab?: (val: string) => void;
  totalHabitaciones?: number;
  habitacionesLibresCount?: number;
  habitaciones?: any[];
  fechaDisponibilidad?: string;
  setFechaDisponibilidad?: (val: string) => void;
}

const ESTADOS_OCUPADOS = new Set([
  "o",
  "ocupada",
  "reserva",
  "ingreso",
  "permanente",
  "alquiler",
  "admin",
]);

function esHabLibreYLista(h: any): boolean {
  const estadoActual = String(h?.estado_actual ?? h?.estado ?? "")
    .trim()
    .toLowerCase();
  const estadoLimpieza = String(h?.estado_limpieza ?? h?.limpieza ?? "")
    .trim()
    .toLowerCase();

  const tieneHospedajeActivo =
    Boolean(h?.hospedaje_activo) ||
    estadoLimpieza === "lo" ||
    estadoActual === "ingreso";

  const estaLibre = estadoActual === "l" || estadoActual === "libre";
  const estaOcupada =
    ESTADOS_OCUPADOS.has(estadoActual) || tieneHospedajeActivo;
  const estaSucia =
    estadoActual === "sucio" ||
    estadoActual === "s" ||
    estadoLimpieza === "sucio" ||
    estadoLimpieza === "sucia" ||
    estadoLimpieza.includes("suci") ||
    estadoLimpieza.includes("por limpiar") ||
    estadoLimpieza.includes("pendiente");

  return estaLibre && !estaOcupada && !estaSucia;
}

export function DashboardHeader({
  verHuespedes,
  setVerHuespedes,
  soloOcupadas,
  setSoloOcupadas,
  usuarioNombre,
  cantidadHuespedes,
  onConfigClick,
  onReservaCreada,
  busquedaHab = "",
  setBusquedaHab,
  filtroEstadoHab = "todas",
  setFiltroEstadoHab,
  totalHabitaciones,
  habitacionesLibresCount,
  habitaciones,
  fechaDisponibilidad,
  setFechaDisponibilidad,
}: HeaderProps) {
  const [mostrarFormularioReserva, setMostrarFormularioReserva] = useState(false);

  const fechaHoy =
    fechaDisponibilidad || new Date().toLocaleDateString("en-CA");

  const libresCalculadas = Array.isArray(habitaciones)
    ? habitaciones.filter(esHabLibreYLista).length
    : habitacionesLibresCount;

  const totalCalculado = Array.isArray(habitaciones)
    ? habitaciones.length
    : totalHabitaciones;

  return (
    <div className="mb-8 space-y-4">
      {/* Cabecera superior con título y botones  principales */}
      <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4">
        <div className="flex flex-col">
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
            RECEPCIÓN • MAPA · Hotel Manhattan • {usuarioNombre}
          </p>
          <h1 className="text-xl sm:text-2xl font-black text-slate-800 uppercase tracking-tighter">
            {verHuespedes
              ? "Directorio de Alojados"
              : soloOcupadas
                ? "Gestión de Salidas (Check-out)"
                : "Habitaciones"}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Selecciona una habitación para registrar un ingreso, gestionar una
            salida o consultar su estado.
          </p>
        </div>

        {/* Botones de acción */}
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap w-full xl:w-auto justify-start xl:justify-end">
          {/* Botón Alojados */}
          <button
            type="button"
            onClick={() => {
              setVerHuespedes(!verHuespedes);
              if (soloOcupadas) setSoloOcupadas(false);
            }}
            className={`flex items-center gap-2 px-3 sm:px-4 py-2 rounded-2xl shadow-sm border transition-all cursor-pointer ${
              verHuespedes
                ? "bg-slate-900 text-white border-slate-900 shadow-lg"
                : "bg-white text-slate-800 border-slate-200 hover:bg-slate-50"
            }`}
          >
            <span className="text-sm sm:text-base">👥</span>
            <div className="text-left">
              <p className="text-[9px] font-black uppercase leading-none tracking-tighter text-slate-400">
                Alojados
              </p>
              <p className="text-xs sm:text-sm font-black whitespace-nowrap">
                {cantidadHuespedes} huespedes
              </p>
            </div>
          </button>

          {/* Botón Habitaciones (Configuración / Directorio) */}
          <button
            type="button"
            onClick={onConfigClick}
            className="flex items-center gap-2 bg-white py-2 px-3 sm:px-4 rounded-2xl shadow-sm border border-slate-100 hover:bg-slate-50 transition-all cursor-pointer"
          >
            <div className="bg-orange-50 p-1 rounded-lg text-xs">⚙️</div>
            <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-slate-700 whitespace-nowrap">
              Habitaciones
            </span>
          </button>

          {/* Botón + Nueva Reserva: abre directamente el formulario */}
          <button
            type="button"
            onClick={() => setMostrarFormularioReserva(true)}
            className="flex items-center gap-2 bg-blue-600 py-2 px-3 sm:px-4 rounded-2xl shadow-sm border border-blue-600 hover:bg-blue-700 transition-all cursor-pointer"
          >
            <div className="bg-white/15 p-1 rounded-lg text-xs">📅</div>
            <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-white whitespace-nowrap">
              + Nueva Reserva
            </span>
          </button>
        </div>
      </div>

      {/* Barra de disponibilidad + filtro de estado + buscador de habitación */}
      {!verHuespedes && (setBusquedaHab || setFiltroEstadoHab) && (
        <div className="bg-white border border-slate-200/90 rounded-2xl px-4 py-3 shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <span className="font-bold text-slate-700">Disponibilidad para</span>
            <input
              type="date"
              value={fechaHoy}
              onChange={(e) =>
                setFechaDisponibilidad && setFechaDisponibilidad(e.target.value)
              }
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 bg-white focus:outline-none focus:border-blue-500"
            />
            {typeof libresCalculadas === "number" &&
              typeof totalCalculado === "number" && (
                <span className="text-xs font-medium text-slate-500">
                  <strong className="font-black text-blue-600">
                    {libresCalculadas}
                  </strong>{" "}
                  libres de {totalCalculado}
                </span>
              )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {setFiltroEstadoHab && (
              <div className="flex items-center gap-1.5">
                <label
                  htmlFor="filtro-estado-hab"
                  className="text-xs font-bold text-slate-500 whitespace-nowrap"
                >
                  Mostrar
                </label>
                <select
                  id="filtro-estado-hab"
                  value={filtroEstadoHab}
                  onChange={(e) => setFiltroEstadoHab(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="todas">Todas</option>
                  <option value="libres">Libres</option>
                  <option value="ocupadas">Ocupadas</option>
                  <option value="reservas">Reservas</option>
                  <option value="sucias">Sucias</option>
                </select>
              </div>
            )}

            {setBusquedaHab && (
              <div className="relative flex-1 sm:flex-initial min-w-[180px]">
                <input
                  type="text"
                  value={busquedaHab}
                  onChange={(e) => setBusquedaHab(e.target.value)}
                  placeholder="Buscar habitación..."
                  className="w-full px-3.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
                />
                {busquedaHab && (
                  <button
                    type="button"
                    onClick={() => setBusquedaHab("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold"
                    title="Limpiar búsqueda"
                  >
                    ✕
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Formulario rápido de reservas */}
      {mostrarFormularioReserva && (
        <FormularioReserva
          fechaInicial={fechaHoy}
          onBack={() => setMostrarFormularioReserva(false)}
          onCreated={() => {
            onReservaCreada?.();
          }}
        />
      )}
    </div>
  );
}

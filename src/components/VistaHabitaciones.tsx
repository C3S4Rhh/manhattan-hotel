"use client";

import { useCallback, useMemo, useState } from "react";
import { HabitacionCard } from "./HabitacionCard";
import { DashboardHeader } from "./DashboardHeader";
import { PanelHuespedesActivos } from "./PanelHuespedesActivos";

interface VistaHabitacionesProps {
  habitacionesFiltradas: any[];
  clientes?: any[];
  usuarioNombre: string;
  cantidadHuespedes: number;
  cajaAbierta: boolean;
  verHuespedes: boolean;
  setVerHuespedes: (val: boolean) => void;
  soloOcupadas: boolean;
  setSoloOcupadas: (val: boolean) => void;
  refrescarHuespedes: () => void;
  manejarSeleccion: (hab: any) => void;
  onConfigClick: () => void;
  onHistorialesClick: () => void;
  onRegistrosClick: () => void;
  onReservasClick: () => void;
}

function esOcupadaHab(hab: any): boolean {
  const raw = String(hab?.estado_actual ?? "L").trim().toLowerCase();
  return (
    raw === "o" ||
    raw === "ocupada" ||
    raw === "alquiler" ||
    raw === "admin" ||
    raw === "ingreso" ||
    raw === "permanente"
  );
}

function esSuciaHab(hab: any): boolean {
  const limp = String(hab?.estado_limpieza ?? "").trim().toLowerCase();
  const est = String(hab?.estado_actual ?? "").trim().toLowerCase();
  return (
    est === "sucio" ||
    limp.includes("suci") ||
    limp.includes("s-12") ||
    limp.includes("por limpiar")
  );
}

function reservaAplicaEnFecha(reserva: any, fechaIso: string): boolean {
  if (!reserva || !fechaIso) return false;
  const inicio = String(reserva.fecha_inicio || reserva.fecha || "").slice(0, 10);
  if (!inicio) return false;
  const fin = String(reserva.fecha_fin || inicio).slice(0, 10);
  return fechaIso >= inicio && fechaIso <= fin;
}

export function VistaHabitaciones({
  habitacionesFiltradas,
  clientes,
  usuarioNombre,
  cantidadHuespedes,
  cajaAbierta,
  verHuespedes,
  setVerHuespedes,
  soloOcupadas,
  setSoloOcupadas,
  refrescarHuespedes,
  manejarSeleccion,
  onConfigClick,
  onHistorialesClick,
  onRegistrosClick,
  onReservasClick,
  
}: VistaHabitacionesProps) {
  const [busquedaHab, setBusquedaHab] = useState("");
  const [filtroEstadoHab, setFiltroEstadoHab] = useState("todas");
  const [fechaDisponibilidad, setFechaDisponibilidad] = useState(
    new Date().toLocaleDateString("en-CA")
  );
  const [reservasPorHab, setReservasPorHab] = useState<Record<string, any>>({});

  const handleReservaDetectada = useCallback((habId: string, reserva: any | null) => {
    if (!habId) return;
    setReservasPorHab((prev) => {
      const actual = prev[habId];
      const nuevoId = reserva?.id ?? null;
      const actualId = actual?.id ?? null;
      const nuevoFecha = reserva?.fecha_inicio ?? null;
      const actualFecha = actual?.fecha_inicio ?? null;
      if (actualId === nuevoId && actualFecha === nuevoFecha) {
        return prev;
      }
      return {
        ...prev,
        [habId]: reserva,
      };
    });
  }, []);

  const libresCount = useMemo(
    () =>
      habitacionesFiltradas.filter((h) => !esOcupadaHab(h) && !esSuciaHab(h))
        .length,
    [habitacionesFiltradas]
  );

  const habitacionesMostradas = useMemo(() => {
    const q = busquedaHab.trim().toLowerCase();

    return habitacionesFiltradas.filter((hab) => {
      const ocupada = esOcupadaHab(hab);
      const sucia = esSuciaHab(hab);
      const estadoRaw = String(hab?.estado_actual ?? "").trim().toLowerCase();
      const reservaDirecta =
        hab?.reserva_proxima ?? hab?.reserva_activa ?? hab?.reserva ?? null;
      const reservaDetectada = reservasPorHab[String(hab?.id ?? "")];
      const reservaHab = reservaDetectada !== undefined ? reservaDetectada : reservaDirecta;

      const tieneReservaEnFecha =
        estadoRaw === "reserva" ||
        reservaAplicaEnFecha(reservaHab, fechaDisponibilidad);

      if (filtroEstadoHab === "libres" && (ocupada || sucia)) return false;
      if (filtroEstadoHab === "ocupadas" && !ocupada) return false;
      if (filtroEstadoHab === "reservas" && !tieneReservaEnFecha) return false;
      if (filtroEstadoHab === "sucias" && !sucia) return false;

      
      if (!q) return true;
      const numStr = String(hab?.numero ?? "").toLowerCase();
      const tipoStr = String(hab?.tipo ?? "").toLowerCase();
      const estadoStr = ocupada
        ? "ocupada"
        : tieneReservaEnFecha
          ? "reserva"
          : sucia
            ? "sucia"
            : "libre";
      return (
        numStr.includes(q) || tipoStr.includes(q) || estadoStr.includes(q)
      );
    });
  }, [
    habitacionesFiltradas,
    busquedaHab,
    filtroEstadoHab,
    reservasPorHab,
    fechaDisponibilidad,
  ]);

  if (verHuespedes) {
    return (
      <PanelHuespedesActivos
        habitaciones={habitacionesFiltradas}
        clientes={clientes}
        soloOcupadas={soloOcupadas}
        setSoloOcupadas={setSoloOcupadas}
        setVerHuespedes={setVerHuespedes}
        onHistorialesClick={onHistorialesClick}
        onSeleccionarHabitacion={(hab) => {
          if (!cajaAbierta) {
            alert("Debes abrir caja primero");
            return;
          }
          setVerHuespedes(false);
          manejarSeleccion(hab);
        }}
        onVolverHabitaciones={() => setVerHuespedes(false)}
      />
    );
  }

  return (
    <>
      <DashboardHeader
        verHuespedes={verHuespedes}
        setVerHuespedes={(val) => {
          setVerHuespedes(val);
          if (val) refrescarHuespedes();
        }}
        soloOcupadas={soloOcupadas}
        setSoloOcupadas={setSoloOcupadas}
        usuarioNombre={usuarioNombre}
        cantidadHuespedes={cantidadHuespedes}
        onConfigClick={onConfigClick}
        onHistorialesClick={onHistorialesClick}
        onRegistrosClick={onRegistrosClick}
        onReservasClick={onReservasClick}
        busquedaHab={busquedaHab}
        setBusquedaHab={setBusquedaHab}
        filtroEstadoHab={filtroEstadoHab}
        setFiltroEstadoHab={setFiltroEstadoHab}
        totalHabitaciones={habitacionesFiltradas.length}
        habitacionesLibresCount={libresCount}
        fechaDisponibilidad={fechaDisponibilidad}
        setFechaDisponibilidad={setFechaDisponibilidad}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-6 w-full">
        {habitacionesMostradas.map((hab) => (
          <HabitacionCard
            key={hab.id}
            hab={hab}
            fechaReferencia={fechaDisponibilidad}
            onReservaDetectada={(res) =>
              handleReservaDetectada(String(hab?.id ?? ""), res)
            }
            onSelect={(h) => {
              if (!cajaAbierta) {
                alert("Debes abrir caja primero");
                return;
              }
              manejarSeleccion(h);
            }}
            cajaAbierta={cajaAbierta}
          />
        ))}
      </div>

      {habitacionesMostradas.length === 0 && (
        <div className="text-center py-20 bg-white rounded-3xl border-2 border-dashed border-slate-200 text-slate-400 font-bold">
          {busquedaHab.trim() || filtroEstadoHab !== "todas"
            ? "No se encontraron habitaciones con ese filtro o búsqueda."
            : soloOcupadas
              ? "No hay habitaciones ocupadas en este momento."
              : "No hay habitaciones para mostrar."}
        </div>
      )}
    </>
  );
}

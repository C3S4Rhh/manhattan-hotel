"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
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

const ESTADOS_RESERVA_CERRADOS = new Set([
  "cancelada",
  "anulada",
  "alojada",
  "ocupada",
  "checkin_realizado",
  "finalizada",
]);

function sumarDiasIso(iso: string, dias: number): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(y, m - 1, d + dias);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(
    dt.getDate(),
  ).padStart(2, "0")}`;
}

function norm(v: unknown): string {
  return String(v ?? "").trim();
}

function esOcupadaHab(hab: any): boolean {
  const raw = norm(hab?.estado_actual ?? "L").toLowerCase();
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
  const limp = norm(hab?.estado_limpieza ?? "").toLowerCase();
  const est = norm(hab?.estado_actual ?? "").toLowerCase();
  return (
    est === "sucio" ||
    limp.includes("suci") ||
    limp.includes("s-12") ||
    limp.includes("por limpiar")
  );
}

function extraerRefsHabitacionReserva(reserva: any): {
  ids: Set<string>;
  numeros: Set<string>;
} {
  const ids = new Set<string>();
  const numeros = new Set<string>();

  const candidatesId = [
    reserva?.id_habitacion,
    reserva?.habitacion_id,
    reserva?.habitaciones?.id,
  ];
  for (const c of candidatesId) {
    const v = norm(c);
    if (v) ids.add(v);
  }

  const candidatesNum = [
    reserva?.nro_habitacion,
    reserva?.habitacion_numero,
    reserva?.numero_habitacion,
    reserva?.habitaciones?.numero,
  ];
  for (const c of candidatesNum) {
    const v = norm(c);
    if (v) numeros.add(v);
  }

  const arraysIds = [
    reserva?.habitaciones_ids,
    reserva?.habitacion_ids,
    reserva?.ids_habitaciones,
  ];
  for (const arr of arraysIds) {
    if (Array.isArray(arr)) {
      for (const item of arr) {
        const v = norm(item);
        if (v) ids.add(v);
      }
    }
  }

  const arraysNums = [
    reserva?.habitaciones_numeros,
    reserva?.nro_habitaciones,
    reserva?.numeros_habitacion,
  ];
  for (const arr of arraysNums) {
    if (Array.isArray(arr)) {
      for (const item of arr) {
        const v = norm(item);
        if (v) numeros.add(v);
      }
    }
  }

  return { ids, numeros };
}

function mismaHabitacionReserva(hab: any, reserva: any): boolean {
  const habId = norm(hab?.id);
  const habNum = norm(hab?.numero);
  const refs = extraerRefsHabitacionReserva(reserva);

  return (
    (habId !== "" && refs.ids.has(habId)) ||
    (habNum !== "" && refs.numeros.has(habNum))
  );
}

function reservaAplicaEnFecha(reserva: any, fechaIso: string): boolean {
  if (!reserva || !fechaIso) return false;
  const estado = norm(reserva.estado).toLowerCase();
  if (ESTADOS_RESERVA_CERRADOS.has(estado)) return false;

  const inicio = norm(reserva.fecha_inicio || reserva.fecha).slice(0, 10);
  if (!inicio) return false;
  const fin = norm(reserva.fecha_fin || inicio).slice(0, 10);

  // Cubre el día consultado (rango [inicio, fin) o mismo día) o próxima en 0..2 días
  const cubreFecha =
    fin > inicio ? fechaIso >= inicio && fechaIso < fin : fechaIso === inicio;
  const limiteProximo = sumarDiasIso(fechaIso, 2);
  const esProxima = inicio >= fechaIso && inicio <= limiteProximo;

  return cubreFecha || esProxima;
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
    new Date().toLocaleDateString("en-CA"),
  );
  const [reservas, setReservas] = useState<any[]>([]);
  const [reservasPorHab, setReservasPorHab] = useState<Record<string, any>>(
    {},
  );

  useEffect(() => {
    let activo = true;

    const cargarReservas = async () => {
      const limiteHasta = sumarDiasIso(fechaDisponibilidad, 2);

      // Intento principal con join; si falla por FK/RLS, fallback a select("*")
      let rows: any[] = [];
      const resJoin = await supabase
        .from("reservas")
        .select("*, habitaciones(id, numero)")
        .lte("fecha_inicio", limiteHasta)
        .order("fecha_inicio", { ascending: true });

      if (!resJoin.error && Array.isArray(resJoin.data)) {
        rows = resJoin.data;
      } else {
        const resSimple = await supabase
          .from("reservas")
          .select("*")
          .lte("fecha_inicio", limiteHasta)
          .order("fecha_inicio", { ascending: true });

        if (resSimple.error) {
          console.error("Error cargando reservas para vista:", resSimple.error);
          return;
        }
        rows = resSimple.data || [];
      }

      if (!activo) return;

      const filtradas = rows.filter((r) => {
        const estado = norm(r?.estado).toLowerCase();
        if (ESTADOS_RESERVA_CERRADOS.has(estado)) return false;
        const fin = norm(r?.fecha_fin || r?.fecha_inicio || "").slice(0, 10);
        return fin >= fechaDisponibilidad;
      });

      setReservas(filtradas);
    };

    cargarReservas();
    return () => {
      activo = false;
    };
  }, [fechaDisponibilidad]);

  const handleReservaDetectada = useCallback(
    (habId: string, reserva: any | null) => {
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
    },
    [],
  );

  const reservasExternasActivas = useMemo(
    () => reservas.filter((r) => reservaAplicaEnFecha(r, fechaDisponibilidad)),
    [reservas, fechaDisponibilidad],
  );

  const libresCount = useMemo(
    () =>
      habitacionesFiltradas.filter((h) => !esOcupadaHab(h) && !esSuciaHab(h))
        .length,
    [habitacionesFiltradas],
  );

  const habitacionesMostradas = useMemo(() => {
    const q = busquedaHab.trim().toLowerCase();

    return habitacionesFiltradas.filter((hab) => {
      const ocupada = esOcupadaHab(hab);
      const sucia = esSuciaHab(hab);
      const estadoRaw = norm(hab?.estado_actual).toLowerCase();

      const reservaDesdeLista =
        reservasExternasActivas.find((r) => mismaHabitacionReserva(hab, r)) ??
        null;
      const reservaDirecta =
        hab?.reserva_proxima ?? hab?.reserva_activa ?? hab?.reserva ?? null;
      const reservaDetectada = reservasPorHab[norm(hab?.id)];
      const reservaHab =
        reservaDesdeLista ??
        (reservaDetectada !== undefined ? reservaDetectada : reservaDirecta);

      const tieneReservaEnFecha =
        Boolean(reservaDesdeLista) ||
        estadoRaw === "reserva" ||
        reservaAplicaEnFecha(reservaHab, fechaDisponibilidad);

      if (filtroEstadoHab === "libres" && (ocupada || sucia)) return false;
      if (filtroEstadoHab === "ocupadas" && !ocupada) return false;
      if (filtroEstadoHab === "reservas" && !tieneReservaEnFecha) return false;
      if (filtroEstadoHab === "sucias" && !sucia) return false;

      if (!q) return true;
      const numStr = norm(hab?.numero).toLowerCase();
      const tipoStr = norm(hab?.tipo).toLowerCase();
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
    reservasExternasActivas,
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
            reservasExternas={reservasExternasActivas}
            onReservaDetectada={(res) =>
              handleReservaDetectada(norm(hab?.id), res)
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

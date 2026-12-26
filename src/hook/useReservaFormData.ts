"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import {
  displayToIso,
  sumarDiasIso,
  haySolapamientoRango,
  calcularDiasReserva,
} from "@/utils/fechasReserva";


interface UseReservaFormDataParams {
  arrivalDisplay: string;
  departureDisplay: string;
  fechaInicioFallback: string;
  fechaFinFallback: string;
  modoHora: "unknown" | "known";
  horaLlegada: string;
  reservaEditarId?: string | number | null;
  idsHabitaciones: string[];
  setIdsHabitaciones: (updater: (prev: string[]) => string[]) => void;
}

export function useReservaFormData({
  arrivalDisplay,
  departureDisplay,
  fechaInicioFallback,
  fechaFinFallback,
  modoHora,
  horaLlegada,
  reservaEditarId,
  idsHabitaciones,
  setIdsHabitaciones,
}: UseReservaFormDataParams) {
  const [habitaciones, setHabitaciones] = useState<any[]>([]);
  const [todasLasReservas, setTodasLasReservas] = useState<any[]>([]);
  const [hospedajesActivos, setHospedajesActivos] = useState<any[]>([]);
  const [usuarioActual, setUsuarioActual] = useState("Administrador");
  const [adelantosManuales, setAdelantosManuales] = useState<
    Record<string, number>
  >({});

  useEffect(() => {
    let activo = true;
    (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (session?.user && activo) {
        let nombre =
          session.user.user_metadata?.nombre ||
          session.user.email ||
          "Administrador";

        const { data: perfil } = await supabase
          .from("usuarios")
          .select("nombre")
          .eq("id", session.user.id)
          .single();

        if (perfil?.nombre) nombre = perfil.nombre;
        setUsuarioActual(nombre);
      }

      const [{ data: habs }, { data: res }, { data: hosp }] = await Promise.all([
        supabase.from("habitaciones").select("*").order("numero"),
        supabase
          .from("reservas")
          .select("*, habitaciones(id, numero)")
          .neq("estado", "cancelada")
          .neq("estado", "anulada"),
        supabase
          .from("hospedajes")
          .select("*, habitaciones(id, numero)")
          .eq("estado", "activo"),
      ]);

      if (!activo) return;
      setHabitaciones(habs || []);
      setTodasLasReservas(res || []);
      setHospedajesActivos(hosp || []);
    })();

    return () => {
      activo = false;
    };
  }, []);

  useEffect(() => {
    setAdelantosManuales((prev) => {
      const next: Record<string, number> = {};
      for (const id of idsHabitaciones) {
        next[id] = Math.max(0, Number(prev[id]) || 0);
      }
      return next;
    });
  }, [idsHabitaciones]);

  const rangoActivo = useMemo(
    () => ({
      inicio: displayToIso(arrivalDisplay) || fechaInicioFallback,
      fin: displayToIso(departureDisplay) || fechaFinFallback,
    }),
    [arrivalDisplay, departureDisplay, fechaInicioFallback, fechaFinFallback]
  );

  const getEstadoHabitacion = useCallback(
    (hab: any) => {
      const { inicio: inicioSel, fin: finSel } = rangoActivo;

      if (hab.estado_actual === "admin" || hab.estado_actual === "alquiler") {
        return { label: hab.estado_actual.toUpperCase(), disponible: false };
      }

      const hospOcupado = hospedajesActivos.find((h) => {
        if (String(h.id_habitacion) !== String(hab.id)) return false;
        const ingIso = String(h.fecha_ingreso || "").slice(0, 10);
        if (!ingIso) return false;
        const diasHosp = Math.max(1, Number(h.cantidad_dias || 1));
        const salIso = h.fecha_salida
          ? String(h.fecha_salida).slice(0, 10)
          : sumarDiasIso(ingIso, diasHosp);
        return haySolapamientoRango(inicioSel, finSel, ingIso, salIso);
      });
      if (hospOcupado) return { label: "OCUPADO", disponible: false };

      const reservaChoque = todasLasReservas.find((r) => {
        if (reservaEditarId && String(r.id) === String(reservaEditarId)) {
          return false;
        }
        if (String(r.id_habitacion) !== String(hab.id)) return false;
        const rIni = String(r.fecha_inicio || "").slice(0, 10);
        const rFin = String(r.fecha_fin || "").slice(0, 10);
        return haySolapamientoRango(inicioSel, finSel, rIni, rFin);
      });
      if (reservaChoque) return { label: "RESERVADO", disponible: false };

      return { label: "LIBRE", disponible: true };
    },
    [rangoActivo, hospedajesActivos, todasLasReservas, reservaEditarId]
  );

  useEffect(() => {
    if (habitaciones.length === 0) return;
    setIdsHabitaciones((prev) => {
      const filtradas = prev.filter((idStr) => {
        const hab = habitaciones.find((h) => String(h.id) === String(idStr));
        return hab ? getEstadoHabitacion(hab).disponible : false;
      });
      return filtradas.length === prev.length ? prev : filtradas;
    });
  }, [habitaciones, getEstadoHabitacion, setIdsHabitaciones]);

  const diasEstimados = useMemo(
    () =>
      calcularDiasReserva(
        rangoActivo.inicio,
        rangoActivo.fin,
        modoHora,
        horaLlegada
      ),
    [rangoActivo.inicio, rangoActivo.fin, modoHora, horaLlegada]
  );

  const totalAdelantoManual = useMemo(
    () =>
      idsHabitaciones.reduce(
        (acc, id) => acc + Math.max(0, Number(adelantosManuales[id]) || 0),
        0
      ),
    [idsHabitaciones, adelantosManuales]
  );

  return {
    habitaciones,
    usuarioActual,
    rangoActivo,
    getEstadoHabitacion,
    diasEstimados,
    adelantosManuales,
    setAdelantosManuales,
    totalAdelantoManual,
  };
}

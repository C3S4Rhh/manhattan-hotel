"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useTiempoSalida } from "@/hook/useTiempoSalida";
import { useListaHuespedes } from "@/hook/useListaHuespedes";
import { useCronometroSalida } from "@/hook/useCronometroSalida";
import {
  CONFIG_ESTADOS,
  CONFIG_LIMPIEZA,
  ESTADOS_RESERVA_CERRADOS,
  ESTADOS_SIN_CHECKIN,
  calcularSaldoCheckOut,
  diferenciaDiasIso, 
  isoToDisplay,
  normalizarRef,
} from "./habitacionCard.config";

interface UseHabitacionCardDataParams {
  hab: any;
  onSelect: (h: any) => void;
  onRegistrarIngresoDesdeReserva?: (reserva: any, hab: any) => void;
  onCancelarReserva?: (reserva: any, hab: any) => Promise<void> | void;
  onReservaDetectada?: (reserva: any | null) => void;
  cajaAbierta: boolean;
  fechaReferencia?: string;
  reservasExternas?: any[];
}

export function useHabitacionCardData({
  hab,
  onSelect,
  onRegistrarIngresoDesdeReserva,
  onCancelarReserva,
  onReservaDetectada,
  cajaAbierta,
  fechaReferencia,
  reservasExternas,
}: UseHabitacionCardDataParams) {
  const { huespedes } = useListaHuespedes();
  const [reservaProxima, setReservaProxima] = useState<any | null>(null);
  const [modalReservaAbierto, setModalReservaAbierto] = useState(false);
  const [procesandoAccion, setProcesandoAccion] = useState(false);
  const [saldoRemoto, setSaldoRemoto] = useState<number | null>(null);
  const [precioAcordadoRemoto, setPrecioAcordadoRemoto] = useState<number | null>(null);

  const onReservaDetectadaRef = useRef(onReservaDetectada);
  onReservaDetectadaRef.current = onReservaDetectada;

  const hoyIso = fechaReferencia || new Date().toLocaleDateString("en-CA");
  const habId = normalizarRef(hab?.id);
  const habNumero = normalizarRef(hab?.numero);
  const habReservaDirecta =
    hab?.reserva_proxima ?? hab?.reserva_activa ?? hab?.reserva ?? null;
  const tieneReservasExternas =
    Array.isArray(reservasExternas) && reservasExternas.length > 0;

  const estadoRecibido = hab?.estado_actual?.trim().toLowerCase() || "l";
  const estadoNormalizado = hab?.estado_actual?.trim().toUpperCase();
  const limpiezaRecibida = hab?.estado_limpieza?.trim().toLowerCase() || "limpio";
  const hospedajeActivo = hab?.hospedaje_activo;
  const hospedajeId = hospedajeActivo?.id ?? null;

  const totalHuespedesDinamico = huespedes.filter(
    (h) => normalizarRef(h.habitacion_nro) === habNumero
  ).length;

  const totalClientes =
    (totalHuespedesDinamico > 0 ? totalHuespedesDinamico : null) ??
    hospedajeActivo?.nro_pax ??
    hab?.nro_pax ??
    hospedajeActivo?.huespedes?.length ??
    (estadoNormalizado === "O" ? 1 : 0);

  const tieneHospedajeActivo =
    Boolean(hospedajeActivo) ||
    limpiezaRecibida === "lo" ||
    estadoRecibido === "ingreso" ||
    (estadoNormalizado === "O" && totalClientes > 0);

  const esGestionSinCheckIn =
    !tieneHospedajeActivo &&
    (ESTADOS_SIN_CHECKIN.has(estadoRecibido) || limpiezaRecibida === "sucio");

  const estaOcupada =
    !esGestionSinCheckIn &&
    (estadoNormalizado === "O" ||
      estadoRecibido === "ingreso" ||
      tieneHospedajeActivo);

  const cantidadDias = hospedajeActivo?.cantidad_dias || 1;
  const diasExtra = hospedajeActivo?.medios_dias_extra || 0;
  const fechaIngreso = hospedajeActivo?.fecha_ingreso;

  useEffect(() => {
    let activo = true;
    setSaldoRemoto(null);
    setPrecioAcordadoRemoto(null);

    if (!estaOcupada) return;

    const cargarSaldo = async () => {
      let query = supabase
        .from("hospedajes")
        .select(
          "id, estado, precio_acordado, cantidad_dias, medios_dias_extra, descuento_monto, a_cuenta"
        );

      if (hospedajeId) {
        query = query.eq("id", hospedajeId);
      } else if (habId !== "") {
        query = query
          .eq("id_habitacion", habId)
          .eq("estado", "activo")
          .order("created_at", { ascending: false })
          .limit(1);
      } else {
        return;
      }

      const { data, error } = await query.maybeSingle();
      if (error || !activo) return;

      if (!data) {
        setSaldoRemoto(0);
        setPrecioAcordadoRemoto(null);
        return;
      }

      setSaldoRemoto(calcularSaldoCheckOut(data, hab?.precio_base));

      const totalAcordado = Number(data.precio_acordado || 0);
      const dias = Math.max(1, Number(data.cantidad_dias || cantidadDias || 1));
      setPrecioAcordadoRemoto(
        totalAcordado > 0 ? Number((totalAcordado / dias).toFixed(2)) : null
      );
    };

    cargarSaldo();
    return () => {
      activo = false;
    };
  }, [estaOcupada, hospedajeId, habId, hab?.precio_base, cantidadDias]);

  const saldoPendienteCalculado = saldoRemoto ?? 0;
  const mostrarDeudaPendiente = estaOcupada && saldoPendienteCalculado > 0;

  const precioAcordadoTotal = Number(hospedajeActivo?.precio_acordado || 0);
  const precioAcordadoUnitario =
    precioAcordadoRemoto ??
    (estaOcupada && precioAcordadoTotal > 0
      ? Number((precioAcordadoTotal / Math.max(1, cantidadDias)).toFixed(2))
      : null);

  const horasRestantes = useTiempoSalida(
    estaOcupada && estadoNormalizado === "O" ? fechaIngreso : undefined,
    cantidadDias,
    diasExtra
  );

  const cronometroSalida = useCronometroSalida(
    estaOcupada,
    fechaIngreso,
    cantidadDias,
    diasExtra
  );

  const mostrarAlerta =
    estaOcupada &&
    hab?.estado_actual === "O" &&
    horasRestantes > 0 &&
    horasRestantes <= 4;

  useEffect(() => {
    let activo = true;

    const actualizarReserva = (res: any | null) => {
      if (!activo) return;
      setReservaProxima((prev: any | null) => {
        const prevKey = prev
          ? `${prev.id}-${prev.estado}-${prev.fecha_inicio}-${prev.fecha_fin}`
          : null;
        const nextKey = res
          ? `${res.id}-${res.estado}-${res.fecha_inicio}-${res.fecha_fin}`
          : null;
        if (prevKey === nextKey) return prev;
        return res;
      });
      onReservaDetectadaRef.current?.(res);
    };

    const mismaHabitacion = (r: any) => {
      const rHabId = normalizarRef(r?.id_habitacion ?? r?.habitaciones?.id);
      const rHabNum = normalizarRef(
        r?.nro_habitacion ?? r?.habitaciones?.numero
      );
      return (
        (habId !== "" && rHabId !== "" && rHabId === habId) ||
        (habNumero !== "" && rHabNum !== "" && rHabNum === habNumero)
      );
    };

    const esReservaActivaOProxima = (r: any) => {
      if (!r || !r.fecha_inicio) return false;
      const estadoRes = String(r.estado || "").toLowerCase();
      if (ESTADOS_RESERVA_CERRADOS.includes(estadoRes)) return false;
      if (!mismaHabitacion(r)) return false;

      const inicioIso = String(r.fecha_inicio).slice(0, 10);
      const finIso = String(r.fecha_fin || r.fecha_inicio).slice(0, 10);

      const cubreHoy =
        finIso > inicioIso
          ? inicioIso <= hoyIso && hoyIso < finIso
          : inicioIso === hoyIso;
      const diff = diferenciaDiasIso(hoyIso, inicioIso);
      return cubreHoy || (diff >= 0 && diff <= 2);
    };

    if (habReservaDirecta && esReservaActivaOProxima(habReservaDirecta)) {
      actualizarReserva(habReservaDirecta);
      return () => {
        activo = false;
      };
    }

    if (tieneReservasExternas && reservasExternas) {
      actualizarReserva(reservasExternas.find(esReservaActivaOProxima) || null);
      return () => {
        activo = false;
      };
    }

    if (habId === "" && habNumero === "") {
      actualizarReserva(null);
      return () => {
        activo = false;
      };
    }

    const cargarDesdeSupabase = async () => {
      const [y, m, d] = hoyIso.split("-").map(Number);
      const f = new Date(y, m - 1, d + 2);
      const limiteIso = `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(f.getDate()).padStart(2, "0")}`;

      let query = supabase
        .from("reservas")
        .select("*, habitaciones(id, numero)")
        .not("estado", "in", `(${ESTADOS_RESERVA_CERRADOS.join(",")})`)
        .lte("fecha_inicio", limiteIso)
        .order("fecha_inicio", { ascending: true })
        .limit(10);

      if (habId !== "") query = query.eq("id_habitacion", habId);

      const { data, error } = await query;
      if (!error && activo) {
        const filtradas = (data || []).filter((r) => {
          const fin = String(r.fecha_fin || r.fecha_inicio || "").slice(0, 10);
          return fin >= hoyIso && esReservaActivaOProxima(r);
        });
        actualizarReserva(filtradas[0] || null);
      }
    };

    cargarDesdeSupabase();
    return () => {
      activo = false;
    };
  }, [
    habId,
    habNumero,
    habReservaDirecta,
    hoyIso,
    tieneReservasExternas,
    reservasExternas,
  ]);

  const esDiaDeReserva =
    !tieneHospedajeActivo &&
    !esGestionSinCheckIn &&
    Boolean(reservaProxima?.fecha_inicio) &&
    (() => {
      const inicioIso = String(reservaProxima.fecha_inicio).slice(0, 10);
      const finIso = String(
        reservaProxima.fecha_fin || reservaProxima.fecha_inicio
      ).slice(0, 10);
      return finIso > inicioIso
        ? inicioIso <= hoyIso && hoyIso < finIso
        : inicioIso === hoyIso;
    })();

  const estadoEfectivoClave = ESTADOS_SIN_CHECKIN.has(estadoRecibido)
    ? estadoRecibido
    : esGestionSinCheckIn
      ? "sucio"
      : tieneHospedajeActivo && estadoRecibido === "reserva"
        ? "o"
        : estadoRecibido;

  const estiloBase = CONFIG_ESTADOS[estadoEfectivoClave] || CONFIG_ESTADOS["L"];
  const estilo = esDiaDeReserva ? CONFIG_ESTADOS.reserva : estiloBase;
  const estiloLimpieza =
    CONFIG_LIMPIEZA[limpiezaRecibida] || CONFIG_LIMPIEZA["limpio"];

  const actionText = estaOcupada
    ? "Gestionar salida"
    : esGestionSinCheckIn
      ? "Ver habitación"
      : esDiaDeReserva || estadoRecibido === "reserva"
        ? "Ver reserva"
        : "Registrar ingreso";

  const nochesReserva = (() => {
    if (Number(reservaProxima?.cantidad_dias) > 0) {
      return Number(reservaProxima.cantidad_dias);
    }
    if (reservaProxima?.fecha_inicio && reservaProxima?.fecha_fin) {
      const diff = diferenciaDiasIso(
        reservaProxima.fecha_inicio,
        reservaProxima.fecha_fin
      );
      return diff > 0 ? diff : 1;
    }
    return 1;
  })();

  const precioEstanciaReserva =
    Number(reservaProxima?.monto_total) > 0
      ? Number(reservaProxima.monto_total)
      : Number(hab?.precio_base || 0) * nochesReserva;

  const adelantoReserva = Number(reservaProxima?.monto_adelanto || 0);
  const pagoEfectivoReserva =
    reservaProxima?.tipo_pago === "efectivo" ? adelantoReserva : 0;
  const pagoQrReserva =
    reservaProxima?.tipo_pago === "qr" ? adelantoReserva : 0;
  const deudaPendienteReserva = Math.max(
    0,
    precioEstanciaReserva - adelantoReserva
  );

  const abrirDetalleReserva = () => {
    if (!cajaAbierta || !reservaProxima || esGestionSinCheckIn) return;
    setModalReservaAbierto(true);
  };

  const handleRegistrarIngresoDesdeDetalle = () => {
    if (!reservaProxima) return;
    setModalReservaAbierto(false);

    const payloadReserva = {
      ...reservaProxima,
      cantidad_dias: nochesReserva,
      monto_total: precioEstanciaReserva,
      monto_adelanto: adelantoReserva,
      saldo_pendiente: deudaPendienteReserva,
    };

    if (onRegistrarIngresoDesdeReserva) {
      onRegistrarIngresoDesdeReserva(payloadReserva, hab);
      return;
    }

    onSelect({
      ...hab,
      reserva_activa: payloadReserva,
      reserva_proxima: payloadReserva,
      prellenado_checkin: {
        huesped_nombre:
          payloadReserva.huesped_nombre || payloadReserva.cliente || "",
        huesped_telefono: payloadReserva.huesped_telefono || "",
        nro_personas: Number(payloadReserva.nro_personas || 1),
        cantidad_dias: nochesReserva,
        monto_total: precioEstanciaReserva,
        monto_adelanto: adelantoReserva,
        tipo_pago: payloadReserva.tipo_pago || "efectivo",
        saldo_pendiente: deudaPendienteReserva,
        reserva_id: payloadReserva.id,
      },
    });
  };

  const handleCancelarReservaClick = async () => {
    if (!reservaProxima || procesandoAccion) return;
    if (!confirm("¿Deseas cancelar esta reserva?")) return;
    setProcesandoAccion(true);
    try {
      if (onCancelarReserva) {
        await onCancelarReserva(reservaProxima, hab);
      } else {
        await supabase
          .from("reservas")
          .update({ estado: "cancelada" })
          .eq("id", reservaProxima.id);
      }
      setReservaProxima(null);
      onReservaDetectadaRef.current?.(null);
      setModalReservaAbierto(false);
    } finally {
      setProcesandoAccion(false);
    }
  };

  return {
    reservaProxima,
    modalReservaAbierto,
    setModalReservaAbierto,
    procesandoAccion,
    estilo,
    estiloLimpieza,
    totalClientes,
    estaOcupada,
    esGestionSinCheckIn,
    esDiaDeReserva,
    cronometroSalida,
    mostrarAlerta,
    mostrarDeudaPendiente,
    saldoPendienteCalculado,
    precioAcordadoUnitario,
    actionText,
    fechaReservaDisplay: reservaProxima
      ? isoToDisplay(reservaProxima.fecha_inicio || reservaProxima.fecha)
      : "",
    textoHoraLlegada: reservaProxima?.hora_confirmada
      ? reservaProxima.hora_llegada || "Hora confirmada"
      : "Sin confirmar",
    nochesReserva,
    precioEstanciaReserva,
    pagoEfectivoReserva,
    pagoQrReserva,
    deudaPendienteReserva,
    abrirDetalleReserva,
    handleRegistrarIngresoDesdeDetalle,
    handleCancelarReservaClick,
  };
}

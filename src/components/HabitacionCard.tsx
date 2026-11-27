"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useTiempoSalida } from "@/hook/useTiempoSalida";
import { useListaHuespedes } from "@/hook/useListaHuespedes";

interface HabitacionCardProps {
  hab: any;
  onSelect: (h: any) => void;
  onVerReservaCompleta?: (reserva: any, hab: any) => void;
  onRegistrarIngresoDesdeReserva?: (reserva: any, hab: any) => void;
  onEditarReserva?: (reserva: any, hab: any) => void;
  onCancelarReserva?: (reserva: any, hab: any) => Promise<void> | void;
  onReservaDetectada?: (reserva: any | null) => void;
  cajaAbierta?: boolean;
  fechaReferencia?: string;
  reservasExternas?: any[];
}

const ESTADOS_RESERVA_CERRADOS = [
  "cancelada",
  "anulada",
  "alojada",
  "ocupada",
  "checkin_realizado",
  "finalizada",
];

function isoToDisplay(iso?: string): string {
  if (!iso) return "—";
  const limpia = iso.slice(0, 10);
  const parts = limpia.split("-");
  if (parts.length !== 3) return iso;
  const [y, m, d] = parts;
  return `${d}/${m}/${y}`;
}

function formatFechaCortaTexto(iso?: string): string {
  if (!iso) return "—";
  const limpia = iso.slice(0, 10);
  const [y, m, d] = limpia.split("-").map(Number);
  if (!y || !m || !d) return limpia;
  const meses = [
    "ene",
    "feb",
    "mar",
    "abr",
    "may",
    "jun",
    "jul",
    "ago",
    "sep",
    "oct",
    "nov",
    "dic",
  ];
  return `${d} ${meses[m - 1] || ""} ${y}`;
}

function diferenciaDiasIso(desdeIso: string, hastaIso: string): number {
  const [y1, m1, d1] = desdeIso.slice(0, 10).split("-").map(Number);
  const [y2, m2, d2] = hastaIso.slice(0, 10).split("-").map(Number);
  if (!y1 || !y2) return 999;
  const t1 = new Date(y1, m1 - 1, d1).getTime();
  const t2 = new Date(y2, m2 - 1, d2).getTime();
  return Math.round((t2 - t1) / (1000 * 60 * 60 * 24));
}

export function HabitacionCard({
  hab,
  onSelect,
  onVerReservaCompleta,
  onRegistrarIngresoDesdeReserva,
  onEditarReserva,
  onCancelarReserva,
  onReservaDetectada,
  cajaAbierta = true,
  fechaReferencia,
  reservasExternas,
}: HabitacionCardProps) {
  const { huespedes } = useListaHuespedes();
  const [reservaProxima, setReservaProxima] = useState<any | null>(null);
  const [modalReservaAbierto, setModalReservaAbierto] = useState(false);
  const [procesandoAccion, setProcesandoAccion] = useState(false);

  const hoyIso = fechaReferencia || new Date().toLocaleDateString("en-CA");

  const habId = String(hab?.id ?? "");
  const habNumero = String(hab?.numero ?? "");
  const habReservaDirecta =
    hab?.reserva_proxima ?? hab?.reserva_activa ?? hab?.reserva ?? null;
  const tieneReservasExternas = Array.isArray(reservasExternas);

  const estadoRecibido = hab?.estado_actual?.toLowerCase() || "l";
  const estadoNormalizado = hab?.estado_actual?.toUpperCase();
  const limpiezaRecibida = hab?.estado_limpieza?.toLowerCase() || "limpio";
  const hospedajeActivo = hab?.hospedaje_activo;

  const totalHuespedesDinamico = huespedes.filter(
    (h) => h.habitacion_nro === String(hab?.numero),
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

  // Al finalizar estancia suele quedar sucia (estado_actual === "sucio" o limpieza === "sucio")
  const estaSuciaSinIngreso =
    !tieneHospedajeActivo &&
    (estadoRecibido === "sucio" || limpiezaRecibida === "sucio");

  useEffect(() => {
    let activo = true;

    const actualizarReserva = (res: any | null) => {
      if (!activo) return;
      setReservaProxima(res);
      onReservaDetectada?.(res);
    };

    const autoCancelarSiVencio = async (reservaObj: any) => {
      if (!reservaObj?.id) return;
      const estadoRes = String(reservaObj.estado || "").toLowerCase();
      if (ESTADOS_RESERVA_CERRADOS.includes(estadoRes)) return;

      const fechaInicioIso = String(reservaObj.fecha_inicio || "").slice(0, 10);
      if (!fechaInicioIso || fechaInicioIso >= hoyIso) return;

      await supabase
        .from("reservas")
        .update({ estado: "cancelada" })
        .eq("id", reservaObj.id);
    };

    const esReservaActivaOProxima = (r: any) => {
      if (!r || !r.fecha_inicio) return false;
      const estadoRes = String(r.estado || "").toLowerCase();
      if (ESTADOS_RESERVA_CERRADOS.includes(estadoRes)) return false;

      const mismaHab =
        (habId !== "" && String(r.id_habitacion ?? "") === habId) ||
        (habNumero !== "" &&
          String(r.nro_habitacion ?? r.habitaciones?.numero ?? "") ===
            habNumero);
      if (!mismaHab) return false;

      const fechaInicioIso = String(r.fecha_inicio).slice(0, 10);
      if (fechaInicioIso < hoyIso) return false;

      const diff = diferenciaDiasIso(hoyIso, fechaInicioIso);
      return diff >= 0 && diff <= 2;
    };

    const procesarLista = async (lista: any[]) => {
      const mismaHabReservas = lista.filter((r) => {
        if (!r || !r.fecha_inicio) return false;
        const estadoRes = String(r.estado || "").toLowerCase();
        if (ESTADOS_RESERVA_CERRADOS.includes(estadoRes)) return false;
        return (
          (habId !== "" && String(r.id_habitacion ?? "") === habId) ||
          (habNumero !== "" &&
            String(r.nro_habitacion ?? r.habitaciones?.numero ?? "") ===
              habNumero)
        );
      });

      // Cancelar automáticamente las reservas cuyo día ya pasó sin ingreso
      for (const r of mismaHabReservas) {
        const fechaInicioIso = String(r.fecha_inicio).slice(0, 10);
        if (fechaInicioIso < hoyIso) {
          await autoCancelarSiVencio(r);
        }
      }

      if (estaSuciaSinIngreso) {
        actualizarReserva(null);
        return;
      }

      const encontrada = mismaHabReservas.find(esReservaActivaOProxima) || null;
      actualizarReserva(encontrada);
    };

    if (
      habReservaDirecta &&
      String(habReservaDirecta.fecha_inicio || "").slice(0, 10) < hoyIso
    ) {
      autoCancelarSiVencio(habReservaDirecta);
    }

    if (estaSuciaSinIngreso) {
      actualizarReserva(null);
      if (tieneReservasExternas && reservasExternas) {
        procesarLista(reservasExternas);
      }
      return () => {
        activo = false;
      };
    }

    if (habReservaDirecta && esReservaActivaOProxima(habReservaDirecta)) {
      actualizarReserva(habReservaDirecta);
      return () => {
        activo = false;
      };
    }

    if (tieneReservasExternas && reservasExternas) {
      procesarLista(reservasExternas);
      return () => {
        activo = false;
      };
    }

    if (habId === "") {
      actualizarReserva(null);
      return () => {
        activo = false;
      };
    }

    const cargarDesdeSupabase = async () => {
      const { data: vencidas } = await supabase
        .from("reservas")
        .select("*")
        .eq("id_habitacion", habId)
        .not("estado", "in", `(${ESTADOS_RESERVA_CERRADOS.join(",")})`)
        .lt("fecha_inicio", hoyIso);

      if (vencidas && vencidas.length > 0) {
        for (const v of vencidas) {
          await autoCancelarSiVencio(v);
        }
      }

      const [y, m, d] = hoyIso.split("-").map(Number);
      const f = new Date(y, m - 1, d + 2);
      const limiteIso = `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(
        2,
        "0",
      )}-${String(f.getDate()).padStart(2, "0")}`;

      const { data, error } = await supabase
        .from("reservas")
        .select("*")
        .eq("id_habitacion", habId)
        .not("estado", "in", `(${ESTADOS_RESERVA_CERRADOS.join(",")})`)
        .gte("fecha_inicio", hoyIso)
        .lte("fecha_inicio", limiteIso)
        .order("fecha_inicio", { ascending: true })
        .limit(5);

      if (!error && activo) {
        const valida = (data || []).find(esReservaActivaOProxima) || null;
        actualizarReserva(valida);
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
    estaSuciaSinIngreso,
    onReservaDetectada,
  ]);

  const esDiaDeReserva =
    !tieneHospedajeActivo &&
    !estaSuciaSinIngreso &&
    Boolean(reservaProxima?.fecha_inicio) &&
    String(reservaProxima.fecha_inicio).slice(0, 10) === hoyIso;

  const CONFIG_ESTADOS: Record<
    string,
    { border: string; bg: string; text: string; label: string; shadow: string }
  > = {
    reserva: {
      border: "border-violet-400",
      bg: "bg-violet-50",
      text: "text-violet-600",
      label: "Reserva",
      shadow: "shadow-violet-100/60",
    },
    ingreso: {
      border: "border-sky-500",
      bg: "bg-sky-50",
      text: "text-sky-600",
      label: "Ingreso",
      shadow: "shadow-sky-100/50",
    },
    permanente: {
      border: "border-emerald-500",
      bg: "bg-emerald-50",
      text: "text-emerald-600",
      label: "Permanente",
      shadow: "shadow-emerald-100/50",
    },
    sucio: {
      border: "border-rose-500",
      bg: "bg-rose-50",
      text: "text-rose-500",
      label: "Sucio",
      shadow: "shadow-rose-100/50",
    },
    alquiler: {
      border: "border-orange-500",
      bg: "bg-orange-50",
      text: "text-orange-600",
      label: "Alquiler/Admin",
      shadow: "shadow-orange-100/50",
    },
    admin: {
      border: "border-orange-500",
      bg: "bg-orange-50",
      text: "text-orange-600",
      label: "Alquiler/Admin",
      shadow: "shadow-orange-100/50",
    },
    o: {
      border: "border-emerald-500",
      bg: "bg-emerald-100/70",
      text: "text-rose-600",
      label: "Ocupada",
      shadow: "shadow-green-100/50",
    },
    L: {
      border: "border-emerald-500",
      bg: "bg-white",
      text: "text-emerald-600",
      label: "Libre",
      shadow: "shadow-emerald-100/50",
    },
  };

  const CONFIG_LIMPIEZA: Record<
    string,
    { bg: string; text: string; label: string }
  > = {
    lo: { bg: "bg-blue-100", text: "text-blue-700", label: "L.O." },
    sucio: { bg: "bg-rose-100", text: "text-rose-700", label: "Sucio" },
    "s-12": { bg: "bg-amber-100", text: "text-amber-700", label: "S-12" },
    limpio: { bg: "bg-emerald-100", text: "text-emerald-700", label: "Limpia" },
    sl: { bg: "bg-emerald-100", text: "text-emerald-700", label: "S.L." },
  };

  const estadoEfectivoClave = estaSuciaSinIngreso
    ? "sucio"
    : tieneHospedajeActivo && estadoRecibido === "reserva"
      ? "o"
      : estadoRecibido;

  const estiloBase = CONFIG_ESTADOS[estadoEfectivoClave] || CONFIG_ESTADOS["L"];
  const estilo = esDiaDeReserva ? CONFIG_ESTADOS.reserva : estiloBase;

  const estiloLimpieza =
    CONFIG_LIMPIEZA[limpiezaRecibida] || CONFIG_LIMPIEZA["limpio"];

  const cantidadDias = hospedajeActivo?.cantidad_dias || 1;
  const diasExtra = hospedajeActivo?.medios_dias_extra || 0;
  const fechaIngreso = hospedajeActivo?.fecha_ingreso;

  const horasRestantes = useTiempoSalida(
    estadoNormalizado === "O" ? fechaIngreso : undefined,
    cantidadDias,
    diasExtra,
  );

  const mostrarAlerta =
    hab?.estado_actual === "O" && horasRestantes > 0 && horasRestantes <= 4;

  const getActionText = () => {
    if (
      estadoNormalizado === "O" ||
      estadoRecibido === "ingreso" ||
      tieneHospedajeActivo
    ) {
      return "Gestionar salida";
    }
    if (estaSuciaSinIngreso || estadoRecibido === "sucio") {
      return "Ver habitación";
    }
    if (esDiaDeReserva || estadoRecibido === "reserva") {
      return "Ver reserva";
    }
    return "Registrar ingreso";
  };

  const fechaReservaDisplay = reservaProxima
    ? isoToDisplay(reservaProxima.fecha_inicio || reservaProxima.fecha)
    : "";

  const textoHoraLlegada = reservaProxima?.hora_confirmada
    ? reservaProxima.hora_llegada || "Hora confirmada"
    : "Sin confirmar";

  const nochesReserva = (() => {
    if (Number(reservaProxima?.cantidad_dias) > 0) {
      return Number(reservaProxima.cantidad_dias);
    }
    if (reservaProxima?.fecha_inicio && reservaProxima?.fecha_fin) {
      const diff = diferenciaDiasIso(
        reservaProxima.fecha_inicio,
        reservaProxima.fecha_fin,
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
    precioEstanciaReserva - adelantoReserva,
  );

  const codigoReservaCorto = reservaProxima?.id
    ? `R-${String(reservaProxima.id).replace(/-/g, "").slice(0, 8).toUpperCase()}`
    : "RESERVA";

  const estadoReservaTexto = reservaProxima?.hora_confirmada
    ? "Confirmada"
    : reservaProxima?.estado
      ? String(reservaProxima.estado).charAt(0).toUpperCase() +
        String(reservaProxima.estado).slice(1)
      : "Confirmada";

  const abrirDetalleReserva = () => {
    if (!cajaAbierta || !reservaProxima || estaSuciaSinIngreso) {
      return;
    }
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
      onReservaDetectada?.(null);
      setModalReservaAbierto(false);
    } finally {
      setProcesandoAccion(false);
    }
  };

  return (
    <>
      <div
        onClick={() => {
          if (!cajaAbierta) return;
          if (esDiaDeReserva && reservaProxima) {
            abrirDetalleReserva();
            return;
          }
          onSelect(hab);
        }}
        title={!cajaAbierta ? "Debes abrir caja primero" : ""}
        className={`group transition-all duration-300 rounded-3xl shadow-xl relative overflow-hidden flex flex-col justify-between h-full ${
          !cajaAbierta
            ? "opacity-50 cursor-not-allowed pointer-events-auto"
            : "cursor-pointer transform hover:-translate-y-1.5"
        } ${estilo.bg} ${
          reservaProxima && !estaSuciaSinIngreso
            ? ""
            : `border-b-8 ${estilo.border}`
        } ${estilo.shadow}`}
      >
        {/* Cuerpo superior de la tarjeta */}
        <div className="p-6 pb-4 flex-1 flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-start mb-4">
              <div>
                <h3 className="text-3xl font-black text-slate-800 tracking-tighter">
                  #{hab?.numero}
                </h3>
                <p className="text-slate-400 font-bold uppercase text-[9px] tracking-widest italic">
                  {hab?.tipo}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {mostrarAlerta && (
                  <span
                    className="animate-bounce text-xl"
                    title="Quedan menos de 4 horas"
                  >
                    🔔
                  </span>
                )}

                <span
                  className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-tighter border ${estilo.text} border-current/20`}
                >
                  {estilo.label}
                </span>
              </div>
            </div>

            <div className="mb-3 flex flex-col gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`self-start px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-tighter ${estiloLimpieza.bg} ${estiloLimpieza.text}`}
                >
                  {estiloLimpieza.label}
                </span>

                {(estadoNormalizado === "O" || tieneHospedajeActivo) &&
                  totalClientes > 0 && (
                    <span className="self-start px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-tighter bg-yellow-500 text-white shadow-xs flex items-center gap-1">
                      <span>👥</span> {totalClientes}{" "}
                      {totalClientes === 1 ? "Huésped" : "Huéspedes"}
                    </span>
                  )}
              </div>

              <div className="space-y-1.5 my-1">
                {hab?.observaciones ? (
                  <div className="bg-amber-50 border-l-4 border-amber-400 p-2 rounded-r-lg">
                    <p className="text-[12px] font-bold text-amber-800 uppercase italic line-clamp-2">
                      ⚠️ {hab.observaciones}
                    </p>
                  </div>
                ) : null}

                {hospedajeActivo?.saldo_pendiente > 0 ? (
                  <div className="bg-amber-100/80 p-2 rounded-xl text-xs font-bold text-amber-900">
                    Saldo pendiente · Bs {hospedajeActivo.saldo_pendiente}
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          {/* Precio Base + Acción */}
          <div className="pt-3 border-t border-slate-200/50 space-y-2.5">
            <div className="flex justify-end">
              <div className="flex items-baseline justify-end gap-2 whitespace-nowrap">
                <span className="text-[14px] font-bold text-slate-500 uppercase">
                  Precio Base
                </span>
                <span
                  className={`text-xl font-black tracking-tight ${estilo.text}`}
                >
                  Bs. {hab?.precio_base}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (!cajaAbierta) return;
                if (esDiaDeReserva && reservaProxima) {
                  abrirDetalleReserva();
                } else {
                  onSelect(hab);
                }
              }}
              className="w-full flex items-center justify-between text-[11px] font-black uppercase text-slate-700 hover:text-violet-700 whitespace-nowrap cursor-pointer"
            >
              <span>{getActionText()}</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>

        {/* Franja inferior morada cuando hay reserva pendiente (0-2 días) y la habitación no está sucia */}
        {reservaProxima && !estaSuciaSinIngreso && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (cajaAbierta) {
                abrirDetalleReserva();
              }
            }}
            aria-label={`Ver detalle de reserva de habitación ${hab?.numero}, ${fechaReservaDisplay}, ${textoHoraLlegada}`}
            className="group/reserva mt-auto w-full bg-violet-700 hover:bg-violet-600 text-white px-4 py-2.5 flex items-center justify-between text-xs font-bold tracking-wide border-t-2 border-transparent hover:border-t-4 hover:border-violet-200 hover:ring-2 hover:ring-violet-300/90 hover:shadow-[0_-4px_14px_rgba(167,139,250,0.65)] transition-all duration-150 cursor-pointer whitespace-nowrap"
          >
            <span className="flex items-center gap-1.5 transition-transform duration-150 group-hover/reserva:translate-x-0.5">
              <span>Reserva · {fechaReservaDisplay}</span>
            </span>
            <span
              aria-hidden="true"
              className="transition-transform duration-150 group-hover/reserva:translate-x-1.5"
            >
              →
            </span>
          </button>
        )}
      </div>

      {/* Modal "Detalle de reserva" */}
      {modalReservaAbierto && reservaProxima && !estaSuciaSinIngreso && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setModalReservaAbierto(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Detalle de reserva"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-5 border-b border-slate-100 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-black text-slate-800 tracking-tight">
                  Detalle de reserva
                </h2>
                <p className="text-xs font-medium text-slate-400 mt-0.5">
                  {codigoReservaCorto} · {estadoReservaTexto}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setModalReservaAbierto(false)}
                aria-label="Cerrar"
                className="w-9 h-9 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700 font-bold text-lg flex items-center justify-center transition-colors cursor-pointer"
              >
                ×
              </button>
            </div>

            <div className="px-6 py-2 divide-y divide-slate-100 text-sm">
              <div className="py-2.5 flex items-center justify-between gap-4">
                <span className="text-slate-500">Huésped</span>
                <span className="font-bold text-slate-800 text-right">
                  {reservaProxima.huesped_nombre ||
                    reservaProxima.cliente ||
                    "—"}
                </span>
              </div>

              <div className="py-2.5 flex items-center justify-between gap-4">
                <span className="text-slate-500">Habitaciones</span>
                <span className="font-bold text-slate-800 text-right">
                  #{hab?.numero}
                </span>
              </div>

              <div className="py-2.5 flex items-center justify-between gap-4">
                <span className="text-slate-500">Ingreso</span>
                <span className="font-bold text-slate-800 text-right">
                  {String(reservaProxima.fecha_inicio || "").slice(0, 10) ||
                    "—"}
                </span>
              </div>

              <div className="py-2.5 flex items-center justify-between gap-4">
                <span className="text-slate-500">Salida prevista</span>
                <span className="font-bold text-slate-800 text-right">
                  {formatFechaCortaTexto(reservaProxima.fecha_fin)}
                </span>
              </div>

              <div className="py-2.5 flex items-center justify-between gap-4">
                <span className="text-slate-500">Noches</span>
                <span className="font-bold text-slate-800 text-right">
                  {nochesReserva}
                </span>
              </div>

              <div className="py-2.5 flex items-center justify-between gap-4">
                <span className="text-slate-500">Recepcionista de ingreso</span>
                <span className="font-bold text-slate-800 text-right">
                  {reservaProxima.responsable || "No registrado"}
                </span>
              </div>

              <div className="py-2.5 flex items-center justify-between gap-4">
                <span className="text-slate-500">Pago en efectivo / QR</span>
                <span className="font-bold text-slate-800 text-right">
                  Bs {pagoEfectivoReserva} / Bs {pagoQrReserva}
                </span>
              </div>

              <div className="py-2.5 flex items-center justify-between gap-4">
                <span className="text-slate-500">Precio de la estancia</span>
                <span className="font-bold text-slate-800 text-right">
                  Bs {precioEstanciaReserva}
                </span>
              </div>

              <div className="py-2.5 flex items-center justify-between gap-4">
                <span className="text-slate-500">Deuda pendiente</span>
                <span className="font-bold text-slate-800 text-right">
                  Bs {deudaPendienteReserva}
                </span>
              </div>

              <div className="py-2.5 flex items-center justify-between gap-4">
                <span className="text-slate-500">Hora de la reserva</span>
                <span className="font-bold text-slate-800 text-right">
                  {reservaProxima.hora_llegada
                    ? String(reservaProxima.hora_llegada).slice(0, 5)
                    : "Sin confirmar"}
                </span>
              </div>

              <div className="py-2.5 flex items-center justify-between gap-4">
                <span className="text-slate-500">Personas</span>
                <span className="font-bold text-slate-800 text-right">
                  {reservaProxima.nro_personas ?? 1}
                </span>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap bg-white">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setModalReservaAbierto(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer"
                >
                  Volver
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setModalReservaAbierto(false);
                    if (onEditarReserva) {
                      onEditarReserva(reservaProxima, hab);
                    } else if (onVerReservaCompleta) {
                      onVerReservaCompleta(reservaProxima, hab);
                    }
                  }}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer"
                >
                  Editar
                </button>

                <button
                  type="button"
                  disabled={procesandoAccion}
                  onClick={handleCancelarReservaClick}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer disabled:opacity-50"
                >
                  Cancelar reserva
                </button>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleRegistrarIngresoDesdeDetalle}
                  className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                >
                  Registrar ingreso
                </button>

                <button
                  type="button"
                  disabled={procesandoAccion}
                  onClick={handleCancelarReservaClick}
                  className="px-4 py-2.5 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-xs font-bold text-rose-600 cursor-pointer disabled:opacity-50"
                >
                  Anular ficha
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

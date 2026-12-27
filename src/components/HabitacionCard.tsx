"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useTiempoSalida } from "@/hook/useTiempoSalida";
import { useListaHuespedes } from "@/hook/useListaHuespedes";
import { useCronometroSalida } from "@/hook/useCronometroSalida";
import { CronometroSalidaBadge } from "./habitacion/CronometroSalidaBadge";
import { DetalleReservaModal } from "./habitacion/DetalleReservaModal";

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

const ESTADOS_SIN_CHECKIN = new Set(["sucio", "alquiler", "admin"]);

function isoToDisplay(iso?: string): string {
  if (!iso) return "—";
  const limpia = iso.slice(0, 10);
  const parts = limpia.split("-");
  if (parts.length !== 3) return iso;
  const [y, m, d] = parts;
  return `${d}/${m}/${y}`;
}

function diferenciaDiasIso(desdeIso: string, hastaIso: string): number {
  const [y1, m1, d1] = desdeIso.slice(0, 10).split("-").map(Number);
  const [y2, m2, d2] = hastaIso.slice(0, 10).split("-").map(Number);
  if (!y1 || !y2) return 999;
  const t1 = new Date(y1, m1 - 1, d1).getTime();
  const t2 = new Date(y2, m2 - 1, d2).getTime();
  return Math.round((t2 - t1) / (1000 * 60 * 60 * 24));
}

function normalizarRef(v: unknown): string {
  return String(v ?? "").trim();
}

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
    label: "Alquiler",
    shadow: "shadow-orange-100/50",
  },
  admin: {
    border: "border-orange-500",
    bg: "bg-orange-50",
    text: "text-orange-600",
    label: "Admin",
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
      setReservaProxima(res);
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
      const esProxima = diff >= 0 && diff <= 2;

      return cubreHoy || esProxima;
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

      if (habId !== "") {
        query = query.eq("id_habitacion", habId);
      }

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

  const getActionText = () => {
    if (estaOcupada) return "Gestionar salida";
    if (esGestionSinCheckIn) return "Ver habitación";
    if (esDiaDeReserva || estadoRecibido === "reserva") return "Ver reserva";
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
          reservaProxima && !esGestionSinCheckIn
            ? ""
            : `border-b-8 ${estilo.border}`
        } ${estilo.shadow}`}
      >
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

                {estaOcupada && totalClientes > 0 && (
                  <span className="self-start px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-tighter bg-yellow-500 text-white shadow-xs flex items-center gap-1">
                    <span>👥</span> {totalClientes}{" "}
                    {totalClientes === 1 ? "Huésped" : "Huéspedes"}
                  </span>
                )}
              </div>

              <CronometroSalidaBadge cronometro={cronometroSalida} />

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

        {reservaProxima && !esGestionSinCheckIn && (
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

      {modalReservaAbierto && reservaProxima && !esGestionSinCheckIn && (
        <DetalleReservaModal
          reserva={reservaProxima}
          habNumero={hab?.numero}
          nochesReserva={nochesReserva}
          precioEstanciaReserva={precioEstanciaReserva}
          pagoEfectivoReserva={pagoEfectivoReserva}
          pagoQrReserva={pagoQrReserva}
          deudaPendienteReserva={deudaPendienteReserva}
          procesandoAccion={procesandoAccion}
          onClose={() => setModalReservaAbierto(false)}
          onEditar={() => {
            setModalReservaAbierto(false);
            if (onEditarReserva) {
              onEditarReserva(reservaProxima, hab);
            } else if (onVerReservaCompleta) {
              onVerReservaCompleta(reservaProxima, hab);
            }
          }}
          onCancelar={handleCancelarReservaClick}
          onRegistrarIngreso={handleRegistrarIngresoDesdeDetalle}
        />
      )}
    </>
  );
}

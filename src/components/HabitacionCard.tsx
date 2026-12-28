"use client";

import { CronometroSalidaBadge } from "./habitacion/CronometroSalidaBadge";
import { HabitacionReservaFooter } from "./habitacion/HabitacionReservaFooter";
import { useHabitacionCardData } from "./habitacion/useHabitacionCardData";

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
  const {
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
    fechaReservaDisplay,
    textoHoraLlegada,
    nochesReserva,
    precioEstanciaReserva,
    pagoEfectivoReserva,
    pagoQrReserva,
    deudaPendienteReserva,
    abrirDetalleReserva,
    handleRegistrarIngresoDesdeDetalle,
    handleCancelarReservaClick,
  } = useHabitacionCardData({
    hab,
    onSelect,
    onRegistrarIngresoDesdeReserva,
    onCancelarReserva,
    onReservaDetectada,
    cajaAbierta,
    fechaReferencia,
    reservasExternas,
  });

  const mostrarReservaFooter = Boolean(reservaProxima) && !esGestionSinCheckIn;
  const precioBaseNum = Number(hab?.precio_base || 0);
  const mostrarAcordado =
    estaOcupada &&
    precioAcordadoUnitario !== null &&
    Math.abs(precioAcordadoUnitario - precioBaseNum) >= 0.01;

  return (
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
        mostrarReservaFooter ? "" : `border-b-8 ${estilo.border}`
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

              {mostrarDeudaPendiente ? (
                <div className="bg-rose-50 border-l-4 border-rose-500 px-2.5 py-1.5 rounded-r-lg flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wide text-rose-700">
                    Deuda pendiente
                  </span>
                  <span className="text-xs font-black text-rose-700 tabular-nums whitespace-nowrap">
                    Bs. {saldoPendienteCalculado}
                  </span>
                </div>
              ) : null}
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-200/50 space-y-2.5">
          <div className="flex flex-col items-end">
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

            {mostrarAcordado && (
              <span className="text-[11px] font-bold text-slate-500 tabular-nums whitespace-nowrap">
                Acordado: Bs. {precioAcordadoUnitario}/noche
              </span>
            )}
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
            <span>{actionText}</span>
            <span aria-hidden="true">→</span>
          </button>
        </div>
      </div>

      {mostrarReservaFooter && (
        <HabitacionReservaFooter
          hab={hab}
          reservaProxima={reservaProxima}
          modalReservaAbierto={modalReservaAbierto}
          cajaAbierta={cajaAbierta}
          fechaReservaDisplay={fechaReservaDisplay}
          textoHoraLlegada={textoHoraLlegada}
          nochesReserva={nochesReserva}
          precioEstanciaReserva={precioEstanciaReserva}
          pagoEfectivoReserva={pagoEfectivoReserva}
          pagoQrReserva={pagoQrReserva}
          deudaPendienteReserva={deudaPendienteReserva}
          procesandoAccion={procesandoAccion}
          onAbrirDetalle={abrirDetalleReserva}
          onCerrarModal={() => setModalReservaAbierto(false)}
          onEditarReserva={onEditarReserva}
          onVerReservaCompleta={onVerReservaCompleta}
          onCancelarReserva={handleCancelarReservaClick}
          onRegistrarIngreso={handleRegistrarIngresoDesdeDetalle}
        />
      )}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { DetalleReservaModal } from "./DetalleReservaModal";

interface HabitacionReservaFooterProps {
  hab: any;
  reservaProxima: any;
  modalReservaAbierto: boolean;
  cajaAbierta: boolean;
  fechaReservaDisplay: string;
  textoHoraLlegada: string;
  nochesReserva: number;
  precioEstanciaReserva: number;
  pagoEfectivoReserva: number;
  pagoQrReserva: number;
  deudaPendienteReserva: number;
  procesandoAccion: boolean;
  onAbrirDetalle: () => void;
  onCerrarModal: () => void;
  onEditarReserva?: (reserva: any, hab: any) => void;
  onVerReservaCompleta?: (reserva: any, hab: any) => void;
  onCancelarReserva: () => Promise<void> | void;
  onRegistrarIngreso: () => void;
}

export function HabitacionReservaFooter({
  hab,
  reservaProxima,
  modalReservaAbierto,
  cajaAbierta,
  fechaReservaDisplay,
  textoHoraLlegada,
  nochesReserva,
  precioEstanciaReserva,
  pagoEfectivoReserva,
  pagoQrReserva,
  deudaPendienteReserva,
  procesandoAccion,
  onAbrirDetalle,
  onCerrarModal,
  onEditarReserva,
  onVerReservaCompleta,
  onCancelarReserva,
  onRegistrarIngreso,
}: HabitacionReservaFooterProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const modalNode =
    mounted && modalReservaAbierto && reservaProxima
      ? createPortal(
          <div
            onClick={(e) => e.stopPropagation()}
            className="fixed inset-0 z-[300]"
          >
            <DetalleReservaModal
              reserva={reservaProxima}
              habNumero={hab?.numero}
              nochesReserva={nochesReserva}
              precioEstanciaReserva={precioEstanciaReserva}
              pagoEfectivoReserva={pagoEfectivoReserva}
              pagoQrReserva={pagoQrReserva}
              deudaPendienteReserva={deudaPendienteReserva}
              procesandoAccion={procesandoAccion}
              onClose={onCerrarModal}
              onEditar={() => {
                onCerrarModal();
                if (onEditarReserva) {
                  onEditarReserva(reservaProxima, hab);
                } else if (onVerReservaCompleta) {
                  onVerReservaCompleta(reservaProxima, hab);
                }
              }}
              onCancelar={onCancelarReserva}
              onRegistrarIngreso={onRegistrarIngreso}
            />
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (cajaAbierta) onAbrirDetalle();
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

      {modalNode}
    </>
  );
}

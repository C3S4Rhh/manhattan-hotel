"use client";

function formatFechaCortaTexto(iso?: string): string {
  if (!iso) return "—";
  const limpia = iso.slice(0, 10);
  const [y, m, d] = limpia.split("-").map(Number);
  if (!y || !m || !d) return limpia;
  const meses = [
    "ene", "feb", "mar", "abr", "may", "jun",
    "jul", "ago", "sep", "oct", "nov", "dic",
  ];
  return `${d} ${meses[m - 1] || ""} ${y}`;
}

interface DetalleReservaModalProps {
  reserva: any;
  habNumero: string | number;
  nochesReserva: number;
  precioEstanciaReserva: number;
  pagoEfectivoReserva: number;
  pagoQrReserva: number;
  deudaPendienteReserva: number;
  procesandoAccion: boolean;
  onClose: () => void;
  onEditar: () => void;
  onCancelar: () => void;
  onRegistrarIngreso: () => void;
}

export function DetalleReservaModal({
  reserva,
  habNumero,
  nochesReserva,
  precioEstanciaReserva,
  pagoEfectivoReserva,
  pagoQrReserva,
  deudaPendienteReserva,
  procesandoAccion,
  onClose,
  onEditar,
  onCancelar,
  onRegistrarIngreso,
}: DetalleReservaModalProps) {
  const codigoReservaCorto = reserva?.id
    ? `R-${String(reserva.id).replace(/-/g, "").slice(0, 8).toUpperCase()}`
    : "RESERVA";

  const estadoReservaTexto = reserva?.hora_confirmada
    ? "Confirmada"
    : reserva?.estado
      ? String(reserva.estado).charAt(0).toUpperCase() +
        String(reserva.estado).slice(1)
      : "Confirmada";

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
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
            onClick={onClose}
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
              {reserva.huesped_nombre || reserva.cliente || "—"}
            </span>
          </div>

          <div className="py-2.5 flex items-center justify-between gap-4">
            <span className="text-slate-500">Habitaciones</span>
            <span className="font-bold text-slate-800 text-right">
              #{habNumero}
            </span>
          </div>

          <div className="py-2.5 flex items-center justify-between gap-4">
            <span className="text-slate-500">Ingreso</span>
            <span className="font-bold text-slate-800 text-right">
              {String(reserva.fecha_inicio || "").slice(0, 10) || "—"}
            </span>
          </div>

          <div className="py-2.5 flex items-center justify-between gap-4">
            <span className="text-slate-500">Salida prevista</span>
            <span className="font-bold text-slate-800 text-right">
              {formatFechaCortaTexto(reserva.fecha_fin)}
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
              {reserva.responsable || "No registrado"}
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
              {reserva.hora_llegada
                ? String(reserva.hora_llegada).slice(0, 5)
                : "Sin confirmar"}
            </span>
          </div>

          <div className="py-2.5 flex items-center justify-between gap-4">
            <span className="text-slate-500">Personas</span>
            <span className="font-bold text-slate-800 text-right">
              {reserva.nro_personas ?? 1}
            </span>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap bg-white">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer"
            >
              Volver
            </button>

            <button
              type="button"
              onClick={onEditar}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer"
            >
              Editar
            </button>

            <button
              type="button"
              disabled={procesandoAccion}
              onClick={onCancelar}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer disabled:opacity-50"
            >
              Cancelar reserva
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={onRegistrarIngreso}
              className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs cursor-pointer"
            >
              Registrar ingreso
            </button>

            <button
              type="button"
              disabled={procesandoAccion}
              onClick={onCancelar}
              className="px-4 py-2.5 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-xs font-bold text-rose-600 cursor-pointer disabled:opacity-50"
            >
              Anular ficha
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
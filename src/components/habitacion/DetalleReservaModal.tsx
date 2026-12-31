"use client";

import { useState } from "react";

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

function formatFechaHoraCorta(valor?: string | null): string {
  if (!valor) return "—";
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return formatFechaCortaTexto(valor);
  return fecha.toLocaleString("es-BO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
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
  const [cerrarPorBackdrop, setCerrarPorBackdrop] = useState(false);

  const codigoReservaCorto = reserva?.id
    ? `R-${String(reserva.id).replace(/-/g, "").slice(0, 8).toUpperCase()}`
    : "RESERVA";

  const confirmada = Boolean(reserva?.hora_confirmada);
  const estadoReservaTexto = confirmada
    ? "Confirmada"
    : reserva?.estado
      ? String(reserva.estado).charAt(0).toUpperCase() +
        String(reserva.estado).slice(1)
      : "Confirmada";

  const fechaCreacionRaw =
    reserva?.created_at ||
    reserva?.fecha_creacion ||
    reserva?.creado_en ||
    null;

  const efectivoReserva = Number(reserva?.adelanto_efectivo || 0);
  const qrReserva = Number(reserva?.adelanto_qr || 0);

  const mostrarEfectivo =
    efectivoReserva > 0 || qrReserva > 0
      ? efectivoReserva
      : Number(pagoEfectivoReserva || 0);

  const mostrarQr =
    efectivoReserva > 0 || qrReserva > 0
      ? qrReserva
      : Number(pagoQrReserva || 0);

  const recepcionistaTexto =
    reserva?.nombre_encargado || reserva?.responsable || "No registrado";

  return (
    <div
      role="presentation"
      onMouseDown={(e) => {
        setCerrarPorBackdrop(!procesandoAccion && e.target === e.currentTarget);
      }}
      onClick={(e) => {
        if (cerrarPorBackdrop && !procesandoAccion && e.target === e.currentTarget) {
          onClose();
        }
        setCerrarPorBackdrop(false);
      }}
      className="fixed inset-0 z-[300] bg-slate-950/65 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Detalle de reserva"
        onMouseDown={() => setCerrarPorBackdrop(false)}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white rounded-[32px] border border-slate-200/80 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Header */}
        <div className="bg-slate-950 px-6 py-5 text-white flex items-start justify-between gap-4 border-b border-slate-800 shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-violet-400" />
              <p className="text-[10px] font-bold text-violet-300 uppercase tracking-[0.28em]">
                Detalle de reserva
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 mt-1">
              <h2 className="text-2xl font-black italic tracking-tight">
                HABITACIÓN #{habNumero}
              </h2>
              <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-200">
                {codigoReservaCorto}
              </span>
              <span
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                  confirmada
                    ? "bg-emerald-500/15 border-emerald-400/30 text-emerald-200"
                    : "bg-amber-500/15 border-amber-400/30 text-amber-200"
                }`}
              >
                {estadoReservaTexto}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={procesandoAccion}
            aria-label="Cerrar"
            className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white font-bold text-xl flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
          >
            ×
          </button>
        </div>

        {/* Cuerpo */}
        <div className="p-6 space-y-5 overflow-y-auto bg-slate-50/70">
          {/* KPIs rápidos */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-white border border-slate-200/80 rounded-2xl p-3.5 shadow-xs">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                Estadía
              </p>
              <p className="text-lg font-black text-slate-900 mt-0.5 tabular-nums">
                {nochesReserva} {nochesReserva === 1 ? "noche" : "noches"}
              </p>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-2xl p-3.5 shadow-xs">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                Precio estancia
              </p>
              <p className="text-lg font-black text-slate-900 mt-0.5 tabular-nums">
                Bs {Number(precioEstanciaReserva || 0).toFixed(2)}
              </p>
            </div>

            <div
              className={`rounded-2xl p-3.5 border shadow-xs ${
                deudaPendienteReserva > 0
                  ? "bg-rose-50/80 border-rose-200"
                  : "bg-emerald-50/80 border-emerald-200"
              }`}
            >
              <p
                className={`text-[10px] font-black uppercase tracking-wider ${
                  deudaPendienteReserva > 0 ? "text-rose-600" : "text-emerald-700"
                }`}
              >
                Saldo pendiente
              </p>
              <p
                className={`text-lg font-black mt-0.5 tabular-nums ${
                  deudaPendienteReserva > 0 ? "text-rose-700" : "text-emerald-700"
                }`}
              >
                Bs {Number(deudaPendienteReserva || 0).toFixed(2)}
              </p>
            </div>
          </div>

          {/* Ficha detallada */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs px-5 py-1 divide-y divide-slate-100 text-sm">
            <div className="py-3 flex items-center justify-between gap-4">
              <span className="text-slate-500">Huésped</span>
              <span className="font-bold text-slate-900 text-right">
                {reserva?.huesped_nombre || reserva?.cliente || "—"}
              </span>
            </div>

            <div className="py-3 flex items-center justify-between gap-4">
              <span className="text-slate-500">Creada el</span>
              <span className="font-semibold text-slate-700 text-right tabular-nums">
                {formatFechaHoraCorta(fechaCreacionRaw)}
              </span>
            </div>

            <div className="py-3 flex items-center justify-between gap-4">
              <span className="text-slate-500">Ingreso</span>
              <span className="font-bold text-slate-900 text-right tabular-nums">
                {formatFechaCortaTexto(reserva?.fecha_inicio)}
              </span>
            </div>

            <div className="py-3 flex items-center justify-between gap-4">
              <span className="text-slate-500">Salida prevista</span>
              <span className="font-bold text-slate-900 text-right tabular-nums">
                {formatFechaCortaTexto(reserva?.fecha_fin)}
              </span>
            </div>

            <div className="py-3 flex items-center justify-between gap-4">
              <span className="text-slate-500">Hora de llegada</span>
              <span className="font-bold text-slate-900 text-right tabular-nums">
                {reserva?.hora_llegada
                  ? String(reserva.hora_llegada).slice(0, 5)
                  : "Sin confirmar"}
              </span>
            </div>

            <div className="py-3 flex items-center justify-between gap-4">
              <span className="text-slate-500">Personas</span>
              <span className="font-bold text-slate-900 text-right tabular-nums">
                {reserva?.nro_personas ?? 1}
              </span>
            </div>

            <div className="py-3 flex items-center justify-between gap-4">
              <span className="text-slate-500">Recepcionista de ingreso</span>
              <span className="font-bold text-slate-900 text-right">
                {recepcionistaTexto}
              </span>
            </div>

            <div className="py-3 flex items-center justify-between gap-4">
              <span className="text-slate-500">Adelanto efectivo / QR</span>
              <span className="font-bold text-slate-900 text-right tabular-nums">
                Bs {mostrarEfectivo} / Bs {mostrarQr}
              </span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-between gap-3 flex-wrap bg-white shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer transition-colors"
            >
              Volver
            </button>

            <button
              type="button"
              onClick={onEditar}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer transition-colors"
            >
              Editar
            </button>

            <button
              type="button"
              disabled={procesandoAccion}
              onClick={onCancelar}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-50 transition-colors"
            >
              Cancelar reserva
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={procesandoAccion}
              onClick={onCancelar}
              className="px-4 py-2.5 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-xs font-bold text-rose-600 cursor-pointer disabled:opacity-50 transition-colors"
            >
              Anular ficha
            </button>

            <button
              type="button"
              disabled={procesandoAccion}
              onClick={onRegistrarIngreso}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black uppercase tracking-wider shadow-md shadow-blue-600/20 cursor-pointer disabled:opacity-50 transition-all"
            >
              Registrar ingreso
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

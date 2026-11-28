"use client";

import { MovimientoUnificado } from "@/utils/calculosPlanilla";
import { formatearFechaHoraBolivia } from "@/utils/formatoBolivia";

interface ModalCerrarProps {
  fechaApertura?: string;
  movimientos: MovimientoUnificado[];
  efectivoRetirar: number;
  qrRetirar: number;
  observacion: string;
  onChangeObservacion: (val: string) => void;
  procesando: boolean;
  onClose: () => void;
  onConfirmar: () => void;
}

export function ModalCerrarPlanilla({
  fechaApertura,
  movimientos,
  efectivoRetirar,
  qrRetirar,
  observacion,
  onChangeObservacion,
  procesando,
  onClose,
  onConfirmar,
}: ModalCerrarProps) {
  return (
    <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl w-full max-w-xl p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-xl font-black text-slate-900">
              Cerrar planilla
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Abierta {formatearFechaHoraBolivia(fechaApertura)} ·{" "}
              {movimientos.length} movimientos
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 font-bold text-lg cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="bg-blue-50/70 border border-blue-100 rounded-2xl p-4">
            <p className="text-[10px] font-black uppercase tracking-wider text-blue-700">
              EFECTIVO A RETIRAR
            </p>
            <p className="text-xl font-black text-blue-950 mt-1">
              Bs {efectivoRetirar}
            </p>
          </div>
          <div className="bg-blue-50/70 border border-blue-100 rounded-2xl p-4">
            <p className="text-[10px] font-black uppercase tracking-wider text-blue-700">
              QR A RETIRAR
            </p>
            <p className="text-xl font-black text-blue-950 mt-1">
              Bs {qrRetirar}
            </p>
          </div>
        </div>

        <p className="text-xs text-slate-500">
          Revisa todos los movimientos. Se descargará el PDF y la próxima
          planilla empezará en cero.
        </p>

        {movimientos.length > 0 && (
          <div className="max-h-48 overflow-y-auto border border-slate-100 rounded-2xl divide-y divide-slate-100 text-xs">
            {movimientos.map((m) => (
              <div
                key={m.id}
                className="px-4 py-2.5 flex items-center justify-between gap-3"
              >
                <span className="font-bold text-slate-800 truncate">
                  {m.titulo}
                </span>
                <span className="text-slate-500 shrink-0">{m.medio}</span>
                <span
                  className={`font-black shrink-0 ${
                    m.esIngreso ? "text-emerald-600" : "text-rose-600"
                  }`}
                >
                  {m.esIngreso ? `+ Bs ${m.importe}` : `− Bs ${m.importe}`}
                </span>
                <span className="text-slate-400 shrink-0">{m.turnoLabel}</span>
              </div>
            ))}
          </div>
        )}

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            Observación de Administración
          </label>
          <textarea
            rows={3}
            value={observacion}
            onChange={(e) => onChangeObservacion(e.target.value)}
            placeholder="Opcional"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-800 outline-none focus:border-blue-500 resize-none"
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Volver
          </button>
          <button
            type="button"
            onClick={onConfirmar}
            disabled={procesando}
            className="px-5 py-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold transition-colors cursor-pointer"
          >
            {procesando ? "Cerrando..." : "Confirmar retiro y cierre"}
          </button>
        </div>
      </div>
    </div>
  );
}

interface ModalDetalleProps {
  planilla: any;
  onClose: () => void;
  onVerPdf: (planilla: any) => void;
  onDescargarPdf: (planilla: any) => void;
}

interface MovimientoDetalleNormalizado {
  id: string;
  titulo: string;
  medio: string;
  importe: number;
  esIngreso: boolean;
  turnoLabel: string;
}

function normalizarMovimientoSnap(
  m: any,
  idx: number,
): MovimientoDetalleNormalizado {
  const valorBruto =
    m?.importe ??
    m?.monto ??
    m?.total ??
    m?.monto_total ??
    m?.monto_efectivo ??
    m?.monto_qr ??
    0;
  const importeNum = Number(valorBruto);
  const tipoStr = String(
    m?.tipo_movimiento ?? m?.tipo ?? "",
  ).toLowerCase();
  const esIngreso =
    typeof m?.esIngreso === "boolean"
      ? m.esIngreso
      : tipoStr !== "egreso" && tipoStr !== "gasto";

  return {
    id: m?.id || `mov-detalle-${idx}`,
    titulo:
      m?.titulo ||
      m?.categoria ||
      m?.descripcion ||
      m?.observaciones ||
      "Movimiento",
    medio:
      m?.medio ||
      (m?.tipo_pago ? String(m.tipo_pago).toUpperCase() : "Efectivo"),
    importe: Number.isFinite(importeNum) ? importeNum : 0,
    esIngreso,
    turnoLabel: m?.turnoLabel || "",
  };
}

export function ModalDetallePlanilla({
  planilla,
  onClose,
  onVerPdf,
  onDescargarPdf,
}: ModalDetalleProps) {
  if (!planilla) return null;

  const snap = planilla.detalle_snapshot || {};
  const efRet = Number(
    snap.efectivo_retirado ?? planilla.monto_final_efectivo ?? 0,
  );
  const qrCalculadoSnapshot =
    Number(snap.totales?.ingresosQr ?? 0) +
    Number(snap.totales?.ingresosExtraQr ?? 0) -
    Number(snap.totales?.gastosQr ?? 0);
  const qrRet = Math.max(
    Number(snap.qr_retirado ?? 0),
    qrCalculadoSnapshot > 0 ? qrCalculadoSnapshot : 0,
  );

  const nombreCerro =
    planilla.usuario_cierre?.nombre ||
    snap.cerro ||
    planilla.usuarios?.nombre ||
    "Administración";

  const listaMovimientos: MovimientoDetalleNormalizado[] = Array.isArray(
    snap.movimientos,
  )
    ? snap.movimientos.map((item: any, idx: number) =>
        normalizarMovimientoSnap(item, idx),
      )
    : [];

  return (
    <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl w-full max-w-lg p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-xl font-black text-slate-900">
              Planilla {formatearFechaHoraBolivia(planilla.fecha_apertura)}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Cerrada {formatearFechaHoraBolivia(planilla.fecha_cierre)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 font-bold text-lg cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="divide-y divide-slate-100 text-xs">
          <div className="py-3 flex justify-between">
            <span className="text-slate-500">Estado</span>
            <span className="font-black text-slate-900">Cerrada</span>
          </div>
          <div className="py-3 flex justify-between">
            <span className="text-slate-500">Retiro de efectivo</span>
            <span className="font-black text-slate-900">Bs {efRet}</span>
          </div>
          <div className="py-3 flex justify-between">
            <span className="text-slate-500">Retiro de QR</span>
            <span className="font-black text-slate-900">Bs {qrRet}</span>
          </div>
          <div className="py-3 flex justify-between">
            <span className="text-slate-500">Cerró</span>
            <span className="font-black text-slate-900 capitalize">
              {nombreCerro}
            </span>
          </div>
        </div>

        {listaMovimientos.length > 0 && (
          <div className="max-h-48 overflow-y-auto border border-slate-100 rounded-2xl divide-y divide-slate-100 text-xs">
            {listaMovimientos.map((m: MovimientoDetalleNormalizado) => (
              <div
                key={m.id}
                className="px-4 py-2.5 flex items-center justify-between gap-3"
              >
                <span className="font-bold text-slate-800 truncate">
                  {m.titulo}
                </span>
                <span className="text-slate-500">{m.medio}</span>
                <span
                  className={`font-black ${
                    m.esIngreso ? "text-emerald-600" : "text-rose-600"
                  }`}
                >
                  {m.esIngreso ? `+ Bs ${m.importe}` : `− Bs ${m.importe}`}
                </span>
                {m.turnoLabel && (
                  <span className="text-slate-400">{m.turnoLabel}</span>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => onVerPdf(planilla)}
            className="border border-slate-200 hover:bg-slate-50 text-slate-800 px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
          >
            Ver PDF
          </button>
          <button
            type="button"
            onClick={() => onDescargarPdf(planilla)}
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
          >
            Descargar PDF
          </button>
          <button
            type="button"
            onClick={onClose}
            className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}

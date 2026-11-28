"use client";

interface ModalCerrarTurnoProps {
  turnoLabel: string;
  responsableLabel: string;
  efectivoActual: number;
  qrActual: number;
  efectivoContado: string;
  qrVerificado: string;
  observacionCierre: string;
  diferenciaEf: number;
  diferenciaQr: number;
  procesando: boolean;
  onChangeEfectivo: (val: string) => void;
  onChangeQr: (val: string) => void;
  onChangeObservacion: (val: string) => void;
  onClose: () => void;
  onConfirmar: () => void;
}

export function ModalCerrarTurno({
  turnoLabel,
  responsableLabel,
  efectivoActual,
  qrActual,
  efectivoContado,
  qrVerificado,
  observacionCierre,
  diferenciaEf,
  diferenciaQr,
  procesando,
  onChangeEfectivo,
  onChangeQr,
  onChangeObservacion,
  onClose,
  onConfirmar,
}: ModalCerrarTurnoProps) {
  return (
    <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl w-full max-w-lg p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-5">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-xl font-black text-slate-900">Cerrar turno</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {turnoLabel} · {responsableLabel}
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
              EFECTIVO A ENTREGAR
            </p>
            <p className="text-xl font-black text-blue-950 mt-1">
              Bs {efectivoActual}
            </p>
          </div>
          <div className="bg-blue-50/70 border border-blue-100 rounded-2xl p-4">
            <p className="text-[10px] font-black uppercase tracking-wider text-blue-700">
              QR A ENTREGAR
            </p>
            <p className="text-xl font-black text-blue-950 mt-1">
              Bs {qrActual}
            </p>
          </div>
        </div>

        <p className="text-xs text-slate-500">
          El siguiente turno recibirá ambos saldos por separado. La planilla
          seguirá abierta.
        </p>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Efectivo contado · Bs
            </label>
            <input
              type="number"
              value={efectivoContado}
              onChange={(e) => onChangeEfectivo(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-900 outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              QR verificado · Bs
            </label>
            <input
              type="number"
              value={qrVerificado}
              onChange={(e) => onChangeQr(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-900 outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            Observación del cierre
          </label>
          <textarea
            rows={3}
            value={observacionCierre}
            onChange={(e) => onChangeObservacion(e.target.value)}
            placeholder="Obligatoria si hay una diferencia"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-800 outline-none focus:border-blue-500 resize-none"
          />
        </div>

        <div className="bg-slate-50 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-700">
          Diferencia en efectivo: Bs {diferenciaEf} · QR: Bs {diferenciaQr}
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
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors cursor-pointer"
          >
            {procesando ? "Confirmando..." : "Confirmar cierre de turno"}
          </button>
        </div>
      </div>
    </div>
  );
}

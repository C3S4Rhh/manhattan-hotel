"use client";

export function ResumenFinancieroEstancia({
  habNumero,
  movimientosCaja,
  totalCajaVinculado,
  descuentoAplicado,
  totalYaPagado,
  saldoPendienteTotal,
}: {
  habNumero?: string | number;
  movimientosCaja: any[];
  totalCajaVinculado: number;
  descuentoAplicado: number;
  totalYaPagado: number;
  saldoPendienteTotal: number;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div className="bg-blue-50/60 border border-blue-100 p-4 rounded-2xl flex flex-col justify-between">
        <div>
          <span className="text-[10px] font-black text-blue-700 uppercase tracking-wider block">
            💳 Movimientos en Caja
          </span>
          <p className="text-xs font-semibold text-slate-700 mt-1">
            {movimientosCaja.length} cobro(s) registrado(s).
          </p>
          {movimientosCaja.length > 0 && (
            <ul className="mt-2 space-y-1 text-[11px] text-slate-600">
              {movimientosCaja.map((m, idx) => {
                const fechaTexto =
                  typeof m.fecha === "string" &&
                  /^\d{4}-\d{2}-\d{2}$/.test(m.fecha)
                    ? m.fecha.split("-").reverse().join("/")
                    : m.fecha
                      ? new Date(m.fecha).toLocaleDateString("es-BO")
                      : "";

                const esOtraHab =
                  m.habOrigen && String(m.habOrigen) !== String(habNumero);

                return (
                  <li
                    key={`${m.id ?? "mov"}-${idx}-${m.fecha ?? ""}`}
                    className="flex justify-between gap-2"
                  >
                    <span>
                      {fechaTexto} · <strong>{m.cajeroNombre}</strong>{" "}
                      <span className="text-slate-400">
                        ({m.medioPagoLabel})
                      </span>
                      {m.esAdelantoReserva && (
                        <span className="ml-1 bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase">
                          Reserva
                        </span>
                      )}
                      {esOtraHab && (
                        <span className="ml-1 bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded text-[9px] font-bold">
                          Hab. #{m.habOrigen}
                        </span>
                      )}
                    </span>
                    <span className="font-bold text-blue-700 shrink-0">
                      Bs. {Number(m.montoCobrado).toFixed(2)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="bg-white px-4 py-2 rounded-xl border border-blue-200 shadow-sm text-right mt-3">
          <span className="text-[9px] font-bold text-slate-400 uppercase block">
            Total Caja Vinculado
          </span>
          <span className="text-sm font-black text-blue-600">
            Bs. {totalCajaVinculado.toFixed(2)}
          </span>
        </div>
      </div>

      <div className="bg-amber-50/60 border border-amber-200 p-4 rounded-2xl flex flex-col justify-between">
        <div>
          <span className="text-[10px] font-black text-amber-700 uppercase tracking-wider block">
            🏷️ Descuento Aplicado
          </span>
          <p className="text-xs font-semibold text-slate-700 mt-1">
            Rebaja registrada en la estancia para cuadre.
          </p>
        </div>
        <div className="bg-white px-4 py-2 rounded-xl border border-amber-200 shadow-sm text-right mt-3">
          <span className="text-[9px] font-bold text-slate-400 uppercase block">
            Descuento
          </span>
          <span className="text-sm font-black text-amber-600">
            Bs. {descuentoAplicado.toFixed(2)}
          </span>
        </div>
      </div>

      <div className="bg-emerald-50/60 border border-emerald-200 p-4 rounded-2xl flex flex-col justify-between">
        <div>
          <span className="text-[10px] font-black text-emerald-700 uppercase tracking-wider block">
            💵 Total Pagado y Deuda
          </span>       
        </div>
        <div className="bg-white px-4 py-2 rounded-xl border border-red-200 shadow-sm text-right mt-3">
          <span className="text-[9px] font-bold text-red-400 uppercase block">
            Deuda restante
          </span>
          <span className="text-sm font-black text-red-600">
            Bs. {saldoPendienteTotal.toFixed(2)}
          </span>
        </div>
        <div className="bg-white px-4 py-2 rounded-xl border border-emerald-200 shadow-sm text-right mt-3">
          <span className="text-[9px] font-bold text-slate-400 uppercase block">
            Total Pagado
          </span>
          <span className="text-sm font-black text-emerald-600">
            Bs. {totalYaPagado.toFixed(2)}
          </span>
        </div>
      </div>
    </div>
  );
}

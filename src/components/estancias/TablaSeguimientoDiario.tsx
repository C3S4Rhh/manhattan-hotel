"use client";

export function TablaSeguimientoDiario({
  historialDias,
  onCambiarPrecioDia,
}: {
  historialDias: any[];
  onCambiarPrecioDia: (index: number, nuevoPrecio: number) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="relative flex items-center w-full">
        <h3 className="text-xs font-black text-slate-500 uppercase tracking-widest">
          Seguimiento de Días y Saldos
        </h3>

        {historialDias.length > 0 && (
          <span className="absolute left-1/2 -translate-x-1/2 bg-red-500/20 border border-red-400/40 text-red-700 text-xs font-bold px-3 py-1 rounded-full">
            {historialDias.length}{" "}
            {historialDias.length === 1 ? "noche" : "noches"}
          </span>
        )}
      </div>

      <div className="border border-slate-100 rounded-2xl overflow-hidden shadow-sm">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 text-[9px] font-black text-slate-400 uppercase tracking-wider border-b border-slate-100">
              <th className="p-3">Fecha</th>
              <th className="p-3 text-center">Nº Personas</th>
              <th className="p-3 text-right">Precio Hab.</th>
              <th className="p-3 text-right">Total</th>
              <th className="p-3 text-center">Medio Pago</th>
              <th className="p-3 text-right"></th>
              <th className="p-3">Responsable</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs font-medium text-slate-700">
            {historialDias.map((fila, index) => (
              <tr key={fila.id || index} className="hover:bg-slate-50/50">
                <td className="p-3 font-bold">{fila.fecha}</td>
                <td className="p-3 text-center font-bold text-blue-600">
                  {fila.numPersonas} Persona(s)
                </td>
                <td className="p-3 text-right">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={fila.precioHabitacion}
                    onChange={(e) => {
                      const val = Math.max(0, Number(e.target.value) || 0);
                      onCambiarPrecioDia(index, val);
                    }}
                    className="w-20 p-1 border rounded text-right font-bold text-xs"
                  />
                </td>
                <td className="p-3 text-right text-emerald-600 font-bold">
                  {fila.aCuenta > 0
                    ? `${fila.aCuenta.toFixed(2)} Bs.`
                    : "-"}
                </td>
                <td className="p-3 text-center">
                  {fila.medioPago && fila.medioPago !== "-" ? (
                    <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                      {fila.medioPago}
                    </span>
                  ) : (
                    <span className="text-slate-400">-</span>
                  )}
                </td>
                <td
                  className={`p-3 text-right font-black ${
                    fila.saldoTotalDia > 0
                      ? "text-rose-500"
                      : "text-emerald-600"
                  }`}
                >
                  {fila.saldoTotalDia > 0
                    ? `Debe (${fila.saldoTotalDia.toFixed(2)} Bs.)`
                    : "Pagado (0.00 Bs.)"}
                </td>
                <td className="p-3 text-[10px] text-slate-500 font-semibold">
                  {fila.responsableCobro}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

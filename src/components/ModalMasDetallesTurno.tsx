"use client";

import { TotalesTurno } from "@/utils/calculosTurno";

interface ModalMasDetallesProps {
  cajaActiva: any;
  totales: TotalesTurno;
  movimientos: any[];
  gastos: any[];
  ingresosExtra: any[];
  onClose: () => void;
}

export function ModalMasDetallesTurno({
  cajaActiva,
  totales,
  movimientos,
  gastos,
  ingresosExtra,
  onClose,
}: ModalMasDetallesProps) {
  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl w-full max-w-5xl p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
              DETALLE DEL TURNO
            </p>
            <h3 className="text-xl font-black text-slate-900 mt-0.5">
              Más detalles de caja
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 font-bold text-lg cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* 8 cuadros de resumen */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-slate-100/90 p-5 rounded-2xl">
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider">
              Monto Inicial
            </p>
            <p className="text-xl font-black text-slate-900 mt-1">
              {Number(cajaActiva?.monto_apertura || 0).toFixed(2)} Bs.
            </p>
          </div>

          <div className="bg-emerald-500 p-5 rounded-2xl text-white">
            <p className="text-[10px] font-black opacity-85 uppercase tracking-wider">
              Ingresos Hab.
            </p>
            <p className="text-xl font-black mt-1">
              {totales.totalIngresos.toFixed(2)} Bs.
            </p>
          </div>

          <div className="bg-rose-500 p-5 rounded-2xl text-white">
            <p className="text-[10px] font-black opacity-85 uppercase tracking-wider">
              Egresos -
            </p>
            <p className="text-xl font-black mt-1">
              {totales.totalGastos.toFixed(2)} Bs.
            </p>
          </div>

          <div className="bg-blue-600 p-5 rounded-2xl text-white">
            <p className="text-[10px] font-black opacity-85 uppercase tracking-wider">
              Total en Caja
            </p>
            <p className="text-xl font-black mt-1">
              {totales.totalEnCaja.toFixed(2)} Bs.
            </p>
          </div>

          <div className="bg-sky-600 p-5 rounded-2xl text-white">
            <p className="text-[10px] font-black opacity-85 uppercase tracking-wider">
              Total Extras
            </p>
            <p className="text-xl font-black mt-1">
              {totales.totalIngresosExtra.toFixed(2)} Bs.
            </p>
          </div>

          <div className="bg-orange-600 p-5 rounded-2xl text-white">
            <p className="text-[10px] font-black opacity-85 uppercase tracking-wider">
              Total Ef. Turno
            </p>
            <p className="text-xl font-black mt-1">
              {totales.totalEfectivo.toFixed(2)} Bs.
            </p>
          </div>

          <div className="bg-amber-600 p-5 rounded-2xl text-white">
            <p className="text-[10px] font-black opacity-85 uppercase tracking-wider">
              Total QR Turno
            </p>
            <p className="text-xl font-black mt-1">
              {totales.totalQR.toFixed(2)} Bs.
            </p>
          </div>

          <div className="bg-green-600 p-5 rounded-2xl text-white">
            <p className="text-[10px] font-black opacity-85 uppercase tracking-wider">
              Total Turno QR y Ef.
            </p>
            <p className="text-xl font-black mt-1">
              {(Number(totales.totalQR) + Number(totales.totalEfectivo)).toFixed(
                2,
              )}{" "}
              Bs.
            </p>
          </div>
        </div>

        {/* Tabla rescatada de 5 columnas */}
        <div>
          <div className="grid grid-cols-5 gap-4 px-4 py-2 text-[10px] font-black text-slate-400 uppercase tracking-wider">
            <div>Cliente</div>
            <div>Obs</div>
            <div className="text-right">Efectivo</div>
            <div className="text-right">QR</div>
            <div className="text-right">Monto</div>
          </div>

          <div className="space-y-2.5 mt-1">
            {movimientos.map((m) => {
              const montoTotalFila =
                Number(m.monto_a_cuenta) || Number(m.monto_reserva) || 0;
              return (
                <div
                  key={m.id}
                  className="grid grid-cols-5 gap-4 items-center p-4 bg-slate-50 rounded-2xl border border-slate-100"
                >
                  <p className="font-bold text-slate-800 uppercase text-xs">
                    {m.huesped_referencia || "-"}
                  </p>
                  <p className="font-bold text-slate-400 uppercase text-xs">
                    {m.observaciones || "-"}
                  </p>
                  <p className="font-bold text-slate-800 truncate text-right text-xs sm:text-sm">
                    {Number(m.monto_efectivo || 0).toFixed(2)}
                  </p>
                  <p className="font-bold text-slate-400 uppercase text-right text-xs sm:text-sm">
                    {Number(m.monto_qr || 0).toFixed(2)}
                  </p>
                  <p className="font-black text-emerald-600 text-right text-xs sm:text-sm">
                    +{montoTotalFila.toFixed(2)} Bs.
                  </p>
                </div>
              );
            })}

            {gastos.map((g) => (
              <div
                key={g.id}
                className="grid grid-cols-5 gap-4 items-center p-4 bg-rose-50/40 rounded-2xl border border-rose-100"
              >
                <p className="font-bold text-slate-800 uppercase text-xs">
                  {g.huesped_referencia || "-"}
                </p>
                <p className="font-bold text-slate-500 uppercase text-xs">
                  Gasto: {g.descripcion}
                </p>
                <p className="font-bold text-slate-800 text-right text-xs sm:text-sm">
                  {g.tipo_pago === "efectivo"
                    ? Number(g.monto).toFixed(2)
                    : "-"}
                </p>
                <p className="font-bold text-slate-400 text-right text-xs sm:text-sm">
                  {g.tipo_pago === "qr" ? Number(g.monto).toFixed(2) : "-"}
                </p>
                <p className="font-black text-rose-600 text-right text-xs sm:text-sm">
                  -{Number(g.monto).toFixed(2)} Bs.
                </p>
              </div>
            ))}

            {ingresosExtra.map((i) => (
              <div
                key={i.id}
                className="grid grid-cols-5 gap-4 items-center p-4 bg-emerald-50 rounded-2xl border border-emerald-100"
              >
                <p className="font-bold text-slate-800 uppercase text-xs">
                  Extra: {i.descripcion}
                </p>
                <p className="font-bold text-emerald-600 uppercase text-xs">
                  {i.categoria}
                </p>
                <p className="font-bold text-slate-800 text-right text-xs sm:text-sm">
                  {i.tipo_pago === "efectivo"
                    ? Number(i.monto).toFixed(2)
                    : "-"}
                </p>
                <p className="font-bold text-slate-400 text-right text-xs sm:text-sm">
                  {i.tipo_pago === "qr" ? Number(i.monto).toFixed(2) : "-"}
                </p>
                <p className="font-black text-emerald-600 text-right text-xs sm:text-sm">
                  +{Number(i.monto).toFixed(2)} Bs.
                </p>
              </div>
            ))}

            {movimientos.length === 0 &&
              gastos.length === 0 &&
              ingresosExtra.length === 0 && (
                <div className="text-center py-8 text-xs font-bold text-slate-400">
                  No hay movimientos registrados en este turno.
                </div>
              )}
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onClose}
            className="bg-slate-900 hover:bg-slate-800 text-white px-5 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
          >
            Cerrar detalles
          </button>
        </div>
      </div>
    </div>
  );
}

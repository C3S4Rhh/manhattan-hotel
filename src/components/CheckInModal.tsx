"use client";

import { useEffect, useRef } from "react";
import { useCheckIn } from "@/hook/useCheckIn";
import { GuestForm } from "./GuestForm";

export function CheckInModal({ hab, usuario, onClose, onSuccess }: any) {
  const {
    numPersonas,
    diasEstadia,
    manejarCambioDias,
    huespedes,
    fechaIngreso,
    precioFinal,
    adelanto,
    cargando,
    pagoEfectivo,
    setPagoEfectivo,
    pagoQR,
    setPagoQR,
    estadoLimpieza,
    setEstadoLimpieza,
    setPrecioBaseUnitario,
    setPrecioFinal,
    setFechaIngreso,
    manejarCambioPersonas,
    actualizarHuesped,
    autoCompletarHuesped,
    registrarIngreso,
  } = useCheckIn(hab, usuario, onSuccess);

  const reservaOrigen =
    hab?.reserva_activa ?? hab?.reserva_proxima ?? hab?.prellenado_checkin ?? null;

  const aplicadoReservaRef = useRef<string | number | boolean>(false);

  useEffect(() => {
    if (!reservaOrigen) return;
    const claveReserva = reservaOrigen.id ?? reservaOrigen.reserva_id ?? true;
    if (aplicadoReservaRef.current === claveReserva) return;
    aplicadoReservaRef.current = claveReserva;

    const paxReserva = Number(reservaOrigen.nro_personas);
    if (paxReserva > 0 && paxReserva !== numPersonas) {
      manejarCambioPersonas(paxReserva);
    }

    const diasReserva = Number(reservaOrigen.cantidad_dias);
    if (diasReserva > 0 && diasReserva !== diasEstadia) {
      manejarCambioDias(diasReserva);
    }

    const totalReserva = Number(reservaOrigen.monto_total);
    const diasBase = diasReserva > 0 ? diasReserva : Math.max(1, diasEstadia);
    if (totalReserva > 0) {
      setPrecioBaseUnitario(totalReserva / diasBase);
      setPrecioFinal(totalReserva);
    }

    const nombreTitular =
      reservaOrigen.huesped_nombre || reservaOrigen.cliente || "";
    const celularTitular = reservaOrigen.huesped_telefono || "";

    if (nombreTitular || celularTitular) {
      actualizarHuesped(0, {
        ...(huespedes?.[0] || {}),
        ...(nombreTitular ? { nombre: nombreTitular } : {}),
        ...(celularTitular
          ? { celular: celularTitular, telefono: celularTitular }
          : {}),
      });
    }
  }, [
    reservaOrigen,
    numPersonas,
    diasEstadia,
    manejarCambioPersonas,
    manejarCambioDias,
    setPrecioBaseUnitario,
    setPrecioFinal,
    actualizarHuesped,
    huespedes,
  ]);

  const adelantoReserva = Number(
    reservaOrigen?.monto_adelanto ?? adelanto ?? 0
  );
  const medioAdelantoTexto =
    reservaOrigen?.tipo_pago === "qr"
      ? "QR"
      : reservaOrigen?.tipo_pago === "efectivo"
        ? "Efectivo"
        : "Sin adelanto";

  const pagadoTotal =
    adelantoReserva + Number(pagoEfectivo || 0) + Number(pagoQR || 0);
  const saldoPendiente = Math.max(0, Number(precioFinal || 0) - pagadoTotal);

  const displayResponsable =
    usuario?.nombre || usuario?.user_metadata?.nombre || "admin";

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-[100] flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden border border-slate-100 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="bg-slate-900 p-6 text-white shrink-0">
          <div className="flex justify-between items-center">
            <div>
              <p className="text-[10px] font-bold text-blue-400 uppercase tracking-[0.3em]">
                Check-In Detallado
              </p>
              <h2 className="text-2xl font-black italic">
                HABITACIÓN #{hab?.numero}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-white transition-colors text-2xl cursor-pointer"
            >
              ×
            </button>
          </div>
        </div>

        <form
          className="p-8 space-y-6 overflow-y-auto"
          onSubmit={registrarIngreso}
        >
          {/* Resumen si proviene de una reserva */}
          {reservaOrigen && (
            <div className="bg-violet-50 border border-violet-200 rounded-2xl p-3.5 flex items-center justify-between gap-3 text-xs">
              <div>
                <p className="font-black text-violet-900 uppercase text-[10px] tracking-wider">
                  Datos cargados desde reserva
                </p>
                <p className="font-bold text-violet-800 mt-0.5">
                  {reservaOrigen.huesped_nombre ||
                    reservaOrigen.cliente ||
                    "Huésped reservado"}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-black text-violet-600 uppercase">
                  Adelanto ({medioAdelantoTexto})
                </p>
                <p className="font-black text-sm text-violet-900">
                  Bs {adelantoReserva}
                </p>
              </div>
            </div>
          )}

          {/* Grid de Precios y Personas */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-[10px] font-black text-slate-400 uppercase ml-1">
                Nº de Personas
              </label>
              <select
                value={numPersonas}
                onChange={(e) => manejarCambioPersonas(Number(e.target.value))}
                className="w-full border-2 border-slate-100 p-3 rounded-xl outline-none focus:border-blue-500 bg-slate-50 font-bold"
              >
                {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <option key={n} value={n}>
                    {n} Pax
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-black text-slate-400 uppercase ml-1">
                Precio Total (Bs.)
              </label>
              <input
                type="number"
                value={precioFinal}
                onWheel={(e) => (e.target as HTMLInputElement).blur()}
                onChange={(e) => {
                  const nuevoTotal = Number(e.target.value);
                  const divisor = diasEstadia > 0 ? diasEstadia : 1;
                  setPrecioBaseUnitario(nuevoTotal / divisor);
                  setPrecioFinal(nuevoTotal);
                }}
                className="w-full border-2 border-slate-100 p-3 rounded-xl outline-none focus:border-blue-500 bg-slate-50 font-bold text-blue-600"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-black text-slate-400 uppercase ml-1">
                Días de estadía
              </label>
              <input
                type="number"
                min="1"
                value={diasEstadia}
                onWheel={(e) => (e.target as HTMLInputElement).blur()}
                onChange={(e) => manejarCambioDias(Number(e.target.value))}
                className="w-full border-2 border-slate-100 p-3 rounded-xl outline-none focus:border-blue-500 bg-slate-50 font-bold"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-black text-amber-600 uppercase ml-1">
                Saldo Previsto (Bs.)
              </label>
              <input
                type="number"
                value={saldoPendiente}
                disabled
                className="w-full border-2 border-amber-100 p-3 rounded-xl bg-amber-50/60 font-bold text-amber-800"
              />
            </div>
          </div>

          {/* Pago Mixto al Ingresar */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-[10px] font-black text-emerald-600 uppercase ml-1">
                Pago Efectivo (Bs.)
              </label>
              <input
                type="number"
                step="0.01"
                placeholder="0.00"
                value={pagoEfectivo}
                onWheel={(e) => (e.target as HTMLInputElement).blur()}
                onChange={(e) => setPagoEfectivo(Number(e.target.value))}
                className="w-full border-2 border-emerald-100 p-3 rounded-xl bg-emerald-50 font-bold text-emerald-600"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-black text-sky-600 uppercase ml-1">
                Pago QR (Bs.)
              </label>
              <input
                type="number"
                step="0.01"
                placeholder="0.00"
                value={pagoQR}
                onWheel={(e) => (e.target as HTMLInputElement).blur()}
                onChange={(e) => setPagoQR(Number(e.target.value))}
                className="w-full border-2 border-sky-100 p-3 rounded-xl bg-sky-50 font-bold text-sky-600"
              />
            </div>
          </div>

          {/* Estado de Limpieza */}
          <div className="space-y-2">
            <label className="text-[10px] font-black text-slate-400 uppercase ml-1">
              Estado de Limpieza al Ingresar
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setEstadoLimpieza("sl")}
                className={`flex-1 py-3 rounded-xl text-[10px] font-black transition-all cursor-pointer ${
                  estadoLimpieza === "sl"
                    ? "bg-emerald-500 text-white"
                    : "bg-slate-100 text-slate-400"
                }`}
              >
                S.L.
              </button>
              <button
                type="button"
                onClick={() => setEstadoLimpieza("lo")}
                className={`flex-1 py-3 rounded-xl text-[10px] font-black transition-all cursor-pointer ${
                  estadoLimpieza === "lo"
                    ? "bg-rose-500 text-white"
                    : "bg-slate-100 text-slate-400"
                }`}
              >
                L.O.
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-[10px] font-black text-slate-400 uppercase ml-1">
                Adelanto Reserva (Bs.)
              </label>
              <input
                type="number"
                value={adelantoReserva}
                disabled
                className="w-full border-2 border-slate-100 p-3 rounded-xl bg-slate-100 font-bold text-emerald-600"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-black text-slate-400 uppercase ml-1">
                Ingreso
              </label>
              <input
                type="datetime-local"
                value={fechaIngreso}
                onChange={(e) => setFechaIngreso(e.target.value)}
                className="w-full border-2 border-slate-100 p-3 rounded-xl outline-none focus:border-blue-500 bg-slate-50 font-bold text-xs"
              />
            </div>
          </div>

          <div className="space-y-4 border-t border-slate-100 pt-4">
            <p className="text-[12px] font-black text-slate-500 uppercase tracking-widest text-center">
              Fichas de Clientes
            </p>
            {huespedes.map((h: any, i: number) => (
              <GuestForm
                key={i}
                index={i}
                huesped={h}
                onChange={actualizarHuesped}
                onAutoCompletar={autoCompletarHuesped}
              />
            ))}
          </div>

          <div className="bg-slate-50 p-4 rounded-2xl border border-dashed border-slate-200 flex items-center justify-between">
            <span className="text-[10px] font-black text-slate-400 uppercase">
              Responsable del Registro:
            </span>
            <span className="text-xs font-bold text-slate-700 bg-white px-3 py-1 rounded-full shadow-sm border border-slate-100">
              👤 {displayResponsable}
            </span>
          </div>

          <div className="pt-2 flex gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 bg-slate-100 text-slate-500 font-bold py-4 rounded-xl hover:bg-slate-200 transition-all uppercase text-xs cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={cargando}
              className="flex-[2] bg-blue-600 text-white font-black py-4 rounded-xl hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 uppercase text-xs tracking-widest cursor-pointer"
            >
              {cargando ? "Guardando..." : "Finalizar Registro"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

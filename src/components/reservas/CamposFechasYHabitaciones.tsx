"use client";

import { useRef } from "react";

interface CamposFechasYHabitacionesProps {
  fechaInicio: string;
  fechaFin: string;
  arrivalDisplay: string;
  departureDisplay: string;
  onArrivalDisplayChange: (val: string) => void;
  onDepartureDisplayChange: (val: string) => void;
  onActualizarIngreso: (iso: string) => void;
  onActualizarSalida: (iso: string) => void;
  onAplicarNochesRapidas: (dias: number) => void;
  habitaciones: any[];
  idsSeleccionadas: string[];
  getEstadoHabitacion: (hab: any) => { label: string; disponible: boolean };
  onToggleHabitacion: (hab: any) => void;
}

export function CamposFechasYHabitaciones({
  fechaInicio,
  fechaFin,
  arrivalDisplay,
  departureDisplay,
  onArrivalDisplayChange,
  onDepartureDisplayChange,
  onActualizarIngreso,
  onActualizarSalida,
  onAplicarNochesRapidas,
  habitaciones,
  idsSeleccionadas,
  getEstadoHabitacion,
  onToggleHabitacion,
}: CamposFechasYHabitacionesProps) {
  const arrivalPickerRef = useRef<HTMLInputElement>(null);
  const departurePickerRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <div className="space-y-1.5">
        <label
          htmlFor="arrival-display"
          className="block text-xs font-black uppercase tracking-wider text-slate-700"
        >
          Fecha de ingreso · día/mes/año
        </label>
        <div className="relative flex items-center">
          <input
            id="arrival-display"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            placeholder="dd/mm/aaaa"
            pattern="[0-9]{2}/[0-9]{2}/[0-9]{4}"
            required
            value={arrivalDisplay}
            onChange={(e) => onArrivalDisplayChange(e.target.value)}
            className="w-full pr-10 pl-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50/50 text-sm text-slate-800 outline-none focus:bg-white focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 transition-all"
          />
          <button
            type="button"
            onClick={() =>
              arrivalPickerRef.current?.showPicker?.() ||
              arrivalPickerRef.current?.click()
            }
            aria-label="Elegir fecha de ingreso en calendario"
            className="absolute right-2.5 w-7 h-7 rounded-xl hover:bg-slate-200/70 text-slate-500 flex items-center justify-center text-sm cursor-pointer transition-colors"
          >
            📅
          </button>
          <input
            ref={arrivalPickerRef}
            type="date"
            tabIndex={-1}
            value={fechaInicio}
            onChange={(e) => e.target.value && onActualizarIngreso(e.target.value)}
            className="sr-only"
          />
        </div>
        <input type="hidden" name="arrival" value={fechaInicio} />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="departure-display"
          className="block text-xs font-black uppercase tracking-wider text-slate-700"
        >
          Fecha de salida · día/mes/año
        </label>
        <div className="relative flex items-center">
          <input
            id="departure-display"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            placeholder="dd/mm/aaaa"
            pattern="[0-9]{2}/[0-9]{2}/[0-9]{4}"
            required
            value={departureDisplay}
            onChange={(e) => onDepartureDisplayChange(e.target.value)}
            className="w-full pr-10 pl-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50/50 text-sm text-slate-800 outline-none focus:bg-white focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 transition-all"
          />
          <button
            type="button"
            onClick={() =>
              departurePickerRef.current?.showPicker?.() ||
              departurePickerRef.current?.click()
            }
            aria-label="Elegir fecha de salida en calendario"
            className="absolute right-2.5 w-7 h-7 rounded-xl hover:bg-slate-200/70 text-slate-500 flex items-center justify-center text-sm cursor-pointer transition-colors"
          >
            📅
          </button>
          <input
            ref={departurePickerRef}
            type="date"
            tabIndex={-1}
            min={fechaInicio}
            value={fechaFin}
            onChange={(e) => e.target.value && onActualizarSalida(e.target.value)}
            className="sr-only"
          />
        </div>
        <input type="hidden" name="departure" value={fechaFin} />
      </div>

      <div className="sm:col-span-2 flex items-center gap-2 flex-wrap">
        <span className="text-[11px] font-bold text-slate-400">
          Salida rápida:
        </span>
        {[
          { label: "+1 noche", dias: 1 },
          { label: "+2 noches", dias: 2 },
          { label: "+3 noches", dias: 3 },
          { label: "1 semana", dias: 7 },
        ].map((preset) => (
          <button
            key={preset.dias}
            type="button"
            onClick={() => onAplicarNochesRapidas(preset.dias)}
            className="px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-violet-100 text-slate-600 hover:text-violet-700 text-[11px] font-bold transition-colors cursor-pointer"
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="sm:col-span-2 space-y-2">
        <label className="block text-xs font-black uppercase tracking-wider text-slate-700">
          Habitaciones disponibles ({idsSeleccionadas.length} seleccionadas)
        </label>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-52 overflow-y-auto p-3 rounded-2xl border border-slate-200 bg-slate-50/70">
          {habitaciones.map((hab) => {
            const estado = getEstadoHabitacion(hab);
            const seleccionada = idsSeleccionadas.includes(String(hab.id));
            return (
              <label
                key={hab.id}
                className={`flex items-start gap-2 p-2.5 rounded-xl border text-xs transition-all cursor-pointer select-none ${
                  !estado.disponible
                    ? "opacity-55 bg-slate-100 border-slate-200 cursor-not-allowed"
                    : seleccionada
                      ? "bg-violet-50 border-violet-500 ring-2 ring-violet-500/20"
                      : "bg-white border-slate-200 hover:border-slate-300"
                }`}
              >
                <input
                  type="checkbox"
                  name="rooms"
                  value={String(hab.numero)}
                  checked={seleccionada}
                  disabled={!estado.disponible}
                  onChange={() => onToggleHabitacion(hab)}
                  className="mt-0.5 accent-violet-600 rounded"
                />
                <span className="leading-tight">
                  <strong className="block font-black text-slate-800">
                    #{hab.numero}
                  </strong>
                  <small className="block text-[10px] font-medium text-slate-500">
                    {hab.tipo || "Habitación"} · Bs {hab.precio_base}
                  </small>
                  {!estado.disponible && (
                    <span className="inline-block mt-1 text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                      {estado.label}
                    </span>
                  )}
                </span>
              </label>
            );
          })}
        </div>
        <p className="text-xs text-slate-400">
          Puedes dejar la habitación sin asignar y elegirla después.
        </p>
      </div>
    </>
  );
}
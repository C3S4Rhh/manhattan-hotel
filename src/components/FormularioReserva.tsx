"use client";

import { useState, useEffect, useCallback } from "react";
import {
  isoToDisplay,
  displayToIso,
  formatMaskedDate,
  sumarDiasIso,
  calcularDiasReserva,
} from "@/utils/fechasReserva";
import { useReservaFormData } from "@/hook/useReservaFormData";
import { guardarReservaFormulario } from "@/services/guardarReservaFormulario";
import { CamposFechasYHabitaciones } from "./reservas/CamposFechasYHabitaciones";
import { DistribucionAdelantoBox } from "./reservas/DistribucionAdelantoBox";

interface FormularioReservaProps {
  onBack: () => void;
  onCreated?: () => void;
  fechaInicial?: string;
  reservaEditar?: any | null;
}

function resolverTipoPagoInicial(
  reservaEditar: any | null
): "efectivo" | "qr" | "sin_adelanto" {
  const monto = Number(reservaEditar?.monto_adelanto || 0);
  if (monto === 0) return "sin_adelanto";
  const qr = Number(reservaEditar?.adelanto_qr || 0);
  const ef = Number(reservaEditar?.adelanto_efectivo || 0);
  if (qr > 0 && ef === 0) return "qr";
  if (ef > 0 && qr === 0) return "efectivo";
  return reservaEditar?.tipo_pago || "efectivo";
}

export function FormularioReserva({
  onBack,
  onCreated,
  fechaInicial,
  reservaEditar = null,
}: FormularioReservaProps) {
  const esEdicion = Boolean(reservaEditar?.id);
  const [cargando, setCargando] = useState(false);
  const [modoDistribucion, setModoDistribucion] = useState<"igual" | "manual">(
    "igual"
  );

  const inicioInicial =
    reservaEditar?.fecha_inicio?.slice(0, 10) ||
    fechaInicial ||
    new Date().toISOString().split("T")[0];
  const finInicial =
    reservaEditar?.fecha_fin?.slice(0, 10) || sumarDiasIso(inicioInicial, 1);

  const [formData, setFormData] = useState({
    huesped_nombre: reservaEditar?.huesped_nombre || "",
    huesped_telefono: reservaEditar?.huesped_telefono || "",
    fecha_inicio: inicioInicial,
    fecha_fin: finInicial,
    modo_hora: (reservaEditar?.hora_confirmada ? "known" : "unknown") as
      | "unknown"
      | "known",
    hora_llegada: reservaEditar?.hora_llegada
      ? String(reservaEditar.hora_llegada).slice(0, 5)
      : "14:00",
    nro_personas: reservaEditar?.nro_personas ?? 1,
    observaciones: reservaEditar?.observaciones || "",
    ids_habitaciones: reservaEditar?.id_habitacion
      ? [String(reservaEditar.id_habitacion)]
      : ([] as string[]),
    monto_adelanto: Number(reservaEditar?.monto_adelanto || 0),
    tipo_pago: resolverTipoPagoInicial(reservaEditar),
  });

  const [arrivalDisplay, setArrivalDisplay] = useState(isoToDisplay(inicioInicial));
  const [departureDisplay, setDepartureDisplay] = useState(
    isoToDisplay(finInicial)
  );

  useEffect(() => {
    const inicio =
      reservaEditar?.fecha_inicio?.slice(0, 10) ||
      fechaInicial ||
      new Date().toISOString().split("T")[0];
    const fin = reservaEditar?.fecha_fin?.slice(0, 10) || sumarDiasIso(inicio, 1);

    setFormData({
      huesped_nombre: reservaEditar?.huesped_nombre || "",
      huesped_telefono: reservaEditar?.huesped_telefono || "",
      fecha_inicio: inicio,
      fecha_fin: fin,
      modo_hora: (reservaEditar?.hora_confirmada ? "known" : "unknown") as
        | "unknown"
        | "known",
      hora_llegada: reservaEditar?.hora_llegada
        ? String(reservaEditar.hora_llegada).slice(0, 5)
        : "14:00",
      nro_personas: reservaEditar?.nro_personas ?? 1,
      observaciones: reservaEditar?.observaciones || "",
      ids_habitaciones: reservaEditar?.id_habitacion
        ? [String(reservaEditar.id_habitacion)]
        : ([] as string[]),
      monto_adelanto: Number(reservaEditar?.monto_adelanto || 0),
      tipo_pago: resolverTipoPagoInicial(reservaEditar),
    });
    setArrivalDisplay(isoToDisplay(inicio));
    setDepartureDisplay(isoToDisplay(fin));
    setModoDistribucion("igual");
  }, [reservaEditar, fechaInicial]);

  const setIdsHabitaciones = useCallback(
    (updater: (prev: string[]) => string[]) => {
      setFormData((prev) => ({
        ...prev,
        ids_habitaciones: updater(prev.ids_habitaciones),
      }));
    },
    []
  );

  const {
    habitaciones,
    usuarioActual,
    rangoActivo,
    getEstadoHabitacion,
    diasEstimados,
    adelantosManuales,
    setAdelantosManuales,
    totalAdelantoManual,
  } = useReservaFormData({
    arrivalDisplay,
    departureDisplay,
    fechaInicioFallback: formData.fecha_inicio,
    fechaFinFallback: formData.fecha_fin,
    modoHora: formData.modo_hora,
    horaLlegada: formData.hora_llegada,
    reservaEditarId: reservaEditar?.id,
    idsHabitaciones: formData.ids_habitaciones,
    setIdsHabitaciones,
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !cargando) onBack();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onBack, cargando]);

  const actualizarFechaIngreso = (nuevoIso: string) => {
    setArrivalDisplay(isoToDisplay(nuevoIso));
    setFormData((prev) => {
      let salida = prev.fecha_fin;
      if (!salida || salida <= nuevoIso) {
        salida = sumarDiasIso(nuevoIso, 1);
        setDepartureDisplay(isoToDisplay(salida));
      }
      return { ...prev, fecha_inicio: nuevoIso, fecha_fin: salida };
    });
  };

  const actualizarFechaSalida = (nuevoIso: string) => {
    setDepartureDisplay(isoToDisplay(nuevoIso));
    setFormData((prev) => ({ ...prev, fecha_fin: nuevoIso }));
  };

  const handleArrivalDisplayChange = (val: string) => {
    const masked = formatMaskedDate(val);
    setArrivalDisplay(masked);
    const iso = displayToIso(masked);
    if (iso) actualizarFechaIngreso(iso);
  };

  const handleDepartureDisplayChange = (val: string) => {
    const masked = formatMaskedDate(val);
    setDepartureDisplay(masked);
    const iso = displayToIso(masked);
    if (iso) actualizarFechaSalida(iso);
  };

  const aplicarNochesRapidas = (noches: number) => {
    const baseIso = displayToIso(arrivalDisplay) || formData.fecha_inicio;
    if (!baseIso) return;
    const salidaIso = sumarDiasIso(baseIso, noches);
    setFormData((prev) => ({
      ...prev,
      fecha_inicio: baseIso,
      fecha_fin: salidaIso,
    }));
    setDepartureDisplay(isoToDisplay(salidaIso));
  };

  const toggleSeleccionarHabitacion = (hab: any) => {
    const estado = getEstadoHabitacion(hab);
    if (!estado.disponible) {
      alert(
        `Hab. #${hab.numero} no está disponible (${estado.label}) entre ${rangoActivo.inicio} y ${rangoActivo.fin}.`
      );
      return;
    }
    setIdsHabitaciones((prev) => {
      const idStr = String(hab.id);
      const ya = prev.includes(idStr);
      if (esEdicion) return ya ? [] : [idStr];
      return ya ? prev.filter((id) => id !== idStr) : [...prev, idStr];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cargando) return;

    const { inicio: isoInicio, fin: isoFin } = rangoActivo;
    if (!isoInicio || !isoFin) return alert("Ingresa fechas válidas (dd/mm/aaaa).");
    if (formData.ids_habitaciones.length === 0)
      return alert("Selecciona al menos una habitación disponible.");
    if (isoInicio >= isoFin)
      return alert("La fecha de salida debe ser posterior a la de ingreso.");

    for (const idHab of formData.ids_habitaciones) {
      const hab = habitaciones.find((h) => String(h.id) === String(idHab));
      if (!hab) continue;
      const estado = getEstadoHabitacion(hab);
      if (!estado.disponible) {
        return alert(
          `Hab. #${hab.numero} está ${estado.label} entre ${isoInicio} y ${isoFin}.`
        );
      }
    }

    const adelantoTotal =
      formData.tipo_pago === "sin_adelanto"
        ? 0
        : Math.max(0, Number(formData.monto_adelanto) || 0);

    if (
      !esEdicion &&
      formData.ids_habitaciones.length > 1 &&
      adelantoTotal > 0 &&
      modoDistribucion === "manual" &&
      Math.abs(totalAdelantoManual - adelantoTotal) > 0.01
    ) {
      return alert(
        `La suma distribuida (Bs ${totalAdelantoManual}) debe ser igual al adelanto total (Bs ${adelantoTotal}).`
      );
    }

    const dias = calcularDiasReserva(
      isoInicio,
      isoFin,
      formData.modo_hora,
      formData.hora_llegada
    );
    const horaEfectiva =
      formData.modo_hora === "known" ? formData.hora_llegada : "14:00";
    const horaFormateada =
      horaEfectiva.length === 5 ? `${horaEfectiva}:00` : horaEfectiva;

    setCargando(true);
    try {
      await guardarReservaFormulario({
        esEdicion,
        reservaEditarId: reservaEditar?.id,
        isoInicio,
        isoFin,
        dias,
        horaFormateada,
        horaConfirmada: formData.modo_hora === "known",
        adelantoTotal,
        modoDistribucion,
        adelantosManuales,
        tipoPago: formData.tipo_pago,
        usuarioActual,
        habitaciones,
        formData,
      });

      alert(
        esEdicion
          ? "Reserva actualizada exitosamente."
          : "Reserva y movimientos de caja registrados exitosamente."
      );
      onCreated?.();
      onBack();
    } catch (error: any) {
      console.error("Error al guardar reserva:", error);
      alert("Error al procesar la reserva: " + (error.message || "Intenta nuevamente"));
    } finally {
      setCargando(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      onClick={() => !cargando && onBack()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={esEdicion ? "Editar reserva" : "Nueva reserva"}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
      >
        <div className="px-6 py-5 border-b border-slate-100 flex items-start justify-between gap-4 bg-white">
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-800 tracking-tight">
              {esEdicion ? "Editar reserva" : "Nueva reserva"}
            </h2>
            <p className="text-xs sm:text-sm font-medium text-slate-500">
              {esEdicion
                ? "Modifica los datos de la reserva seleccionada"
                : "Completa los datos para registrar la reserva"}
            </p>
          </div>
          <button
            type="button"
            onClick={onBack}
            aria-label="Cerrar"
            className="w-9 h-9 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-500 hover:text-slate-800 font-black text-lg flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            ×
          </button>
        </div>

        <form
          id="booking-form"
          onSubmit={handleSubmit}
          className="p-6 overflow-y-auto space-y-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <label
                htmlFor="guest-name"
                className="block text-xs font-black uppercase tracking-wider text-slate-700"
              >
                Nombre del huésped
              </label>
              <input
                id="guest-name"
                name="guest"
                type="text"
                required
                maxLength={120}
                placeholder="Nombre y apellido"
                autoComplete="off"
                value={formData.huesped_nombre}
                onChange={(e) =>
                  setFormData({ ...formData, huesped_nombre: e.target.value })
                }
                className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50/50 text-sm text-slate-800 outline-none focus:bg-white focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 transition-all"
              />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label
                htmlFor="guest-phone"
                className="block text-xs font-black uppercase tracking-wider text-slate-700"
              >
                Teléfono
              </label>
              <input
                id="guest-phone"
                name="phone"
                type="tel"
                maxLength={40}
                placeholder="Número de contacto"
                autoComplete="off"
                value={formData.huesped_telefono}
                onChange={(e) =>
                  setFormData({ ...formData, huesped_telefono: e.target.value })
                }
                className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50/50 text-sm text-slate-800 outline-none focus:bg-white focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 transition-all"
              />
            </div>

            <CamposFechasYHabitaciones
              fechaInicio={formData.fecha_inicio}
              fechaFin={formData.fecha_fin}
              arrivalDisplay={arrivalDisplay}
              departureDisplay={departureDisplay}
              onArrivalDisplayChange={handleArrivalDisplayChange}
              onDepartureDisplayChange={handleDepartureDisplayChange}
              onActualizarIngreso={actualizarFechaIngreso}
              onActualizarSalida={actualizarFechaSalida}
              onAplicarNochesRapidas={aplicarNochesRapidas}
              habitaciones={habitaciones}
              idsSeleccionadas={formData.ids_habitaciones}
              getEstadoHabitacion={getEstadoHabitacion}
              onToggleHabitacion={toggleSeleccionarHabitacion}
            />

            <div className="space-y-1.5">
              <label
                htmlFor="arrival-time-mode"
                className="block text-xs font-black uppercase tracking-wider text-slate-700"
              >
                Hora de llegada
              </label>
              <select
                id="arrival-time-mode"
                name="timeMode"
                value={formData.modo_hora}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    modo_hora: e.target.value as "unknown" | "known",
                  })
                }
                className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50/50 text-sm text-slate-800 outline-none focus:bg-white focus:border-violet-500"
              >
                <option value="unknown">Sin confirmar</option>
                <option value="known">Hora confirmada</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="reservation-people"
                className="block text-xs font-black uppercase tracking-wider text-slate-700"
              >
                N.º de personas
              </label>
              <input
                id="reservation-people"
                name="people"
                type="number"
                min={1}
                max={30}
                step={1}
                required
                value={formData.nro_personas}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    nro_personas: Math.max(1, parseInt(e.target.value) || 1),
                  })
                }
                className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50/50 text-sm text-slate-800 outline-none focus:bg-white focus:border-violet-500"
              />
            </div>

            {formData.modo_hora === "known" && (
              <div className="sm:col-span-2 space-y-1.5">
                <label
                  htmlFor="arrival-time"
                  className="block text-xs font-black uppercase tracking-wider text-slate-700"
                >
                  Hora confirmada
                </label>
                <input
                  id="arrival-time"
                  name="time"
                  type="time"
                  value={formData.hora_llegada}
                  onChange={(e) =>
                    setFormData({ ...formData, hora_llegada: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50/50 text-sm text-slate-800 outline-none focus:bg-white focus:border-violet-500"
                />
              </div>
            )}

            <div className="sm:col-span-2 space-y-1.5">
              <label
                htmlFor="reservation-notes"
                className="block text-xs font-black uppercase tracking-wider text-slate-700"
              >
                Observaciones
              </label>
              <textarea
                id="reservation-notes"
                name="notes"
                maxLength={500}
                rows={3}
                placeholder="Indicaciones para recepción"
                value={formData.observaciones}
                onChange={(e) =>
                  setFormData({ ...formData, observaciones: e.target.value })
                }
                className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50/50 text-sm text-slate-800 outline-none focus:bg-white focus:border-violet-500 resize-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="payment"
                className="block text-xs font-black uppercase tracking-wider text-slate-700"
              >
                Medio del adelanto
              </label>
              <select
                id="payment"
                name="payment"
                value={formData.tipo_pago}
                onChange={(e) => {
                  const nuevoMedio = e.target.value as
                    | "efectivo"
                    | "qr"
                    | "sin_adelanto";
                  setFormData((prev) => ({
                    ...prev,
                    tipo_pago: nuevoMedio,
                    monto_adelanto:
                      nuevoMedio === "sin_adelanto" ? 0 : prev.monto_adelanto,
                  }));
                }}
                className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50/50 text-sm text-slate-800 outline-none focus:bg-white focus:border-violet-500"
              >
                <option value="efectivo">Efectivo</option>
                <option value="qr">QR</option>
                <option value="sin_adelanto">Sin adelanto</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="advance"
                className="block text-xs font-black uppercase tracking-wider text-slate-700"
              >
                Adelanto · Bs
              </label>
              <input
                id="advance"
                name="advance"
                type="number"
                min={0}
                step={1}
                disabled={formData.tipo_pago === "sin_adelanto"}
                value={formData.monto_adelanto}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    monto_adelanto: Math.max(0, parseInt(e.target.value) || 0),
                  })
                }
                className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-slate-50/50 text-sm text-slate-800 outline-none focus:bg-white focus:border-violet-500 disabled:opacity-50"
              />
            </div>

            {!esEdicion &&
              formData.ids_habitaciones.length > 1 &&
              formData.tipo_pago !== "sin_adelanto" &&
              formData.monto_adelanto > 0 && (
                <DistribucionAdelantoBox
                  idsHabitaciones={formData.ids_habitaciones}
                  habitaciones={habitaciones}
                  diasEstimados={diasEstimados}
                  montoAdelanto={formData.monto_adelanto}
                  modoDistribucion={modoDistribucion}
                  setModoDistribucion={setModoDistribucion}
                  adelantosManuales={adelantosManuales}
                  setAdelantosManuales={setAdelantosManuales}
                  totalAdelantoManual={totalAdelantoManual}
                />
              )}
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onBack}
              disabled={cargando}
              className="px-5 py-2.5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-black uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>

            <button
              type="submit"
              disabled={cargando}
              className="px-6 py-2.5 rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-violet-200 transition-all cursor-pointer disabled:opacity-50"
            >
              {cargando
                ? "Guardando..."
                : esEdicion
                  ? "Guardar cambios"
                  : "Registrar reserva"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

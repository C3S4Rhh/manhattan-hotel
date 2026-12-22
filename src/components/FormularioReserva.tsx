"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { registrarReservaConAdelanto } from "@/services/reservaService";
import { supabase } from "@/lib/supabase";

interface FormularioReservaProps {
  onBack: () => void;
  onCreated?: () => void;
  fechaInicial?: string;
  reservaEditar?: any | null;
}

function isoToDisplay(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function displayToIso(display: string): string | null {
  const match = display.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const [, d, m, y] = match;
  const day = Number(d);
  const month = Number(m);
  const year = Number(y);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const fecha = new Date(year, month - 1, day);
  if (
    fecha.getFullYear() !== year ||
    fecha.getMonth() !== month - 1 ||
    fecha.getDate() !== day
  ) {
    return null;
  }
  return `${y}-${m}-${d}`;
}

function formatMaskedDate(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

function sumarDiasIso(iso: string, dias: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  const fecha = new Date(y, m - 1, d + dias);
  const yyyy = fecha.getFullYear();
  const mm = String(fecha.getMonth() + 1).padStart(2, "0");
  const dd = String(fecha.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function calcularDiasReserva(
  isoInicio: string,
  isoFin: string,
  modoHora: "unknown" | "known",
  horaLlegada: string
): number {
  const [ai, mi, di] = isoInicio.split("-").map(Number);
  const [af, mf, df] = isoFin.split("-").map(Number);
  const inicio = new Date(ai, mi - 1, di);
  const fin = new Date(af, mf - 1, df);
  if (inicio >= fin) return 1;

  const diffTime = fin.getTime() - inicio.getTime();
  const diasNoches = Math.round(diffTime / (1000 * 60 * 60 * 24));

  const horaEfectiva = modoHora === "known" ? horaLlegada : "14:00";
  const [horaStr, minutoStr] = horaEfectiva.split(":");
  const horaInt = parseInt(horaStr) || 14;
  const minutoInt = parseInt(minutoStr) || 0;

  const minutosTotalesLlegada = horaInt * 60 + minutoInt;
  const minutosPermitidosInicio = 5 * 60;
  const minutosPermitidosFin = 13 * 60;

  let dias = diasNoches;
  const esHoraCortesia =
    minutosTotalesLlegada >= minutosPermitidosInicio &&
    minutosTotalesLlegada < minutosPermitidosFin;

  if (!esHoraCortesia && horaInt < 13) {
    dias = diasNoches + 1;
  }

  return Math.max(1, dias);
}

export function FormularioReserva({
  onBack,
  onCreated,
  fechaInicial,
  reservaEditar = null,
}: FormularioReservaProps) {
  const esEdicion = Boolean(reservaEditar?.id);

  const [habitaciones, setHabitaciones] = useState<any[]>([]);
  const [todasLasReservas, setTodasLasReservas] = useState<any[]>([]);
  const [hospedajesActivos, setHospedajesActivos] = useState<any[]>([]);
  const [usuarioActual, setUsuarioActual] = useState<string>("Administrador");
  const [cargando, setCargando] = useState(false);

  const [modoDistribucion, setModoDistribucion] = useState<"igual" | "manual">(
    "igual"
  );
  const [adelantosManuales, setAdelantosManuales] = useState<
    Record<string, number>
  >({});

  const arrivalPickerRef = useRef<HTMLInputElement>(null);
  const departurePickerRef = useRef<HTMLInputElement>(null);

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
    tipo_pago: (
      Number(reservaEditar?.monto_adelanto || 0) === 0
        ? "sin_adelanto"
        : reservaEditar?.tipo_pago || "efectivo"
    ) as "efectivo" | "qr" | "sin_adelanto",
  });

  const [arrivalDisplay, setArrivalDisplay] = useState<string>(
    isoToDisplay(inicioInicial)
  );
  const [departureDisplay, setDepartureDisplay] = useState<string>(
    isoToDisplay(finInicial)
  );

  const cargarDatos = async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (session?.user) {
      let nombreEncontrado = "Administrador";

      if (session.user.user_metadata?.nombre) {
        nombreEncontrado = session.user.user_metadata.nombre;
      } else if (session.user.email) {
        nombreEncontrado = session.user.email;
      }

      const { data: perfil } = await supabase
        .from("usuarios")
        .select("nombre")
        .eq("id", session.user.id)
        .single();

      if (perfil?.nombre) {
        nombreEncontrado = perfil.nombre;
      }

      setUsuarioActual(nombreEncontrado);
    }

    const { data: habs } = await supabase
      .from("habitaciones")
      .select("*")
      .order("numero");
    setHabitaciones(habs || []);

    const { data: res } = await supabase
      .from("reservas")
      .select("*, habitaciones(id, numero)")
      .neq("estado", "cancelada")
      .neq("estado", "anulada");
    setTodasLasReservas(res || []);

    const { data: hosp } = await supabase
      .from("hospedajes")
      .select("*, habitaciones(id, numero)")
      .eq("estado", "activo");
    setHospedajesActivos(hosp || []);
  };

  useEffect(() => {
    cargarDatos();
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !cargando) {
        onBack();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onBack, cargando]);

  // Mantiene adelantosManuales sincronizado cuando cambian las habitaciones seleccionadas
  useEffect(() => {
    setAdelantosManuales((prev) => {
      const next: Record<string, number> = {};
      for (const id of formData.ids_habitaciones) {
        next[id] = Math.max(0, Number(prev[id]) || 0);
      }
      return next;
    });
  }, [formData.ids_habitaciones]);

  const diasEstimados = useMemo(() => {
    const isoInicio = displayToIso(arrivalDisplay) || formData.fecha_inicio;
    const isoFin = displayToIso(departureDisplay) || formData.fecha_fin;
    if (!isoInicio || !isoFin) return 1;
    return calcularDiasReserva(
      isoInicio,
      isoFin,
      formData.modo_hora,
      formData.hora_llegada
    );
  }, [
    arrivalDisplay,
    departureDisplay,
    formData.fecha_inicio,
    formData.fecha_fin,
    formData.modo_hora,
    formData.hora_llegada,
  ]);

  const totalAdelantoManual = useMemo(() => {
    return formData.ids_habitaciones.reduce(
      (acc, id) => acc + Math.max(0, Number(adelantosManuales[id]) || 0),
      0
    );
  }, [formData.ids_habitaciones, adelantosManuales]);

  const actualizarFechaIngreso = (nuevoIso: string) => {
    setArrivalDisplay(isoToDisplay(nuevoIso));
    setFormData((prev) => {
      let nuevaSalidaIso = prev.fecha_fin;
      if (!nuevaSalidaIso || nuevaSalidaIso <= nuevoIso) {
        nuevaSalidaIso = sumarDiasIso(nuevoIso, 1);
        setDepartureDisplay(isoToDisplay(nuevaSalidaIso));
      }
      return {
        ...prev,
        fecha_inicio: nuevoIso,
        fecha_fin: nuevaSalidaIso,
      };
    });
  };

  const actualizarFechaSalida = (nuevoIso: string) => {
    setDepartureDisplay(isoToDisplay(nuevoIso));
    setFormData((prev) => ({
      ...prev,
      fecha_fin: nuevoIso,
    }));
  };

  const handleArrivalDisplayChange = (val: string) => {
    const masked = formatMaskedDate(val);
    setArrivalDisplay(masked);
    const iso = displayToIso(masked);
    if (iso) {
      actualizarFechaIngreso(iso);
    }
  };

  const handleDepartureDisplayChange = (val: string) => {
    const masked = formatMaskedDate(val);
    setDepartureDisplay(masked);
    const iso = displayToIso(masked);
    if (iso) {
      actualizarFechaSalida(iso);
    }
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

  const getEstadoHabitacion = (hab: any) => {
    const fechaSeleccionada = new Date(formData.fecha_inicio + "T00:00:00");

    if (hab.estado_actual === "admin" || hab.estado_actual === "alquiler") {
      return {
        label: hab.estado_actual.toUpperCase(),
        disponible: false,
      };
    }

    const hosp = hospedajesActivos.find((h) => h.id_habitacion === hab.id);
    if (hosp) {
      const ingreso = new Date(hosp.fecha_ingreso);
      const salida = new Date(ingreso);
      salida.setDate(ingreso.getDate() + (hosp.cantidad_dias || 1));
      if (fechaSeleccionada >= ingreso && fechaSeleccionada < salida) {
        return { label: "OCUPADO", disponible: false };
      }
    }

    const reserva = todasLasReservas.find(
      (r) =>
        r.id !== reservaEditar?.id &&
        r.id_habitacion === hab.id &&
        fechaSeleccionada >= new Date(r.fecha_inicio + "T00:00:00") &&
        fechaSeleccionada < new Date(r.fecha_fin + "T00:00:00")
    );
    if (reserva) {
      return { label: "RESERVADO", disponible: false };
    }

    return { label: "LIBRE", disponible: true };
  };

  const toggleSeleccionarHabitacion = (hab: any) => {
    const estado = getEstadoHabitacion(hab);
    if (!estado.disponible) {
      alert(
        "Esta habitación no está disponible para reserva en la fecha elegida."
      );
      return;
    }

    setFormData((prev) => {
      const idStr = String(hab.id);
      const yaSeleccionada = prev.ids_habitaciones.includes(idStr);

      if (esEdicion) {
        return {
          ...prev,
          ids_habitaciones: yaSeleccionada ? [] : [idStr],
        };
      }

      if (yaSeleccionada) {
        return {
          ...prev,
          ids_habitaciones: prev.ids_habitaciones.filter((id) => id !== idStr),
        };
      }
      return {
        ...prev,
        ids_habitaciones: [...prev.ids_habitaciones, idStr],
      };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (cargando) return;

    const isoInicio = displayToIso(arrivalDisplay) || formData.fecha_inicio;
    const isoFin = displayToIso(departureDisplay) || formData.fecha_fin;

    if (!isoInicio || !isoFin) {
      alert("Ingresa fechas válidas en formato dd/mm/aaaa.");
      return;
    }

    if (formData.ids_habitaciones.length === 0) {
      alert("Por favor, selecciona al menos una habitación disponible.");
      return;
    }

    const [anioInicio, mesInicio, diaInicio] = isoInicio.split("-").map(Number);
    const [anioFin, mesFin, diaFin] = isoFin.split("-").map(Number);

    const inicio = new Date(anioInicio, mesInicio - 1, diaInicio);
    const fin = new Date(anioFin, mesFin - 1, diaFin);

    if (inicio >= fin) {
      alert("La fecha de salida debe ser posterior a la fecha de ingreso.");
      return;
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

    const adelantoTotal =
      formData.tipo_pago === "sin_adelanto"
        ? 0
        : Math.max(0, Number(formData.monto_adelanto) || 0);
    const totalHabitaciones = formData.ids_habitaciones.length;

    if (
      !esEdicion &&
      totalHabitaciones > 1 &&
      adelantoTotal > 0 &&
      modoDistribucion === "manual"
    ) {
      if (Math.abs(totalAdelantoManual - adelantoTotal) > 0.01) {
        alert(
          `La suma distribuida (Bs ${totalAdelantoManual}) debe ser igual al adelanto total (Bs ${adelantoTotal}).`
        );
        return;
      }
    }

    setCargando(true);
    try {
      const hoyLocalIso = new Date().toLocaleDateString("en-CA");

      // MODO EDICIÓN
      if (esEdicion && reservaEditar?.id) {
        const idHab = formData.ids_habitaciones[0];
        const habSeleccionada = habitaciones.find(
          (h) => String(h.id) === String(idHab)
        );
        const precioBase = Number(habSeleccionada?.precio_base || 0);
        const montoTotalActualizado = precioBase * dias;

        const { error: updateError } = await supabase
          .from("reservas")
          .update({
            huesped_nombre: formData.huesped_nombre,
            huesped_telefono: formData.huesped_telefono,
            fecha_inicio: isoInicio,
            fecha_fin: isoFin,
            hora_llegada: horaFormateada,
            nro_personas: formData.nro_personas,
            observaciones: formData.observaciones.trim() || null,
            id_habitacion: idHab,
            cantidad_dias: dias,
            monto_adelanto: adelantoTotal,
            monto_total: montoTotalActualizado,
          })
          .eq("id", reservaEditar.id);

        if (updateError) throw updateError;

        if (isoInicio <= hoyLocalIso && idHab) {
          await supabase
            .from("habitaciones")
            .update({ estado_actual: "O" })
            .eq("id", idHab);
        }

        alert("Reserva actualizada exitosamente.");
        onCreated?.();
        onBack();
        return;
      }

      // MODO CREACIÓN
      const montoBaseEntero = Math.floor(adelantoTotal / totalHabitaciones);
      let acumuladoAdelanto = 0;

      for (let i = 0; i < totalHabitaciones; i++) {
        const idHab = formData.ids_habitaciones[i];
        const habSeleccionada = habitaciones.find(
          (h) => String(h.id) === String(idHab)
        );
        if (!habSeleccionada) continue;

        let adelantoEstaHab = 0;
        if (adelantoTotal > 0) {
          if (totalHabitaciones === 1) {
            adelantoEstaHab = adelantoTotal;
          } else if (modoDistribucion === "manual") {
            adelantoEstaHab = Math.max(0, Number(adelantosManuales[idHab]) || 0);
          } else {
            if (i === totalHabitaciones - 1) {
              adelantoEstaHab = adelantoTotal - acumuladoAdelanto;
            } else {
              adelantoEstaHab = montoBaseEntero;
              acumuladoAdelanto += montoBaseEntero;
            }
          }
        }

        const datosReservaIndividual = {
          huesped_nombre: formData.huesped_nombre,
          huesped_telefono: formData.huesped_telefono,
          fecha_inicio: isoInicio,
          fecha_fin: isoFin,
          hora_llegada: horaFormateada,
          hora_confirmada: formData.modo_hora === "known",
          nro_personas: formData.nro_personas,
          observaciones: formData.observaciones.trim() || null,
          id_habitacion: idHab,
          nro_habitacion: String(habSeleccionada.numero),
          responsable: usuarioActual,
          created_at: new Date().toISOString(),
        };

        await registrarReservaConAdelanto(
          datosReservaIndividual,
          adelantoEstaHab,
          formData.tipo_pago,
          habSeleccionada.precio_base,
          dias
        );

        if (isoInicio <= hoyLocalIso) {
          await supabase
            .from("habitaciones")
            .update({ estado_actual: "O" })
            .eq("id", idHab);
        }
      }

      alert("Reserva y movimientos de caja registrados exitosamente.");
      onCreated?.();
      onBack();
    } catch (error: any) {
      console.error("Error al guardar reserva:", error);
      alert(
        "Error al procesar la reserva: " +
          (error.message || "Intenta nuevamente")
      );
    } finally {
      setCargando(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      onClick={() => {
        if (!cargando) onBack();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={esEdicion ? "Editar reserva" : "Nueva reserva"}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
      >
        {/* Cabecera del modal */}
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

        {/* Cuerpo scrolleable con formulario */}
        <form
          id="booking-form"
          onSubmit={handleSubmit}
          className="p-6 overflow-y-auto space-y-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Nombre del huésped */}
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

            {/* Teléfono */}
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

            {/* Fecha de ingreso · día/mes/año */}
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
                  title="Escribe día/mes/año, por ejemplo 26/10/2026"
                  required
                  value={arrivalDisplay}
                  onChange={(e) => handleArrivalDisplayChange(e.target.value)}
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
                  value={formData.fecha_inicio}
                  onChange={(e) => {
                    if (e.target.value) actualizarFechaIngreso(e.target.value);
                  }}
                  className="sr-only"
                />
              </div>
              <input
                id="arrival"
                name="arrival"
                type="hidden"
                value={formData.fecha_inicio}
              />
            </div>

            {/* Fecha de salida · día/mes/año */}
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
                  title="Escribe día/mes/año, por ejemplo 27/10/2026"
                  required
                  value={departureDisplay}
                  onChange={(e) => handleDepartureDisplayChange(e.target.value)}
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
                  min={formData.fecha_inicio}
                  value={formData.fecha_fin}
                  onChange={(e) => {
                    if (e.target.value) actualizarFechaSalida(e.target.value);
                  }}
                  className="sr-only"
                />
              </div>
              <input
                id="departure"
                name="departure"
                type="hidden"
                value={formData.fecha_fin}
              />
            </div>

            {/* Atajos rápidos de estadía */}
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
                  onClick={() => aplicarNochesRapidas(preset.dias)}
                  className="px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-violet-100 text-slate-600 hover:text-violet-700 text-[11px] font-bold transition-colors cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Habitaciones disponibles */}
            <div className="sm:col-span-2 space-y-2">
              <label className="block text-xs font-black uppercase tracking-wider text-slate-700">
                Habitaciones disponibles ({formData.ids_habitaciones.length}{" "}
                seleccionadas)
              </label>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-52 overflow-y-auto p-3 rounded-2xl border border-slate-200 bg-slate-50/70">
                {habitaciones.map((hab) => {
                  const estado = getEstadoHabitacion(hab);
                  const seleccionada = formData.ids_habitaciones.includes(
                    String(hab.id)
                  );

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
                        onChange={() => toggleSeleccionarHabitacion(hab)}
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
                Ninguna tarjeta se marcará en morado hasta asignarla.
              </p>
            </div>

            {/* Hora de llegada */}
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

            {/* N.º de personas */}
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

            {/* Hora confirmada */}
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

            {/* Observaciones */}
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

            {/* Medio del adelanto */}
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

            {/* Adelanto · Bs */}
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

            {/* Distribución del adelanto entre múltiples habitaciones */}
            {!esEdicion &&
              formData.ids_habitaciones.length > 1 &&
              formData.tipo_pago !== "sin_adelanto" &&
              formData.monto_adelanto > 0 && (
                <div className="sm:col-span-2 p-4 rounded-2xl border border-slate-200 bg-slate-50/80 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-700">
                      ¿Cómo distribuir el adelanto?
                    </span>
                    <div className="flex rounded-xl border border-slate-200 bg-white p-0.5 text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => setModoDistribucion("igual")}
                        className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                          modoDistribucion === "igual"
                            ? "bg-violet-600 text-white"
                            : "text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        Partes iguales
                      </button>
                      <button
                        type="button"
                        onClick={() => setModoDistribucion("manual")}
                        className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                          modoDistribucion === "manual"
                            ? "bg-violet-600 text-white"
                            : "text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        Elegir por habitación
                      </button>
                    </div>
                  </div>

                  {modoDistribucion === "manual" && (
                    <div className="space-y-2">
                      {formData.ids_habitaciones.map((idHab) => {
                        const hab = habitaciones.find(
                          (h) => String(h.id) === String(idHab)
                        );
                        if (!hab) return null;
                        const precioDia = Number(hab.precio_base || 0);
                        const totalHab = precioDia * diasEstimados;
                        const valorActual = Math.max(
                          0,
                          Number(adelantosManuales[idHab]) || 0
                        );

                        return (
                          <div
                            key={idHab}
                            className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2"
                          >
                            <div className="text-xs">
                              <strong className="font-black text-slate-800">
                                Hab. #{hab.numero}
                              </strong>
                              <span className="text-slate-500 ml-2">
                                Bs {precioDia}/día · Total {diasEstimados}d: Bs{" "}
                                {totalHab}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setAdelantosManuales((prev) => ({
                                    ...prev,
                                    [idHab]: precioDia,
                                  }))
                                }
                                className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-violet-100 text-[10px] font-bold text-slate-600 hover:text-violet-700 cursor-pointer"
                              >
                                1 día
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setAdelantosManuales((prev) => ({
                                    ...prev,
                                    [idHab]: totalHab,
                                  }))
                                }
                                className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-violet-100 text-[10px] font-bold text-slate-600 hover:text-violet-700 cursor-pointer"
                              >
                                Total
                              </button>
                              <input
                                type="number"
                                min={0}
                                step={1}
                                value={valorActual}
                                onChange={(e) => {
                                  const val = Math.max(
                                    0,
                                    parseInt(e.target.value) || 0
                                  );
                                  setAdelantosManuales((prev) => ({
                                    ...prev,
                                    [idHab]: val,
                                  }));
                                }}
                                className="w-24 px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-bold text-right text-slate-800 outline-none focus:border-violet-500"
                              />
                            </div>
                          </div>
                        );
                      })}

                      <div
                        className={`text-xs font-bold flex items-center justify-between px-1 ${
                          totalAdelantoManual === formData.monto_adelanto
                            ? "text-emerald-600"
                            : "text-amber-600"
                        }`}
                      >
                        <span>
                          Asignado: Bs {totalAdelantoManual} / Bs{" "}
                          {formData.monto_adelanto}
                        </span>
                        <span>
                          {totalAdelantoManual === formData.monto_adelanto
                            ? "Cuadrado"
                            : totalAdelantoManual < formData.monto_adelanto
                              ? `Faltan Bs ${formData.monto_adelanto - totalAdelantoManual}`
                              : `Excede por Bs ${totalAdelantoManual - formData.monto_adelanto}`}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}
          </div>

          {/* Pie de acciones del modal */}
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

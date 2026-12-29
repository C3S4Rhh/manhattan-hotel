"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { FormularioReserva } from "./FormularioReserva";
import { ListaReservas } from "./ListaReservas";
import { MapaVisualReservas } from "./MapaVisualReservas";

interface EventoCalendario {
  id: string;
  titulo: string;
  subtitulo: string;
  tipo: "llegada" | "salida";
  reserva: any;
}

interface VistaReservasProps {
  reservas?: any[];
}

const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

const DIAS_SEMANA = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

function formatearFechaISO(year: number, monthIndex: number, day: number) {
  const m = String(monthIndex + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
}
function formatearFechaHoraCorta(valor?: string | null): string {
  if (!valor) return "—";
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return String(valor);
  return fecha.toLocaleString("es-BO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
function formatearFechaLegible(isoDate: string) {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  const mesesCortos = [
    "ene", "feb", "mar", "abr", "may", "jun",
    "jul", "ago", "sep", "oct", "nov", "dic",
  ];
  return `${String(d).padStart(2, "0")} ${mesesCortos[m - 1]} ${y}`;
}

function calcularNoches(inicioIso?: string, finIso?: string, fallbackDias?: number) {
  if (typeof fallbackDias === "number" && fallbackDias > 0) return fallbackDias;
  if (!inicioIso || !finIso) return 1;
  const [y1, m1, d1] = inicioIso.slice(0, 10).split("-").map(Number);
  const [y2, m2, d2] = finIso.slice(0, 10).split("-").map(Number);
  if (!y1 || !y2) return 1;
  const diff =
    (new Date(y2, m2 - 1, d2).getTime() - new Date(y1, m1 - 1, d1).getTime()) /
    (1000 * 60 * 60 * 24);
  return Math.max(1, Math.round(diff));
}

export function VistaReservas({ reservas: reservasProp }: VistaReservasProps) {
  const [reservasInternas, setReservasInternas] = useState<any[]>([]);
  const [subVista, setSubVista] = useState<"agenda" | "notas" | "mapa">("agenda");
  const [modoVista, setModoVista] = useState<"calendar" | "list">("calendar");
  const [ordenDescendente, setOrdenDescendente] = useState<boolean>(true); // Del último al primero por defecto
  const [modalFormularioAbierto, setModalFormularioAbierto] = useState(false);
  const [reservaAEditar, setReservaAEditar] = useState<any | null>(null);
  const [reservaDetalle, setReservaDetalle] = useState<any | null>(null);
  const [busquedaReserva, setBusquedaReserva] = useState<string>("");

  const hoyIso = new Date().toISOString().split("T")[0];
  const [fechaSeleccionada, setFechaSeleccionada] = useState<string>(hoyIso);
  const [mesActual, setMesActual] = useState<{ year: number; month: number }>(() => {
    const ahora = new Date();
    return { year: ahora.getFullYear(), month: ahora.getMonth() };
  });

  const cargarReservas = async () => {
    const { data, error } = await supabase
      .from("reservas")
      .select("*, habitaciones(id, numero, precio_base)")
      .neq("estado", "cancelada")
      .neq("estado", "anulada")
      .order("fecha_inicio", { ascending: false })
      .order("created_at", { ascending: false });

    if (!error && data) {
      setReservasInternas(data);
    }
  };

  useEffect(() => {
    if (!reservasProp) {
      cargarReservas();
    }
  }, [reservasProp]);

  const reservasActivas = reservasProp ?? reservasInternas;

  const eventosPorFecha = useMemo(() => {
    const mapa: Record<string, EventoCalendario[]> = {};

    const agregarEvento = (fecha: string | undefined, evento: EventoCalendario) => {
      if (!fecha) return;
      const clave = fecha.slice(0, 10);
      if (!mapa[clave]) mapa[clave] = [];
      mapa[clave].push(evento);
    };

    reservasActivas.forEach((r: any, idx: number) => {
      const hab =
        r.habitaciones?.numero ||
        r.nro_habitacion ||
        r.habitacion_nro ||
        r.habitacion ||
        "";
      const huesped = r.huesped_nombre || r.cliente || r.nombre || "Reserva";
      const etiquetaHab = hab ? `#${hab}` : "";

      const fechaLlegada =
        r.fecha_inicio || r.fecha_ingreso || r.fecha_entrada || r.fecha;
      if (fechaLlegada) {
        agregarEvento(fechaLlegada, {
          id: r.id ? `${r.id}-in` : `res-in-${idx}`,
          titulo: etiquetaHab ? `Llegada · ${etiquetaHab}` : "Llegada",
          subtitulo: huesped,
          tipo: "llegada",
          reserva: r,
        });
      }

      const fechaSalida = r.fecha_fin || r.fecha_salida;
      if (fechaSalida) {
        agregarEvento(fechaSalida, {
          id: r.id ? `${r.id}-out` : `res-out-${idx}`,
          titulo: etiquetaHab ? `Salida · ${etiquetaHab}` : "Salida",
          subtitulo: huesped,
          tipo: "salida",
          reserva: r,
        });
      }
    });

    return mapa;
  }, [reservasActivas]);

  const celdasCalendario = useMemo(() => {
    const { year, month } = mesActual;
    const primerDia = new Date(year, month, 1);
    const offsetInicio = (primerDia.getDay() + 6) % 7;
    const totalDiasMes = new Date(year, month + 1, 0).getDate();

    const celdas: Array<{ type: "empty" } | { type: "day"; day: number; iso: string }> = [];

    for (let i = 0; i < offsetInicio; i++) {
      celdas.push({ type: "empty" });
    }

    for (let day = 1; day <= totalDiasMes; day++) {
      celdas.push({
        type: "day",
        day,
        iso: formatearFechaISO(year, month, day),
      });
    }

    return celdas;
  }, [mesActual]);

  const cambiarMes = (delta: number) => {
    setMesActual((prev) => {
      const nuevaFecha = new Date(prev.year, prev.month + delta, 1);
      return {
        year: nuevaFecha.getFullYear(),
        month: nuevaFecha.getMonth(),
      };
    });
  };

  const cancelarReserva = async (reservaId: string, anular = false) => {
    const mensaje = anular
      ? "¿Estás seguro de que deseas anular esta ficha de reserva?"
      : "¿Estás seguro de que deseas cancelar esta reserva?";
    if (!confirm(mensaje)) return;

    const { data, error } = await supabase
      .from("reservas")
      .update({ estado: anular ? "anulada" : "cancelada" })
      .eq("id", reservaId)
      .select();

    if (error || !data || data.length === 0) {
      alert("No se pudo actualizar la reserva. Verifica los permisos en Supabase.");
      return;
    }

    setReservaDetalle(null);
    await cargarReservas();
  };

  const abrirModalNueva = () => {
    setReservaAEditar(null);
    setModalFormularioAbierto(true);
  };

  const abrirModalEditar = (reserva: any) => {
    setReservaDetalle(null);
    setReservaAEditar(reserva);
    setModalFormularioAbierto(true);
  };

  const reservasFiltradas = useMemo(() => {
    const texto = busquedaReserva.toLowerCase().trim();

    const filtradas = !texto
      ? [...reservasActivas]
      : reservasActivas.filter((r) => {
          const nombreHuesped = (r.huesped_nombre || "").toLowerCase();
          const nroHabitacion = String(
            r.habitaciones?.numero || r.nro_habitacion || ""
          ).toLowerCase();
          const encargado = (r.nombre_encargado || r.responsable || "").toLowerCase();
          const fechaInicio = String(r.fecha_inicio || "").toLowerCase();

          return (
            nombreHuesped.includes(texto) ||
            nroHabitacion.includes(texto) ||
            encargado.includes(texto) ||
            fechaInicio.includes(texto)
          );
        });

    filtradas.sort((a, b) => {
      const fechaA = `${a.fecha_inicio || ""}T${a.hora_llegada || "00:00:00"}`;
      const fechaB = `${b.fecha_inicio || ""}T${b.hora_llegada || "00:00:00"}`;
      if (fechaA === fechaB) {
        const createdA = a.created_at || "";
        const createdB = b.created_at || "";
        return ordenDescendente
          ? createdB.localeCompare(createdA)
          : createdA.localeCompare(createdB);
      }
      return ordenDescendente
        ? fechaB.localeCompare(fechaA)
        : fechaA.localeCompare(fechaB);
    });

    return filtradas;
  }, [reservasActivas, busquedaReserva, ordenDescendente]);

  const eventosDelDia = eventosPorFecha[fechaSeleccionada] || [];

  if (subVista === "notas") {
    return <ListaReservas onBack={() => setSubVista("agenda")} />;
  }

  if (subVista === "mapa") {
    return <MapaVisualReservas onBack={() => setSubVista("agenda")} />;
  }

  const det = reservaDetalle;
  const detHab = det
    ? det.habitaciones?.numero || det.nro_habitacion || det.habitacion_nro || "—"
    : "—";
  const detInicio = det?.fecha_inicio || det?.fecha_ingreso || "—";
  const detFin = det?.fecha_fin || det?.fecha_salida || "—";
  const detNoches = det ? calcularNoches(detInicio, detFin, det.cantidad_dias) : 1;
  const detPrecio = det
    ? Number(det.monto_total ?? (det.habitaciones?.precio_base || 0) * detNoches)
    : 0;
  const detAdelanto = det ? Number(det.monto_adelanto || 0) : 0;
  const detDeuda = Math.max(0, detPrecio - detAdelanto);
  const detEfectivo =
    det?.tipo_pago === "efectivo" ? detAdelanto : Number(det?.monto_efectivo || 0);
  const detQr =
    det?.tipo_pago === "qr" ? detAdelanto : Number(det?.monto_qr || 0);
  const detVencida =
    det &&
    det.estado !== "cancelada" &&
    det.estado !== "anulada" &&
    typeof detInicio === "string" &&
    detInicio.length >= 10 &&
    detInicio.slice(0, 10) < hoyIso;

  return (
    <div className="w-full max-w-7xl mx-auto px-4 py-6 space-y-6">
      {/* Encabezado de página */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="text-[11px] font-black uppercase tracking-widest text-slate-400">
            RECEPCIÓN · RESERVAS
          </div>
          <h1 className="text-3xl font-black text-slate-800 tracking-tighter">
            Reservas
          </h1>
          <p className="text-sm font-medium text-slate-500">
            Consulta la agenda por fecha o busca una reserva en la lista.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => setSubVista("mapa")}
            className="px-4 py-2.5 rounded-2xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-black uppercase tracking-wider shadow-xs transition-all cursor-pointer"
          >
            🗺️ Mapa Visual
          </button>

          <button
            type="button"
            onClick={abrirModalNueva}
            className="px-5 py-2.5 rounded-2xl bg-violet-700 hover:bg-violet-800 text-white text-xs font-black uppercase tracking-wider shadow-sm transition-all cursor-pointer flex items-center gap-1.5"
          >
            <span>＋</span>
            <span>Nueva reserva</span>
          </button>
        </div>
      </div>

      {/* Barra de modo: Calendario / Lista / Notas de lista */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div
          role="group"
          aria-label="Vista de reservas"
          className="inline-flex p-1 rounded-2xl bg-slate-100 border border-slate-200/80"
        >
          <button
            type="button"
            onClick={() => setModoVista("calendar")}
            className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-2 ${
              modoVista === "calendar"
                ? "bg-white text-slate-800 shadow-xs"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            <span>▦</span>
            <span>Calendario</span>
          </button>

          <button
            type="button"
            onClick={() => setModoVista("list")}
            className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-2 ${
              modoVista === "list"
                ? "bg-white text-slate-800 shadow-xs"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            <span>☷</span>
            <span>Lista ({reservasActivas.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubVista("notas")}
            className="px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider text-slate-500 hover:text-slate-700 transition-all cursor-pointer flex items-center gap-2"
          >
            <span>📝</span>
            <span>Notas de lista</span>
          </button>
        </div>
      </div>

      {/* Vista 1: Calendario + Agenda lateral */}
      {modoVista === "calendar" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-8 bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 shadow-sm">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-black text-slate-800 tracking-tight">
                {MESES[mesActual.month]} de {mesActual.year}
              </h2>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => cambiarMes(-1)}
                  aria-label="Mes anterior"
                  className="w-9 h-9 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-black flex items-center justify-center transition-colors cursor-pointer"
                >
                  ‹
                </button>
                <button
                  type="button"
                  onClick={() => cambiarMes(1)}
                  aria-label="Mes siguiente"
                  className="w-9 h-9 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-black flex items-center justify-center transition-colors cursor-pointer"
                >
                  ›
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-2 mb-2 text-center">
              {DIAS_SEMANA.map((dia) => (
                <span
                  key={dia}
                  className="text-[11px] font-black uppercase tracking-wider text-slate-400 py-1"
                >
                  {dia}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-2">
              {celdasCalendario.map((celda, idx) => {
                if (celda.type === "empty") {
                  return (
                    <div
                      key={`empty-${idx}`}
                      aria-hidden="true"
                      className="min-h-[84px] rounded-2xl bg-slate-50/50 border border-transparent"
                    />
                  );
                }

                const eventosDia = eventosPorFecha[celda.iso] || [];
                const llegadas = eventosDia.filter((e) => e.tipo === "llegada");
                const salidas = eventosDia.filter((e) => e.tipo === "salida");
                const esHoy = celda.iso === hoyIso;
                const esSeleccionado = celda.iso === fechaSeleccionada;

                return (
                  <button
                    key={celda.iso}
                    type="button"
                    onClick={() => setFechaSeleccionada(celda.iso)}
                    aria-label={`${formatearFechaLegible(celda.iso)}, ${llegadas.length} llegadas y ${salidas.length} salidas`}
                    className={`min-h-[84px] p-2 rounded-2xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                      esSeleccionado
                        ? "bg-violet-50/60 border-violet-500 ring-2 ring-violet-500/20"
                        : esHoy
                        ? "bg-sky-50/70 border-sky-300 hover:border-sky-400"
                        : "bg-white border-slate-200/80 hover:border-slate-300 hover:bg-slate-50/60"
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <strong
                        className={`text-xs font-black ${
                          esSeleccionado
                            ? "text-violet-700"
                            : esHoy
                            ? "text-sky-700"
                            : "text-slate-700"
                        }`}
                      >
                        {celda.day}
                      </strong>

                      {esHoy && (
                        <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full bg-sky-100 text-sky-700">
                          Hoy
                        </span>
                      )}
                    </div>

                    <div className="space-y-1 mt-1 w-full">
                      {llegadas.slice(0, 2).map((ev) => (
                        <span
                          key={ev.id}
                          className="block truncate text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-violet-100 text-violet-800"
                        >
                          {ev.titulo.replace("Llegada · ", "")} · {ev.subtitulo}
                        </span>
                      ))}

                      {llegadas.length > 2 && (
                        <span className="block text-[9px] font-black text-violet-600">
                          +{llegadas.length - 2} más
                        </span>
                      )}

                      {salidas.length > 0 && (
                        <small className="block text-[10px] font-bold text-amber-700 bg-amber-100/80 px-1.5 py-0.5 rounded-md">
                          {salidas.length} {salidas.length === 1 ? "salida" : "salidas"}
                        </small>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Panel lateral de agenda para la fecha seleccionada */}
          <aside className="lg:col-span-4 bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 shadow-sm space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-lg font-black text-slate-800 tracking-tight">
                {formatearFechaLegible(fechaSeleccionada)}
              </h2>
              <p className="text-xs font-medium text-slate-400">
                Movimientos previstos para esta fecha
              </p>
            </div>

            {eventosDelDia.length === 0 ? (
              <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-200 p-6 text-center">
                <p className="text-xs font-bold text-slate-500">
                  Sin llegadas ni salidas registradas este día.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {eventosDelDia.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => setReservaDetalle(ev.reserva)}
                    className="w-full p-3.5 rounded-2xl border border-slate-200/90 bg-white hover:bg-slate-50/90 hover:border-slate-300 flex items-center justify-between gap-3 text-left transition-all cursor-pointer group"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span
                        aria-hidden="true"
                        className={`mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 ${
                          ev.tipo === "llegada" ? "bg-violet-600" : "bg-amber-500"
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-black text-slate-800 truncate">
                          {ev.titulo}
                        </p>
                        <span className="block text-xs font-medium text-slate-500 truncate">
                          {ev.subtitulo}
                        </span>
                      </div>
                    </div>
                    <span
                      aria-hidden="true"
                      className="text-slate-400 group-hover:text-slate-700 group-hover:translate-x-0.5 transition-all text-sm font-bold shrink-0"
                    >
                      →
                    </span>
                  </button>
                ))}
              </div>
            )}
          </aside>
        </div>
      ) : (
        /* Vista 2: Tabla de Reservas (del último al primero por defecto) */
        <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-sm space-y-4">
          <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4">
            <div className="flex items-center gap-3 flex-wrap">
              <h3 className="font-black text-slate-500 uppercase text-xs tracking-wider">
                Reservas ({reservasFiltradas.length})
              </h3>

              <button
                type="button"
                onClick={() => setOrdenDescendente((prev) => !prev)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-violet-50 hover:border-violet-300 text-slate-700 hover:text-violet-800 text-xs font-bold transition-colors cursor-pointer"
              >
                {ordenDescendente
                  ? "↓ Últimas fechas primero"
                  : "↑ Próximas fechas primero"}
              </button>
            </div>

            <input
              type="text"
              placeholder="Buscar por huésped, habitación, fecha o encargado..."
              className="w-full md:w-80 px-4 py-2.5 border border-slate-200 rounded-2xl text-sm outline-none focus:ring-2 focus:ring-violet-600"
              value={busquedaReserva}
              onChange={(e) => setBusquedaReserva(e.target.value)}
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="text-slate-400 uppercase text-[10px] tracking-widest border-b border-slate-200">
                  <th className="pb-3 text-left">Huésped</th>
                  <th className="pb-3 text-center">Hab.</th>
                  <th className="pb-3 text-left">Fecha Ingreso</th>
                  <th className="pb-3 text-left">Fecha E. Final</th>
                  <th className="pb-3 text-left">Hora</th>
                  <th className="pb-3 text-left">Adelanto</th>
                  <th className="pb-3 text-left">Encargado</th>
                  <th className="pb-3 text-center">Estado</th>
                  <th className="pb-3 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {reservasFiltradas.length > 0 ? (
                  reservasFiltradas.map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => setReservaDetalle(r)}
                      className="border-t border-slate-100 hover:bg-slate-50 cursor-pointer"
                    >
                      <td className="p-3 text-left font-bold text-slate-800">
                        {r.huesped_nombre}
                      </td>
                      <td className="p-3 text-center font-semibold text-slate-700">
                        Hab. {r.habitaciones?.numero || r.nro_habitacion || "—"}
                      </td>
                      <td className="p-3 text-left text-slate-600">{r.fecha_inicio}</td>
                      <td className="p-3 text-left text-slate-600">{r.fecha_fin}</td>
                      <td className="p-3 text-left text-slate-600">{r.hora_llegada}</td>
                      <td className="p-3 text-left font-semibold text-slate-800">
                        {r.monto_adelanto} Bs.
                      </td>
                      <td className="p-3 text-left text-slate-600 font-medium">
                        {r.nombre_encargado || r.responsable || "N/A"}
                      </td>
                      <td className="p-3 text-center text-violet-700 uppercase font-bold text-xs">
                        {r.estado}
                      </td>
                      <td
                        className="p-3 text-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => abrirModalEditar(r)}
                            className="bg-slate-100 text-slate-700 hover:bg-slate-200 px-3 py-1.5 rounded-xl font-black text-[10px] uppercase transition-all cursor-pointer"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => cancelarReserva(r.id, false)}
                            className="bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white px-3 py-1.5 rounded-xl font-black text-[10px] uppercase transition-all shadow-xs cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={9}
                      className="p-6 text-center text-slate-400 font-medium"
                    >
                      No se encontraron reservas con ese criterio de búsqueda.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal de Crear / Editar Reserva */}
      {modalFormularioAbierto && (
        <FormularioReserva
          onBack={() => {
            setModalFormularioAbierto(false);
            setReservaAEditar(null);
          }}
          onCreated={cargarReservas}
          fechaInicial={fechaSeleccionada}
          reservaEditar={reservaAEditar}
        />
      )}

    {/* Modal de Detalle de reserva */}
  {det && (() => {
    const efectivoReserva = Number(det.adelanto_efectivo || 0);
    const qrReserva = Number(det.adelanto_qr || 0);

    const mostrarEfectivo =
      efectivoReserva > 0 || qrReserva > 0
        ? efectivoReserva
        : Number(detEfectivo || 0);

    const mostrarQr =
      efectivoReserva > 0 || qrReserva > 0
        ? qrReserva
        : Number(detQr || 0);

    return (
      <div
        className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
        onMouseDown={(e) => {
          (e.currentTarget as any).__cerrarBackdrop = e.target === e.currentTarget;
        }}
        onClick={(e) => {
          const puedeCerrar = Boolean((e.currentTarget as any).__cerrarBackdrop);
          (e.currentTarget as any).__cerrarBackdrop = false;
          if (puedeCerrar && e.target === e.currentTarget) {
            setReservaDetalle(null);
          }
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Detalle de reserva"
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-2xl bg-white rounded-[32px] border border-slate-200/80 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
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
                  {detHab !== "—" ? `HABITACIÓN #${detHab}` : "RESERVA"}
                </h2>
                <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-200">
                  R-{String(det.id || "").slice(0, 8).toUpperCase() || "RESERVA"}
                </span>
                <span
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border capitalize ${
                    det.hora_confirmada
                      ? "bg-emerald-500/15 border-emerald-400/30 text-emerald-200"
                      : "bg-amber-500/15 border-amber-400/30 text-amber-200"
                  }`}
                >
                  {det.estado || "Confirmada"}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setReservaDetalle(null)}
              aria-label="Cerrar detalle"
              className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white font-bold text-xl flex items-center justify-center transition-colors cursor-pointer"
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
                  {detNoches} {detNoches === 1 ? "noche" : "noches"}
                </p>
              </div>

              <div className="bg-white border border-slate-200/80 rounded-2xl p-3.5 shadow-xs">
                <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Precio estancia
                </p>
                <p className="text-lg font-black text-slate-900 mt-0.5 tabular-nums">
                  Bs {Number(detPrecio || 0).toFixed(2)}
                </p>
              </div>

              <div
                className={`rounded-2xl p-3.5 border shadow-xs ${
                  Number(detDeuda) > 0
                    ? "bg-rose-50/80 border-rose-200"
                    : "bg-emerald-50/80 border-emerald-200"
                }`}
              >
                <p
                  className={`text-[10px] font-black uppercase tracking-wider ${
                    Number(detDeuda) > 0 ? "text-rose-600" : "text-emerald-700"
                  }`}
                >
                  Saldo pendiente
                </p>
                <p
                  className={`text-lg font-black mt-0.5 tabular-nums ${
                    Number(detDeuda) > 0 ? "text-rose-700" : "text-emerald-700"
                  }`}
                >
                  Bs {Number(detDeuda || 0).toFixed(2)}
                </p>
              </div>
            </div>

            {/* Ficha detallada */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs px-5 py-1 divide-y divide-slate-100 text-sm">
              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-slate-500">Huésped</span>
                <span className="font-bold text-slate-900 text-right">
                  {det.huesped_nombre || det.cliente || "—"}
                </span>
              </div>

              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-slate-500">Creada el</span>
                <span className="font-semibold text-slate-700 text-right tabular-nums">
                  {formatearFechaHoraCorta(
                    det.created_at || det.fecha_creacion || det.creado_en,
                  )}
                </span>
              </div>

              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-slate-500">Ingreso</span>
                <span className="font-bold text-slate-900 text-right tabular-nums">
                  {detInicio}
                </span>
              </div>

              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-slate-500">Salida prevista</span>
                <span className="font-bold text-slate-900 text-right tabular-nums">
                  {formatearFechaLegible(detFin)}
                </span>
              </div>

              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-slate-500">Hora de la reserva</span>
                <span className="font-bold text-slate-900 text-right tabular-nums">
                  {det.hora_confirmada ? det.hora_llegada : "Sin confirmar"}
                </span>
              </div>

              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-slate-500">Personas</span>
                <span className="font-bold text-slate-900 text-right tabular-nums">
                  {det.nro_personas ?? 1}
                </span>
              </div>

              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-slate-500">Recepcionista de ingreso</span>
                <span className="font-bold text-slate-900 text-right">
                  {det.nombre_encargado || det.responsable || "No registrado"}
                </span>
              </div>

              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-slate-500">Pago en efectivo / QR</span>
                <span className="font-bold text-slate-900 text-right tabular-nums">
                  Bs {mostrarEfectivo} / Bs {mostrarQr}
                </span>
              </div>
            </div>

            {detVencida && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
                <p className="text-xs font-semibold text-amber-800">
                  Las fechas pendientes vencieron. Corrígelas antes del ingreso.
                </p>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-between gap-2 flex-wrap bg-white shrink-0">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setReservaDetalle(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer transition-colors"
              >
                Volver
              </button>
              <button
                type="button"
                onClick={() => abrirModalEditar(det)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer transition-colors"
              >
                Editar
              </button>
              {det.id && (
                <button
                  type="button"
                  onClick={() => cancelarReserva(det.id, false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer transition-colors"
                >
                  Cancelar reserva
                </button>
              )}
            </div>

            {det.id && (
              <button
                type="button"
                onClick={() => cancelarReserva(det.id, true)}
                className="px-4 py-2.5 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-xs font-bold text-rose-600 cursor-pointer transition-colors"
              >
                Anular ficha
              </button>
            )}
          </div>
        </div>
      </div>
    );
  })()}
    </div>
  );
}

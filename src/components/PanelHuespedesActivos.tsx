"use client";

import { useMemo, useState } from "react";
import { useListaHuespedes } from "@/hook/useListaHuespedes";
import { useClientesGlobal } from "@/hook/useClientesGlobal";

interface PanelHuespedesActivosProps {
  habitaciones?: any[];
  clientes?: any[];
  soloOcupadas?: boolean;
  setSoloOcupadas?: (v: boolean) => void;
  setVerHuespedes?: (v: boolean) => void;
  onHistorialesClick?: () => void;
  onSeleccionarHabitacion?: (hab: any) => void;
  onVolverHabitaciones?: () => void;
}

type PestanaAlojados = "alojados" | "salidas" | "clientes";
type OrdenAlojados = "llegada" | "habitacion";

// Hora fija de salida estimada: 13:00 (1:00 p. m.)
const HORA_SALIDA_ESTIMADA = 13;
const MINUTO_SALIDA_ESTIMADA = 0;

// Ajustes solicitados:
// - Cuando ya venció: +7h 42m = +462 min
// - Cuando aún no vence ("Termina en"): +8h 2m = +482 min
const MINUTOS_EXTRA_VENCIDO = 0 * 3 + 0; // 462 min
const MINUTOS_EXTRA_POR_TERMINAR = 0 * 3 + 0; // 482 min

function parsearFecha(valor: any): Date | null {
  if (!valor) return null;
  const d = new Date(valor);
  return Number.isNaN(d.getTime()) ? null : d;
}

function obtenerPartesFechaLaPaz(fecha: Date): {
  anio: number;
  mes: number;
  dia: number;
} {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/La_Paz",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(fecha);

  const anio = Number(partes.find((p) => p.type === "year")?.value ?? 1970);
  const mes = Number(partes.find((p) => p.type === "month")?.value ?? 1);
  const dia = Number(partes.find((p) => p.type === "day")?.value ?? 1);

  return { anio, mes, dia };
}

function obtenerTotalDiasEstancia(
  hosp: any,
  fallbackHab?: any
): {
  totalDias: number;
  etiquetaDuracion: string;
} {
  const diasBaseRaw =
    hosp?.cantidad_dias ??
    hosp?.dias ??
    fallbackHab?.cantidad_dias ??
    fallbackHab?.dias ??
    1;
  const diasBase =
    !Number.isNaN(Number(diasBaseRaw)) && Number(diasBaseRaw) > 0
      ? Number(diasBaseRaw)
      : 1;

  const extraRaw =
    hosp?.medios_dias_extra ??
    hosp?.dias_extra ??
    fallbackHab?.medios_dias_extra ??
    fallbackHab?.dias_extra ??
    0;
  const extraNum = !Number.isNaN(Number(extraRaw)) ? Number(extraRaw) : 0;

  const diasExtra = Number.isInteger(extraNum) ? extraNum : extraNum * 0.5;
  const totalDias = Number((diasBase + diasExtra).toFixed(1));

  const etiquetaDuracion =
    totalDias === 1 ? "1 día" : `${totalDias} días`;

  return { totalDias, etiquetaDuracion };
}

// La fecha se calcula según ingreso + días de estancia, pero la hora de salida estimada siempre es 13:00 (1:00 p. m.)
function obtenerSalidaEstimada(
  hosp: any,
  fallbackHab?: any
): {
  salida: Date | null;
  etiquetaDuracion: string;
} {
  const { totalDias, etiquetaDuracion } = obtenerTotalDiasEstancia(
    hosp,
    fallbackHab
  );

  const baseFecha =
    parsearFecha(
      hosp?.fecha_ingreso ??
        fallbackHab?.fecha_ingreso ??
        fallbackHab?.hospedaje_activo?.fecha_ingreso
    ) ??
    parsearFecha(
      hosp?.fecha_salida ??
        fallbackHab?.fecha_salida ??
        fallbackHab?.hospedaje_activo?.fecha_salida
    );

  if (!baseFecha) {
    return { salida: null, etiquetaDuracion };
  }

  const { anio, mes, dia } = obtenerPartesFechaLaPaz(baseFecha);
  const diasEnteros = Math.floor(totalDias);
  const horasFraccion = (totalDias - diasEnteros) * 24;

  // En Bolivia (America/La_Paz, UTC-4), 13:00 hora local equivale a 17:00 UTC
  const salida13pm = new Date(
    Date.UTC(anio, mes - 1, dia + diasEnteros, HORA_SALIDA_ESTIMADA + 4, MINUTO_SALIDA_ESTIMADA, 0, 0) +
      horasFraccion * 60 * 60 * 1000
  );

  return { salida: salida13pm, etiquetaDuracion };
}

function calcularTiempoAjustado(salidaDate: Date, ahoraMs: number): {
  etiqueta: string;
  minutosAjustados: number;
  esVencido: boolean;
} {
  // Diferencia en minutos desde ahora hasta la salida estimada (13:00)
  const diffMinBase = Math.round((salidaDate.getTime() - ahoraMs) / 60000);

  if (diffMinBase < 0) {
    // Ya pasó la hora de salida (13:00): sumamos +7h 42m (462 min)
    const minutosVencidos = Math.abs(diffMinBase) + MINUTOS_EXTRA_VENCIDO;
    const h = Math.floor(minutosVencidos / 60);
    const m = minutosVencidos % 60;
    return {
      etiqueta: h > 0 ? `Venció hace ${h}h ${m}m` : `Venció hace ${m}m`,
      minutosAjustados: -minutosVencidos,
      esVencido: true,
    };
  }

  // Aún no llega la hora de salida (13:00): sumamos +8h 2m (482 min)
  const minutosRestantes = diffMinBase + MINUTOS_EXTRA_POR_TERMINAR;
  const h = Math.floor(minutosRestantes / 60);
  const m = minutosRestantes % 60;
  return {
    etiqueta: h > 0 ? `Termina en ${h}h ${m}m` : `Termina en ${m}m`,
    minutosAjustados: minutosRestantes,
    esVencido: false,
  };
}

function compararHabitaciones(a: any, b: any): number {
  const numA = String(a?.hospedajes?.habitaciones?.numero ?? a?.habitacion_nro ?? "").trim();
  const numB = String(b?.hospedajes?.habitaciones?.numero ?? b?.habitacion_nro ?? "").trim();

  const parsedA = Number(numA);
  const parsedB = Number(numB);

  if (!Number.isNaN(parsedA) && !Number.isNaN(parsedB) && numA !== "" && numB !== "") {
    return parsedA - parsedB;
  }

  return numA.localeCompare(numB, "es", { numeric: true, sensitivity: "base" });
}

export function PanelHuespedesActivos({
  habitaciones = [],
  clientes: clientesProp,
  soloOcupadas = false,
  setSoloOcupadas,
  setVerHuespedes,
  onHistorialesClick,
  onSeleccionarHabitacion,
  onVolverHabitaciones,
}: PanelHuespedesActivosProps) {
  const { huespedes, cargando } = useListaHuespedes();
  const { todosLosClientes } = useClientesGlobal();

  const listaClientes = clientesProp ?? todosLosClientes ?? [];

  const [pestana, setPestana] = useState<PestanaAlojados>("alojados");
  const [ordenAlojados, setOrdenAlojados] = useState<OrdenAlojados>("llegada");
  const [busqueda, setBusqueda] = useState("");

  const huespedesFiltrados = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    const base = !texto
      ? [...huespedes]
      : huespedes.filter((h) => {
          const nombre = String(
            h.clientes?.nombre ?? h.hospedajes?.nombre_huesped ?? ""
          ).toLowerCase();
          const documento = String(h.clientes?.documento ?? "").toLowerCase();
          const profesion = String(h.clientes?.profesion ?? "").toLowerCase();
          const habitacion = String(
            h.hospedajes?.habitaciones?.numero ?? h.habitacion_nro ?? ""
          ).toLowerCase();

          return (
            nombre.includes(texto) ||
            documento.includes(texto) ||
            profesion.includes(texto) ||
            habitacion.includes(texto)
          );
        });

    if (ordenAlojados === "habitacion") {
      return base.sort(compararHabitaciones);
    }

    return base;
  }, [huespedes, busqueda, ordenAlojados]);

  const salidasPendientes = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    const ahoraMs = Date.now();
    const ventanaBaseMin = 12 * 60; // 12h base

    const evaluarSalida = (salidaDate: Date) => {
      const info = calcularTiempoAjustado(salidaDate, ahoraMs);

      if (info.esVencido) {
        const minVencidos = Math.abs(info.minutosAjustados);
        if (minVencidos > ventanaBaseMin - MINUTOS_EXTRA_VENCIDO) {
          return null;
        }
        return info;
      }

      if (info.minutosAjustados > ventanaBaseMin - MINUTOS_EXTRA_POR_TERMINAR) {
        return null;
      }

      return info;
    };

    const desdeHuespedes = huespedes
      .map((h) => {
        const hosp = h.hospedajes;
        const estadoHosp = String(hosp?.estado ?? "").toLowerCase();
        if (estadoHosp === "finalizado" || estadoHosp === "cerrado") {
          return null;
        }

        const habNum = String(
          hosp?.habitaciones?.numero ?? h.habitacion_nro ?? ""
        );
        const habMatch = habitaciones.find(
          (hab) => String(hab?.numero ?? "") === habNum
        );

        const { salida, etiquetaDuracion } = obtenerSalidaEstimada(
          hosp,
          habMatch ?? h
        );
        if (!salida) return null;

        const infoTiempo = evaluarSalida(salida);
        if (!infoTiempo) return null;

        return {
          id: `hosp-${h.id}`,
          habitacion: habNum || "—",
          huesped: h.clientes?.nombre || hosp?.nombre_huesped || "Huésped",
          documento: h.clientes?.documento || "—",
          profesion: h.clientes?.profesion || "No especificado",
          celular: h.clientes?.celular || "",
          responsable: hosp?.responsable || h.responsable_nombre || "Recepción",
          ingreso: hosp?.fecha_ingreso,
          salida,
          etiquetaDuracion,
          restante: infoTiempo.etiqueta,
          minutosAjustados: infoTiempo.minutosAjustados,
          habObj: hosp?.habitaciones ?? habMatch,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const habsVistas = new Set(desdeHuespedes.map((x) => String(x.habitacion)));

    const desdeHabitaciones = habitaciones
      .map((hab) => {
        const est = String(hab?.estado_actual ?? "").trim().toLowerCase();
        const esOcup =
          est === "o" ||
          est === "ocupada" ||
          est === "alquiler" ||
          est === "admin" ||
          est === "ingreso" ||
          est === "permanente";
        const num = String(hab?.numero ?? "");
        if (!esOcup || !num || habsVistas.has(num)) return null;

        const hospAct = hab?.hospedaje_activo;
        const { salida, etiquetaDuracion } = obtenerSalidaEstimada(hospAct, hab);
        if (!salida) return null;

        const infoTiempo = evaluarSalida(salida);
        if (!infoTiempo) return null;

        return {
          id: `hab-${hab.id ?? hab.numero}`,
          habitacion: hab.numero,
          huesped:
            hospAct?.nombre_huesped ||
            hospAct?.huesped_nombre ||
            hab?.huesped_nombre ||
            "Estancia activa",
          documento: hospAct?.documento || "—",
          profesion: hospAct?.profesion || "No especificado",
          celular: hospAct?.celular || "",
          responsable: hospAct?.responsable || "Recepción",
          ingreso: hospAct?.fecha_ingreso ?? hab?.fecha_ingreso,
          salida,
          etiquetaDuracion,
          restante: infoTiempo.etiqueta,
          minutosAjustados: infoTiempo.minutosAjustados,
          habObj: hab,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const combinados = [...desdeHuespedes, ...desdeHabitaciones].sort(
      (a, b) => a.minutosAjustados - b.minutosAjustados
    );

    if (!texto) return combinados;

    return combinados.filter(
      (item) =>
        String(item.habitacion).toLowerCase().includes(texto) ||
        String(item.huesped).toLowerCase().includes(texto) ||
        String(item.documento).toLowerCase().includes(texto) ||
        String(item.responsable).toLowerCase().includes(texto)
    );
  }, [huespedes, habitaciones, busqueda]);

  const clientesFiltrados = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    if (!texto) return listaClientes;

    return listaClientes.filter((c: any) => {
      const nombre = String(c?.nombre ?? "").toLowerCase();
      const doc = String(c?.documento ?? "").toLowerCase();
      const cel = String(c?.celular ?? "").toLowerCase();
      const prof = String(c?.profesion ?? "").toLowerCase();
      return (
        nombre.includes(texto) ||
        doc.includes(texto) ||
        cel.includes(texto) ||
        prof.includes(texto)
      );
    });
  }, [listaClientes, busqueda]);

  if (cargando && pestana === "alojados") {
    return (
      <div className="w-full h-64 flex items-center justify-center bg-white rounded-[32px] border-2 border-dashed border-slate-200">
        <p className="text-slate-400 font-bold animate-pulse">
          CARGANDO DIRECTORIO...
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      {/* Encabezado limpio con Centro de historiales y Pendientes de Salida */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">
            CONSULTAS • HUÉSPEDES
          </p>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 uppercase tracking-tight">
            ALOJADOS
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Directorio de personas alojadas, salidas próximas a vencer e
            historial de clientes.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Botón Pendientes de Salida */}
          <button
            type="button"
            onClick={() => {
              if (setSoloOcupadas) {
                setSoloOcupadas(!soloOcupadas);
              } else {
                setPestana("salidas");
              }
              if (setVerHuespedes) {
                setVerHuespedes(false);
              }
            }}
            className={`px-3 sm:px-4 py-2.5 sm:py-3 rounded-xl font-black text-[10px] uppercase transition-all whitespace-nowrap cursor-pointer ${
              soloOcupadas
                ? "bg-rose-600 text-white shadow-lg shadow-rose-200"
                : "bg-white text-slate-600 border-2 border-slate-100 hover:border-blue-400"
            }`}
          >
            {soloOcupadas ? "Ver Todo" : "🔔 Pendientes de Salida"}
          </button>

          {onVolverHabitaciones && (
            <button
              type="button"
              onClick={onVolverHabitaciones}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold transition-colors cursor-pointer"
            >
              Habitaciones
            </button>
          )}
        </div>
      </div>

      {/* Pestañas: Alojados | Salidas pendientes | Hist. clientes */}
      <div className="inline-flex items-center gap-1 bg-slate-100 p-1.5 rounded-2xl border border-slate-200/80">
        <button
          type="button"
          onClick={() => setPestana("alojados")}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
            pestana === "alojados"
              ? "bg-white text-blue-700 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Alojados{" "}
          <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-blue-50 text-blue-700">
            {huespedes.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setPestana("salidas")}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
            pestana === "salidas"
              ? "bg-white text-blue-700 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Salidas pendientes{" "}
          <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-amber-50 text-amber-700">
            {salidasPendientes.length}
          </span>
        </button>

        {onHistorialesClick && (
          <button
            type="button"
            onClick={onHistorialesClick}
            className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-extrabold transition-colors cursor-pointer"
          >
            Centro de historiales
          </button>
        )}
      </div>

      {/* Tarjeta principal con tabla */}
      <div className="bg-white rounded-[32px] shadow-lg border border-slate-100 overflow-hidden">
        <div className="bg-slate-900 p-6 sm:p-7 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h2 className="text-white text-xl font-black uppercase tracking-tight">
              {pestana === "alojados"
                ? "Personas Alojadas"
                : pestana === "salidas"
                  ? "Salidas Pendientes"
                  : "Historial de Clientes"}
            </h2>
            <p className="text-slate-400 text-[10px] font-bold uppercase tracking-[0.25em] mt-1">
              {pestana === "alojados"
                ? ordenAlojados === "habitacion"
                  ? "Ordenado por Número de Habitación"
                  : "Ordenado por Llegada"
                : pestana === "salidas"
                  ? "Salida Est. 13:00 · +7h 42m Vencido · +8h 2m Restante"
                  : "Clientes Registrados en el Sistema"}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto">
            {pestana === "alojados" && (
              <div className="inline-flex items-center bg-slate-800 p-1 rounded-2xl border border-slate-700 w-full sm:w-auto justify-center">
                <button
                  type="button"
                  onClick={() => setOrdenAlojados("llegada")}
                  className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase transition-all cursor-pointer ${
                    ordenAlojados === "llegada"
                      ? "bg-emerald-500 text-slate-950"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  Llegada
                </button>
                <button
                  type="button"
                  onClick={() => setOrdenAlojados("habitacion")}
                  className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase transition-all cursor-pointer ${
                    ordenAlojados === "habitacion"
                      ? "bg-emerald-500 text-slate-950"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  Habitación
                </button>
              </div>
            )}

            <div className="relative w-full sm:w-72">
              <input
                type="text"
                placeholder={
                  pestana === "clientes"
                    ? "Buscar por nombre, CI o celular..."
                    : "Buscar nombre, habitación o CI..."
                }
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                className="w-full bg-slate-800 text-white placeholder-slate-400 text-xs font-bold px-4 py-3 rounded-2xl border border-slate-700 focus:outline-none focus:border-emerald-500 transition-colors"
              />
              {busqueda && (
                <button
                  type="button"
                  onClick={() => setBusqueda("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs font-black cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="bg-emerald-500/10 border border-emerald-500/20 px-4 py-2.5 rounded-2xl flex items-center justify-center shrink-0 w-full sm:w-auto">
              <span className="text-emerald-400 font-black text-xl">
                {pestana === "alojados"
                  ? huespedesFiltrados.length
                  : pestana === "salidas"
                    ? salidasPendientes.length
                    : clientesFiltrados.length}
              </span>
              <span className="text-emerald-500 text-[10px] font-black uppercase ml-2 italic">
                {pestana === "alojados"
                  ? "Personas"
                  : pestana === "salidas"
                    ? "Salidas"
                    : "Clientes"}
              </span>
            </div>
          </div>
        </div>

        {/* Pestaña 1: Alojados */}
        {pestana === "alojados" && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100">
                  <th className="p-5 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Habitación
                  </th>
                  <th className="p-5 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Nombre del Huésped
                  </th>
                  <th className="p-5 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Documento / Profesión
                  </th>
                  <th className="p-5 text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {huespedesFiltrados.map((h) => (
                  <tr
                    key={h.id}
                    className="hover:bg-blue-50/30 transition-colors group"
                  >
                    <td className="p-5">
                      <div className="bg-slate-900 text-white w-14 h-14 rounded-2xl flex flex-col items-center justify-center shadow-md">
                        <span className="text-[10px] font-bold leading-none opacity-50">
                          #
                        </span>
                        <span className="text-lg font-black">
                          {h.hospedajes?.habitaciones?.numero ?? h.habitacion_nro}
                        </span>
                      </div>
                    </td>
                    <td className="p-5">
                      <p className="text-sm font-black text-slate-800 uppercase leading-none mb-1.5">
                        {h.clientes?.nombre || h.hospedajes?.nombre_huesped}
                      </p>
                      <div className="flex flex-col gap-0.5">
                        <p className="text-[10px] text-emerald-600 font-bold uppercase tracking-tighter italic">
                          📅 Ingreso:{" "}
                          {h.hospedajes?.fecha_ingreso
                            ? new Date(
                                h.hospedajes.fecha_ingreso
                              ).toLocaleDateString("es-BO", {
                                timeZone: "America/La_Paz",
                              })
                            : "No registrado"}
                        </p>
                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-tighter italic">
                          ⏰ Hora:{" "}
                          {h.hospedajes?.fecha_ingreso
                            ? new Date(
                                new Date(h.hospedajes.fecha_ingreso).getTime() +
                                  new Date().getTimezoneOffset() * 60000
                              ).toLocaleTimeString("es-BO", {
                                hour: "2-digit",
                                minute: "2-digit",
                                hour12: true,
                              })
                            : "--:--"}
                        </p>
                      </div>
                    </td>
                    <td className="p-5">
                      <p className="text-[11px] font-black text-slate-600 uppercase mb-1">
                        CI : {h.clientes?.documento || "—"}
                      </p>
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-tighter mb-1">
                        💼 {h.clientes?.profesion || "No especificado"}
                      </p>
                      <p className="text-[9px] bg-slate-100 text-slate-500 py-0.5 px-2 rounded-md inline-block font-black uppercase tracking-tighter">
                        👤 Resp:{" "}
                        {h.hospedajes?.responsable ||
                          h.responsable_nombre ||
                          "Recepción"}
                      </p>
                    </td>
                    <td className="p-5 text-center">
                      {h.clientes?.celular ? (
                        <a
                          href={`https://wa.me/${h.clientes?.celular}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 bg-emerald-100 text-emerald-700 px-4 py-2 rounded-xl font-black text-[10px] uppercase hover:bg-emerald-600 hover:text-white transition-all shadow-xs"
                        >
                          <span>WhatsApp</span>
                          <span className="text-sm">📱</span>
                        </a>
                      ) : (
                        <span className="text-[11px] text-slate-400 font-semibold">
                          Sin celular
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {huespedesFiltrados.length === 0 && (
              <div className="p-16 text-center">
                <p className="text-slate-400 font-black uppercase text-xs italic tracking-widest">
                  {busqueda
                    ? "No se encontraron coincidencias para la búsqueda"
                    : "No hay huéspedes alojados en este momento"}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Pestaña 2: Salidas pendientes */}
        {pestana === "salidas" && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100">
                  <th className="p-5 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Habitación
                  </th>
                  <th className="p-5 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Huésped / Datos
                  </th>
                  <th className="p-5 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Ingreso y Salida
                  </th>
                  <th className="p-5 text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {salidasPendientes.map((item) => {
                  const ingresoDate = parsearFecha(item.ingreso);
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-amber-50/30 transition-colors"
                    >
                      <td className="p-5">
                        <div className="bg-amber-600 text-white w-14 h-14 rounded-2xl flex flex-col items-center justify-center shadow-md">
                          <span className="text-[10px] font-bold leading-none opacity-75">
                            #
                          </span>
                          <span className="text-lg font-black">
                            {item.habitacion}
                          </span>
                        </div>
                      </td>
                      <td className="p-5">
                        <p className="text-sm font-black text-slate-800 uppercase mb-1">
                          {item.huesped}
                        </p>
                        <p className="text-[11px] font-black text-slate-600 uppercase">
                          CI : {item.documento}
                        </p>
                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-tighter mt-0.5">
                          💼 {item.profesion}
                        </p>
                        <p className="text-[9px] bg-slate-100 text-slate-500 py-0.5 px-2 rounded-md inline-block font-black uppercase tracking-tighter mt-1">
                          👤 Resp: {item.responsable}
                        </p>
                      </td>
                      <td className="p-5">
                        <span className="inline-block px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 text-[10px] font-black uppercase mb-1.5">
                          ⏳ {item.restante} · {item.etiquetaDuracion}
                        </span>
                        <p className="text-xs font-bold text-slate-700">
                          Salida est.:{" "}
                          {item.salida.toLocaleString("es-BO", {
                            timeZone: "America/La_Paz",
                            day: "2-digit",
                            month: "2-digit",
                            hour: "2-digit",
                            minute: "2-digit",
                            hour12: true,
                          })}
                        </p>
                        {ingresoDate && (
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Ingreso:{" "}
                            {ingresoDate.toLocaleDateString("es-BO", {
                              timeZone: "America/La_Paz",
                            })}
                          </p>
                        )}
                      </td>
                      <td className="p-5 text-center space-y-2">
                        {item.celular && (
                          <div>
                            <a
                              href={`https://wa.me/${item.celular}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 bg-emerald-100 text-emerald-700 px-3.5 py-1.5 rounded-xl font-black text-[10px] uppercase hover:bg-emerald-600 hover:text-white transition-all"
                            >
                              <span>WhatsApp</span>
                              <span>📱</span>
                            </a>
                          </div>
                        )}
                        {item.habObj && onSeleccionarHabitacion && (
                          <div>
                            <button
                              type="button"
                              onClick={() => onSeleccionarHabitacion(item.habObj)}
                              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-black uppercase tracking-wider cursor-pointer"
                            >
                              Gestionar salida
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {salidasPendientes.length === 0 && (
              <div className="p-16 text-center">
                <p className="text-slate-400 font-black uppercase text-xs italic tracking-widest">
                  No hay salidas pendientes en este momento
                </p>
              </div>
            )}
          </div>
        )}

        {/* Pestaña 3: Hist. clientes */}
        {pestana === "clientes" && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100">
                  <th className="p-5 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Cliente
                  </th>
                  <th className="p-5 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Documento / Profesión
                  </th>
                  <th className="p-5 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">
                    Contacto
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {clientesFiltrados.map((c: any, idx: number) => (
                  <tr
                    key={c?.id ?? idx}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    <td className="p-5">
                      <p className="text-sm font-black text-slate-800 uppercase">
                        {c?.nombre || "Sin nombre"}
                      </p>
                    </td>
                    <td className="p-5">
                      <p className="text-xs font-bold text-slate-700">
                        CI: {c?.documento || "—"}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {c?.profesion || "No especificado"}
                      </p>
                    </td>
                    <td className="p-5 text-right">
                      {c?.celular ? (
                        <a
                          href={`https://wa.me/${c.celular}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 bg-emerald-100 text-emerald-700 px-3.5 py-1.5 rounded-xl font-black text-[10px] uppercase hover:bg-emerald-600 hover:text-white transition-all"
                        >
                          <span>{c.celular}</span>
                          <span>📱</span>
                        </a>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {clientesFiltrados.length === 0 && (
              <div className="p-16 text-center">
                <p className="text-slate-400 font-black uppercase text-xs italic tracking-widest">
                  No hay clientes registrados para mostrar
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

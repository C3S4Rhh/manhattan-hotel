"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { FormularioReserva } from "@/components/FormularioReserva";

interface VistaInicioProps {
  usuario: any;
  habitaciones: any[];
  cantidadHuespedes: number;
  cajaAbierta: boolean;
  setVista: (vista: any) => void;
  onRefrescarHuespedes?: () => void;
  onRefrescarHabitaciones?: () => void;
  onSeleccionarHabitacion?: (hab: any) => void;
}


interface ItemAtencion {
  id: string;
  tipo: "reserva" | "salida" | "limpieza";
  titulo: string;
  subtitulo: string;
  habNumero?: string | number;
  habObj?: any;
}

interface Nota {
  id: string;
  created_at: string;
  usuario_nombre: string;
  contenido: string;
}

const HORA_SALIDA_ESTIMADA = 13;
const MINUTO_SALIDA_ESTIMADA = 0;

// Ajustes de tiempo:
// - Ya venció: +7h 42m = 462 min
// - Aún no vence: +8h 2m = 482 min
const MINUTOS_EXTRA_VENCIDO = 0 * 3 + 0;
const MINUTOS_EXTRA_POR_TERMINAR = 0 * 3 + 0;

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

  return {
    anio: Number(partes.find((p) => p.type === "year")?.value ?? 1970),
    mes: Number(partes.find((p) => p.type === "month")?.value ?? 1),
    dia: Number(partes.find((p) => p.type === "day")?.value ?? 1),
  };
}

function obtenerTotalDiasEstancia(hosp: any, fallbackHab?: any): number {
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
  return Number((diasBase + diasExtra).toFixed(1));
}

function obtenerSalidaEstimada13pm(hosp: any, fallbackHab?: any): Date | null {
  const totalDias = obtenerTotalDiasEstancia(hosp, fallbackHab);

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

  if (!baseFecha) return null;

  const { anio, mes, dia } = obtenerPartesFechaLaPaz(baseFecha);
  const diasEnteros = Math.floor(totalDias);
  const horasFraccion = (totalDias - diasEnteros) * 24;

  // America/La_Paz (UTC-4): 13:00 hora local = 17:00 UTC
  return new Date(
    Date.UTC(
      anio,
      mes - 1,
      dia + diasEnteros,
      HORA_SALIDA_ESTIMADA + 4,
      MINUTO_SALIDA_ESTIMADA,
      0,
      0
    ) +
      horasFraccion * 60 * 60 * 1000
  );
}

function evaluarSalidaPendiente(
  salidaDate: Date,
  ahoraMs: number
): { esPendiente: boolean; etiqueta: string; minutosAjustados: number } {
  const ventanaBaseMin = 12 * 60; // 12h base
  const diffMinBase = Math.round((salidaDate.getTime() - ahoraMs) / 60000);

  if (diffMinBase < 0) {
    const minutosVencidos = Math.abs(diffMinBase) - MINUTOS_EXTRA_VENCIDO;
    const h = Math.floor(minutosVencidos / 60);
    const m = minutosVencidos % 60;
    return {
      esPendiente: minutosVencidos <= ventanaBaseMin - MINUTOS_EXTRA_VENCIDO,
      etiqueta: h > 0 ? `Venció hace ${h}h ${m}m` : `Venció hace ${m}m`,
      minutosAjustados: -minutosVencidos,
    };
  }

  const minutosRestantes = diffMinBase - MINUTOS_EXTRA_POR_TERMINAR;
  const h = Math.floor(minutosRestantes / 60);
  const m = minutosRestantes % 60;
  return {
    esPendiente:
      minutosRestantes <= ventanaBaseMin - MINUTOS_EXTRA_POR_TERMINAR,
    etiqueta: h > 0 ? `Termina en ${h}h ${m}m` : `Termina en ${m}m`,
    minutosAjustados: minutosRestantes,
  };
}

function normalizarEstadoHab(hab: any): "ocupada" | "libre" {
  const raw = String(
    hab?.estado_actual ??
      hab?.estado ??
      hab?.estado_habitacion ??
      hab?.status ??
      "l"
  )
    .trim()
    .toLowerCase();

  if (
    raw === "o" ||
    raw === "ocupada" ||
    raw === "alquiler" ||
    raw === "admin" ||
    raw === "ingreso" ||
    raw === "permanente" ||
    raw.includes("ocup") ||
    raw.includes("alquiler") ||
    Boolean(hab?.hospedaje_activo || hab?.huesped_actual || hab?.ocupada)
  ) {
    return "ocupada";
  }

  return "libre";
}

function esHabitacionSucia(hab: any): boolean {
  const estadoRaw = String(
    hab?.estado_actual ?? hab?.estado ?? hab?.estado_habitacion ?? ""
  )
    .trim()
    .toLowerCase();

  const limp = String(hab?.estado_limpieza ?? hab?.limpieza ?? "")
    .trim()
    .toLowerCase();

  return (
    estadoRaw === "s" ||
    estadoRaw.includes("suci") ||
    estadoRaw.includes("limpieza") ||
    limp.includes("suci") ||
    limp.includes("s-12") ||
    limp.includes("por limpiar") ||
    limp.includes("pendiente")
  );
}

export function VistaInicio({
  usuario,
  habitaciones,
  cantidadHuespedes,
  cajaAbierta,
  setVista,
  onRefrescarHuespedes,
  onRefrescarHabitaciones,
  onSeleccionarHabitacion,
}: VistaInicioProps) {
  const [itemsAtencion, setItemsAtencion] = useState<ItemAtencion[]>([]);
  const [reservasHoyCount, setReservasHoyCount] = useState<number>(0);
  const [hospedajesActivos, setHospedajesActivos] = useState<any[]>([]);
  const [mostrarFormularioReserva, setMostrarFormularioReserva] = useState(false);

  // Estado para Avisos y Notas de Turno en Inicio
  const [notas, setNotas] = useState<Nota[]>([]);
  const [nuevoTexto, setNuevoTexto] = useState("");
  const [guardandoNota, setGuardandoNota] = useState(false);

  const cargarNotas = async () => {
    const { data, error } = await supabase
      .from("notas_turno")
      .select("*")
      .order("created_at", { ascending: false });

    if (!error && data) {
      setNotas(data);
    }
  };

  useEffect(() => {
    cargarNotas();
  }, []);

  useEffect(() => {
    let cancelado = false;

    const cargarHospedajes = async () => {
      try {
        const { data, error } = await supabase
          .from("hospedajes")
          .select("*, habitaciones(id, numero, tipo, estado_actual)")
          .eq("estado", "activo");

        if (!error && Array.isArray(data) && !cancelado) {
          setHospedajesActivos(data);
        }
      } catch {
        // Continúa usando los datos locales de habitaciones
      }
    };

    cargarHospedajes();
    return () => {
      cancelado = true;
    };
  }, [habitaciones]);

  const agregarNota = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nuevoTexto.trim()) return;

    setGuardandoNota(true);
    const { error } = await supabase.from("notas_turno").insert([
      {
        usuario_nombre: usuario?.nombre || "Recepción",
        contenido: nuevoTexto.trim(),
      },
    ]);

    if (error) {
      alert("Error al guardar el aviso: " + error.message);
    } else {
      setNuevoTexto("");
      cargarNotas();
    }
    setGuardandoNota(false);
  };

  const eliminarNota = async (id: string) => {
    if (!confirm("¿Deseas eliminar este aviso permanentemente?")) return;

    const { error } = await supabase.from("notas_turno").delete().eq("id", id);

    if (error) {
      alert("No se pudo eliminar el aviso.");
    } else {
      cargarNotas();
    }
  };

  const totalHabitaciones = habitaciones.length;

  const habitacionesOcupadasLista = habitaciones.filter(
    (h) => normalizarEstadoHab(h) === "ocupada"
  );
  const habitacionesSuciasLista = habitaciones.filter((h) =>
    esHabitacionSucia(h)
  );
  const habitacionesLibresLista = habitaciones.filter(
    (h) => normalizarEstadoHab(h) === "libre" && !esHabitacionSucia(h)
  );

  const ocupadasCount = habitacionesOcupadasLista.length;
  const porLimpiarCount = habitacionesSuciasLista.length;
  const libresCount = habitacionesLibresLista.length;

  const salidasPendientesLista = useMemo(() => {
    const ahoraMs = Date.now();
    const resultado: Array<{
      id: string;
      habitacion: string | number;
      huesped: string;
      etiqueta: string;
      minutosAjustados: number;
      habObj: any;
    }> = [];

    const habsVistas = new Set<string>();

    hospedajesActivos.forEach((hosp: any) => {
      const habNum = String(hosp?.habitaciones?.numero ?? hosp?.nro_habitacion ?? "");
      const habMatch = habitaciones.find(
        (h) => String(h?.numero ?? "") === habNum || String(h?.id) === String(hosp?.id_habitacion)
      );
      const salida = obtenerSalidaEstimada13pm(hosp, habMatch);
      if (!salida) return;

      const evalInfo = evaluarSalidaPendiente(salida, ahoraMs);
      if (!evalInfo.esPendiente) return;

      if (habNum) habsVistas.add(habNum);
      resultado.push({
        id: `hosp-${hosp.id}`,
        habitacion: habNum || "—",
        huesped: hosp?.nombre_huesped || habMatch?.huesped_nombre || "Huésped",
        etiqueta: evalInfo.etiqueta,
        minutosAjustados: evalInfo.minutosAjustados,
        habObj: hosp?.habitaciones ?? habMatch,
      });
    });

    habitacionesOcupadasLista.forEach((hab: any) => {
      const num = String(hab?.numero ?? "");
      if (!num || habsVistas.has(num)) return;

      const hospAct = hab?.hospedaje_activo;
      const salida = obtenerSalidaEstimada13pm(hospAct, hab);
      if (!salida) return;

      const evalInfo = evaluarSalidaPendiente(salida, ahoraMs);
      if (!evalInfo.esPendiente) return;

      habsVistas.add(num);
      resultado.push({
        id: `hab-${hab.id ?? num}`,
        habitacion: num,
        huesped:
          hospAct?.nombre_huesped ||
          hospAct?.huesped_nombre ||
          hab?.huesped_nombre ||
          "Estancia activa",
        etiqueta: evalInfo.etiqueta,
        minutosAjustados: evalInfo.minutosAjustados,
        habObj: hab,
      });
    });

    return resultado.sort((a, b) => a.minutosAjustados - b.minutosAjustados);
  }, [hospedajesActivos, habitacionesOcupadasLista, habitaciones]);

  const salidasPendientesCount = salidasPendientesLista.length;

  useEffect(() => {
    let cancelado = false;

    const cargarAtencion = async () => {
      const lista: ItemAtencion[] = [];

      habitacionesSuciasLista.slice(0, 3).forEach((hab) => {
        const num = hab?.numero ?? hab?.codigo ?? hab?.id;
        lista.push({
          id: `limp-${hab.id ?? num}`,
          tipo: "limpieza",
          titulo: `Limpieza · #${num}`,
          subtitulo: `${hab?.tipo ?? "Habitación"} · ${hab?.estado_limpieza || "Pendiente de aseo"}`,
          habNumero: num,
          habObj: hab,
        });
      });

      salidasPendientesLista.slice(0, 3).forEach((sal) => {
        lista.push({
          id: sal.id,
          tipo: "salida",
          titulo: `Salida · #${sal.habitacion}`,
          subtitulo: `${sal.huesped} · ${sal.etiqueta}`,
          habNumero: sal.habitacion,
          habObj: sal.habObj,
        });
      });

      try {
        const hoyISO = new Date().toLocaleDateString("en-CA");
        const { data: reservasData, error } = await supabase
          .from("reservas")
          .select("*")
          .neq("estado", "cancelada")
          .neq("estado", "anulada")
          .gte("fecha_inicio", hoyISO)
          .order("fecha_inicio", { ascending: true })
          .limit(5);

        if (!error && Array.isArray(reservasData)) {
          const hoyReservas = reservasData.filter((r: any) =>
            String(r?.fecha_inicio || "").startsWith(hoyISO)
          );
          if (!cancelado) setReservasHoyCount(hoyReservas.length);

          reservasData.slice(0, 4).forEach((res: any, idx: number) => {
            const habNum =
              res?.nro_habitacion ??
              res?.habitacion_numero ??
              res?.numero_habitacion ??
              res?.hab_numero ??
              "";
            const cliente =
              res?.huesped_nombre ||
              res?.cliente_nombre ||
              res?.nombre_cliente ||
              res?.cliente ||
              "Reserva";
            const fechaStr = res?.fecha_inicio
              ? String(res.fecha_inicio)
                  .slice(0, 10)
                  .split("-")
                  .reverse()
                  .join("/")
              : "";
            const estadoRes = res?.hora_confirmada
              ? res?.hora_llegada || "Confirmada"
              : res?.estado || "Sin confirmar";

            lista.push({
              id: `res-${res?.id ?? idx}`,
              tipo: "reserva",
              titulo: habNum
                ? `Próxima reserva · #${habNum}`
                : `Próxima reserva · ${cliente}`,
              subtitulo: `${cliente}${fechaStr ? ` · ${fechaStr}` : ""} · ${estadoRes}`,
              habNumero: habNum,
            });
          });
        }
      } catch {
        // Continúa sin interrumpir si la consulta falla
      }

      if (!cancelado) {
        setItemsAtencion(lista.slice(0, 6));
      }
    };

    cargarAtencion();
    return () => {
      cancelado = true;
    };
  }, [habitaciones, salidasPendientesLista]);

  const fechaFormateada = new Date().toLocaleDateString("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  const handleVerItem = (item: ItemAtencion) => {
    if (item.tipo === "reserva") {
      setVista("reservas");
      return;
    }
    if (item.habObj && onSeleccionarHabitacion) {
      onSeleccionarHabitacion(item.habObj);
      return;
    }
    setVista("habitaciones");
  };

  return (
    <section className="max-w-7xl mx-auto space-y-6">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-black text-slate-900 tracking-tight uppercase">
              INICIO
            </h1>
            <span
              className={`px-3 py-1 rounded-full text-[11px] font-extrabold border ${
                cajaAbierta
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-amber-50 text-amber-700 border-amber-200"
              }`}
            >
              {cajaAbierta ? "● Caja abierta" : "● Caja cerrada"}
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Resumen para {fechaFormateada} · Turno de{" "}
            <span className="font-semibold text-slate-700">
              {usuario?.nombre || "Operador"}
            </span>
            . Lo urgente primero; el resto está en su apartado.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setMostrarFormularioReserva(true)}
          className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm px-4 py-2.5 rounded-xl shadow-xs transition-colors self-start sm:self-center cursor-pointer whitespace-nowrap"
        >
          + Nueva reserva
        </button>
      </div>

      {/* 4 tarjetas superiores de métricas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">
            Habitaciones libres
          </p>
          <p className="text-3xl font-black text-emerald-600 mt-2">
            {libresCount}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            Sin ocupadas ni sucias · de {totalHabitaciones}
          </p>
        </div>

        <div className="bg-white border border-blue-200 bg-blue-50/30 rounded-2xl p-5 shadow-xs">
          <p className="text-xs font-semibold text-slate-600">
            Habitaciones ocupadas
          </p>
          <p className="text-3xl font-black text-slate-900 mt-2">
            {ocupadasCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Incluye alquiler/admin · {cantidadHuespedes} huéspedes
          </p>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">
            Salidas pendientes
          </p>
          <p className="text-3xl font-black text-slate-900 mt-2">
            {salidasPendientesCount}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            Salida est. 13:00 · antes de 12h
          </p>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Por limpiar</p>
          <p className="text-3xl font-black text-amber-600 mt-2">
            {porLimpiarCount}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            Pendientes de limpieza · {reservasHoyCount} reserva. hoy
          </p>
        </div>
      </div>

      {/* Dos columnas: Lo que requiere atención + Acciones frecuentes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs">
          <h2 className="text-lg font-extrabold text-slate-900">
            Lo que requiere atención
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-5">
            Un punto de partida claro para el turno
          </p>

          {itemsAtencion.length === 0 ? (
            <div className="border border-dashed border-slate-200 rounded-xl p-6 text-center text-sm text-slate-400">
              No hay reservas próximas, salidas pendientes ni habitaciones sucias
              registradas por ahora.
            </div>
          ) : (
            <div className="space-y-3">
              {itemsAtencion.map((item) => {
                const icono =
                  item.tipo === "reserva"
                    ? "🕒"
                    : item.tipo === "salida"
                      ? "↗"
                      : "🧹";

                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-4 border border-slate-200/80 hover:border-slate-300 rounded-xl px-4 py-3.5 transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center text-sm shrink-0">
                        {icono}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {item.titulo}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {item.subtitulo}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleVerItem(item)}
                      className="px-3.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 shrink-0 transition-colors cursor-pointer"
                    >
                      Ver
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs">
          <h2 className="text-lg font-extrabold text-slate-900">
            Acciones frecuentes
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-5">
            Las tareas principales, a un toque
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <button
              type="button"
              onClick={() => setVista("reservas")}
              className="text-left border border-slate-200/90 hover:border-slate-300 hover:bg-slate-50/70 rounded-xl p-4 transition-all cursor-pointer"
            >
              <p className="text-sm font-bold text-slate-900">
                🗓 Crear / ver reservas
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Elegir fecha y habitación
              </p>
            </button>

            <button
              type="button"
              onClick={() => setVista("habitaciones")}
              className="text-left border border-slate-200/90 hover:border-slate-300 hover:bg-slate-50/70 rounded-xl p-4 transition-all cursor-pointer"
            >
              <p className="text-sm font-bold text-slate-900">
                🏨 Ver habitaciones
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Ocupación y limpieza
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                if (onRefrescarHuespedes) onRefrescarHuespedes();
                setVista("registros");
              }}
              className="text-left border border-slate-200/90 hover:border-slate-300 hover:bg-slate-50/70 rounded-xl p-4 transition-all cursor-pointer"
            >
              <p className="text-sm font-bold text-slate-900">📋 Registros</p>
              <p className="text-xs text-slate-500 mt-1">Fichas de ingresos</p>
            </button>

            <button
              type="button"
              onClick={() => setVista("opciones")}
              className="text-left border border-slate-200/90 hover:border-slate-300 hover:bg-slate-50/70 rounded-xl p-4 transition-all cursor-pointer"
            >
              <p className="text-sm font-bold text-slate-900">☷ Más opciones</p>
              <p className="text-xs text-slate-500 mt-1">
                Caja, finanzas e historiales
              </p>
            </button>
          </div>
        </div>
      </div>

      {/* Sección Avisos y Notas de Turno */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
              <span>📌</span> Avisos y notas de turno
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Mensajes compartidos para recepción y el siguiente turno
            </p>
          </div>
          <span className="px-3 py-1 rounded-full text-xs font-black bg-amber-50 text-amber-800 border border-amber-200">
            {notas.length} {notas.length === 1 ? "nota" : "notas"}
          </span>
        </div>

        <form
          onSubmit={agregarNota}
          className="mb-5 flex flex-col sm:flex-row gap-3"
        >
          <textarea
            value={nuevoTexto}
            onChange={(e) => setNuevoTexto(e.target.value)}
            placeholder="Escribe un aviso o nota importante para el siguiente turno..."
            rows={2}
            className="flex-1 p-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-400 text-xs font-medium text-slate-700 resize-none bg-slate-50/50 focus:bg-white"
          />
          <button
            type="submit"
            disabled={guardandoNota || !nuevoTexto.trim()}
            className="bg-amber-600 hover:bg-amber-700 text-white px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-xs transition-all disabled:opacity-50 self-end sm:self-stretch cursor-pointer whitespace-nowrap"
          >
            {guardandoNota ? "Publicando..." : "Publicar aviso"}
          </button>
        </form>

        {notas.length === 0 ? (
          <div className="border border-dashed border-slate-200 rounded-xl p-5 text-center text-xs text-slate-400">
            No hay avisos registrados en este momento.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {notas.map((nota) => (
              <div
                key={nota.id}
                className="p-4 rounded-xl bg-amber-50/40 border border-amber-100 flex flex-col gap-2"
              >
                <div className="flex justify-between items-center flex-wrap gap-2">
                  <span className="text-[10px] font-black uppercase text-amber-900 bg-amber-100/70 px-2.5 py-0.5 rounded-lg">
                    👤 {nota.usuario_nombre}
                  </span>
                  <div className="flex items-center gap-2.5">
                    <span className="text-[10px] text-slate-400 font-medium">
                      {new Date(nota.created_at).toLocaleString([], {
                        dateStyle: "short",
                        timeStyle: "short",
                      })}
                    </span>
                    <button
                      type="button"
                      onClick={() => eliminarNota(nota.id)}
                      className="text-slate-400 hover:text-rose-600 text-xs font-bold transition-colors cursor-pointer"
                      title="Eliminar nota"
                    >
                      🗑️
                    </button>
                  </div>
                </div>
                <p className="text-xs text-slate-700 font-medium whitespace-pre-wrap">
                  {nota.contenido}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Formulario rápido de reservas  */}
      {mostrarFormularioReserva && (
        <FormularioReserva
          fechaInicial={new Date().toLocaleDateString("en-CA")}
          onBack={() => setMostrarFormularioReserva(false)}
          onCreated={() => {
            onRefrescarHabitaciones?.();
            onRefrescarHuespedes?.();
          }}
        />
      )}
    </section>
  );
}

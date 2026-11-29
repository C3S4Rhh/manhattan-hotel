"use client";

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";

type PeriodoFiltro = "hoy" | "semana" | "mes" | "mes_anterior" | "personalizado";

interface MetricasHotel {
  // Contables
  ingresosHospedaje: number;
  ingresosExtras: number;
  ingresosTotales: number;
  ingresosEfectivo: number;
  ingresosQr: number;
  gastosTotales: number;
  utilidadNeta: number;
  margenNeto: number;
  saldosPorCobrar: number;
  habitacionesConDeuda: number;
  // Operativos / Hoteleros
  totalHabitaciones: number;
  nochesVendidas: number;
  nochesDisponibles: number;
  tasaOcupacion: number;
  adr: number;
  revpar: number;
  estanciaPromedio: number;
  totalHuespedes: number;
  reservasTotales: number;
  reservasCanceladas: number;
  // Desgloses
  gastosPorCategoria: { categoria: string; monto: number }[];
  rendimientoPorTipo: {
    tipo: string;
    cantidadHabs: number;
    noches: number;
    ingresos: number;
    ocupacion: number;
  }[];
  evolucionDiaria: {
    fecha: string;
    ingresos: number;
    gastos: number;
  }[];
}

function obtenerRangoFechas(
  periodo: PeriodoFiltro,
  customInicio: string,
  customFin: string,
): { inicioIso: string; finIso: string; dias: number } {
  const ahora = new Date();
  let inicio = new Date(ahora);
  let fin = new Date(ahora);

  if (periodo === "hoy") {
    inicio.setHours(0, 0, 0, 0);
    fin.setHours(23, 59, 59, 999);
  } else if (periodo === "semana") {
    const diaSemana = ahora.getDay();
    const diffLunes = diaSemana === 0 ? -6 : 1 - diaSemana;
    inicio.setDate(ahora.getDate() + diffLunes);
    inicio.setHours(0, 0, 0, 0);
    fin.setHours(23, 59, 59, 999);
  } else if (periodo === "mes") {
    inicio = new Date(ahora.getFullYear(), ahora.getMonth(), 1, 0, 0, 0, 0);
    fin = new Date(ahora.getFullYear(), ahora.getMonth() + 1, 0, 23, 59, 59, 999);
  } else if (periodo === "mes_anterior") {
    inicio = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1, 0, 0, 0, 0);
    fin = new Date(ahora.getFullYear(), ahora.getMonth(), 0, 23, 59, 59, 999);
  } else {
    inicio = customInicio
      ? new Date(`${customInicio}T00:00:00`)
      : new Date(ahora.getFullYear(), ahora.getMonth(), 1);
    fin = customFin
      ? new Date(`${customFin}T23:59:59`)
      : new Date(ahora.setHours(23, 59, 59, 999));
  }

  const msPorDia = 1000 * 60 * 60 * 24;
  const dias = Math.max(
    1,
    Math.round((fin.getTime() - inicio.getTime()) / msPorDia),
  );

  return {
    inicioIso: inicio.toISOString(),
    finIso: fin.toISOString(),
    dias,
  };
}

export function EstadisticasHotel({ onVolver }: { onVolver?: () => void }) {
  const [periodo, setPeriodo] = useState<PeriodoFiltro>("mes");
  const [fechaInicio, setFechaInicio] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1)
      .toISOString()
      .slice(0, 10);
  });
  const [fechaFin, setFechaFin] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [cargando, setCargando] = useState(true);
  const [metricas, setMetricas] = useState<MetricasHotel | null>(null);

  const cargarEstadisticas = useCallback(async () => {
    setCargando(true);
    try {
      const { inicioIso, finIso, dias } = obtenerRangoFechas(
        periodo,
        fechaInicio,
        fechaFin,
      );
      const inicioDateStr = inicioIso.slice(0, 10);
      const finDateStr = finIso.slice(0, 10);

      const [
        habsRes,
        movsRes,
        extrasRes,
        gastosRes,
        hospedajesPeriodoRes,
        hospedajesActivosRes,
        reservasRes,
      ] = await Promise.all([
        supabase.from("habitaciones").select("id, numero, tipo, precio_base"),
        supabase
          .from("caja_movimientos")
          .select(
            "id, fecha, tipo_movimiento, monto_total, monto_efectivo, monto_qr, id_habitacion",
          )
          .gte("fecha", inicioIso)
          .lte("fecha", finIso),
        supabase
          .from("ingresos_extra")
          .select("id, fecha, monto, tipo_pago")
          .gte("fecha", inicioIso)
          .lte("fecha", finIso),
        supabase
          .from("gastos")
          .select("id, fecha, categoria, monto")
          .gte("fecha", inicioIso)
          .lte("fecha", finIso),
        supabase
          .from("hospedajes")
          .select(
            "id, id_habitacion, fecha_ingreso, fecha_salida, cantidad_dias, precio_acordado, nro_pax, estado",
          )
          .gte("fecha_ingreso", inicioIso)
          .lte("fecha_ingreso", finIso),
        supabase
          .from("hospedajes")
          .select("id, saldo_total, cuenta_pendiente")
          .eq("estado", "activo")
          .eq("cuenta_pendiente", true),
        supabase
          .from("reservas")
          .select("id, estado, fecha_inicio")
          .gte("fecha_inicio", inicioDateStr)
          .lte("fecha_inicio", finDateStr),
      ]);

      const habitaciones = habsRes.data || [];
      const movs = movsRes.data || [];
      const extras = extrasRes.data || [];
      const gastos = gastosRes.data || [];
      const hospedajes = hospedajesPeriodoRes.data || [];
      const deudasActivas = hospedajesActivosRes.data || [];
      const reservas = reservasRes.data || [];

      // 1. Cálculos Contables
      let ingresosHospedaje = 0;
      let egresosEnCaja = 0;
      let ingresosEfectivo = 0;
      let ingresosQr = 0;

      const mapaPorDia = new Map<string, { ingresos: number; gastos: number }>();

      const registrarDia = (
        fechaStr: string,
        tipo: "ingreso" | "gasto",
        monto: number,
      ) => {
        const clave = String(fechaStr || "").slice(0, 10);
        if (!clave) return;
        const actual = mapaPorDia.get(clave) || { ingresos: 0, gastos: 0 };
        if (tipo === "ingreso") actual.ingresos += monto;
        else actual.gastos += monto;
        mapaPorDia.set(clave, actual);
      };

      movs.forEach((m: any) => {
        const monto = Number(m.monto_total || 0);
        const ef = Number(m.monto_efectivo || 0);
        const qr = Number(m.monto_qr || 0);
        if (m.tipo_movimiento === "ingreso") {
          ingresosHospedaje += monto;
          ingresosEfectivo += ef > 0 || qr > 0 ? ef : monto;
          ingresosQr += qr;
          registrarDia(m.fecha, "ingreso", monto);
        } else {
          egresosEnCaja += Math.abs(monto);
          registrarDia(m.fecha, "gasto", Math.abs(monto));
        }
      });

      let ingresosExtras = 0;
      extras.forEach((e: any) => {
        const monto = Number(e.monto || 0);
        ingresosExtras += monto;
        if ((e.tipo_pago || "").toLowerCase() === "qr") {
          ingresosQr += monto;
        } else {
          ingresosEfectivo += monto;
        }
        registrarDia(e.fecha, "ingreso", monto);
      });

      let gastosTabla = 0;
      const mapaCatGastos = new Map<string, number>();
      gastos.forEach((g: any) => {
        const monto = Math.abs(Number(g.monto || 0));
        gastosTabla += monto;
        const cat = g.categoria || "Sin categoría";
        mapaCatGastos.set(cat, (mapaCatGastos.get(cat) || 0) + monto);
        registrarDia(g.fecha, "gasto", monto);
      });

      if (egresosEnCaja > 0) {
        mapaCatGastos.set(
          "Egresos de Caja",
          (mapaCatGastos.get("Egresos de Caja") || 0) + egresosEnCaja,
        );
      }

      const ingresosTotales = ingresosHospedaje + ingresosExtras;
      const gastosTotales = gastosTabla + egresosEnCaja;
      const utilidadNeta = ingresosTotales - gastosTotales;
      const margenNeto =
        ingresosTotales > 0 ? (utilidadNeta / ingresosTotales) * 100 : 0;

      const saldosPorCobrar = deudasActivas.reduce(
        (acc: number, h: any) => acc + Math.max(0, Number(h.saldo_total || 0)),
        0,
      );

      // 2. Cálculos Operativos / Hoteleros
      const totalHabitaciones = habitaciones.length;
      const nochesDisponibles = Math.max(1, totalHabitaciones * dias);

      const habMap = new Map<string, any>();
      habitaciones.forEach((h: any) => habMap.set(h.id, h));

      const tipoStats = new Map<
        string,
        { cantidadHabs: number; noches: number; ingresos: number }
      >();
      habitaciones.forEach((h: any) => {
        const t = h.tipo || "Estándar";
        const prev = tipoStats.get(t) || {
          cantidadHabs: 0,
          noches: 0,
          ingresos: 0,
        };
        prev.cantidadHabs += 1;
        tipoStats.set(t, prev);
      });

      let nochesVendidas = 0;
      let totalHuespedes = 0;

      hospedajes.forEach((hosp: any) => {
        if (hosp.estado === "anulado" || hosp.estado === "cancelado") return;
        const noches = Math.max(1, Number(hosp.cantidad_dias || 1));
        const montoAcordado = Number(hosp.precio_acordado || 0);
        nochesVendidas += noches;
        totalHuespedes += Math.max(1, Number(hosp.nro_pax || 1));

        const hab = habMap.get(hosp.id_habitacion);
        const tipo = hab?.tipo || "Estándar";
        const prev = tipoStats.get(tipo) || {
          cantidadHabs: 1,
          noches: 0,
          ingresos: 0,
        };
        prev.noches += noches;
        prev.ingresos += montoAcordado;
        tipoStats.set(tipo, prev);
      });

      const tasaOcupacion = Math.min(
        100,
        (nochesVendidas / nochesDisponibles) * 100,
      );
      const adr = nochesVendidas > 0 ? ingresosHospedaje / nochesVendidas : 0;
      const revpar = ingresosHospedaje / nochesDisponibles;
      const hospedajesValidos = hospedajes.filter(
        (h: any) => h.estado !== "anulado" && h.estado !== "cancelado",
      ).length;
      const estanciaPromedio =
        hospedajesValidos > 0 ? nochesVendidas / hospedajesValidos : 0;

      const reservasCanceladas = reservas.filter(
        (r: any) => r.estado === "cancelada" || r.estado === "anulada",
      ).length;

      const gastosPorCategoria = Array.from(mapaCatGastos.entries())
        .map(([categoria, monto]) => ({ categoria, monto }))
        .sort((a, b) => b.monto - a.monto);

      const rendimientoPorTipo = Array.from(tipoStats.entries())
        .map(([tipo, val]) => ({
          tipo,
          cantidadHabs: val.cantidadHabs,
          noches: val.noches,
          ingresos: val.ingresos,
          ocupacion: Math.min(
            100,
            (val.noches / Math.max(1, val.cantidadHabs * dias)) * 100,
          ),
        }))
        .sort((a, b) => b.ingresos - a.ingresos);

      const evolucionDiaria = Array.from(mapaPorDia.entries())
        .map(([fecha, val]) => ({ fecha, ...val }))
        .sort((a, b) => a.fecha.localeCompare(b.fecha));

      setMetricas({
        ingresosHospedaje,
        ingresosExtras,
        ingresosTotales,
        ingresosEfectivo,
        ingresosQr,
        gastosTotales,
        utilidadNeta,
        margenNeto,
        saldosPorCobrar,
        habitacionesConDeuda: deudasActivas.length,
        totalHabitaciones,
        nochesVendidas,
        nochesDisponibles,
        tasaOcupacion,
        adr,
        revpar,
        estanciaPromedio,
        totalHuespedes,
        reservasTotales: reservas.length,
        reservasCanceladas,
        gastosPorCategoria,
        rendimientoPorTipo,
        evolucionDiaria,
      });
    } finally {
      setCargando(false);
    }
  }, [periodo, fechaInicio, fechaFin]);

  useEffect(() => {
    cargarEstadisticas();
  }, [cargarEstadisticas]);

  const fmt = (n: number) =>
    n.toLocaleString("es-BO", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    });

  const maxValorDiario = Math.max(
    1,
    ...(metricas?.evolucionDiaria.map((d) => Math.max(d.ingresos, d.gastos)) || [
      1,
    ]),
  );

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      {/* Encabezado */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
            GERENCIA • CONTABILIDAD Y RENDIMIENTO
          </p>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 uppercase tracking-tight mt-0.5">
            Estadísticas del Hotel
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Diagnóstico financiero, ocupación real y rentabilidad por tipo de
            habitación.
          </p>
        </div>

      
      </div>

      {/* Selector de Periodo */}
      <div className="bg-white border border-slate-200/90 rounded-3xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-2 flex-wrap">
          {[
            { id: "hoy", label: "Hoy" },
            { id: "semana", label: "Esta semana" },
            { id: "mes", label: "Este mes" },
            { id: "mes_anterior", label: "Mes anterior" },
            { id: "personalizado", label: "Rango personalizado" },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setPeriodo(item.id as PeriodoFiltro)}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                periodo === item.id
                  ? "bg-blue-600 text-white shadow-sm"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {periodo === "personalizado" && (
          <div className="flex items-center gap-2 flex-wrap text-xs">
            <input
              type="date"
              value={fechaInicio}
              onChange={(e) => setFechaInicio(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 font-semibold text-slate-800"
            />
            <span className="text-slate-400 font-bold">a</span>
            <input
              type="date"
              value={fechaFin}
              onChange={(e) => setFechaFin(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 font-semibold text-slate-800"
            />
          </div>
        )}
      </div>

      {cargando || !metricas ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-12 text-center text-xs font-black uppercase tracking-wider text-slate-400">
          Calculando indicadores contables y operativos...
        </div>
      ) : (
        <>
          {/* Semáforo de Salud Financiera */}
          <div
            className={`rounded-3xl p-5 sm:p-6 border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 ${
              metricas.utilidadNeta > 0
                ? "bg-emerald-50/70 border-emerald-200 text-emerald-950"
                : metricas.utilidadNeta === 0
                  ? "bg-amber-50/70 border-amber-200 text-amber-950"
                  : "bg-rose-50/70 border-rose-200 text-rose-950"
            }`}
          >
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest opacity-75">
                DIAGNÓSTICO DEL PERIODO
              </p>
              <h2 className="text-lg sm:text-xl font-black mt-0.5">
                {metricas.utilidadNeta > 0
                  ? `Operación rentable · Margen neto del ${metricas.margenNeto.toFixed(1)}%`
                  : metricas.utilidadNeta === 0
                    ? "Punto de equilibrio · Sin utilidad neta en este rango"
                    : `Déficit operativo · Gastos superan ingresos por Bs ${fmt(Math.abs(metricas.utilidadNeta))}`}
              </h2>
              <p className="text-xs opacity-80 mt-1">
                Ocupación promedio del {metricas.tasaOcupacion.toFixed(1)}% (
                {metricas.nochesVendidas} de {metricas.nochesDisponibles}{" "}
                noches-habitación disponibles).
              </p>
            </div>
            <div className="bg-white/90 px-5 py-3 rounded-2xl border border-black/5 shrink-0">
              <p className="text-[10px] font-black uppercase text-slate-400">
                UTILIDAD NETA
              </p>
              <p
                className={`text-2xl font-black mt-0.5 ${
                  metricas.utilidadNeta >= 0
                    ? "text-emerald-600"
                    : "text-rose-600"
                }`}
              >
                {metricas.utilidadNeta >= 0 ? "+" : "−"} Bs{" "}
                {fmt(Math.abs(metricas.utilidadNeta))}
              </p>
            </div>
          </div>

          {/* 4 KPIs Contables Principales */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200/90 rounded-3xl p-5 shadow-xs">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                INGRESOS TOTALES
              </p>
              <p className="text-2xl font-black text-slate-900 mt-1.5">
                Bs {fmt(metricas.ingresosTotales)}
              </p>
              <p className="text-[11px] text-slate-500 mt-2">
                Hosp: Bs {fmt(metricas.ingresosHospedaje)} · Extras: Bs{" "}
                {fmt(metricas.ingresosExtras)}
              </p>
            </div>

            <div className="bg-white border border-slate-200/90 rounded-3xl p-5 shadow-xs">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                GASTOS OPERATIVOS
              </p>
              <p className="text-2xl font-black text-rose-600 mt-1.5">
                Bs {fmt(metricas.gastosTotales)}
              </p>
              <p className="text-[11px] text-slate-500 mt-2">
                {metricas.ingresosTotales > 0
                  ? `${((metricas.gastosTotales / metricas.ingresosTotales) * 100).toFixed(1)}% de los ingresos`
                  : "Sin ingresos registrados"}
              </p>
            </div>

            <div className="bg-white border border-slate-200/90 rounded-3xl p-5 shadow-xs">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                FLUJO POR MEDIO DE PAGO
              </p>
              <p className="text-lg font-black text-slate-900 mt-1.5">
                EF: Bs {fmt(metricas.ingresosEfectivo)}
              </p>
              <p className="text-sm font-black text-blue-600 mt-0.5">
                QR: Bs {fmt(metricas.ingresosQr)}
              </p>
            </div>

            <div className="bg-white border border-slate-200/90 rounded-3xl p-5 shadow-xs">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                CUENTAS POR COBRAR (ACTIVOS)
              </p>
              <p className="text-2xl font-black text-amber-600 mt-1.5">
                Bs {fmt(metricas.saldosPorCobrar)}
              </p>
              <p className="text-[11px] text-slate-500 mt-2">
                En {metricas.habitacionesConDeuda} hospedaje(s) activo(s)
              </p>
            </div>
          </div>

          {/* 4 KPIs Hoteleros */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-slate-900 text-white rounded-3xl p-5">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                TASA DE OCUPACIÓN
              </p>
              <p className="text-2xl font-black mt-1.5">
                {metricas.tasaOcupacion.toFixed(1)}%
              </p>
              <p className="text-[11px] text-slate-400 mt-1.5">
                {metricas.totalHuespedes} huéspedes registrados
              </p>
            </div>

            <div className="bg-slate-900 text-white rounded-3xl p-5">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                TARIFA PROMEDIO (ADR)
              </p>
              <p className="text-2xl font-black mt-1.5">
                Bs {fmt(metricas.adr)}
              </p>
              <p className="text-[11px] text-slate-400 mt-1.5">
                Ingreso medio por noche ocupada
              </p>
            </div>

            <div className="bg-slate-900 text-white rounded-3xl p-5">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                INGRESO POR HAB. DISP. (REVPAR)
              </p>
              <p className="text-2xl font-black mt-1.5">
                Bs {fmt(metricas.revpar)}
              </p>
              <p className="text-[11px] text-slate-400 mt-1.5">
                Estancia media: {metricas.estanciaPromedio.toFixed(1)} noches
              </p>
            </div>

            <div className="bg-slate-900 text-white rounded-3xl p-5">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                RESERVAS DEL PERIODO
              </p>
              <p className="text-2xl font-black mt-1.5">
                {metricas.reservasTotales}
              </p>
              <p className="text-[11px] text-slate-400 mt-1.5">
                Canceladas/anuladas: {metricas.reservasCanceladas}
              </p>
            </div>
          </div>

          {/* Evolución diaria Ingresos vs Gastos */}
          <div className="bg-white border border-slate-200/90 rounded-3xl p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900">
                  Flujo diario: Ingresos vs. Gastos
                </h3>
                <p className="text-xs text-slate-500">
                  Comparativa diaria dentro del periodo seleccionado
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs font-bold">
                <span className="flex items-center gap-1.5 text-emerald-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  Ingresos
                </span>
                <span className="flex items-center gap-1.5 text-rose-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                  Gastos
                </span>
              </div>
            </div>

            {metricas.evolucionDiaria.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">
                No hay movimientos financieros en este periodo.
              </p>
            ) : (
              <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                {metricas.evolucionDiaria.map((d) => (
                  <div key={d.fecha} className="space-y-1">
                    <div className="flex justify-between text-xs font-bold">
                      <span className="text-slate-700">{d.fecha}</span>
                      <span className="text-slate-600">
                        <span className="text-emerald-600">
                          +Bs {fmt(d.ingresos)}
                        </span>{" "}
                        ·{" "}
                        <span className="text-rose-600">
                          −Bs {fmt(d.gastos)}
                        </span>
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                        <div
                          className="bg-emerald-500 h-full rounded-full"
                          style={{
                            width: `${Math.min(100, (d.ingresos / maxValorDiario) * 100)}%`,
                          }}
                        />
                      </div>
                      {d.gastos > 0 && (
                        <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                          <div
                            className="bg-rose-500 h-full rounded-full"
                            style={{
                              width: `${Math.min(100, (d.gastos / maxValorDiario) * 100)}%`,
                            }}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Tablas de Desglose */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Rendimiento por Tipo de Habitación */}
            <div className="bg-white border border-slate-200/90 rounded-3xl p-6 shadow-xs space-y-4">
              <h3 className="text-base font-black text-slate-900">
                Rendimiento por tipo de habitación
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-[10px] font-black uppercase text-slate-400">
                      <th className="py-2.5">Tipo</th>
                      <th className="py-2.5">Habs</th>
                      <th className="py-2.5">Noches</th>
                      <th className="py-2.5">Ocupación</th>
                      <th className="py-2.5 text-right">Facturado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {metricas.rendimientoPorTipo.map((r) => (
                      <tr key={r.tipo}>
                        <td className="py-3 font-bold text-slate-800 capitalize">
                          {r.tipo}
                        </td>
                        <td className="py-3 text-slate-600">{r.cantidadHabs}</td>
                        <td className="py-3 text-slate-600">{r.noches}</td>
                        <td className="py-3 font-bold text-blue-600">
                          {r.ocupacion.toFixed(1)}%
                        </td>
                        <td className="py-3 text-right font-black text-slate-900">
                          Bs {fmt(r.ingresos)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Desglose de Gastos por Categoría */}
            <div className="bg-white border border-slate-200/90 rounded-3xl p-6 shadow-xs space-y-4">
              <h3 className="text-base font-black text-slate-900">
                Gastos por categoría
              </h3>
              {metricas.gastosPorCategoria.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">
                  No se registraron gastos en este periodo.
                </p>
              ) : (
                <div className="space-y-3">
                  {metricas.gastosPorCategoria.map((g) => {
                    const pct =
                      metricas.gastosTotales > 0
                        ? (g.monto / metricas.gastosTotales) * 100
                        : 0;
                    return (
                      <div key={g.categoria} className="space-y-1">
                        <div className="flex justify-between text-xs font-bold">
                          <span className="text-slate-800 capitalize">
                            {g.categoria}
                          </span>
                          <span className="text-rose-600">
                            Bs {fmt(g.monto)} ({pct.toFixed(1)}%)
                          </span>
                        </div>
                        <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                          <div
                            className="bg-rose-500 h-full rounded-full"
                            style={{ width: `${Math.min(100, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

import { supabase } from "@/lib/supabase";
import { formatearFechaCortaBolivia } from "./formatoBolivia";

export interface MovimientoUnificado {
  id: string;
  fecha: string;
  titulo: string;
  subtitulo: string;
  medio: "Efectivo" | "QR";
  importe: number;
  esIngreso: boolean;
  turnoLabel: string;
}

export async function obtenerDatosPlanilla(fechaApertura: string) {
  const [movsRes, gtsRes, extRes, cajasRes] = await Promise.all([
    supabase
      .from("caja_movimientos")
      .select("*, habitaciones(numero), usuarios(nombre)")
      .gte("fecha", fechaApertura),
    supabase.from("gastos").select("*").gte("fecha", fechaApertura),
    supabase.from("ingresos_extra").select("*").gte("fecha", fechaApertura),
    supabase
      .from("cajas")
      .select("*")
      .gte("fecha_apertura", fechaApertura)
      .order("fecha_apertura", { ascending: true }),
  ]);

  const movimientosRaw = movsRes.data || [];
  const gastosRaw = gtsRes.data || [];
  const ingresosExtras = extRes.data || [];
  const turnosPlanilla = cajasRes.data || [];

  const resolverTurno = (fechaIso: string) => {
    const t = new Date(fechaIso).getTime();
    const encontrado = turnosPlanilla.find((c: any) => {
      const ini = new Date(c.fecha_apertura).getTime();
      const fin = c.fecha_cierre
        ? new Date(c.fecha_cierre).getTime()
        : Date.now() + 60000;
      return t >= ini && t <= fin;
    });
    
    const nombreTurno = encontrado?.detalle_snapshot?.turno || "Turno";
    return `${nombreTurno} · ${formatearFechaCortaBolivia(fechaIso)}`;
  };

  const unificados: MovimientoUnificado[] = [];

  movimientosRaw.forEach((m: any) => {
    const ef = Number(m.monto_efectivo || 0);
    const qr = Number(m.monto_qr || 0);
    const esIngreso =
      String(m.tipo_movimiento || "ingreso").toLowerCase() === "ingreso";
    const hab = m.habitaciones?.numero || m.nro_habitacion;
    const subtitulo = `${m.observaciones || "Abono o salida"}${
      hab ? ` · #${hab}` : ""
    }${m.huesped_referencia ? ` · ${m.huesped_referencia}` : ""}`;

    if (ef > 0) {
      unificados.push({
        id: `mov-ef-${m.id}`,
        fecha: m.fecha,
        titulo: m.categoria || "Hospedaje",
        subtitulo,
        medio: "Efectivo",
        importe: ef,
        esIngreso,
        turnoLabel: resolverTurno(m.fecha),
      });
    }
    if (qr > 0) {
      unificados.push({
        id: `mov-qr-${m.id}`,
        fecha: m.fecha,
        titulo: m.categoria || "Hospedaje",
        subtitulo,
        medio: "QR",
        importe: qr,
        esIngreso,
        turnoLabel: resolverTurno(m.fecha),
      });
    }
  });

  ingresosExtras.forEach((i: any) => {
    unificados.push({
      id: `ext-${i.id}`,
      fecha: i.fecha,
      titulo: `Ingreso extra · ${i.categoria || "General"}`,
      subtitulo: i.descripcion || "",
      medio: (i.tipo_pago || "").toLowerCase() === "qr" ? "QR" : "Efectivo",
      importe: Math.abs(Number(i.monto || 0)),
      esIngreso: true,
      turnoLabel: resolverTurno(i.fecha),
    });
  });

  gastosRaw.forEach((g: any) => {
    unificados.push({
      id: `gto-${g.id}`,
      fecha: g.fecha,
      titulo: `Gasto · ${g.categoria || "Gasto operativo"}`,
      subtitulo: g.descripcion || "",
      medio: (g.tipo_pago || "").toLowerCase() === "qr" ? "QR" : "Efectivo",
      importe: Math.abs(Number(g.monto || 0)),
      esIngreso: false,
      turnoLabel: resolverTurno(g.fecha),
    });
  });

  unificados.sort(
    (a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime(),
  );

  const totalEfectivoIngresos = movimientosRaw
    .filter((m: any) => String(m.tipo_movimiento || "").toLowerCase() === "ingreso")
    .reduce((acc: number, m: any) => acc + Number(m.monto_efectivo || 0), 0);

  const totalQrIngresos = movimientosRaw
    .filter((m: any) => String(m.tipo_movimiento || "").toLowerCase() === "ingreso")
    .reduce((acc: number, m: any) => acc + Number(m.monto_qr || 0), 0);

  const totalExtrasEfectivo = ingresosExtras
    .filter(
      (ie: any) => (ie.tipo_pago || "efectivo").toLowerCase() === "efectivo",
    )
    .reduce((acc: number, item: any) => acc + Number(item.monto || 0), 0);

  const totalExtrasQr = ingresosExtras
    .filter((ie: any) => (ie.tipo_pago || "").toLowerCase() === "qr")
    .reduce((acc: number, item: any) => acc + Number(item.monto || 0), 0);

  const gastosEf = gastosRaw
    .filter(
      (g: any) => (g.tipo_pago || "efectivo").toLowerCase() === "efectivo",
    )
    .reduce((acc: number, g: any) => acc + Math.abs(Number(g.monto || 0)), 0);

  const gastosQr = gastosRaw
    .filter((g: any) => (g.tipo_pago || "").toLowerCase() === "qr")
    .reduce((acc: number, g: any) => acc + Math.abs(Number(g.monto || 0)), 0);

  return {
    movimientosRaw,
    gastosRaw,
    ingresosExtras,
    movimientosUnificados: unificados,
    totales: {
      totalEfectivoIngresos,
      totalQrIngresos,
      totalExtrasEfectivo,
      totalExtrasQr,
      totalExtras: totalExtrasEfectivo + totalExtrasQr,
      gastosEf,
      gastosQr,
    },
  };
}

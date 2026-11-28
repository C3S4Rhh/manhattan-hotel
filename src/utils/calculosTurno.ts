import { supabase } from "@/lib/supabase";

export interface TotalesTurno {
  efPlanilla: number;
  qrPlanilla: number;
  totalMovimientosPlanilla: number;
  recibidoEfAnterior: number;
  recibidoQrAnterior: number;
  totalIngresos: number;
  totalIngresosExtra: number;
  totalGastos: number;
  ingresosEfTurno: number;
  gastosEfTurno: number;
  ingresosQrTurno: number;
  gastosQrTurno: number;
  efectivoActual: number;
  qrActual: number;
  totalEfectivo: number;
  totalQR: number;
  totalEnCaja: number;
}

export async function cargarEstadoTurnoYPlanilla() {
  const { data: sesion } = await supabase
    .from("caja_sesiones")
    .select("*")
    .eq("estado", "abierta")
    .order("fecha_apertura", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!sesion) {
    return {
      sesionActiva: null,
      cajaActiva: null,
      ultimoCierre: { efectivo: 0, qr: 0 },
      movimientosSesion: [],
      gastosSesion: [],
      extrasSesion: [],
      movimientos: [],
      gastos: [],
      ingresosExtra: [],
    };
  }

  const [movsSes, gtsSes, extSes] = await Promise.all([
    supabase
      .from("caja_movimientos")
      .select("*")
      .gte("fecha", sesion.fecha_apertura),
    supabase.from("gastos").select("*").gte("fecha", sesion.fecha_apertura),
    supabase
      .from("ingresos_extra")
      .select("*")
      .gte("fecha", sesion.fecha_apertura),
  ]);

  const { data: cajasAbiertas } = await supabase
    .from("cajas")
    .select("*")
    .eq("estado", "abierta")
    .gte("fecha_apertura", sesion.fecha_apertura)
    .order("fecha_apertura", { ascending: false })
    .limit(1);

  const turnoAbierto = cajasAbiertas?.[0] || null;

  if (turnoAbierto) {
    const desdeTurno = turnoAbierto.fecha_apertura;
    const [movsT, gtsT, extT] = await Promise.all([
      supabase.from("caja_movimientos").select("*").gte("fecha", desdeTurno),
      supabase.from("gastos").select("*").gte("fecha", desdeTurno),
      supabase.from("ingresos_extra").select("*").gte("fecha", desdeTurno),
    ]);

    return {
      sesionActiva: sesion,
      cajaActiva: turnoAbierto,
      ultimoCierre: { efectivo: 0, qr: 0 },
      movimientosSesion: movsSes.data || [],
      gastosSesion: gtsSes.data || [],
      extrasSesion: extSes.data || [],
      movimientos: movsT.data || [],
      gastos: gtsT.data || [],
      ingresosExtra: extT.data || [],
    };
  }

  const { data: ultimosTurnos } = await supabase
    .from("cajas")
    .select("*")
    .eq("estado", "cerrada")
    .gte("fecha_apertura", sesion.fecha_apertura)
    .order("fecha_cierre", { ascending: false })
    .limit(1);

  
  const ultimo = ultimosTurnos?.[0];
  const ultimoCierre = ultimo
    ? {
        efectivo: Number(
          ultimo.detalle_snapshot?.efectivo_cierre ?? ultimo.monto_efectivo ?? 0,
        ),
        qr: Number(ultimo.detalle_snapshot?.qr_cierre ?? ultimo.monto_qr ?? 0),
      }
    : { efectivo: 0, qr: 0 };

  return {
    sesionActiva: sesion,
    cajaActiva: null,
    ultimoCierre,
    movimientosSesion: movsSes.data || [],
    gastosSesion: gtsSes.data || [],
    extrasSesion: extSes.data || [],
    movimientos: [],
    gastos: [],
    ingresosExtra: [],
  };
}

export function calcularTotalesTurno(params: {
  cajaActiva: any;
  movimientosSesion: any[];
  gastosSesion: any[];
  extrasSesion: any[];
  movimientos: any[];
  gastos: any[];
  ingresosExtra: any[];
}): TotalesTurno {
  const {
    cajaActiva,
    movimientosSesion,
    gastosSesion,
    extrasSesion,
    movimientos,
    gastos,
    ingresosExtra,
  } = params;

  const efPlanilla =
    movimientosSesion.reduce((acc, m) => acc + Number(m.monto_efectivo || 0), 0) +
    extrasSesion
      .filter((i) => i.tipo_pago === "efectivo")
      .reduce((acc, i) => acc + Number(i.monto || 0), 0) -
    gastosSesion
      .filter((g) => g.tipo_pago === "efectivo")
      .reduce((acc, g) => acc + Math.abs(Number(g.monto || 0)), 0);

  const qrPlanilla =
    movimientosSesion.reduce((acc, m) => acc + Number(m.monto_qr || 0), 0) +
    extrasSesion
      .filter((i) => i.tipo_pago === "qr")
      .reduce((acc, i) => acc + Number(i.monto || 0), 0) -
    gastosSesion
      .filter((g) => g.tipo_pago === "qr")
      .reduce((acc, g) => acc + Math.abs(Number(g.monto || 0)), 0);

  const totalMovimientosPlanilla =
    movimientosSesion.length + gastosSesion.length + extrasSesion.length;

  const recibidoEfAnterior = Number(
    cajaActiva?.detalle_snapshot?.efectivo_inicial ?? 0,
  );
  const recibidoQrAnterior = Number(
    cajaActiva?.detalle_snapshot?.qr_inicial ?? 0,
  );

  const totalIngresos = movimientos.reduce(
    (acc, m) =>
      acc + (Number(m.monto_a_cuenta) || Number(m.monto_reserva) || 0),
    0,
  );
  const totalIngresosExtra = ingresosExtra.reduce(
    (acc, i) => acc + Math.abs(Number(i.monto) || 0),
    0,
  );
  const totalGastos = gastos.reduce(
    (acc, g) => acc + Math.abs(Number(g.monto) || 0),
    0,
  );

  const ingresosEfTurno =
    movimientos.reduce((acc, m) => acc + Number(m.monto_efectivo || 0), 0) +
    ingresosExtra
      .filter((i) => i.tipo_pago === "efectivo")
      .reduce((acc, i) => acc + Number(i.monto || 0), 0);

  const gastosEfTurno = gastos
    .filter((g) => g.tipo_pago === "efectivo")
    .reduce((acc, g) => acc + Math.abs(Number(g.monto || 0)), 0);

  const ingresosQrTurno =
    movimientos.reduce((acc, m) => acc + Number(m.monto_qr || 0), 0) +
    ingresosExtra
      .filter((i) => i.tipo_pago === "qr")
      .reduce((acc, i) => acc + Number(i.monto || 0), 0);

  const gastosQrTurno = gastos
    .filter((g) => g.tipo_pago === "qr")
    .reduce((acc, g) => acc + Math.abs(Number(g.monto || 0)), 0);

  const efectivoActual = recibidoEfAnterior + ingresosEfTurno - gastosEfTurno;
  const qrActual = recibidoQrAnterior + ingresosQrTurno - gastosQrTurno;

  const totalEfectivo = ingresosEfTurno - gastosEfTurno;
  const totalQR = ingresosQrTurno - gastosQrTurno;
  const totalEnCaja =
    Number(cajaActiva?.monto_apertura || 0) +
    totalIngresos +
    totalIngresosExtra -
    totalGastos;

  return {
    efPlanilla,
    qrPlanilla,
    totalMovimientosPlanilla,
    recibidoEfAnterior,
    recibidoQrAnterior,
    totalIngresos,
    totalIngresosExtra,
    totalGastos,
    ingresosEfTurno,
    gastosEfTurno,
    ingresosQrTurno,
    gastosQrTurno,
    efectivoActual,
    qrActual,
    totalEfectivo,
    totalQR,
    totalEnCaja,
  };
}

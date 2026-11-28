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
  recepcionistaLabel: string;
}

export async function obtenerDatosPlanilla(
  fechaApertura: string,
  fechaCierre?: string | null,
) {
  let movsQuery = supabase
    .from("caja_movimientos")
    .select("*, habitaciones(numero), usuarios(nombre)")
    .gte("fecha", fechaApertura);

  let gtsQuery = supabase
    .from("gastos")
    .select("*")
    .gte("fecha", fechaApertura);

  let extQuery = supabase
    .from("ingresos_extra")
    .select("*")
    .gte("fecha", fechaApertura);

  let cajasQuery = supabase
    .from("cajas")
    .select("*")
    .gte("fecha_apertura", fechaApertura)
    .order("fecha_apertura", { ascending: true });

  const usuariosQuery = supabase.from("usuarios").select("id, nombre");

  if (fechaCierre) {
    movsQuery = movsQuery.lte("fecha", fechaCierre);
    gtsQuery = gtsQuery.lte("fecha", fechaCierre);
    extQuery = extQuery.lte("fecha", fechaCierre);
    cajasQuery = cajasQuery.lte("fecha_apertura", fechaCierre);
  }

  const [movsRes, gtsRes, extRes, cajasRes, usuariosRes] = await Promise.all([
    movsQuery,
    gtsQuery,
    extQuery,
    cajasQuery,
    usuariosQuery,
  ]);

  const movimientosRaw = movsRes.data || [];
  const gastosRaw = gtsRes.data || [];
  const ingresosExtras = extRes.data || [];
  const turnosPlanilla = cajasRes.data || [];
  const usuariosList = usuariosRes.data || [];

  const mapaUsuarios = new Map<string, string>();
  usuariosList.forEach((u: any) => {
    if (u?.id && u?.nombre) {
      mapaUsuarios.set(String(u.id), String(u.nombre));
    }
  });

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
    const usuarioTurno =
      (encontrado?.usuario_id
        ? mapaUsuarios.get(String(encontrado.usuario_id))
        : "") ||
      encontrado?.detalle_snapshot?.usuario_nombre ||
      encontrado?.detalle_snapshot?.cajero ||
      encontrado?.detalle_snapshot?.abierto_por ||
      "";

    return {
      turnoLabel: `${nombreTurno} · ${formatearFechaCortaBolivia(fechaIso)}`,
      usuarioTurno,
    };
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

    const infoTurno = resolverTurno(m.fecha);
    const recepcionistaLabel =
      m.usuarios?.nombre ||
      (m.id_usuario ? mapaUsuarios.get(String(m.id_usuario)) : "") ||
      infoTurno.usuarioTurno ||
      "-";

    if (ef > 0) {
      unificados.push({
        id: `mov-ef-${m.id}`,
        fecha: m.fecha,
        titulo: m.categoria || "Hospedaje",
        subtitulo,
        medio: "Efectivo",
        importe: ef,
        esIngreso,
        turnoLabel: infoTurno.turnoLabel,
        recepcionistaLabel,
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
        turnoLabel: infoTurno.turnoLabel,
        recepcionistaLabel,
      });
    }
  });

  ingresosExtras.forEach((i: any) => {
    const infoTurno = resolverTurno(i.fecha);
    const recepcionistaLabel =
      i.responsable ||
      (i.usuario_id ? mapaUsuarios.get(String(i.usuario_id)) : "") ||
      infoTurno.usuarioTurno ||
      "-";

    unificados.push({
      id: `ext-${i.id}`,
      fecha: i.fecha,
      titulo: `Ingreso extra · ${i.categoria || "General"}`,
      subtitulo: i.descripcion || "",
      medio: (i.tipo_pago || "").toLowerCase() === "qr" ? "QR" : "Efectivo",
      importe: Math.abs(Number(i.monto || 0)),
      esIngreso: true,
      turnoLabel: infoTurno.turnoLabel,
      recepcionistaLabel,
    });
  });

  gastosRaw.forEach((g: any) => {
    const infoTurno = resolverTurno(g.fecha);
    const recepcionistaLabel =
      g.responsable ||
      (g.id_usuario ? mapaUsuarios.get(String(g.id_usuario)) : "") ||
      infoTurno.usuarioTurno ||
      "-";

    unificados.push({
      id: `gto-${g.id}`,
      fecha: g.fecha,
      titulo: `Gasto · ${g.categoria || "Gasto operativo"}`,
      subtitulo: g.descripcion || "",
      medio: (g.tipo_pago || "").toLowerCase() === "qr" ? "QR" : "Efectivo",
      importe: Math.abs(Number(g.monto || 0)),
      esIngreso: false,
      turnoLabel: infoTurno.turnoLabel,
      recepcionistaLabel,
    });
  });

  unificados.sort(
    (a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime(),
  );

  const totalEfectivoIngresos = movimientosRaw
    .filter(
      (m: any) => String(m.tipo_movimiento || "").toLowerCase() === "ingreso",
    )
    .reduce((acc: number, m: any) => acc + Number(m.monto_efectivo || 0), 0);

  const totalQrIngresos = movimientosRaw
    .filter(
      (m: any) => String(m.tipo_movimiento || "").toLowerCase() === "ingreso",
    )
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

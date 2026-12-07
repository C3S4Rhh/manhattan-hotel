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
    .select(
      "*, habitaciones(numero, precio_base), hospedajes(id, id_habitacion, nombre_huesped, fecha_ingreso, fecha_salida, precio_acordado, cantidad_dias, medios_dias_extra), usuarios(nombre)",
    )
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

  const rawList = movsRes.data || [];
  const gastosRaw = gtsRes.data || [];
  const ingresosExtras = extRes.data || [];
  const turnosPlanilla = cajasRes.data || [];
  const usuariosList = usuariosRes.data || [];

  // Respaldo de hospedajes para movimientos sin id_hospedaje directo
  const necesitaRespaldoHospedajes = rawList.some(
    (m: any) =>
      !m.hospedajes &&
      (m.nro_habitacion || m.id_habitacion || m.huesped_referencia),
  );

  let hospedajesRespaldo: any[] = [];
  if (necesitaRespaldoHospedajes) {
    const { data: hospData } = await supabase
      .from("hospedajes")
      .select(
        "id, id_habitacion, nombre_huesped, fecha_ingreso, fecha_salida, precio_acordado, cantidad_dias, medios_dias_extra, habitaciones(numero, precio_base)",
      )
      .order("fecha_ingreso", { ascending: false })
      .limit(200);
    hospedajesRespaldo = hospData || [];
  }

  const movimientosRaw = rawList.map((m: any) => {
    const hospDirecto = Array.isArray(m.hospedajes)
      ? m.hospedajes[0]
      : m.hospedajes;
    const habDirecta = Array.isArray(m.habitaciones)
      ? m.habitaciones[0]
      : m.habitaciones;

    let hospRespaldo = hospDirecto;
    if (!hospRespaldo && hospedajesRespaldo.length > 0) {
      const fechaMovMs = m.fecha ? new Date(m.fecha).getTime() : 0;
      const nroHabMov = String(
        habDirecta?.numero || m.nro_habitacion || "",
      ).trim();
      const huespedMov = String(m.huesped_referencia || "")
        .toLowerCase()
        .trim();

      hospRespaldo =
        hospedajesRespaldo.find((h: any) => {
          const hHab = Array.isArray(h.habitaciones)
            ? h.habitaciones[0]
            : h.habitaciones;
          const coincideHab =
            (m.id_habitacion &&
              h.id_habitacion &&
              String(m.id_habitacion) === String(h.id_habitacion)) ||
            (nroHabMov && hHab?.numero && String(hHab.numero) === nroHabMov);

          const coincideNombre =
            huespedMov &&
            h.nombre_huesped &&
            (String(h.nombre_huesped).toLowerCase().includes(huespedMov) ||
              huespedMov.includes(String(h.nombre_huesped).toLowerCase()));

          const iniMs = h.fecha_ingreso
            ? new Date(h.fecha_ingreso).getTime() - 24 * 60 * 60 * 1000
            : 0;
          const finMs = h.fecha_salida
            ? new Date(h.fecha_salida).getTime() + 24 * 60 * 60 * 1000
            : Date.now() + 24 * 60 * 60 * 1000;
          const enRango =
            !fechaMovMs || (fechaMovMs >= iniMs && fechaMovMs <= finMs);

          return (coincideHab || coincideNombre) && enRango;
        }) || null;
    }

    const habRespaldo =
      habDirecta ||
      (hospRespaldo?.habitaciones
        ? Array.isArray(hospRespaldo.habitaciones)
          ? hospRespaldo.habitaciones[0]
          : hospRespaldo.habitaciones
        : null);

    const precioAcordado = Number(hospRespaldo?.precio_acordado || 0);
    const precioBase = Number(habRespaldo?.precio_base || 0);
    const precioCalculado =
      Number(m.precio_habitacion || m.precio_hospedaje || 0) > 0
        ? Number(m.precio_habitacion || m.precio_hospedaje)
        : precioAcordado > 0
          ? precioAcordado
          : precioBase;

    const diasBase = Number(
      m.cantidad_dias ?? hospRespaldo?.cantidad_dias ?? 0,
    );
    const diasExtra = Number(hospRespaldo?.medios_dias_extra || 0);
    const matchExtraObs = String(m.observaciones || "").match(
      /Extra:\s*(\d+(?:\.\d+)?)\s*d[ií]a/i,
    );
    const extraObs = matchExtraObs ? Number(matchExtraObs[1]) : 0;
    const extraTotal = Math.max(diasExtra, extraObs);

    let totalDias: number | null = null;
    if (diasBase > 0 && extraTotal > 0) {
      // Si diasBase ya incluye los días extra (ej. 21 cuando extra es 20), no duplicar
      totalDias =
        diasBase > extraTotal && diasBase > 1
          ? Math.ceil(diasBase)
          : Math.ceil(diasBase + extraTotal);
    } else if (diasBase > 0) {
      totalDias = Math.ceil(diasBase);
    } else if (extraTotal > 0) {
      totalDias = Math.ceil(1 + extraTotal);
    }

    return {
      ...m,
      habitaciones: habRespaldo || m.habitaciones,
      hospedajes: hospRespaldo || m.hospedajes,
      precio_habitacion: precioCalculado,
      cantidad_dias: totalDias,
    };
  });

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

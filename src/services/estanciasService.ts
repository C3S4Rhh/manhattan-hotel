import { supabase } from "@/lib/supabase";
import { calcularTotalFilasEstancia } from "@/utils/fechasEstancia";
import { normalizarTexto } from "@/utils/formatoPagos";
import { obtenerPagosYReservaEstancia } from "@/services/pagosEstanciaService";

export interface DetallesEstanciaResultado {
  registro: any | null;
  reservaVinculada: any | null;
  clientes: any[];
  movimientosCaja: any[];
  historialDias: any[];
  habitacionesVinculadas: string[];
  precioBaseHab: number;
}

export async function cargarDetallesEstanciaService({
  hab,
  displayResponsable,
}: {
  hab: any;
  displayResponsable: string;
}): Promise<DetallesEstanciaResultado> {
  if (!hab?.id && !hab?.hospedajeId) {
    return {
      registro: null,
      reservaVinculada: null,
      clientes: [],
      movimientosCaja: [],
      historialDias: [],
      habitacionesVinculadas: [],
      precioBaseHab: 0,
    };
  }

  let consultaHospedaje = supabase.from("hospedajes").select(`
      id,
      id_habitacion,
      nombre_huesped,
      empresa,
      nro_pax,
      fecha_ingreso,
      hora_ingreso,
      fecha_salida,
      hora_salida,
      recepcionista,
      responsable,
      precio_acordado,
      a_cuenta,
      saldo_total,
      cuenta_pendiente,
      observaciones,
      created_at,
      estado,
      id_usuario,
      medios_dias_extra,
      descuento_monto,
      cantidad_dias,
      responsable_ultimo_cambio,
      ultima_modificacion_at
    `);

  if (hab?.hospedajeId) {
    consultaHospedaje = consultaHospedaje.eq("id", hab.hospedajeId);
  } else {
    consultaHospedaje = consultaHospedaje
      .eq("id_habitacion", hab.id)
      .eq("estado", "activo");
  }

  const { data: hospedajeData, error: hospError } =
    await consultaHospedaje.maybeSingle();

  if (hospError) {
    console.error("Error al consultar hospedajes:", hospError.message);
  }

  if (!hospedajeData) {
    return {
      registro: null,
      reservaVinculada: null,
      clientes: [],
      movimientosCaja: [],
      historialDias: [],
      habitacionesVinculadas: [],
      precioBaseHab: 0,
    };
  }

  const habIdReferencia = hab?.id || hospedajeData.id_habitacion;

  const { data: cambiosData } = await supabase
    .from("cambios_habitacion")
    .select(
      `
      id,
      hospedaje_id,
      habitacion_anterior_id,
      habitacion_nueva_id,
      fecha_cambio,
      observaciones
    `,
    )
    .eq("hospedaje_id", hospedajeData.id)
    .order("fecha_cambio", { ascending: true });

  const idsHabitacionesSet = new Set<string>();
  if (habIdReferencia) idsHabitacionesSet.add(String(habIdReferencia));
  if (hospedajeData.id_habitacion) {
    idsHabitacionesSet.add(String(hospedajeData.id_habitacion));
  }
  (cambiosData || []).forEach((c: any) => {
    if (c.habitacion_anterior_id)
      idsHabitacionesSet.add(String(c.habitacion_anterior_id));
    if (c.habitacion_nueva_id)
      idsHabitacionesSet.add(String(c.habitacion_nueva_id));
  });

  const idsHabitaciones = Array.from(idsHabitacionesSet);

  const { data: habsData } = await supabase
    .from("habitaciones")
    .select("id, numero, precio_base")
    .in("id", idsHabitaciones);

  const mapaHabitaciones: Record<string, string> = {};
  const numerosHabitaciones: string[] = [];
  let precioBaseRef = Number(hab?.precio_base || 0);

  (habsData || []).forEach((h: any) => {
    if (h?.id) mapaHabitaciones[h.id] = String(h.numero);
    if (h?.numero) numerosHabitaciones.push(String(h.numero));
    if (
      String(h?.id) === String(habIdReferencia) &&
      Number(h?.precio_base || 0) > 0
    ) {
      precioBaseRef = Number(h.precio_base);
    } else if (!precioBaseRef && Number(h?.precio_base || 0) > 0) {
      precioBaseRef = Number(h.precio_base);
    }
  });

  if (hab?.numero && !numerosHabitaciones.includes(String(hab.numero))) {
    numerosHabitaciones.push(String(hab.numero));
  }

  const precioHabOficial = Number(
    precioBaseRef || hospedajeData.precio_acordado || 0,
  );

  const { data: detallesHuespedes } = await supabase
    .from("detalle_hospedaje_huespedes")
    .select(
      `
      id,
      estado,
      fecha_salida_individual,
      created_at,
      clientes (
        id,
        nombre,
        documento,
        celular
      )
    `,
    )
    .eq("id_hospedaje", hospedajeData.id);

  const listaDetallesHuespedes = detallesHuespedes || [];

  const nombreHuespedNorm = normalizarTexto(hospedajeData.nombre_huesped);
  const nombresPermitidosNorm = new Set<string>();
  if (nombreHuespedNorm) nombresPermitidosNorm.add(nombreHuespedNorm);
  listaDetallesHuespedes.forEach((d: any) => {
    const nomCli = normalizarTexto(d?.clientes?.nombre);
    if (nomCli) nombresPermitidosNorm.add(nomCli);
  });

  const { data: usuariosData } = await supabase
    .from("usuarios")
    .select("id, nombre, rol");

  const mapaUsuarios: Record<string, string> = {};
  (usuariosData || []).forEach((u: any) => {
    if (u?.id) mapaUsuarios[u.id] = u.nombre;
  });

  const { reservaMatch, movimientosSinDuplicados } =
    await obtenerPagosYReservaEstancia({
      hospedaje: hospedajeData,
      hab,
      idsHabitaciones,
      numerosHabitaciones,
      mapaHabitaciones,
      mapaUsuarios,
      nombresPermitidosNorm,
      displayResponsable,
    });

  const fechaIngresoBase = hospedajeData.fecha_ingreso
    ? new Date(hospedajeData.fecha_ingreso)
    : new Date();

  const totalFilas = calcularTotalFilasEstancia(hospedajeData);

  const totalCobradoCaja = movimientosSinDuplicados.reduce(
    (acc, item) => acc + Number(item.montoCobrado || 0),
    0,
  );

  const precioUnitarioDia =
    precioBaseRef > 0
      ? precioBaseRef
      : Number(hospedajeData.precio_acordado || 0) > 0
        ? Number(hospedajeData.precio_acordado)
        : totalCobradoCaja > 0
          ? totalCobradoCaja / totalFilas
          : 150;

  const descuentoTotal = Number(hospedajeData.descuento_monto || 0);
  const responsableRespaldo =
    (hospedajeData.id_usuario && mapaUsuarios[hospedajeData.id_usuario]) ||
    hospedajeData.responsable ||
    hospedajeData.recepcionista ||
    displayResponsable;

  // Cola única ordenada de pagos disponibles (en orden cronológico)
  const colaPagos: {
    restante: number;
    cajero: string;
    medioPago: string;
    fechaClave: string;
  }[] = movimientosSinDuplicados.map((m) => ({
    restante: Number(m.montoCobrado || 0),
    cajero: m.cajeroNombre,
    medioPago: m.medioPagoLabel,
    fechaClave: m.fechaClave || "",
  }));

  let descuentoRestante = descuentoTotal;

  // 1) Llenar cada noche hasta su precioHabitacion
  const filasGeneradas = Array.from({ length: totalFilas }, (_, index) => {
    const fechaDia = new Date(fechaIngresoBase);
    fechaDia.setDate(fechaIngresoBase.getDate() + index);
    const fechaClaveDia = fechaDia.toISOString().split("T")[0];

    let pagadoEsteDia = 0;
    const cajerosEsteDia: string[] = [];
    const mediosEsteDia: string[] = [];

    for (let i = 0; i < colaPagos.length && pagadoEsteDia < precioUnitarioDia; i++) {
      const pago = colaPagos[i];
      if (pago.restante <= 0.001) continue;

      const falta = precioUnitarioDia - pagadoEsteDia;
      const aporte = Math.min(pago.restante, falta);

      if (aporte > 0.001) {
        pagadoEsteDia += aporte;
        pago.restante -= aporte;
        if (pago.cajero && !cajerosEsteDia.includes(pago.cajero)) {
          cajerosEsteDia.push(pago.cajero);
        }
        if (
          pago.medioPago &&
          pago.medioPago !== "-" &&
          !mediosEsteDia.includes(pago.medioPago)
        ) {
          mediosEsteDia.push(pago.medioPago);
        }
      }
    }

    return {
      id: index + 1,
      fecha: fechaClaveDia,
      numPersonas: hospedajeData.nro_pax || 1,
      precioHabitacion: precioUnitarioDia,
      aCuenta: pagadoEsteDia,
      descuentoDia: 0,
      saldoTotalDia: Math.max(0, precioUnitarioDia - pagadoEsteDia),
      medioPago: mediosEsteDia.length > 0 ? mediosEsteDia.join(", ") : "-",
      responsableCobro:
        cajerosEsteDia.length > 0 ? cajerosEsteDia.join(", ") : "Sin cobro",
      cajerosLista: cajerosEsteDia,
      mediosLista: mediosEsteDia,
    };
  });

  // 2) Si queda saldo pagado extra (por ejemplo, tarifa acordada mayor a precioBaseRef),
  //    asignarlo a la última fila para que Total Pagado coincida exacto con Caja
  const sobranteTotal = colaPagos.reduce(
    (acc, p) => acc + Math.max(0, p.restante),
    0,
  );
  if (sobranteTotal > 0.001 && filasGeneradas.length > 0) {
    const ultimaFila = filasGeneradas[filasGeneradas.length - 1];
    ultimaFila.aCuenta += sobranteTotal;
    colaPagos.forEach((p) => {
      if (p.restante > 0.001) {
        if (p.cajero && !ultimaFila.cajerosLista.includes(p.cajero)) {
          ultimaFila.cajerosLista.push(p.cajero);
        }
        if (
          p.medioPago &&
          p.medioPago !== "-" &&
          !ultimaFila.mediosLista.includes(p.medioPago)
        ) {
          ultimaFila.mediosLista.push(p.medioPago);
        }
        p.restante = 0;
      }
    });
    ultimaFila.responsableCobro =
      ultimaFila.cajerosLista.length > 0
        ? ultimaFila.cajerosLista.join(", ")
        : "Sin cobro";
    ultimaFila.medioPago =
      ultimaFila.mediosLista.length > 0
        ? ultimaFila.mediosLista.join(", ")
        : "-";
    ultimaFila.saldoTotalDia = Math.max(
      0,
      ultimaFila.precioHabitacion - ultimaFila.aCuenta,
    );
  }

  // 3) Aplicar descuento restante sobre días con saldo pendiente
  const filasFinales = filasGeneradas.map((fila) => {
    let descuentoEsteDia = 0;
    const pendienteAntesDesc = Math.max(
      0,
      fila.precioHabitacion - fila.aCuenta,
    );

    if (descuentoRestante > 0 && pendienteAntesDesc > 0) {
      descuentoEsteDia = Math.min(descuentoRestante, pendienteAntesDesc);
      descuentoRestante -= descuentoEsteDia;
    }

    const saldoDia = Math.max(
      0,
      fila.precioHabitacion - fila.aCuenta - descuentoEsteDia,
    );

    return {
      id: fila.id,
      fecha: fila.fecha,
      numPersonas: fila.numPersonas,
      precioHabitacion: fila.precioHabitacion,
      aCuenta: fila.aCuenta,
      descuentoDia: descuentoEsteDia,
      saldoTotalDia: saldoDia,
      medioPago: fila.medioPago,
      responsableCobro:
        fila.aCuenta > 0
          ? fila.responsableCobro
          : descuentoEsteDia > 0
            ? `${responsableRespaldo} (Desc.)`
            : "Sin cobro",
    };
  });

  return {
    registro: hospedajeData,
    reservaVinculada: reservaMatch,
    clientes: listaDetallesHuespedes,
    movimientosCaja: movimientosSinDuplicados,
    historialDias: filasFinales,
    habitacionesVinculadas: idsHabitaciones,
    precioBaseHab: precioHabOficial,
  };
}

import { supabase } from "@/lib/supabase";
import { obtenerFechaClave } from "@/utils/fechasEstancia";
import {
  construirFirmaMovimiento,
  formatearMetodoPago,
  normalizarTexto,
} from "@/utils/formatoPagos";

const ESTADOS_VALIDOS_RESERVA = [
  "alojada",
  "ocupada",
  "checkin_realizado",
  "confirmada",
  "pendiente",
];

export interface ObtenerPagosEstanciaParams {
  hospedaje: any;
  hab?: any;
  idsHabitaciones: string[];
  numerosHabitaciones: string[];
  mapaHabitaciones: Record<string, string>;
  mapaUsuarios: Record<string, string>;
  nombresPermitidosNorm: Set<string>;
  displayResponsable: string;
}

function sumarDiasClave(fechaIso: string, dias: number): string {
  if (!fechaIso) return "";
  const [y, m, d] = fechaIso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return fechaIso;
  const dt = new Date(y, m - 1, d + dias);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(
    dt.getDate(),
  ).padStart(2, "0")}`;
}

export async function obtenerPagosYReservaEstancia({
  hospedaje,
  hab,
  idsHabitaciones,
  numerosHabitaciones,
  mapaHabitaciones,
  mapaUsuarios,
  nombresPermitidosNorm,
  displayResponsable,
}: ObtenerPagosEstanciaParams) {
  const fechaIngresoClave = obtenerFechaClave(hospedaje?.fecha_ingreso);
  const reservaIdExplicito =
    hospedaje?.id_reserva ||
    hospedaje?.reserva_id ||
    hab?.reserva_activa?.id ||
    null;

  const filtrosReservas: string[] = [];
  if (reservaIdExplicito) {
    filtrosReservas.push(`id.eq.${reservaIdExplicito}`);
  }
  if (idsHabitaciones.length > 0) {
    filtrosReservas.push(
      ...idsHabitaciones.map((idH) => `id_habitacion.eq.${idH}`),
    );
  }

  let reservasQuery = supabase
    .from("reservas")
    .select(
      `
      id,
      id_habitacion,
      huesped_nombre,
      huesped_telefono,
      fecha_inicio,
      fecha_fin,
      hora_llegada,
      estado,
      monto_adelanto,
      monto_total,
      nombre_encargado,
      usuario_id,
      created_at
    `,
    )
    .order("created_at", { ascending: false })
    .limit(30);

  if (filtrosReservas.length > 0) {
    reservasQuery = reservasQuery.or(filtrosReservas.join(","));
  }

  const { data: reservasCandidatas } = await reservasQuery;

  const reservasCoincidentes = (reservasCandidatas || []).filter((r: any) => {
    const esExplicita =
      reservaIdExplicito && String(r.id) === String(reservaIdExplicito);
    const estadoOk =
      esExplicita ||
      ESTADOS_VALIDOS_RESERVA.includes(String(r.estado || "").toLowerCase());
    if (!estadoOk) return false;

    if (esExplicita) return true;

    const inicioRes = obtenerFechaClave(r.fecha_inicio);
    const finRes = obtenerFechaClave(r.fecha_fin || r.fecha_inicio);
    const cubreIngreso =
      Boolean(fechaIngresoClave && inicioRes) &&
      sumarDiasClave(inicioRes, -1) <= fechaIngresoClave &&
      fechaIngresoClave <= sumarDiasClave(finRes, 1);

    if (!cubreIngreso) return false;

    const rNombre = normalizarTexto(r.huesped_nombre);
    const coincideNombre = Array.from(nombresPermitidosNorm).some(
      (nom) =>
        nom && rNombre && (rNombre.includes(nom) || nom.includes(rNombre)),
    );
    const mismaHab = idsHabitaciones.includes(String(r.id_habitacion || ""));

    return coincideNombre || mismaHab;
  });

  const reservaMatch =
    (reservaIdExplicito
      ? reservasCoincidentes.find(
          (r: any) => String(r.id) === String(reservaIdExplicito),
        )
      : null) ||
    reservasCoincidentes.find((r: any) => {
      const rNombre = normalizarTexto(r.huesped_nombre);
      return Array.from(nombresPermitidosNorm).some(
        (nom) =>
          nom && rNombre && (rNombre.includes(nom) || nom.includes(rNombre)),
      );
    }) ||
    reservasCoincidentes[0] ||
    null;

  const idsReservasVinculadas = reservaMatch?.id
    ? [String(reservaMatch.id)]
    : [];

  const filtrosMov: string[] = [`id_hospedaje.eq.${hospedaje.id}`];
  if (idsHabitaciones.length > 0) {
    filtrosMov.push(
      ...idsHabitaciones.map((idH) => `id_habitacion.eq.${idH}`),
    );
  }
  if (idsReservasVinculadas.length > 0) {
    filtrosMov.push(
      ...idsReservasVinculadas.map((idR) => `id_reserva.eq.${idR}`),
    );
  }

  const { data: movimientosRaw, error: movError } = await supabase
    .from("caja_movimientos")
    .select(
      `
      id,
      id_sesion,
      id_usuario,
      id_check_in,
      id_habitacion,
      fecha,
      tipo_movimiento,
      categoria,
      monto_total,
      monto_a_cuenta,
      monto_saldo,
      factura_numero,
      huesped_referencia,
      observaciones,
      nro_habitacion,
      monto_efectivo,
      monto_qr,
      id_reserva,
      monto_reserva,
      cantidad_dias,
      id_hospedaje,
      usuarios (
        nombre
      )
    `,
    )
    .or(filtrosMov.join(","))
    .eq("tipo_movimiento", "ingreso")
    .order("fecha", { ascending: true });

  if (movError) {
    console.error("Error al consultar caja_movimientos:", movError.message);
  }

  const inicioEstanciaMs = hospedaje?.fecha_ingreso
    ? new Date(hospedaje.fecha_ingreso).getTime() - 2 * 60 * 60 * 1000
    : 0;
  const finEstanciaMs = hospedaje?.fecha_salida
    ? new Date(hospedaje.fecha_salida).getTime() + 12 * 60 * 60 * 1000
    : Number.POSITIVE_INFINITY;

  const esDentroDeEstancia = (fechaStr?: string | null) => {
    if (!fechaStr) return false;
    const ms = new Date(fechaStr).getTime();
    if (Number.isNaN(ms)) return false;
    if (inicioEstanciaMs && ms < inicioEstanciaMs) return false;
    if (ms > finEstanciaMs) return false;
    return true;
  };

  const adelantoReserva = reservaMatch
    ? Number(reservaMatch.monto_adelanto || 0)
    : null;

  const movimientosSinDuplicados: any[] = [];
  const vistosFirma = new Set<string>();
  let tieneMovimientoReservaRegistrado = false;

  (movimientosRaw || []).forEach((m: any) => {
    const tieneIdHospedaje = Boolean(m.id_hospedaje);
    const ligadoDirectoHospedaje =
      tieneIdHospedaje && String(m.id_hospedaje) === String(hospedaje.id);

    const tieneIdReserva = Boolean(m.id_reserva);
    const ligadoDirectoReserva =
      tieneIdReserva &&
      idsReservasVinculadas.includes(String(m.id_reserva));

    if (tieneIdHospedaje && !ligadoDirectoHospedaje) return;
    if (tieneIdReserva && !ligadoDirectoReserva && !ligadoDirectoHospedaje) {
      return;
    }

    const esMovimientoReserva =
      ligadoDirectoReserva ||
      Boolean(m.id_reserva) ||
      String(m.categoria || "")
        .toLowerCase()
        .includes("reserva");

    if (ligadoDirectoHospedaje) {
      if (!esDentroDeEstancia(m.fecha)) return;
    } else if (ligadoDirectoReserva) {
      const fechaMovClave = obtenerFechaClave(m.fecha);
      const inicioRes = obtenerFechaClave(reservaMatch?.fecha_inicio);
      const finRes = obtenerFechaClave(
        reservaMatch?.fecha_fin || reservaMatch?.fecha_inicio,
      );
      const cercaDeReserva =
        Boolean(fechaMovClave && inicioRes) &&
        sumarDiasClave(inicioRes, -7) <= fechaMovClave &&
        fechaMovClave <= sumarDiasClave(finRes || inicioRes, 2);

      if (!cercaDeReserva && !esDentroDeEstancia(m.fecha)) return;
    } else {
      const enHabVinculada =
        (m.id_habitacion &&
          idsHabitaciones.includes(String(m.id_habitacion))) ||
        (m.nro_habitacion &&
          numerosHabitaciones.includes(String(m.nro_habitacion)));

      const refNorm = normalizarTexto(m.huesped_referencia);
      const coincideNombre = Array.from(nombresPermitidosNorm).some(
        (nom) => refNorm && (refNorm.includes(nom) || nom.includes(refNorm)),
      );

      if (!enHabVinculada || !coincideNombre || !esDentroDeEstancia(m.fecha)) {
        return;
      }
    }

    const efMov = Number(m.monto_efectivo || 0);
    const qrMov = Number(m.monto_qr || 0);

    let montoCobrado = Number(
      efMov + qrMov > 0
        ? efMov + qrMov
        : m.monto_a_cuenta > 0
          ? m.monto_a_cuenta
          : esMovimientoReserva && Number(m.monto_reserva || 0) > 0
            ? m.monto_reserva
            : m.monto_total || 0,
    );

    if (
      esMovimientoReserva &&
      adelantoReserva === 0 &&
      !ligadoDirectoHospedaje
    ) {
      return;
    }
    if (
      esMovimientoReserva &&
      adelantoReserva === 0 &&
      Number(m.monto_a_cuenta || 0) === 0
    ) {
      montoCobrado = 0;
    }

    if (montoCobrado <= 0) return;

    const idMov = m.id !== undefined && m.id !== null ? String(m.id) : "";
    const fechaDiaStr = obtenerFechaClave(m.fecha) || "sin-fecha";
    const firma = idMov
      ? `id:${idMov}`
      : construirFirmaMovimiento({
          fechaClave: fechaDiaStr,
          montoCobrado,
          idReserva: m.id_reserva,
          idUsuario: m.id_usuario,
        });

    if (vistosFirma.has(firma)) return;
    vistosFirma.add(firma);

    if (esMovimientoReserva || ligadoDirectoReserva) {
      tieneMovimientoReservaRegistrado = true;
    }

    const nombreDesdeJoin = Array.isArray(m.usuarios)
      ? m.usuarios[0]?.nombre
      : m.usuarios?.nombre;

    const cajeroNombre =
      nombreDesdeJoin ||
      (m.id_usuario && mapaUsuarios[m.id_usuario]) ||
      hospedaje?.responsable ||
      displayResponsable;

    const habOrigen =
      (m.id_habitacion && mapaHabitaciones[m.id_habitacion]) ||
      m.nro_habitacion ||
      hab?.numero;

    movimientosSinDuplicados.push({
      ...m,
      montoCobrado,
      efMov,
      qrMov,
      medioPagoLabel: formatearMetodoPago(efMov, qrMov),
      cajeroNombre,
      habOrigen,
      fechaClave: obtenerFechaClave(m.fecha),
    });
  });

  if (
    reservaMatch &&
    Number(reservaMatch.monto_adelanto || 0) > 0 &&
    !tieneMovimientoReservaRegistrado
  ) {
    const adelantoMonto = Number(reservaMatch.monto_adelanto || 0);
    const fechaReservaClave =
      obtenerFechaClave(reservaMatch.fecha_inicio) ||
      obtenerFechaClave(reservaMatch.created_at) ||
      fechaIngresoClave;

    const firmaReserva = construirFirmaMovimiento({
      fechaClave: fechaReservaClave || "reserva",
      montoCobrado: adelantoMonto,
      idReserva: reservaMatch.id,
      idUsuario: reservaMatch.usuario_id || "reserva",
    });

    if (!vistosFirma.has(firmaReserva)) {
      vistosFirma.add(firmaReserva);
      const encargadoReserva =
        (reservaMatch.usuario_id && mapaUsuarios[reservaMatch.usuario_id]) ||
        reservaMatch.nombre_encargado ||
        hospedaje?.responsable ||
        displayResponsable;

      movimientosSinDuplicados.unshift({
        id: `reserva-adelanto-${reservaMatch.id}`,
        montoCobrado: adelantoMonto,
        efMov: adelantoMonto,
        qrMov: 0,
        medioPagoLabel: "Reserva",
        cajeroNombre: encargadoReserva,
        habOrigen:
          (reservaMatch.id_habitacion &&
            mapaHabitaciones[reservaMatch.id_habitacion]) ||
          hab?.numero,
        fecha: reservaMatch.fecha_inicio || reservaMatch.created_at,
        fechaClave: fechaReservaClave,
        esAdelantoReserva: true,
      });
    }
  }

  return {
    reservaMatch,
    movimientosSinDuplicados,
  };
}

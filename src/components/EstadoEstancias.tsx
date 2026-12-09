"use client";
import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";

export function EstadoEstancias({
  hab,
  usuario,
  onClose,
  onSuccess,
  onIrACheckout,
}: {
  hab: any;
  usuario: any;
  onClose: () => void;
  onSuccess: () => void;
  onIrACheckout?: (datos: { hab: any; hospedaje: any }) => void;
}) {
  const [cargando, setCargando] = useState(true);
  const [registro, setRegistro] = useState<any>(null);
  const [reservaVinculada, setReservaVinculada] = useState<any>(null);
  const [clientes, setClientes] = useState<any[]>([]);
  const [movimientosCaja, setMovimientosCaja] = useState<any[]>([]);
  const [historialDias, setHistorialDias] = useState<any[]>([]);
  const [habitacionesVinculadas, setHabitacionesVinculadas] = useState<
    string[]
  >([]);
  const [precioBaseHab, setPrecioBaseHab] = useState<number>(0);

  const displayResponsable =
    usuario?.nombre || usuario?.user_metadata?.nombre || "admin";

  useEffect(() => {
    if (hab?.id || hab?.hospedajeId) {
      cargarDetallesEstancia();
    }
  }, [hab?.id, hab?.hospedajeId]);

  const obtenerFechaClave = (valorFecha: any) => {
    if (!valorFecha) return "";
    const d = new Date(valorFecha);
    if (Number.isNaN(d.getTime())) return String(valorFecha).slice(0, 10);
    return d.toISOString().split("T")[0];
  };

  const formatearMetodoPago = (ef: number, qr: number) => {
    if (ef > 0 && qr > 0) {
      return `Efectivo (${ef.toFixed(0)}) + QR (${qr.toFixed(0)})`;
    }
    if (qr > 0) return "QR";
    if (ef > 0) return "Efectivo";
    return "-";
  };

  const normalizarTexto = (txt?: string | null) =>
    String(txt || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();

  const cargarDetallesEstancia = async () => {
    if (!hab?.id && !hab?.hospedajeId) return;
    setCargando(true);
    try {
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
          observaciones,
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
        setRegistro(null);
        setReservaVinculada(null);
        setClientes([]);
        setMovimientosCaja([]);
        setHistorialDias([]);
        setHabitacionesVinculadas([]);
        return;
      }

      setRegistro(hospedajeData);

      const habIdReferencia = hab?.id || hospedajeData.id_habitacion;

      const { data: cambiosData } = await supabase
        .from("cambios_habitacion")
        .select(
          `
          id,
          hospedaje_id,
          habitacion_anterior_id,
          habitacion_nueva_id,
          fecha_cambio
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
      setHabitacionesVinculadas(idsHabitaciones);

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
      setPrecioBaseHab(precioHabOficial);

      const { data: reservasCandidatas } = await supabase
        .from("reservas")
        .select(
          `
          id,
          id_habitacion,
          huesped_nombre,
          fecha_inicio,
          fecha_fin,
          estado,
          monto_adelanto,
          monto_total,
          nombre_encargado,
          usuario_id
        `,
        )
        .in("id_habitacion", idsHabitaciones)
        .order("created_at", { ascending: false });

      const nombreHuespedNorm = normalizarTexto(hospedajeData.nombre_huesped);

      const reservaMatch =
        (reservasCandidatas || []).find((r: any) => {
          const rNombre = normalizarTexto(r.huesped_nombre);
          const coincideNombre =
            !nombreHuespedNorm ||
            !rNombre ||
            rNombre.includes(nombreHuespedNorm) ||
            nombreHuespedNorm.includes(rNombre);
          return (
            coincideNombre &&
            [
              "alojada",
              "ocupada",
              "checkin_realizado",
              "confirmada",
              "pendiente",
              "finalizada",
            ].includes(String(r.estado || "").toLowerCase())
          );
        }) || null;

      setReservaVinculada(reservaMatch);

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
      setClientes(listaDetallesHuespedes);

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

      const filtrosMov: string[] = [
        `id_hospedaje.eq.${hospedajeData.id}`,
        ...idsHabitaciones.map((idH) => `id_habitacion.eq.${idH}`),
        ...numerosHabitaciones.map((nro) => `nro_habitacion.eq.${nro}`),
      ];
      if (reservaMatch?.id) {
        filtrosMov.push(`id_reserva.eq.${reservaMatch.id}`);
      }
      if (hospedajeData.nombre_huesped?.trim()) {
        filtrosMov.push(
          `huesped_referencia.ilike.%${hospedajeData.nombre_huesped.trim()}%`,
        );
      }

      const { data: movimientosRaw, error: movError } = await supabase
        .from("caja_movimientos")
        .select(
          `
          id,
          id_hospedaje,
          id_sesion,
          id_usuario,
          id_check_in,
          id_habitacion,
          nro_habitacion,
          fecha,
          tipo_movimiento,
          categoria,
          monto_total,
          monto_a_cuenta,
          monto_saldo,
          monto_efectivo,
          monto_qr,
          huesped_referencia,
          observaciones,
          cantidad_dias,
          id_reserva,
          monto_reserva,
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

      const inicioEstanciaMs = hospedajeData.fecha_ingreso
        ? new Date(hospedajeData.fecha_ingreso).getTime() - 2 * 60 * 60 * 1000
        : 0;
      const finEstanciaMs = hospedajeData.fecha_salida
        ? new Date(hospedajeData.fecha_salida).getTime() + 12 * 60 * 60 * 1000
        : Number.POSITIVE_INFINITY;

      const adelantoReserva = reservaMatch
        ? Number(reservaMatch.monto_adelanto || 0)
        : null;

      const movimientosSinDuplicados: any[] = [];
      const vistosFirma = new Set<string>();

      (movimientosRaw || []).forEach((m: any) => {
        const tieneIdHospedaje = Boolean(m.id_hospedaje);
        const ligadoDirectoHospedaje =
          tieneIdHospedaje &&
          String(m.id_hospedaje) === String(hospedajeData.id);
        const tieneIdReserva = Boolean(m.id_reserva);
        const ligadoDirectoReserva =
          reservaMatch?.id &&
          tieneIdReserva &&
          String(m.id_reserva) === String(reservaMatch.id);

        // Si el movimiento pertenece a otro hospedaje o reserva distinto al actual, excluirlo
        if (
          (tieneIdHospedaje && !ligadoDirectoHospedaje) ||
          (tieneIdReserva && !ligadoDirectoReserva)
        ) {
          return;
        }

        if (!ligadoDirectoHospedaje && !ligadoDirectoReserva) {
          const fechaMovMs = m.fecha ? new Date(m.fecha).getTime() : 0;
          if (inicioEstanciaMs && fechaMovMs < inicioEstanciaMs) return;
          if (fechaMovMs > finEstanciaMs) return;

          const enHabVinculada =
            (m.id_habitacion &&
              idsHabitaciones.includes(String(m.id_habitacion))) ||
            (m.nro_habitacion &&
              numerosHabitaciones.includes(String(m.nro_habitacion)));

          const refNorm = normalizarTexto(m.huesped_referencia);
          const obsNorm = normalizarTexto(m.observaciones);
          const coincideNombre = Array.from(nombresPermitidosNorm).some(
            (nom) =>
              (refNorm && (refNorm.includes(nom) || nom.includes(refNorm))) ||
              (obsNorm && obsNorm.includes(nom)),
          );

          // Exigir coincidencia de huésped cuando no está ligado directamente por id_hospedaje
          if (!coincideNombre) return;
          if (!enHabVinculada && !coincideNombre) return;
        }

        const esMovimientoReserva =
          Boolean(m.id_reserva) ||
          String(m.categoria || "")
            .toLowerCase()
            .includes("reserva");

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

        const fechaDiaStr = obtenerFechaClave(m.fecha) || "sin-fecha";
        const firma = `${fechaDiaStr}|${montoCobrado.toFixed(2)}|${m.id_usuario || ""}`;

        if (vistosFirma.has(firma)) {
          return;
        }
        vistosFirma.add(firma);

        const nombreDesdeJoin = Array.isArray(m.usuarios)
          ? m.usuarios[0]?.nombre
          : m.usuarios?.nombre;

        const cajeroNombre =
          nombreDesdeJoin ||
          (m.id_usuario && mapaUsuarios[m.id_usuario]) ||
          hospedajeData.responsable ||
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

      setMovimientosCaja(movimientosSinDuplicados);

      const fechaIngresoBase = hospedajeData.fecha_ingreso
        ? new Date(hospedajeData.fecha_ingreso)
        : new Date();

      const diasBase = Math.max(1, Number(hospedajeData.cantidad_dias || 1));
      const diasExtra = Number(hospedajeData.medios_dias_extra || 0);
      const totalFilas = Math.max(1, Math.ceil(diasBase + diasExtra));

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

      const pagosPorFecha = new Map<
        string,
        { restante: number; cajero: string; medioPago: string }[]
      >();
      const pagosSobrantes: {
        restante: number;
        cajero: string;
        medioPago: string;
      }[] = [];

      movimientosSinDuplicados.forEach((m) => {
        const entrada = {
          restante: Number(m.montoCobrado || 0),
          cajero: m.cajeroNombre,
          medioPago: m.medioPagoLabel,
        };
        if (m.fechaClave) {
          const lista = pagosPorFecha.get(m.fechaClave) || [];
          lista.push(entrada);
          pagosPorFecha.set(m.fechaClave, lista);
        } else {
          pagosSobrantes.push(entrada);
        }
      });

      let descuentoRestante = descuentoTotal;

      const filasGeneradas = Array.from({ length: totalFilas }, (_, index) => {
        const fechaDia = new Date(fechaIngresoBase);
        fechaDia.setDate(fechaIngresoBase.getDate() + index);
        const fechaClaveDia = fechaDia.toISOString().split("T")[0];

        let pagadoEsteDia = 0;
        const cajerosEsteDia: string[] = [];
        const mediosEsteDia: string[] = [];

        const colaDia = pagosPorFecha.get(fechaClaveDia) || [];
        while (pagadoEsteDia < precioUnitarioDia && colaDia.length > 0) {
          const pagoActual = colaDia[0];
          const faltaCubrir = precioUnitarioDia - pagadoEsteDia;
          const aporte = Math.min(pagoActual.restante, faltaCubrir);

          if (aporte > 0) {
            pagadoEsteDia += aporte;
            pagoActual.restante -= aporte;
            if (
              pagoActual.cajero &&
              !cajerosEsteDia.includes(pagoActual.cajero)
            ) {
              cajerosEsteDia.push(pagoActual.cajero);
            }
            if (
              pagoActual.medioPago &&
              pagoActual.medioPago !== "-" &&
              !mediosEsteDia.includes(pagoActual.medioPago)
            ) {
              mediosEsteDia.push(pagoActual.medioPago);
            }
          }

          if (pagoActual.restante <= 0.001) {
            colaDia.shift();
          }
        }

        while (colaDia.length > 0) {
          const extra = colaDia.shift()!;
          if (extra.restante > 0.001) {
            pagosSobrantes.push(extra);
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

      const fechasFilasSet = new Set(filasGeneradas.map((f) => f.fecha));
      pagosPorFecha.forEach((lista, fechaKey) => {
        if (!fechasFilasSet.has(fechaKey)) {
          lista.forEach((item) => {
            if (item.restante > 0.001) {
              pagosSobrantes.push(item);
            }
          });
        }
      });

      for (
        let i = 0;
        i < filasGeneradas.length && pagosSobrantes.length > 0;
        i++
      ) {
        const fila = filasGeneradas[i];
        let huecoDia = Math.max(0, fila.precioHabitacion - fila.aCuenta);

        while (huecoDia > 0.001 && pagosSobrantes.length > 0) {
          const pagoExtra = pagosSobrantes[0];
          const aporte = Math.min(pagoExtra.restante, huecoDia);

          if (aporte > 0) {
            fila.aCuenta += aporte;
            pagoExtra.restante -= aporte;
            huecoDia -= aporte;
            if (
              pagoExtra.cajero &&
              !fila.cajerosLista.includes(pagoExtra.cajero)
            ) {
              fila.cajerosLista.push(pagoExtra.cajero);
            }
            if (
              pagoExtra.medioPago &&
              pagoExtra.medioPago !== "-" &&
              !fila.mediosLista.includes(pagoExtra.medioPago)
            ) {
              fila.mediosLista.push(pagoExtra.medioPago);
            }
          }

          if (pagoExtra.restante <= 0.001) {
            pagosSobrantes.shift();
          }
        }

        fila.responsableCobro =
          fila.cajerosLista.length > 0
            ? fila.cajerosLista.join(", ")
            : "Sin cobro";
        fila.medioPago =
          fila.mediosLista.length > 0 ? fila.mediosLista.join(", ") : "-";
      }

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

      setHistorialDias(filasFinales);
    } catch (error) {
      console.error("Error al cargar detalles de la estancia:", error);
    } finally {
      setCargando(false);
    }
  };

  const totalCajaVinculado = movimientosCaja.reduce(
    (acc, m) => acc + Number(m.montoCobrado || 0),
    0,
  );
  const descuentoAplicado = Number(registro?.descuento_monto || 0);
  const totalYaPagado = historialDias.reduce(
    (acc, curr) => acc + Number(curr.aCuenta || 0),
    0,
  );
  const saldoPendienteTotal = historialDias.reduce(
    (acc, curr) => acc + Number(curr.saldoTotalDia || 0),
    0,
  );

  if (cargando) {
    return (
      <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-3xl text-center">
          <p className="font-bold text-slate-500 uppercase text-xs">
            Cargando datos financieros...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-[100] flex items-center justify-center p-4">
      <div className="bg-white rounded-[32px] w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="bg-slate-950 p-6 text-white shrink-0 flex justify-between items-center">
          <div>
            <p className="text-[10px] font-bold text-blue-400 uppercase tracking-[0.3em]">
              Estado de Estancias y Caja
            </p>
            <div className="flex flex-wrap items-center gap-3 mt-0.5">
              <h2 className="text-2xl font-black italic">
                HABITACIÓN #{hab?.numero}
              </h2>
              {precioBaseHab > 0 && (
                <span className="bg-blue-500/20 border border-blue-400/40 text-blue-200 text-xs font-bold px-3 py-1 rounded-full">
                  Precio Habitación: Bs. {precioBaseHab.toFixed(2)} / día
                </span>
              )}
              {historialDias.length > 0 && (
                <span className="bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 text-xs font-bold px-3 py-1 rounded-full">
                  {historialDias.length}{" "}
                  {historialDias.length === 1 ? "noche" : "noches"}
                </span>
              )}
            </div>
            {habitacionesVinculadas.length > 1 && (
              <p className="text-[10px] text-amber-300 font-semibold mt-0.5">
                Incluye historial de cambio de habitación (
                {habitacionesVinculadas.length} habitaciones)
              </p>
            )}
            {reservaVinculada && (
              <p className="text-[10px] text-slate-300 mt-0.5">
                Origen: Reserva ({reservaVinculada.estado}) · Adelanto inicial:
                Bs. {Number(reservaVinculada.monto_adelanto || 0).toFixed(2)}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white transition-colors text-2xl font-bold"
          >
            ×
          </button>
        </div>

        {/* Contenido scrolleable */}
        <div className="p-6 space-y-6 overflow-y-auto">
          {/* Check-In / Check-Out */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-emerald-50/60 border border-emerald-100 p-4 rounded-2xl space-y-2">
              <span className="text-[10px] font-black text-emerald-700 uppercase tracking-wider block">
                📥 Check-In y Huéspedes
              </span>
              <div className="text-xs space-y-1 text-slate-700 font-medium">
                {clientes.length > 0 ? (
                  clientes.map((c, i) => (
                    <div
                      key={c.id || i}
                      className={
                        i > 0 ? "mt-2 pt-2 border-t border-emerald-200/50" : ""
                      }
                    >
                      <p>
                        <strong className="text-slate-900">Nombre:</strong>{" "}
                        {c.clientes?.nombre || "Sin registrar"}
                      </p>
                      <p>
                        <strong className="text-slate-900">Doc:</strong>{" "}
                        {c.clientes?.documento || "S/N"}
                      </p>
                    </div>
                  ))
                ) : (
                  <p>
                    <strong className="text-slate-900">Nombres:</strong>{" "}
                    {registro?.nombre_huesped || "Sin registrar"}
                  </p>
                )}
                <p className="pt-1">
                  <strong className="text-slate-900">
                    Responsable Check-In:
                  </strong>{" "}
                  {registro?.responsable ||
                    registro?.recepcionista ||
                    displayResponsable}
                </p>
              </div>
            </div>

            <div className="bg-rose-50/60 border border-rose-100 p-4 rounded-2xl space-y-2">
              <span className="text-[10px] font-black text-rose-700 uppercase tracking-wider block">
                📤 Estado y Salida
              </span>
              <div className="text-xs space-y-1 text-slate-700 font-medium">
                <p>
                  <strong className="text-slate-900">Estado Estancia:</strong>{" "}
                  {registro?.estado || "activo"}
                </p>
                <p>
                  <strong className="text-slate-900">Fecha Salida:</strong>{" "}
                  {registro?.fecha_salida
                    ? new Date(registro.fecha_salida).toLocaleString("es-BO")
                    : "En curso"}
                </p>
                <p>
                  <strong className="text-slate-900">
                    Último Responsable:
                  </strong>{" "}
                  {registro?.responsable_ultimo_cambio ||
                    registro?.responsable ||
                    "Pendiente"}
                </p>
              </div>
            </div>
          </div>

          {/* Resumen Financiero con Caja y Descuento */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-blue-50/60 border border-blue-100 p-4 rounded-2xl flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-black text-blue-700 uppercase tracking-wider block">
                  💳 Movimientos en Caja
                </span>
                <p className="text-xs font-semibold text-slate-700 mt-1">
                  {movimientosCaja.length} cobro(s) registrado(s).
                </p>
                {movimientosCaja.length > 0 && (
                  <ul className="mt-2 space-y-1 text-[11px] text-slate-600">
                    {movimientosCaja.map((m) => (
                      <li key={m.id} className="flex justify-between gap-2">
                        <span>
                          {m.fecha
                            ? new Date(m.fecha).toLocaleDateString("es-BO")
                            : ""}{" "}
                          · <strong>{m.cajeroNombre}</strong>{" "}
                          <span className="text-slate-400">
                            ({m.medioPagoLabel})
                          </span>
                          {m.habOrigen &&
                          String(m.habOrigen) !== String(hab?.numero)
                            ? ` (Hab. #${m.habOrigen})`
                            : ""}
                        </span>
                        <span className="font-bold text-blue-700 shrink-0">
                          Bs. {Number(m.montoCobrado).toFixed(2)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="bg-white px-4 py-2 rounded-xl border border-blue-200 shadow-sm text-right mt-3">
                <span className="text-[9px] font-bold text-slate-400 uppercase block">
                  Total Caja Vinculado
                </span>
                <span className="text-sm font-black text-blue-600">
                  Bs. {totalCajaVinculado.toFixed(2)}
                </span>
              </div>
            </div>

            <div className="bg-amber-50/60 border border-amber-200 p-4 rounded-2xl flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-black text-amber-700 uppercase tracking-wider block">
                  🏷️ Descuento Aplicado
                </span>
                <p className="text-xs font-semibold text-slate-700 mt-1">
                  Rebaja registrada en la estancia para cuadre.
                </p>
              </div>
              <div className="bg-white px-4 py-2 rounded-xl border border-amber-200 shadow-sm text-right mt-3">
                <span className="text-[9px] font-bold text-slate-400 uppercase block">
                  Descuento
                </span>
                <span className="text-sm font-black text-amber-600">
                  Bs. {descuentoAplicado.toFixed(2)}
                </span>
              </div>
            </div>

            <div className="bg-emerald-50/60 border border-emerald-200 p-4 rounded-2xl flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-black text-emerald-700 uppercase tracking-wider block">
                  💵 Total Pagado y Saldo
                </span>
                <p className="text-xs font-semibold text-slate-700 mt-1">
                  Saldo restante:{" "}
                  <strong>Bs. {saldoPendienteTotal.toFixed(2)}</strong>
                </p>
              </div>
              <div className="bg-white px-4 py-2 rounded-xl border border-emerald-200 shadow-sm text-right mt-3">
                <span className="text-[9px] font-bold text-slate-400 uppercase block">
                  Total Pagado
                </span>
                <span className="text-sm font-black text-emerald-600">
                  Bs. {totalYaPagado.toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          {/* Tabla de Control Diario */}
          <div className="space-y-3">
            <div className="relative flex items-center w-full">
              <h3 className="text-xs font-black text-slate-500 uppercase tracking-widest">
                Seguimiento de Días y Saldos
              </h3>

              {historialDias.length > 0 && (
                <span className="absolute left-1/2 -translate-x-1/2 bg-red-500/20 border border-red-400/40 text-red-700 text-xs font-bold px-3 py-1 rounded-full">
                  {historialDias.length}{" "}
                  {historialDias.length === 1 ? "noche" : "noches"}
                </span>
              )}
            </div>

            <div className="border border-slate-100 rounded-2xl overflow-hidden shadow-sm">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-[9px] font-black text-slate-400 uppercase tracking-wider border-b border-slate-100">
                    <th className="p-3">Fecha</th>
                    <th className="p-3 text-center">Nº Personas</th>
                    <th className="p-3 text-right">Precio Hab.</th>
                    <th className="p-3 text-right">Total</th>
                    <th className="p-3 text-center">Medio Pago</th>
                    <th className="p-3 text-right"></th>
                    <th className="p-3">Responsable</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs font-medium text-slate-700">
                  {historialDias.map((fila, index) => (
                    <tr key={fila.id || index} className="hover:bg-slate-50/50">
                      <td className="p-3 font-bold">{fila.fecha}</td>
                      <td className="p-3 text-center font-bold text-blue-600">
                        {fila.numPersonas} Pax
                      </td>
                      <td className="p-3 text-right">
                        <input
                          type="number"
                          value={fila.precioHabitacion}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            const updated = [...historialDias];
                            updated[index].precioHabitacion = val;
                            updated[index].saldoTotalDia = Math.max(
                              0,
                              val -
                                updated[index].aCuenta -
                                updated[index].descuentoDia,
                            );
                            setHistorialDias(updated);
                          }}
                          className="w-20 p-1 border rounded text-right font-bold text-xs"
                        />
                      </td>
                      <td className="p-3 text-right text-emerald-600 font-bold">
                        {fila.aCuenta > 0
                          ? `${fila.aCuenta.toFixed(2)} Bs.`
                          : "-"}
                      </td>
                      <td className="p-3 text-center">
                        {fila.medioPago && fila.medioPago !== "-" ? (
                          <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                            {fila.medioPago}
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td
                        className={`p-3 text-right font-black ${
                          fila.saldoTotalDia > 0
                            ? "text-rose-500"
                            : "text-emerald-600"
                        }`}
                      >
                        {fila.saldoTotalDia > 0
                          ? `Debe (${fila.saldoTotalDia.toFixed(2)} Bs.)`
                          : "Pagado (0.00 Bs.)"}
                      </td>
                      <td className="p-3 text-[10px] text-slate-500 font-semibold">
                        {fila.responsableCobro}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Footer */}
        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-end gap-3 shrink-0">
          {onIrACheckout && registro?.estado === "activo" && (
            <button
              onClick={() => onIrACheckout({ hab, hospedaje: registro })}
              className="bg-rose-600 text-white font-bold px-5 py-2.5 rounded-xl uppercase text-xs hover:bg-rose-700 transition-all shadow-sm"
            >
              Ir a gestion de salida
            </button>
          )}
          <button
            onClick={onClose}
            className="bg-slate-200 text-slate-600 font-bold px-5 py-2.5 rounded-xl uppercase text-xs hover:bg-slate-300 transition-all"
          >
            Cerrar Vista
          </button>
        </div>
      </div>
    </div>
  );
}

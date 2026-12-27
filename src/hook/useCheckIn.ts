import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";

const calcularEdad = (fechaNacimiento: string): number => {
  if (!fechaNacimiento) return 0;
  const hoy = new Date();
  const cumpleanos = new Date(fechaNacimiento);
  let edad = hoy.getFullYear() - cumpleanos.getFullYear();
  const mes = hoy.getMonth() - cumpleanos.getMonth();
  if (mes < 0 || (mes === 0 && hoy.getDate() < cumpleanos.getDate())) {
    edad--;
  }
  return edad;
};

function obtenerFechaLocalIso(fecha = new Date()): string {
  const offset = fecha.getTimezoneOffset() * 60000;
  return new Date(fecha.getTime() - offset).toISOString().slice(0, 10);
}

export function useCheckIn(hab: any, usuario: any, onSuccess: () => void) {
  const reservaOrigen =
    hab?.reserva_activa ?? hab?.reserva_proxima ?? hab?.prellenado_checkin ?? null;

  const adelantoPrevioReserva = Number(reservaOrigen?.monto_adelanto || 0);
  const tipoPagoReserva = String(reservaOrigen?.tipo_pago || "").toLowerCase();

  const [numPersonas, setNumPersonas] = useState<number>(
    Number(reservaOrigen?.nro_personas) > 0
      ? Number(reservaOrigen.nro_personas)
      : 1
  );

  const diasIniciales =
    Number(reservaOrigen?.cantidad_dias) > 0
      ? Number(reservaOrigen.cantidad_dias)
      : 1;

  const [diasEstadia, setDiasEstadia] = useState<number>(diasIniciales);

  const [huespedes, setHuespedes] = useState<any[]>(() => {
    const total =
      Number(reservaOrigen?.nro_personas) > 0
        ? Number(reservaOrigen.nro_personas)
        : 1;
    const nombreInicial =
      reservaOrigen?.huesped_nombre || reservaOrigen?.cliente || "";
    const celularInicial = reservaOrigen?.huesped_telefono || "";

    return Array.from({ length: total }, (_, idx) => ({
      nombre: idx === 0 ? nombreInicial : "",
      documento: "",
      profesion: "",
      celular: idx === 0 ? celularInicial : "",
      telefono: idx === 0 ? celularInicial : "",
      nacionalidad: "",
      fecha_nacimiento: "",
      estado_civil: "",
    }));
  });

  const [fechaIngreso, setFechaIngreso] = useState("");

  const precioInicialTotal =
    Number(reservaOrigen?.monto_total) > 0
      ? Number(reservaOrigen.monto_total)
      : Number(hab?.precio_base || 0) * diasIniciales;

  const [precioFinal, setPrecioFinal] = useState<number>(precioInicialTotal);
  const [precioBaseUnitario, setPrecioBaseUnitario] = useState<number>(
    diasIniciales > 0
      ? precioInicialTotal / diasIniciales
      : Number(hab?.precio_base || 0)
  );

  const [cargando, setCargando] = useState(false);

  // Pago adicional al momento del ingreso (el adelanto de la reserva ya viene en adelantoPrevioReserva)
  const [pagoEfectivo, setPagoEfectivo] = useState<number>(0);
  const [pagoQR, setPagoQR] = useState<number>(0);
  const [estadoLimpieza, setEstadoLimpieza] = useState<string>("limpio");

  // Total abonado = adelanto ya registrado en la reserva + lo que pague hoy en efectivo o QR
  const adelanto =
    adelantoPrevioReserva + Number(pagoEfectivo || 0) + Number(pagoQR || 0);

  const reservaAplicadaRef = useRef<string | number | boolean>(false);

  useEffect(() => {
    const ahora = new Date();
    const offset = ahora.getTimezoneOffset() * 60000;
    const localISOTime = new Date(ahora.getTime() - offset)
      .toISOString()
      .slice(0, 16);
    setFechaIngreso(localISOTime);
  }, []);

  useEffect(() => {
    if (!reservaOrigen) return;
    const clave = reservaOrigen.id ?? reservaOrigen.reserva_id ?? true;
    if (reservaAplicadaRef.current === clave) return;
    reservaAplicadaRef.current = clave;

    const pax =
      Number(reservaOrigen.nro_personas) > 0
        ? Number(reservaOrigen.nro_personas)
        : 1;
    const dias =
      Number(reservaOrigen.cantidad_dias) > 0
        ? Number(reservaOrigen.cantidad_dias)
        : 1;
    const total =
      Number(reservaOrigen.monto_total) > 0
        ? Number(reservaOrigen.monto_total)
        : Number(hab?.precio_base || 0) * dias;

    setNumPersonas(pax);
    setDiasEstadia(dias);
    setPrecioFinal(total);
    setPrecioBaseUnitario(
      dias > 0 ? total / dias : Number(hab?.precio_base || 0)
    );

    const nombreTitular =
      reservaOrigen.huesped_nombre || reservaOrigen.cliente || "";
    const celularTitular = reservaOrigen.huesped_telefono || "";

    setHuespedes((prev) => {
      const copia = [...prev];
      while (copia.length < pax) {
        copia.push({
          nombre: "",
          documento: "",
          profesion: "",
          celular: "",
          telefono: "",
          nacionalidad: "",
          fecha_nacimiento: "",
          estado_civil: "",
        });
      }
      copia.splice(pax);
      copia[0] = {
        ...copia[0],
        ...(nombreTitular ? { nombre: nombreTitular } : {}),
        ...(celularTitular
          ? { celular: celularTitular, telefono: celularTitular }
          : {}),
      };
      return copia;
    });
  }, [reservaOrigen, hab?.precio_base]);

  const manejarCambioDias = (nuevosDias: number) => {
    const diasValidos = Math.max(1, Number(nuevosDias) || 1);
    setDiasEstadia(diasValidos);
    setPrecioFinal(precioBaseUnitario * diasValidos);
  };

  const actualizarPrecioManual = (nuevoPrecio: number) => {
    const divisor = diasEstadia > 0 ? diasEstadia : 1;
    setPrecioBaseUnitario(nuevoPrecio);
    setPrecioFinal(nuevoPrecio * divisor);
  };

  const manejarCambioPersonas = (n: number) => {
    const total = Math.max(1, Number(n) || 1);
    setNumPersonas(total);
    const nuevoArray = [...huespedes];
    if (total > nuevoArray.length) {
      while (nuevoArray.length < total) {
        nuevoArray.push({
          nombre: "",
          documento: "",
          profesion: "",
          celular: "",
          telefono: "",
          nacionalidad: "",
          fecha_nacimiento: "",
          estado_civil: "",
        });
      }
    } else {
      nuevoArray.splice(total);
    }
    setHuespedes(nuevoArray);
  };

  const actualizarHuesped = (
    index: number,
    campoOrParcial: string | Record<string, any>,
    valor?: string
  ) => {
    setHuespedes((prev) => {
      const nuevosHuespedes = [...prev];
      if (!nuevosHuespedes[index]) return prev;
      if (typeof campoOrParcial === "object" && campoOrParcial !== null) {
        nuevosHuespedes[index] = {
          ...nuevosHuespedes[index],
          ...campoOrParcial,
        };
      } else {
        nuevosHuespedes[index] = {
          ...nuevosHuespedes[index],
          [campoOrParcial]: valor ?? "",
        };
      }
      return nuevosHuespedes;
    });
  };

  const autoCompletarHuesped = (index: number, datosCompletos: any) => {
    setHuespedes((prev) => {
      const nuevosHuespedes = [...prev];
      nuevosHuespedes[index] = {
        ...nuevosHuespedes[index],
        ...datosCompletos,
        nacionalidad: datosCompletos.nacionalidad || "Boliviana",
      };
      return nuevosHuespedes;
    });
  };

  const registrarIngreso = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cargando) return;

    const edades = huespedes.map((h) => calcularEdad(h.fecha_nacimiento));
    const tieneMenorDeEdad = edades.some((edad) => edad < 18);
    const tieneAdultoAcompanante = edades.some((edad) => edad >= 18);

    if (tieneMenorDeEdad && !tieneAdultoAcompanante) {
      alert(
        "❌ REGISTRO DENEGADO: Los menores de 18 años no pueden ingresar solos."
      );
      return;
    }

    setCargando(true);

    const nombreResponsable =
      usuario?.nombre || usuario?.user_metadata?.nombre || "Cesar";
    const nombreTitularFinal =
      huespedes[0]?.nombre ||
      reservaOrigen?.huesped_nombre ||
      reservaOrigen?.cliente ||
      "Huésped";

    const idReservaOrigen =
      reservaOrigen?.id ?? reservaOrigen?.reserva_id ?? null;

    const fechaIngresoDia =
      String(fechaIngreso || "").slice(0, 10) || obtenerFechaLocalIso();
    const inicioReservaDia = String(reservaOrigen?.fecha_inicio || "").slice(
      0,
      10
    );
    const finReservaDia = String(
      reservaOrigen?.fecha_fin || reservaOrigen?.fecha_inicio || ""
    ).slice(0, 10);

    const esReservaAplicableAlIngreso = Boolean(
      idReservaOrigen &&
        (hab?.prellenado_checkin?.reserva_id ||
          hab?.reserva_activa?.id ||
          (inicioReservaDia &&
            inicioReservaDia <= fechaIngresoDia &&
            (!finReservaDia || fechaIngresoDia <= finReservaDia)))
    );

    const idReservaVincular = esReservaAplicableAlIngreso
      ? idReservaOrigen
      : null;

    const adelantoEfectivo = esReservaAplicableAlIngreso
      ? adelantoPrevioReserva
      : 0;

    const pagoEfectivoHoy = Number(pagoEfectivo || 0);
    const pagoQrHoy = Number(pagoQR || 0);
    const pagoAdicionalHoy = pagoEfectivoHoy + pagoQrHoy;
    const adelantoAcumulado = adelantoEfectivo + pagoAdicionalHoy;
    const saldo = Math.max(0, Number(precioFinal || 0) - adelantoAcumulado);

    const efectivoTotalConsiderado =
      pagoEfectivoHoy +
      (tipoPagoReserva === "efectivo" ? adelantoEfectivo : 0);
    const qrTotalConsiderado =
      pagoQrHoy + (tipoPagoReserva === "qr" ? adelantoEfectivo : 0);

    const divisorDias = diasEstadia > 0 ? diasEstadia : 1;
    const precioUnitarioAcordado = Number(precioFinal) / divisorDias;

    try {
      // 1. Registro en tabla 'hospedajes' con FK directa a 'reservas' cuando aplique
      const { data: hospedaje, error: errorIns } = await supabase
        .from("hospedajes")
        .insert([
          {
            id_habitacion: hab.id,
            id_usuario: usuario?.id,
            id_reserva: idReservaVincular,
            nombre_huesped: nombreTitularFinal,
            nro_pax: numPersonas,
            cantidad_dias: diasEstadia,
            precio_acordado: Number(precioFinal),
            a_cuenta: adelantoAcumulado,
            saldo_total: saldo,
            cuenta_pendiente: saldo > 0,
            estado: "activo",
            fecha_ingreso: fechaIngreso || new Date().toISOString(),
            responsable: nombreResponsable,
            recepcionista: nombreResponsable,
            hora_ingreso: new Date().toLocaleTimeString("en-GB"),
          },
        ])
        .select()
        .single();

      if (errorIns) throw errorIns;

      // 2. Registro en tabla 'check_ins'
      const { error: errorCheckIn } = await supabase.from("check_ins").insert([
        {
          id_habitacion: hab.id,
          id_usuario: usuario?.id,
          nombre_huesped: nombreTitularFinal,
          pax: numPersonas,
          precio_acordado: Number(precioFinal),
          adelanto: adelantoAcumulado,
          pago_efectivo: efectivoTotalConsiderado,
          pago_qr: qrTotalConsiderado,
          saldo_pendiente: saldo,
          fecha_ingreso: fechaIngreso || new Date().toISOString(),
          estado: "activo",
        },
      ]);

      if (errorCheckIn) throw errorCheckIn;

      // 3. REGISTRO EN CAJA solo por el pago adicional cobrado al ingresar
      if (pagoAdicionalHoy > 0) {
        const { data: sesionAbierta } = await supabase
          .from("caja_sesiones")
          .select("id")
          .eq("estado", "abierta")
          .maybeSingle();

        const { error: errorCaja } = await supabase
          .from("caja_movimientos")
          .insert([
            {
              id_sesion: sesionAbierta?.id || null,
              id_usuario: usuario?.id,
              id_habitacion: hab.id,
              id_hospedaje: hospedaje.id,
              id_reserva: idReservaVincular,
              nro_habitacion: String(hab.numero),
              tipo_movimiento: "ingreso",
              categoria: "hospedaje_extra",
              monto_total: Number(precioFinal),
              monto_efectivo: pagoEfectivoHoy,
              monto_qr: pagoQrHoy,
              monto_a_cuenta: pagoAdicionalHoy,
              monto_saldo: saldo,
              cantidad_dias: diasEstadia,
              huesped_referencia: nombreTitularFinal,
              observaciones: `Check-In Hab. #${hab?.numero} por ${diasEstadia} día(s) · Precio/día: Bs ${precioUnitarioAcordado.toFixed(2)}${
                adelantoEfectivo > 0
                  ? ` (Adelanto reserva: Bs ${adelantoEfectivo})`
                  : ""
              }. Saldo pendiente: ${saldo} Bs.`,
              fecha: new Date().toISOString(),
            },
          ]);

        if (errorCaja) {
          console.error("Error al registrar en caja_movimientos:", errorCaja);
        }
      }

      // 4. Registro de Clientes y Detalle Relacional
      for (const h of huespedes) {
        const nombreCliente =
          h.nombre || (h === huespedes[0] ? nombreTitularFinal : "");
        if (!nombreCliente || !h.documento) continue;

        const { data: cliente, error: errorCli } = await supabase
          .from("clientes")
          .upsert(
            {
              nombre: nombreCliente,
              documento: h.documento,
              profesion: h.profesion,
              celular: h.celular || h.telefono || "",
              nacionalidad: h.nacionalidad || "Boliviana",
              fecha_nacimiento: h.fecha_nacimiento || null,
              estado_civil: h.estado_civil,
              ultima_visita: new Date().toISOString(),
            },
            { onConflict: "documento" }
          )
          .select()
          .single();

        if (errorCli) throw errorCli;

        await supabase.from("detalle_hospedaje_huespedes").insert({
          id_hospedaje: hospedaje.id,
          id_cliente: cliente.id,
          estado: "activo",
        });
      }

      // 5. Actualizar estado de la reserva solo si corresponde al ingreso actual
      if (idReservaVincular) {
        const { error: errorReserva } = await supabase
          .from("reservas")
          .update({ estado: "alojada" })
          .eq("id", idReservaVincular);

        if (errorReserva) {
          console.error("Error al actualizar reserva a alojada:", errorReserva);
        }
      }

      // 6. Actualizar habitación (Estado Ocupada y Limpieza, sin pisar precio_base)
      const { error: errorHabitacion } = await supabase
        .from("habitaciones")
        .update({
          estado_actual: "O",
          estado_limpieza: estadoLimpieza,
        })
        .eq("id", hab.id);

      if (errorHabitacion) throw errorHabitacion;

      onSuccess();
    } catch (error: any) {
      console.error("Error detallado:", error);
      alert(error.message || "Error al registrar el ingreso");
    } finally {
      setCargando(false);
    }
  };

  return {
    numPersonas,
    diasEstadia,
    manejarCambioDias,
    huespedes,
    fechaIngreso,
    precioFinal,
    adelanto,
    adelantoPrevioReserva,
    cargando,
    pagoEfectivo,
    setPagoEfectivo,
    pagoQR,
    setPagoQR,
    estadoLimpieza,
    setEstadoLimpieza,
    setPrecioFinal,
    precioBaseUnitario,
    setPrecioBaseUnitario,
    actualizarPrecioManual,
    setFechaIngreso,
    manejarCambioPersonas,
    actualizarHuesped,
    autoCompletarHuesped,
    registrarIngreso,
  };
}

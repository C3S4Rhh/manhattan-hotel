import { supabase } from "@/lib/supabase";
import { registrarReservaConAdelanto } from "@/services/reservaService";

interface GuardarReservaParams {
  esEdicion: boolean;
  reservaEditarId?: string | number | null;
  isoInicio: string;
  isoFin: string;
  dias: number;
  horaFormateada: string;
  horaConfirmada: boolean;
  adelantoTotal: number;
  modoDistribucion: "igual" | "manual";
  adelantosManuales: Record<string, number>;
  tipoPago: "efectivo" | "qr" | "sin_adelanto";
  usuarioActual: string;
  habitaciones: any[];
  formData: {
    huesped_nombre: string;
    huesped_telefono: string;
    nro_personas: number;
    observaciones: string;
    ids_habitaciones: string[];
  };
}

export async function guardarReservaFormulario({
  esEdicion,
  reservaEditarId,
  isoInicio,
  isoFin,
  dias,
  horaFormateada,
  horaConfirmada,
  adelantoTotal,
  modoDistribucion,
  adelantosManuales,
  tipoPago,
  usuarioActual,
  habitaciones,
  formData,
}: GuardarReservaParams) {
  const hoyLocalIso = new Date().toLocaleDateString("en-CA");
  const totalHabitaciones = formData.ids_habitaciones.length;

  if (esEdicion && reservaEditarId) {
    const idHab = formData.ids_habitaciones[0];
    const habSeleccionada = habitaciones.find(
      (h) => String(h.id) === String(idHab)
    );
    const montoTotalActualizado =
      Number(habSeleccionada?.precio_base || 0) * dias;

    const { error: updateError } = await supabase
      .from("reservas")
      .update({
        huesped_nombre: formData.huesped_nombre,
        huesped_telefono: formData.huesped_telefono,
        fecha_inicio: isoInicio,
        fecha_fin: isoFin,
        hora_llegada: horaFormateada,
        nro_personas: formData.nro_personas,
        observaciones: formData.observaciones.trim() || null,
        id_habitacion: idHab,
        cantidad_dias: dias,
        monto_adelanto: adelantoTotal,
        monto_total: montoTotalActualizado,
      })
      .eq("id", reservaEditarId);

    if (updateError) throw updateError;

    if (isoInicio <= hoyLocalIso && idHab) {
      await supabase
        .from("habitaciones")
        .update({ estado_actual: "O" })
        .eq("id", idHab);
    }
    return;
  }

  const montoBaseEntero = Math.floor(adelantoTotal / totalHabitaciones);
  let acumuladoAdelanto = 0;

  for (let i = 0; i < totalHabitaciones; i++) {
    const idHab = formData.ids_habitaciones[i];
    const habSeleccionada = habitaciones.find(
      (h) => String(h.id) === String(idHab)
    );
    if (!habSeleccionada) continue;

    let adelantoEstaHab = 0;
    if (adelantoTotal > 0) {
      if (totalHabitaciones === 1) {
        adelantoEstaHab = adelantoTotal;
      } else if (modoDistribucion === "manual") {
        adelantoEstaHab = Math.max(0, Number(adelantosManuales[idHab]) || 0);
      } else if (i === totalHabitaciones - 1) {
        adelantoEstaHab = adelantoTotal - acumuladoAdelanto;
      } else {
        adelantoEstaHab = montoBaseEntero;
        acumuladoAdelanto += montoBaseEntero;
      }
    }

    await registrarReservaConAdelanto(
      {
        huesped_nombre: formData.huesped_nombre,
        huesped_telefono: formData.huesped_telefono,
        fecha_inicio: isoInicio,
        fecha_fin: isoFin,
        hora_llegada: horaFormateada,
        hora_confirmada: horaConfirmada,
        nro_personas: formData.nro_personas,
        observaciones: formData.observaciones.trim() || null,
        id_habitacion: idHab,
        nro_habitacion: String(habSeleccionada.numero),
        responsable: usuarioActual,
        created_at: new Date().toISOString(),
      },
      adelantoEstaHab,
      tipoPago,
      habSeleccionada.precio_base,
      dias
    );

    if (isoInicio <= hoyLocalIso) {
      await supabase
        .from("habitaciones")
        .update({ estado_actual: "O" })
        .eq("id", idHab);
    }
  }
}

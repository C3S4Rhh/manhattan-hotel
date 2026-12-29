import { supabase } from "@/lib/supabase";

export const registrarReservaConAdelanto = async (
  datosReserva: any, 
  montoAdelanto: number, 
  tipoPago: string,
  precioBase: number,     // Precio por día de la habitación
  cantidadDias: number    // Días calculados de forma exacta
) => {
  const { data: { user } } = await supabase.auth.getUser();
  
  const nombreEmpleado =
    datosReserva.responsable ||
    user?.user_metadata?.nombre ||
    user?.user_metadata?.full_name ||
    user?.email?.split('@')[0] ||
    "Admin";
  
  // 0. Validar sesión de caja
  const { data: sesion, error: sesionError } = await supabase
    .from('caja_sesiones') 
    .select('id')
    .eq('estado', 'abierta')
    .maybeSingle();

  if (sesionError) throw sesionError;
  if (!sesion) throw new Error("No hay una sesión de caja abierta. Por favor, abre caja antes de registrar reservas.");

  // 1. Cálculo exacto de montos usando los días correctos
  const adelantoLimpio = tipoPago === 'sin_adelanto' ? 0 : Math.max(0, Number(montoAdelanto) || 0);
  const montoTotalReserva = precioBase * cantidadDias;
  const saldoPendiente = montoTotalReserva - adelantoLimpio;

  const notaRecepcion = datosReserva.observaciones ? ` | Nota: ${datosReserva.observaciones}` : '';

 // 2. Insertar Reserva
  const { data: reserva, error: resError } = await supabase
    .from('reservas')
    .insert([{
      usuario_id: user?.id,
      nombre_encargado: nombreEmpleado,
      id_habitacion: datosReserva.id_habitacion,
      huesped_nombre: datosReserva.huesped_nombre,
      huesped_telefono: datosReserva.huesped_telefono,
      fecha_inicio: datosReserva.fecha_inicio,
      fecha_fin: datosReserva.fecha_fin,
      hora_llegada: datosReserva.hora_llegada,
      hora_confirmada: Boolean(datosReserva.hora_confirmada),
      nro_personas: datosReserva.nro_personas ?? 1,
      observaciones: datosReserva.observaciones ?? null,
      cantidad_dias: cantidadDias,
      monto_adelanto: adelantoLimpio,
      adelanto_efectivo: tipoPago === 'efectivo' ? adelantoLimpio : 0,
      adelanto_qr: tipoPago === 'qr' ? adelantoLimpio : 0,
      monto_total: montoTotalReserva,
      estado: 'confirmada'
    }])
    .select()
    .single();

  if (resError) throw resError;

  try {
    // 3. Registrar en caja_movimientos solo si hubo adelanto mayor a 0
    if (adelantoLimpio > 0) {
      const { error: cajaError } = await supabase.from('caja_movimientos').insert([{
        id_sesion: sesion.id,
        id_usuario: user?.id,
        id_reserva: reserva.id,
        id_habitacion: datosReserva.id_habitacion,
        nro_habitacion: datosReserva.nro_habitacion,
        cantidad_dias: cantidadDias,  
        tipo_movimiento: 'ingreso',
        categoria: 'Adelanto Reserva', 
        monto_total: montoTotalReserva,
        monto_reserva: adelantoLimpio,
        monto_saldo: saldoPendiente,
        monto_efectivo: tipoPago === 'efectivo' ? adelantoLimpio : 0,
        monto_qr: tipoPago === 'qr' ? adelantoLimpio : 0,
        huesped_referencia: datosReserva.huesped_nombre,
        observaciones: `Reserva Hab. ${datosReserva.nro_habitacion}. Total: ${montoTotalReserva}Bs. Saldo: ${saldoPendiente}Bs.${notaRecepcion}`,
        fecha: new Date().toISOString()
      }]);

      if (cajaError) throw cajaError;
    }
  } catch (error: any) {
    await supabase.from('reservas').delete().eq('id', reserva.id);
    console.error("Error crítico en proceso de reserva:", error);
    throw new Error(error.message || "Error desconocido al registrar el pago en caja.");
  }
  
  return reserva;
};

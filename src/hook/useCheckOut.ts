'use client'
import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'
import { habitacionesService } from '@/services/habitaciones'

export function useCheckOut(hab: any, onSuccess: () => void) {
  const [registro, setRegistro] = useState<any>(null)
  const [huespedesDetalle, setHuespedesDetalle] = useState<any[]>([])
  const [cargando, setCargando] = useState(true)
  const [pagoFinal, setPagoFinal] = useState<number>(0)
  const [procesando, setProcesando] = useState(false)
  const [diasExtra, setDiasExtra] = useState(0)
  const [descuentoMonto, setDescuentoMonto] = useState(0)

  useEffect(() => {
    const obtenerDatos = async () => {
      const { data: hospedaje } = await supabase
        .from('hospedajes')
        .select(`
          *,
          medios_dias_extra,
          descuento_monto,
          observaciones,
          fecha_ingreso,
          detalle_hospedaje_huespedes (
            id,
            estado,
            clientes ( nombre, documento, profesion, ultima_visita )
          )
        `)
        .eq('id_habitacion', hab.id)
        .eq('estado', 'activo')
        .maybeSingle()

      if (hospedaje) {
        setDiasExtra(hospedaje.medios_dias_extra || 0)
        setDescuentoMonto(hospedaje.descuento_monto || 0)
        setRegistro(hospedaje)
        const pendiente = (hospedaje.precio_acordado || 0) - (hospedaje.a_cuenta || 0)
        setPagoFinal(pendiente > 0 ? pendiente : 0)
        const activos =
          hospedaje.detalle_hospedaje_huespedes?.filter(
            (d: any) => d.estado === 'activo'
          ) || []
        setHuespedesDetalle(activos)
      }
      setCargando(false)
    }
    if (hab?.id) obtenerDatos()
  }, [hab?.id])

  const obtenerPrecioUnitarioHosp = () => {
    const diasBase = Number(registro?.cantidad_dias || 1)
    const precioAcordado = Number(registro?.precio_acordado || 0)
    if (precioAcordado > 0 && diasBase > 0) {
      return Number((precioAcordado / diasBase).toFixed(2))
    }
    return Number(hab?.precio_base || registro?.habitaciones?.precio_base || 150)
  }

  const obtenerTotalDiasEstadia = () => {
    const diasBase = Number(registro?.cantidad_dias || 0)
    const extraActual = Number(diasExtra || 0)
    if (diasBase > 0 || extraActual > 0) {
      return Math.max(1, diasBase > 0 ? diasBase + extraActual : 1 + extraActual)
    }
    return 1
  }

  const calcularSaldoFinal = () => {
    const precioTotalAcumulado = Number(registro?.precio_acordado || 0)
    const precioHabitacionActual = Number(
      hab?.precio_base || registro?.habitaciones?.precio_base || 150
    )
    const aumentoDiasExtra = (Number(diasExtra) || 0) * precioHabitacionActual

    const subtotal = precioTotalAcumulado + aumentoDiasExtra
    const totalConDescuento = subtotal - (Number(descuentoMonto) || 0)
    const aCuenta = Number(registro?.a_cuenta || 0)

    const resultado = totalConDescuento - aCuenta
    return Number(resultado.toFixed(2))
  }

  const saldoFinal = calcularSaldoFinal()
  const saldoLiquidado = pagoFinal >= saldoFinal

  const retirarHuesped = async (idDetalle: string) => {
    if (!confirm('¿Estás seguro de registrar la salida individual de este huésped?'))
      return
    const ahora = new Date().toISOString()
    const { error } = await supabase
      .from('detalle_hospedaje_huespedes')
      .update({ estado: 'retirado', fecha_salida_individual: ahora })
      .eq('id', idDetalle)
    if (!error) {
      setHuespedesDetalle((prev) => prev.filter((h) => h.id !== idDetalle))
    } else {
      alert('Error al retirar: ' + error.message)
    }
  }

  const registrarCargaDiaExtra = async (montoBaseHabitacion: number) => {
    setProcesando(true)
    try {
      const cargo = montoBaseHabitacion
      const nuevoPrecioAcordado = Number(registro.precio_acordado || 0) + cargo

      await supabase
        .from('hospedajes')
        .update({ precio_acordado: nuevoPrecioAcordado })
        .eq('id', registro.id)

      onSuccess()
    } catch (e: any) {
      alert('Error: ' + e.message)
    } finally {
      setProcesando(false)
    }
  }

  const registrarPagoParcial = async (efectivo: number, qr: number) => {
    const montoTotal = Number(efectivo) + Number(qr)
    if (montoTotal <= 0) return

    setProcesando(true)
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      const nuevoSaldo = Number(saldoFinal) - montoTotal
      const totalDias = obtenerTotalDiasEstadia()
      const precioUnitario = obtenerPrecioUnitarioHosp()

      const { data: sesionAbierta } = await supabase
        .from('caja_sesiones')
        .select('id')
        .eq('estado', 'abierta')
        .maybeSingle()

      const { error: errorCaja } = await supabase
        .from('caja_movimientos')
        .insert([
          {
            id_sesion: sesionAbierta?.id || null,
            id_usuario: user?.id,
            id_habitacion: hab.id,
            nro_habitacion: String(hab.numero),
            tipo_movimiento: 'ingreso',
            categoria: 'hospedaje_extra',
            monto_total: Number(registro.precio_acordado),
            monto_efectivo: Number(efectivo),
            monto_qr: Number(qr),
            monto_saldo: nuevoSaldo,
            monto_a_cuenta: montoTotal,
            cantidad_dias: totalDias,
            huesped_referencia: registro.nombre_huesped || 'Huésped',
            observaciones: `Abono Hab. #${hab.numero} - ${registro.nombre_huesped}. Saldo restante: ${nuevoSaldo} Bs. Extra: ${diasExtra} día(s). Desc: ${descuentoMonto}Bs. · Precio/día: Bs ${precioUnitario.toFixed(2)}`,
            fecha: new Date().toISOString(),
          },
        ])

      if (errorCaja) throw errorCaja

      await supabase
        .from('hospedajes')
        .update({ a_cuenta: (registro.a_cuenta || 0) + montoTotal })
        .eq('id', registro.id)

      onSuccess()
    } catch (e: any) {
      console.error('Error en pago:', e)
      alert('Error al registrar el pago: ' + e.message)
    } finally {
      setProcesando(false)
    }
  }

  const finalizarReservaAsociada = async () => {
    const reservaId =
      registro?.id_reserva ||
      registro?.reserva_id ||
      hab?.hospedaje_activo?.id_reserva ||
      hab?.reserva_activa?.id ||
      hab?.reserva_proxima?.id ||
      null

    if (reservaId) {
      const { error } = await supabase
        .from('reservas')
        .update({ estado: 'finalizada' })
        .eq('id', reservaId)
      if (error) {
        console.error('Error al marcar reserva como finalizada:', error)
      }
    }

    if (hab?.id) {
      const { data: reservasHab } = await supabase
        .from('reservas')
        .select('id, estado')
        .eq('id_habitacion', hab.id)
        .in('estado', [
          'confirmada',
          'pendiente',
          'alojada',
          'ocupada',
          'checkin_realizado',
        ])

      const ids = (reservasHab || []).map((r) => r.id)
      if (ids.length > 0) {
        const { error } = await supabase
          .from('reservas')
          .update({ estado: 'finalizada' })
          .in('id', ids)
        if (error) {
          console.error('Error al cerrar reservas de la habitación:', error)
        }
      }
    }
  }

  const realizarSalidaTotal = async (efectivo: number, qr: number) => {
    const pagoIngresado = Number(efectivo || 0) + Number(qr || 0)

    if (pagoIngresado < saldoFinal) {
      alert('El monto ingresado (Efectivo + QR) es menor al saldo pendiente.')
      return
    }

    setProcesando(true)
    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser()
      if (authError || !user) throw new Error('Debes iniciar sesión.')

      const ahora = new Date().toISOString()
      const totalDias = obtenerTotalDiasEstadia()
      const precioUnitario = obtenerPrecioUnitarioHosp()

      if (saldoFinal > 0) {
        const { data: sesion } = await supabase
          .from('caja_sesiones')
          .select('id')
          .eq('estado', 'abierta')
          .single()
        if (!sesion) throw new Error('No hay una caja abierta.')

        await supabase.from('caja_movimientos').insert([
          {
            id_sesion: sesion.id,
            id_usuario: user.id,
            id_habitacion: hab.id,
            nro_habitacion: hab.numero,
            tipo_movimiento: 'ingreso',
            categoria: 'Hospedaje',
            monto_total: saldoFinal,
            monto_efectivo: Number(efectivo),
            monto_qr: Number(qr),
            monto_a_cuenta: saldoFinal,
            monto_saldo: 0,
            cantidad_dias: totalDias,
            huesped_referencia:
              registro.detalle_hospedaje_huespedes?.[0]?.clientes?.nombre ||
              'Checkout Hab. ' + hab.numero,
            observaciones: `Checkout. Extra: ${diasExtra} día(s). Desc: ${descuentoMonto}Bs. · Precio/día: Bs ${precioUnitario.toFixed(2)}`,
          },
        ])
      }

      await supabase
        .from('hospedajes')
        .update({
          a_cuenta: (registro.a_cuenta || 0) + saldoFinal,
          saldo_total: 0,
          estado: 'finalizado',
          fecha_salida: ahora,
        })
        .eq('id', registro.id)

      await supabase
        .from('detalle_hospedaje_huespedes')
        .update({ estado: 'retirado', fecha_salida_individual: ahora })
        .eq('id_hospedaje', registro.id)
        .eq('estado', 'activo')

      // 1. Marcar la reserva vinculada como 'finalizada'
      await finalizarReservaAsociada()

      // 2. Ejecutar checkOut del servicio y dejar la habitación en 'sucio'
      await habitacionesService.checkOut(hab.id)

      await supabase
        .from('habitaciones')
        .update({
          estado_actual: 'sucio',
          estado_limpieza: 'sucio',
        })
        .eq('id', hab.id)

      onSuccess()
    } catch (e: any) {
      console.error(e)
      alert('Error al procesar la salida: ' + e.message)
    } finally {
      setProcesando(false)
    }
  }

  return {
    registro,
    huespedesDetalle,
    cargando,
    pagoFinal,
    procesando,
    saldoLiquidado,
    saldoFinal,
    setPagoFinal,
    registrarCargaDiaExtra,
    registrarPagoParcial,
    retirarHuesped,
    realizarSalidaTotal,
    diasExtra,
    setDiasExtra,
    descuentoMonto,
    setDescuentoMonto,
  }
}

'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { authService } from '@/services/auth'
import { habitacionesService } from '@/services/habitaciones'

export function useDashboard(onSeleccionOcupada?: (hab: any) => void) {
  const [habitaciones, setHabitaciones] = useState<any[]>([])
  const [usuarioActivo, setUsuarioActivo] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [cargandoHabitaciones, setCargandoHabitaciones] = useState(false)

  const [mostrarModalIn, setMostrarModalIn] = useState(false)
  const [mostrarModalOut, setMostrarModalOut] = useState(false)
  const [habSeleccionada, setHabSeleccionada] = useState<any>(null)
  const [soloOcupadas, setSoloOcupadas] = useState(false)
  const [verHuespedes, setVerHuespedes] = useState(false)

  const fetchEnCurso = useRef<Promise<void> | null>(null)

  useEffect(() => {
    const user = authService.getCurrentUser()
    if (user) setUsuarioActivo(user)
    setLoading(false)
  }, [])

  const cargarHabitaciones = useCallback(async () => {
    if (fetchEnCurso.current) {
      return fetchEnCurso.current
    }

    const promesa = (async () => {
      setCargandoHabitaciones(true)
      try {
        const data = await habitacionesService.getAll()
        setHabitaciones(data || [])
      } catch (error) {
        console.error('Error al cargar habitaciones:', error)
      } finally {
        setCargandoHabitaciones(false)
        fetchEnCurso.current = null
      }
    })()

    fetchEnCurso.current = promesa
    return promesa
  }, [])

  useEffect(() => {
    if (usuarioActivo) {
      void cargarHabitaciones()
    }
  }, [usuarioActivo, cargarHabitaciones])

  const manejarSeleccion = useCallback(
    (hab: any) => {
      setHabSeleccionada(hab)
      if (hab.estado_actual === 'L') {
        setMostrarModalIn(true)
      } else if (hab.estado_actual === 'O' && onSeleccionOcupada) {
        setMostrarModalOut(false)
        onSeleccionOcupada(hab)
      } else {
        setMostrarModalOut(true)
      }
    },
    [onSeleccionOcupada]
  )

  const habitacionesFiltradas = soloOcupadas
    ? habitaciones.filter((h) => h.estado_actual === 'O')
    : habitaciones

  return {
    habitaciones,
    habitacionesFiltradas,
    usuarioActivo,
    loading,
    cargandoHabitaciones,
    setUsuarioActivo,
    mostrarModalIn,
    setMostrarModalIn,
    mostrarModalOut,
    setMostrarModalOut,
    habSeleccionada,
    soloOcupadas,
    setSoloOcupadas,
    verHuespedes,
    setVerHuespedes,
    manejarSeleccion,
    cargarHabitaciones,
  }
}

"use client";
import { useState, useEffect, useCallback } from "react";
import { useDashboard } from "@/hook/useDashboard";
import { useListaHuespedes } from "@/hook/useListaHuespedes";
import { useClientesGlobal } from "@/hook/useClientesGlobal";
import { Navbar } from "@/components/Navbar";
import { Login } from "@/components/Login";
import { VistaInicio } from "@/components/VistaInicio";
import { VistaHabitaciones } from "@/components/VistaHabitaciones";
import { VistaOpciones } from "@/components/VistaOpciones";
import { CheckInModal } from "@/components/CheckInModal";
import { CheckOutModal } from "@/components/CheckOutModal";
import { HabitacionSuciaModal } from "@/components/habitacion/HabitacionSuciaModal";
import { DirectorioHabitaciones } from "@/components/DirectorioHabitaciones";
import { ListaClientesRegistrados } from "@/components/ListaClientesRegistrados";
import { ReportesFinancieros } from "@/components/ReportesFinancieros";
import { PanelCaja } from "@/components/PanelCaja";
import { HistorialCajas } from "@/components/HistorialCajas";
import { CajaChica } from "@/components/CajaChica";
import { PanelRegistrosHoy } from "@/components/PanelRegistrosHoy";
import { GestionEgresos } from "@/components/GestionEgresos";
import { VistaFinanzas } from "@/components/VistaFinanzas";
import { GestionIngresos } from "@/components/GestionIngresos";
import { GestionIngresosHabitaciones } from "@/components/GestionIngresosHabitaciones";
import { VistaReservas } from "@/components/VistaReservas";
import { VistaCentroHistorial } from "@/components/VistaCentroHistorial";
import HistorialHospedajes from "@/components/HistorialHospedajes";
import { supabase } from "@/lib/supabase";
import { EstadoEstancias } from "@/components/EstadoEstancias";
import { GestionCaja } from "@/components/GestionCaja";
import { EstadisticasHotel } from "@/components/EstadisticasHotel";

const ESTADOS_SIN_CHECKIN = new Set(["sucio", "alquiler", "admin"]);

export default function Home() {
  const [vista, setVista] = useState<
    | "inicio"
    | "habitaciones"
    | "opciones"
    | "mapa"
    | "config"
    | "clientes"
    | "caja"
    | "admin_caja"
    | "datos"
    | "historial"
    | "centrohistorial"
    | "historialhospedajes"
    | "cajachica"
    | "registros"
    | "finanzas"
    | "egresos"
    | "ingresos"
    | "ingresoshabitaciones"
    | "reservas"
    | "estadoestancias"
    | "estadisticas"
  >("inicio");
  const {
    habitacionesFiltradas,
    usuarioActivo,
    loading,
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
    habitaciones,
  } = useDashboard((hab) => {
    if (hab?.estado_actual === "O") {
      setVista("estadoestancias");
    }
  });

  const [refresh, setRefresh] = useState(0);
  const {
    huespedes,
    refrescar: refrescarHuespedes,
  } = useListaHuespedes();
  const { todosLosClientes, refrescar: refrescarClientes } =
    useClientesGlobal();

  const [cajaAbierta, setCajaAbierta] = useState(false);

  const verificarEstadoCaja = useCallback(async () => {
    if (!usuarioActivo) {
      setCajaAbierta(false);
      return;
    }
    const { data } = await supabase
      .from("cajas")
      .select("*")
      .eq("usuario_id", usuarioActivo.id)
      .eq("estado", "abierta")
      .maybeSingle();

    setCajaAbierta(!!data);
  }, [usuarioActivo]);

  const refrescarHabitacionesTodo = useCallback(async () => {
    setRefresh((k) => k + 1);
    await Promise.all([
      Promise.resolve(cargarHabitaciones()),
      Promise.resolve(refrescarHuespedes()),
      verificarEstadoCaja(),
    ]);
  }, [cargarHabitaciones, refrescarHuespedes, verificarEstadoCaja]);

  useEffect(() => {
    verificarEstadoCaja();
  }, [verificarEstadoCaja]);

  // Refresca automáticamente al volver a la pestaña si estás en habitaciones
  useEffect(() => {
    const onFocus = () => {
      if (!usuarioActivo) return;
      if (vista === "habitaciones" || vista === "mapa") {
        void refrescarHabitacionesTodo();
      }
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [usuarioActivo, vista, refrescarHabitacionesTodo]);

  if (loading) return <div className="bg-slate-900 min-h-screen" />;
  if (!usuarioActivo)
    return (
      <Login
        onLoginSuccess={(user) => {
          setUsuarioActivo(user);
          void verificarEstadoCaja();
        }}
      />
    );

  const volverHabitaciones = () => {
    setVista("habitaciones");
    void refrescarHabitacionesTodo();
  };

  const estadoHabSel = String(
    habSeleccionada?.estado_actual || "",
  )
    .trim()
    .toLowerCase();
  const limpiezaHabSel = String(
    habSeleccionada?.estado_limpieza || "",
  )
    .trim()
    .toLowerCase();
  const esGestionSinCheckIn =
    Boolean(habSeleccionada) &&
    !habSeleccionada?.hospedaje_activo &&
    (ESTADOS_SIN_CHECKIN.has(estadoHabSel) || limpiezaHabSel === "sucio");

  return (
    <main className="bg-slate-50 min-h-screen">
      <Navbar
        usuario={usuarioActivo}
        setVista={(v) => {
          if (v === "habitaciones") {
            setVerHuespedes(false);
            setSoloOcupadas(false);
          }
          setVista(v);
        }}
        onHabitacionesClick={() => {
          setVerHuespedes(false);
          setSoloOcupadas(false);
          void refrescarHabitacionesTodo();
        }}
        onEgresosClick={() => setVista("egresos")}
        onCajaClick={() => setVista("admin_caja")}
        onDatosClick={() => setVista("datos")}
        onHistorialClick={() => setVista("historial")}
        onCajaChicaClick={() => setVista("cajachica")}
        onReservasClick={() => setVista("reservas")}
        onCajaChange={() => void verificarEstadoCaja()}
      />

      <div className="p-4 sm:p-8">
        {/* 0. VISTA INICIO */}
        {vista === "inicio" && (
          <VistaInicio
            usuario={usuarioActivo}
            habitaciones={habitaciones}
            cantidadHuespedes={huespedes.length}
            cajaAbierta={cajaAbierta}
            setVista={setVista}
            onRefrescarHuespedes={refrescarHuespedes}
          />
        )}

        {/* 1. VISTA HABITACIONES (y alias "mapa") */}
        {(vista === "habitaciones" || vista === "mapa") && (
          <VistaHabitaciones
            key={`habitaciones-${refresh}`}
            habitacionesFiltradas={habitacionesFiltradas}
            clientes={todosLosClientes}
            usuarioNombre={usuarioActivo.nombre}
            cantidadHuespedes={huespedes.length}
            cajaAbierta={cajaAbierta}
            verHuespedes={verHuespedes}
            setVerHuespedes={setVerHuespedes}
            soloOcupadas={soloOcupadas}
            setSoloOcupadas={setSoloOcupadas}
            refrescarHuespedes={refrescarHuespedes}
            manejarSeleccion={manejarSeleccion}
            onConfigClick={() => setVista("config")}
            onHistorialesClick={() => setVista("centrohistorial")}
            onRegistrosClick={() => setVista("registros")}
            onReservasClick={() => setVista("reservas")}
          />
        )}

        {/* VISTA MÁS OPCIONES */}
        {vista === "opciones" && (
          <VistaOpciones
            usuario={usuarioActivo}
            setVista={setVista}
            onCajaClick={() => setVista("admin_caja")}
            onGestionCajaClick={() => setVista("caja")}
            onDatosClick={() => setVista("datos")}
            onHistorialClick={() => setVista("historial")}
            onCajaChicaClick={() => setVista("cajachica")}
            onEgresosClick={() => setVista("egresos")}
          />
        )}

        {/* 2. CONFIGURACIÓN DE HABITACIONES */}
        {vista === "config" && (
          <div className="space-y-4">
            <DirectorioHabitaciones
              habitaciones={habitaciones}
              onUpdate={() => void refrescarHabitacionesTodo()}
            />
          </div>
        )}

        {vista === "reservas" && (
          <div className="space-y-6">
            <VistaReservas />
          </div>
        )}

        {vista === "registros" && (
          <div className="space-y-6">
            <PanelRegistrosHoy />
          </div>
        )}

        {vista === "estadoestancias" && (
          <div className="space-y-6">
            <button
              onClick={volverHabitaciones}
              className="text-[10px] font-black uppercase text-slate-500 hover:text-slate-800 transition-colors"
            >
              ← Volver a Habitaciones
            </button>
            <EstadoEstancias
              hab={habSeleccionada}
              usuario={usuarioActivo}
              onClose={volverHabitaciones}
              onSuccess={() => {
                volverHabitaciones();
              }}
              onIrACheckout={() => {
                setMostrarModalOut(true);
              }}
            />
          </div>
        )}

        {/* 3. CENTRO DE HISTORIALES */}
        {vista === "centrohistorial" && (
          <div className="space-y-4">
            <button
              onClick={volverHabitaciones}
              className="flex items-center gap-2 text-slate-500 font-black uppercase text-[10px] hover:text-slate-800 transition-colors"
            >
              ← Volver a Habitaciones
            </button>
            <VistaCentroHistorial
              usuario={usuarioActivo}
              onSelect={(v) => {
                if (v === "clientes") refrescarClientes();
                setVista(v);
              }}
            />
          </div>
        )}

        {/* 4. HISTORIAL DE HOSPEDAJES */}
        {vista === "historialhospedajes" && (
          <div className="space-y-4">
            <button
              onClick={() => setVista("centrohistorial")}
              className="flex items-center gap-2 text-slate-500 font-black uppercase text-[10px] hover:text-slate-800 transition-colors"
            >
              ← Volver al Centro de Historiales
            </button>
            <HistorialHospedajes usuario={usuarioActivo} />
          </div>
        )}

        {/* 5. REGISTRO DE CLIENTES */}
        {vista === "clientes" && (
          <div className="space-y-4">
            <button
              onClick={() => setVista("centrohistorial")}
              className="flex items-center gap-2 text-slate-500 font-black uppercase text-[10px] hover:text-slate-800 transition-colors"
            >
              ← Volver al Centro de Historiales
            </button>
            <ListaClientesRegistrados clientes={todosLosClientes} />
          </div>
        )}

        {vista === "historial" && (
          <div className="space-y-4">
            <button
              onClick={volverHabitaciones}
              className="text-slate-500 font-black uppercase text-[10px] hover:text-slate-800"
            >
              ← Volver a Habitaciones
            </button>
            <HistorialCajas />
          </div>
        )}

        {/* 6. CONTROL DE CAJA Y TURNOS */}
        {/* ADMIN CAJA */}
        {vista === "admin_caja" && (
          <div className="space-y-4">
            <PanelCaja usuario={usuarioActivo} />
          </div>
        )}

        {vista === "estadisticas" && (
          <div className="p-4 sm:p-8 space-y-4">
            <button
              type="button"
              onClick={() => setVista("finanzas")}
              className="inline-flex items-center gap-2 bg-white hover:bg-slate-50 active:scale-[0.99] text-slate-800 border border-slate-300 hover:border-slate-400 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-xs transition-all cursor-pointer"
            >
              <span>Volver a Finanzas</span>
            </button>
            <EstadisticasHotel onVolver={() => setVista("finanzas")} />
          </div>
        )}
        {/* CAJA (VENTANA INTEGRADA) */}
        {vista === "caja" && (
          <div className="space-y-4">
            <GestionCaja
              usuario={usuarioActivo}
              onClose={volverHabitaciones}
              onCajaChange={() => void verificarEstadoCaja()}
              onVerPlanilla={() => setVista("admin_caja")}
            />
          </div>
        )}
        {/* Vistas de Finanzas */}
        {vista === "finanzas" && (
          <div className="p-4 sm:p-8">
            <VistaFinanzas
              usuario={usuarioActivo}
              onSelect={(v) => setVista(v)}
            />
          </div>
        )}

        {vista === "egresos" && (
          <div className="p-4 sm:p-8">
            <button
              onClick={() => setVista("finanzas")}
              className="inline-flex items-center gap-2 bg-white hover:bg-slate-50 active:scale-[0.99] text-slate-800 border border-slate-300 hover:border-slate-400 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-xs transition-all cursor-pointer"
            >
              Volver a Finanzas
            </button>
            <GestionEgresos usuarioActual={usuarioActivo} />
          </div>
        )}

        {vista === "ingresos" && (
          <div className="p-4 sm:p-8">
            <button
              onClick={() => setVista("finanzas")}
              className="inline-flex items-center gap-2 bg-white hover:bg-slate-50 active:scale-[0.99] text-slate-800 border border-slate-300 hover:border-slate-400 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-xs transition-all cursor-pointer"
            >
              Volver a Finanzas
            </button>
            <GestionIngresos usuario={usuarioActivo} />
          </div>
        )}

        {vista === "ingresoshabitaciones" && (
          <div className="space-y-4">
            <button
              onClick={() => setVista("finanzas")}
              className="inline-flex items-center gap-2 bg-white hover:bg-slate-50 active:scale-[0.99] text-slate-800 border border-slate-300 hover:border-slate-400 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-xs transition-all cursor-pointer"
            >
              Volver a Finanzas
            </button>
            <GestionIngresosHabitaciones usuarioActual={usuarioActivo} />
          </div>
        )}

        {/* 7. CAJA CHICA */}
        {vista === "cajachica" && (
          <div className="min-h-screen w-full bg-slate-50 p-6 md:p-12 animate-in fade-in duration-500">
            <div className="max-w-7xl mx-auto space-y-6">
              <CajaChica usuarioActual={usuarioActivo} />
            </div>
          </div>
        )}

        {vista === "datos" && (
          <div className="space-y-4">
            <button
              onClick={volverHabitaciones}
              className="text-slate-500 font-black uppercase text-[10px] hover:text-slate-800"
            >
              ← Volver a Habitaciones
            </button>
            <ReportesFinancieros />
          </div>
        )}
      </div>

      {/* Modales */}
      {mostrarModalIn && (
        <CheckInModal
          hab={habSeleccionada}
          usuario={usuarioActivo}
          clientesHistoricos={todosLosClientes}
          onClose={() => setMostrarModalIn(false)}
          onSuccess={() => {
            setMostrarModalIn(false);
            void refrescarHabitacionesTodo();
            refrescarClientes();
          }}
        />
      )}
      {mostrarModalOut &&
        habSeleccionada &&
        (esGestionSinCheckIn ? (
          <HabitacionSuciaModal
            hab={habSeleccionada}
            onClose={() => setMostrarModalOut(false)}
            onSuccess={() => {
              setMostrarModalOut(false);
              void refrescarHabitacionesTodo();
            }}
            onVerEstado={() => {
              setMostrarModalOut(false);
              setVista("estadoestancias");
            }}
            onEditarHabitacion={() => {
              setMostrarModalOut(false);
              setVista("config");
            }}
          />
        ) : (
          <CheckOutModal
            hab={habSeleccionada}
            onClose={() => setMostrarModalOut(false)}
            onSuccess={() => {
              setMostrarModalOut(false);
              void refrescarHabitacionesTodo();
            }}
            onVerEstado={() => {
              setMostrarModalOut(false);
              setVista("estadoestancias");
            }}
          />
        ))}
    </main>
  );
}

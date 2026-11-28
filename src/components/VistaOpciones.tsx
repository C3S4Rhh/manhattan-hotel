"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import PanelPersonal from "./PanelPersonal";
import { HistorialCambios } from "./HistorialCambios";
import { HistorialCheckInOut } from "./HistorialCheckInOut";

interface VistaOpcionesProps {
  usuario: any;
  setVista: (vista: any) => void;
  onCajaClick?: () => void;
  onGestionCajaClick?: () => void;
  onDatosClick?: () => void;
  onHistorialClick?: () => void;
  onHistorialCheckInOutClick?: () => void;
  onCajaChicaClick?: () => void;
  onEgresosClick?: () => void;
  onCajaChange?: () => void;
}

interface OpcionItem {
  id: string;
  icono: string;
  titulo: string;
  descripcion: string;
  visible: boolean;
  onClick: () => void;
}

function CambiarPasswordModal({ onClose }: { onClose: () => void }) {
  const [password, setPassword] = useState("");
  const [cargando, setCargando] = useState(false);

  const handleUpdate = async () => {
    setCargando(true);
    const { error } = await supabase.auth.updateUser({ password });
    if (error) alert("Error: " + error.message);
    else {
      alert("Contraseña actualizada correctamente");
      onClose();
    }
    setCargando(false);
  };

  return (
    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-[200] flex items-center justify-center p-4">
      <div className="bg-white p-6 sm:p-8 rounded-[2rem] w-full max-w-sm shadow-2xl">
        <h3 className="font-black text-lg sm:text-xl mb-4 uppercase tracking-tighter">
          Cambiar mi contraseña
        </h3>
        <input
          type="password"
          placeholder="Nueva contraseña"
          className="w-full p-3 sm:p-4 bg-slate-100 rounded-2xl mb-4 font-bold outline-none border-2 border-slate-100 focus:border-blue-500 text-sm"
          onChange={(e) => setPassword(e.target.value)}
        />
        <div className="flex gap-2">
          <button
            onClick={onClose}
            className="flex-1 p-3 text-slate-400 font-black uppercase text-[10px]"
          >
            Cancelar
          </button>
          <button
            onClick={handleUpdate}
            disabled={cargando}
            className="flex-1 bg-blue-600 text-white rounded-xl p-3 font-black uppercase text-[10px]"
          >
            {cargando ? "Guardando..." : "Cambiar Clave"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function VistaOpciones({
  usuario,
  setVista,
  onCajaClick,
  onGestionCajaClick,
  onDatosClick,
  onHistorialClick,
  onHistorialCheckInOutClick,
  onCajaChicaClick,
  onEgresosClick,
}: VistaOpcionesProps) {
  const [verUsuarios, setVerUsuarios] = useState(false);
  const [verCambiarPass, setVerCambiarPass] = useState(false);
  const [verHistorial, setVerHistorial] = useState(false);
  const [verHistorialCheckInOut, setVerHistorialCheckInOut] = useState(false);

  const esAdmin = usuario?.rol === "administrador";
  const esAutorizado = [
    "administrador",
    "subadministrador",
    "responsable",
  ].includes(usuario?.rol);
  const puedeGestionarCaja = [
    "administrador",
    "subadministrador",
    "responsable",
  ].includes(usuario?.rol);

  const opciones: OpcionItem[] = [
    {
      id: "inicio",
      icono: "🏠",
      titulo: "Inicio",
      descripcion: "Resumen general de recepción y actividad del día.",
      visible: true,
      onClick: () => setVista("inicio"),
    },
    {
      id: "habitaciones",
      icono: "🏨",
      titulo: "Habitaciones",
      descripcion: "Mapa de habitaciones, disponibilidad, limpieza y reservas.",
      visible: true,
      onClick: () => setVista("habitaciones"),
    },
    {
      id: "historial-checkin-checkout",
      icono: "🛎️",
      titulo: "Historial Check-In / Check-Out",
      descripcion:
        "Ingresos y salidas por habitación, huésped, pagos y recepcionista.",
      visible: true,
      onClick: () => {
        if (onHistorialCheckInOutClick) onHistorialCheckInOutClick();
        else setVerHistorialCheckInOut(true);
      },
    },
    {
      id: "finanzas",
      icono: "📊",
      titulo: "Finanzas",
      descripcion: "Balance consolidado, ingresos y control financiero.",
      visible: esAutorizado,
      onClick: () => setVista("finanzas"),
    },
    {
      id: "admin-caja",
      icono: "💼",
      titulo: "Admin caja",
      descripcion: "Movimientos y correcciones registrados en esta caja.",
      visible: esAutorizado,
      onClick: () => {
        if (onCajaClick) onCajaClick();
        else setVista("admin_caja");
      },
    },
    {
      id: "caja-chica",
      icono: "💰",
      titulo: "Caja chica",
      descripcion: "Fondo, entregas, gastos y devoluciones.",
      visible: esAutorizado,
      onClick: () => {
        if (onCajaChicaClick) onCajaChicaClick();
        else setVista("cajachica");
      },
    },
    {
      id: "datos",
      icono: "📈",
      titulo: "Datos",
      descripcion: "Resumen e informes de caja por periodo.",
      visible: esAutorizado,
      onClick: () => {
        if (onDatosClick) onDatosClick();
        else setVista("datos");
      },
    },
    {
      id: "caja",
      icono: "🧾",
      titulo: "Caja",
      descripcion: "Apertura, cierre y gestión operativa de la caja actual.",
      visible: puedeGestionarCaja,
      onClick: () => {
        if (onGestionCajaClick) onGestionCajaClick();
        else setVista("caja");
      },
    },
    {
      id: "historial-caja",
      icono: "📜",
      titulo: "Historial caja",
      descripcion: "Cierres y movimientos anteriores.",
      visible: esAutorizado,
      onClick: () => {
        if (onHistorialClick) onHistorialClick();
        else setVista("historial");
      },
    },
    {
      id: "cambios-hab",
      icono: "🔄",
      titulo: "Cambios de habitación",
      descripcion: "Traslados registrados en estancias.",
      visible: esAutorizado,
      onClick: () => setVerHistorial(true),
    },
    {
      id: "personal",
      icono: "👥",
      titulo: "Personal",
      descripcion: "Estado del hotel, control de caja y usuarios.",
      visible: esAdmin,
      onClick: () => setVerUsuarios(true),
    },
    {
      id: "egresos",
      icono: "💸",
      titulo: "Egresos",
      descripcion: "Registro y control de salidas y gastos operativos.",
      visible: esAutorizado,
      onClick: () => {
        if (onEgresosClick) onEgresosClick();
        else setVista("egresos");
      },
    },
    {
      id: "cambiar-clave",
      icono: "🔑",
      titulo: "Cambiar contraseña",
      descripcion: "Actualiza tu clave de acceso de forma segura.",
      visible: true,
      onClick: () => setVerCambiarPass(true),
    },
  ];

  const opcionesVisibles = opciones.filter((op) => op.visible);

  return (
    <>
      <section className="max-w-7xl mx-auto px-4 sm:px-8 py-6 sm:py-8">
        <div className="mb-6 sm:mb-8">
          <p className="text-[11px] font-black uppercase tracking-[0.18em] text-slate-400">
            CONSULTAS Y CONTROL
          </p>
          <h1 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight uppercase mt-1">
            MÁS OPCIONES
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Accede a las herramientas de administración y a los historiales del
            hotel.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {opcionesVisibles.map((op) => (
            <button
              key={op.id}
              type="button"
              onClick={op.onClick}
              className="w-full text-left bg-white hover:bg-slate-50/90 border border-slate-200/90 hover:border-slate-300 rounded-2xl px-6 py-5 shadow-xs hover:shadow-md transition-all duration-200 group cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <span className="text-base leading-none" aria-hidden="true">
                  {op.icono}
                </span>
                <h2 className="text-base font-extrabold text-slate-900 group-hover:text-blue-600 transition-colors">
                  {op.titulo}
                </h2>
              </div>
              <p className="text-sm text-slate-500 mt-1.5 leading-snug">
                {op.descripcion}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* Modal Historial de Check-In y  Check-Out */}
      {verHistorialCheckInOut && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-[100] flex items-center justify-center p-3 sm:p-6">
          <div className="w-full max-w-6xl relative max-h-[92vh] overflow-y-auto rounded-[2rem] bg-slate-100 shadow-2xl">
            <button
              type="button"
              onClick={() => setVerHistorialCheckInOut(false)}
              className="fixed sm:absolute top-4 right-4 sm:top-6 sm:right-6 z-20 bg-rose-500 text-white w-9 h-9 rounded-full font-black text-sm hover:scale-110 transition-all shadow-lg flex items-center justify-center"
            >
              ✕
            </button>
            <HistorialCheckInOut
              usuario={usuario}
              onVolverHabitaciones={() => {
                setVerHistorialCheckInOut(false);
                setVista("habitaciones");
              }}
            />
          </div>
        </div>
      )}

      {/* Modal Historial de Cambios */}
      {verHistorial && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-[100] flex items-center justify-center p-4 sm:p-6">
          <div className="w-full max-w-3xl relative max-h-[90vh] overflow-y-auto rounded-[2rem] sm:rounded-[2.5rem] bg-white p-6 sm:p-8 shadow-2xl">
            <button
              onClick={() => setVerHistorial(false)}
              className="absolute top-4 right-4 sm:top-6 sm:right-8 bg-rose-500 text-white w-9 h-9 sm:w-10 sm:h-10 rounded-full font-black text-sm hover:scale-110 transition-all shadow-lg flex items-center justify-center"
            >
              ✕
            </button>
            <HistorialCambios />
          </div>
        </div>
      )}

      {/* Modal Personal */}
      {verUsuarios && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-[100] flex items-center justify-center p-4 sm:p-6">
          <div className="w-full max-w-5xl relative max-h-[90vh] overflow-y-auto rounded-[2rem] sm:rounded-[2.5rem] bg-white p-4 sm:p-6 shadow-2xl">
            <button
              onClick={() => setVerUsuarios(false)}
              className="absolute top-4 right-4 sm:top-6 sm:right-8 z-10 bg-rose-500 text-white w-9 h-9 sm:w-10 sm:h-10 rounded-full font-black text-sm hover:scale-110 transition-all shadow-lg flex items-center justify-center"
            >
              ✕
            </button>
            <PanelPersonal />
          </div>
        </div>
      )}

      {/* Modal Cambiar Password */}
      {verCambiarPass && (
        <CambiarPasswordModal onClose={() => setVerCambiarPass(false)} />
      )}
    </>
  );
}

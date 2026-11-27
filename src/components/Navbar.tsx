"use client";
import { useState } from "react";
import { authService } from "@/services/auth";
import { supabase } from "@/lib/supabase";

interface Props {
  usuario: any;
  setVista: (vista: any) => void;
  onCajaClick?: () => void;
  onDatosClick?: () => void;
  onHistorialClick?: () => void;
  onCajaChicaClick?: () => void;
  onEgresosClick?: () => void;
  onReservasClick: () => void;
  onCajaChange?: () => void;
}

function CambiarPasswordModal({ onClose }: { onClose: () => void }) {
  const [password, setPassword] = useState("");
  const [cargando, setCargando] = useState(false);

  const handleUpdate = async () => {
    setCargando(true);
    const { error } = await supabase.auth.updateUser({ password: password });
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

export function Navbar({
  usuario,
  setVista,
  onCajaClick,
  onCajaChicaClick,
  onReservasClick,
}: Props) {
  const [verCambiarPass, setVerCambiarPass] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  const handleLogout = () => {
    authService.logout();
    window.location.reload();
  };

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

  const botonesNavegacion = (
    <>
      <button
        onClick={() => {
          setVista("inicio");
          setIsOpen(false);
        }}
        className="bg-sky-500/10 hover:bg-sky-600 text-sky-400 hover:text-white px-3 py-2 rounded-xl text-[10px] font-black transition-all border border-sky-500/20 uppercase tracking-wider whitespace-nowrap"
      >
        🏠 Inicio
      </button>
      <button
        onClick={() => {
          setVista("habitaciones");
          setIsOpen(false);
        }}
        className="bg-teal-500/10 hover:bg-teal-600 text-teal-400 hover:text-white px-3 py-2 rounded-xl text-[10px] font-black transition-all border border-teal-500/20 uppercase tracking-wider whitespace-nowrap"
      >
        🏨 Habitaciones
      </button>
      {esAutorizado && (
        <button
          onClick={() => {
            setVista("finanzas");
            setIsOpen(false);
          }}
          className="bg-rose-500/10 hover:bg-rose-600 text-rose-400 hover:text-white px-3 py-2 rounded-xl text-[10px] font-black transition-all border border-rose-500/20 uppercase tracking-wider whitespace-nowrap"
        >
          📊 Finanzas
        </button>
      )}
      {esAutorizado && (
        <button
          onClick={() => {
            if (onCajaClick) onCajaClick();
            setIsOpen(false);
          }}
          className="bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white px-3 py-2 rounded-xl text-[10px] font-black transition-all border border-slate-700 uppercase tracking-wider whitespace-nowrap"
        >
          💼 Admin Caja
        </button>
      )}
      {esAutorizado && (
        <button
          onClick={() => {
            if (onCajaChicaClick) onCajaChicaClick();
            setIsOpen(false);
          }}
          className="bg-indigo-500/10 hover:bg-indigo-600 text-indigo-400 hover:text-white px-3 py-2 rounded-xl text-[10px] font-black transition-all border border-indigo-500/20 uppercase tracking-wider whitespace-nowrap"
        >
          💰 Caja Chica
        </button>
      )}
      {puedeGestionarCaja && (
        <button
          onClick={() => {
            setVista("caja");
            setIsOpen(false);
          }}
          className="bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white px-3 py-2 rounded-xl text-[10px] font-black transition-all border border-slate-700 uppercase tracking-wider whitespace-nowrap"
        >
          💼 Caja
        </button>
      )}
      {/* Botón exclusivo para  Reservas */}
      <button
        onClick={onReservasClick}
        className="bg-teal-500/10 hover:bg-teal-600 text-teal-400 hover:text-white px-3 py-2 rounded-xl text-[10px] font-black transition-all border border-teal-500/20 uppercase tracking-wider whitespace-nowrap"
      >
        🗓️ Reservas
      </button>
      <button
        onClick={() => {
          setVista("opciones");
          setIsOpen(false);
        }}
        className="bg-cyan-500/10 hover:bg-cyan-600 text-cyan-400 hover:text-white px-3 py-2 rounded-xl text-[10px] font-black transition-all border border-cyan-500/20 uppercase tracking-wider whitespace-nowrap"
      >
        ☷ Opciones
      </button>
    </>
  );

  return (
    <>
      <nav className="bg-slate-900 text-white py-3 px-4 sm:px-8 relative sticky top-0 z-50 shadow-2xl">
        {/* Fila superior: Logo + Usuario + Cerrar Turno (y Menú solo en móvil) */}
        <div className="flex justify-between items-center gap-3">
          <div className="flex items-center gap-3 shrink-0">
            <div className="bg-blue-600 p-2 rounded-lg rotate-3">
              <span className="text-lg sm:text-xl font-black italic">M</span>
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-black tracking-tighter leading-none uppercase">
                Manhattan
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Botón Menú solo en móvil/ pantallas menores a lg */}
            <button
              onClick={() => setIsOpen(!isOpen)}
              className="lg:hidden bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-2 rounded-xl text-xs font-black transition-all border border-slate-700 flex items-center gap-1.5"
              title="Mostrar/Ocultar opciones"
            >
              <span>{isOpen ? "✕" : "☰"}</span>
              <span className="text-[10px] uppercase hidden sm:inline">
                {isOpen ? "Cerrar" : "Menú"}
              </span>
            </button>

            {/* Información del Usuario */}
            <div className="text-right border-r border-slate-700 pr-3 sm:pr-4 hidden md:block">
              <p className="text-[9px] text-slate-500 font-bold uppercase tracking-tighter">
                {usuario?.rol || "Operador"}
              </p>
              <div className="flex items-center gap-2 justify-end">
                <button
                  onClick={() => setVerCambiarPass(true)}
                  className="hover:text-blue-400 transition-colors"
                  title="Cambiar Contraseña"
                >
                  🔑
                </button>
                <p className="text-xs font-bold text-blue-100 whitespace-nowrap">
                  {usuario?.nombre}
                </p>
              </div>
            </div>

            {/* Botón Cerrar  Turno */}
            <button
              onClick={handleLogout}
              className="bg-rose-500/10 hover:bg-rose-500 text-rose-500 hover:text-white px-3 sm:px-4 py-2 rounded-xl text-[10px] font-black transition-all border border-rose-500/20 uppercase whitespace-nowrap"
            >
              Cerrar Turno
            </button>
          </div>
        </div>

        {/* Fila inferior en escritorio (lg+): siempre visible debajo de la barra principal */}
        <div className="hidden lg:flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-slate-800">
          {botonesNavegacion}
        </div>

        {/* Menú desplegable solo en móvil / pantallas menores a lg */}
        <div
          className={`lg:hidden transition-all duration-300 ease-in-out overflow-hidden ${
            isOpen
              ? "max-h-[500px] opacity-100 mt-3 pt-3 border-t border-slate-800"
              : "max-h-0 opacity-0 pointer-events-none"
          }`}
        >
          <div className="flex flex-wrap items-center gap-2 pb-1">
            {botonesNavegacion}
          </div>
        </div>
      </nav>

      {/* Modal Cambiar Password */}
      {verCambiarPass && (
        <CambiarPasswordModal onClose={() => setVerCambiarPass(false)} />
      )}
    </>
  );
}

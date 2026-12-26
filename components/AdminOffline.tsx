import React from "react";

/** Lo que se ve en /admin si la base no contesta: sin ella no hay sesión ni datos que cargar. */
const AdminOffline: React.FC<{ onBack: () => void }> = ({ onBack }) => (
  <div className="min-h-screen bg-black p-4 flex items-center justify-center">
    <div className="max-w-md w-full bg-black border border-zinc-800 p-8 text-center">
      <h1 className="text-2xl font-light text-white mb-6 uppercase tracking-widest">
        Panel de Administración
      </h1>
      <p className="text-zinc-400 text-sm font-light leading-relaxed">
        El panel no se puede abrir porque la base de datos no responde. El sitio
        sigue funcionando y los pedidos llegan por WhatsApp.
      </p>
      <button
        onClick={onBack}
        className="w-full mt-8 bg-white text-black py-3 uppercase tracking-widest text-sm font-medium hover:bg-zinc-200 transition-colors"
      >
        ← Volver al Inicio
      </button>
    </div>
  </div>
);

export default AdminOffline;

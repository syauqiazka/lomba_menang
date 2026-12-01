export default function Loading() {
  return (
    <div
      role="status"
      aria-label="Menyiapkan halaman"
      className="min-h-screen bg-gradient-to-br from-[#081d29] via-[#0f3548] to-[#165b70] text-white flex items-center justify-center p-6"
    >
      <div className="w-full max-w-sm rounded-3xl border border-sky-200/20 bg-[#092230]/75 backdrop-blur-xl p-6 text-center space-y-4 shadow-[0_24px_60px_rgba(7,25,36,0.45)]">
        <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 font-mono text-[11px] uppercase tracking-wider text-sky-100">
          <span className="h-2 w-2 rounded-full bg-[#f5b731] animate-pulse" aria-hidden="true" />
          Transparansi Bantuan Bencana
        </div>

        <p className="font-display font-semibold text-lg text-white">
          Menyiapkan halaman…
        </p>

        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
          <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-[#38bdf8] via-[#f5b731] to-[#38bdf8] animate-nav-shimmer" />
        </div>
      </div>
    </div>
  );
}

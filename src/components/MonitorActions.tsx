"use client";

import { useState } from "react";
import Link from "next/link";
import type { MonitorListItem } from "./lib";

interface MonitorActionsProps {
  monitor: Pick<MonitorListItem, "id" | "isPaused" | "status">;
  onChanged?: () => void;
}

/** Action buttons used by the overview table: run, pause/resume, edit, delete. */
export default function MonitorActions({ monitor, onChanged }: MonitorActionsProps) {
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    try {
      await fetch(`/api/monitors/${monitor.id}/check`, { method: "POST" });
      onChanged?.();
    } finally {
      setBusy(false);
    }
  };

  const togglePause = async () => {
    setBusy(true);
    try {
      await fetch(`/api/monitors/${monitor.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPaused: !monitor.isPaused }),
      });
      onChanged?.();
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(`¿Eliminar el monitor "${monitor.id}"? Esta acción no se puede deshacer.`)) return;
    setBusy(true);
    try {
      await fetch(`/api/monitors/${monitor.id}`, { method: "DELETE" });
      onChanged?.();
    } finally {
      setBusy(false);
    }
  };

  const btn =
    "pp-btn rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs text-[#e6e8ef] hover:border-indigo-500/50 hover:bg-indigo-500/10 disabled:opacity-50 disabled:cursor-not-allowed";

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button type="button" className={btn} onClick={run} disabled={busy}>
        Ejecutar ahora
      </button>
      <button type="button" className={btn} onClick={togglePause} disabled={busy}>
        {monitor.isPaused ? "Reanudar" : "Pausar"}
      </button>
      <Link
        href={`/monitors/${monitor.id}`}
        className={`${btn} inline-flex items-center`}
        aria-label={`Editar monitor ${monitor.id}`}
      >
        Editar
      </Link>
      <button
        type="button"
        className={`${btn} text-bad hover:border-bad/50 hover:bg-bad/10`}
        onClick={remove}
        disabled={busy}
      >
        Eliminar
      </button>
    </div>
  );
}

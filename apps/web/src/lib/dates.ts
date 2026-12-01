/**
 * Formatea una fecha calendario ISO (`YYYY-MM-DD` o timestamp ISO) a `dd/mm/yyyy`
 * sin conversión de zona horaria (evita desfases de -1 día en UTC-5).
 */
export function formatDateDisplay(
  isoDate: string | null | undefined,
  fallback = '—',
): string {
  if (!isoDate) return fallback;
  const trimmed = isoDate.trim();
  if (!trimmed) return fallback;

  const datePart = trimmed.slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart);
  if (!match) return trimmed;

  const [, year, month, day] = match;
  if (!year || !month || !day) return trimmed;

  // Usa Temporal.PlainDate cuando está disponible nativamente para validar la fecha calendario
  const globalWithTemporal = globalThis as typeof globalThis & {
    Temporal?: {
      PlainDate?: {
        from: (iso: string) => { year: number; month: number; day: number };
      };
    };
  };

  if (globalWithTemporal.Temporal?.PlainDate) {
    try {
      const plain = globalWithTemporal.Temporal.PlainDate.from(datePart);
      return `${String(plain.day).padStart(2, '0')}/${String(plain.month).padStart(2, '0')}/${String(plain.year).padStart(4, '0')}`;
    } catch {
      return `${day}/${month}/${year}`;
    }
  }

  return `${day}/${month}/${year}`;
}

/**
 * Devuelve la fecha local actual en formato ISO `YYYY-MM-DD` (requerido por `<input type="date">`).
 */
export function todayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Devuelve una fecha local desplazada `days` días en formato ISO `YYYY-MM-DD`.
 */
export function addDaysIsoDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

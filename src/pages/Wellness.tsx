import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { useAuth } from "../context/AuthContext";
import { toISODate, addDays, formatFRDate } from "../lib/dates";
import { ScaleInput } from "../components/questionnaire/Fields";
import PerfChart from "../components/dashboard/PerfChart";
import type { WellnessLog } from "../types/database";
import type { PerformancePoint } from "../types/views";

type CriterionKey = "sleep_quality" | "energy" | "soreness" | "stress" | "mood" | "nutrition";

const CRITERIA: { key: CriterionKey; label: string }[] = [
  { key: "sleep_quality", label: "Qualité du sommeil" },
  { key: "energy", label: "Énergie / fatigue" },
  { key: "soreness", label: "Douleurs musculaires" },
  { key: "stress", label: "Stress" },
  { key: "mood", label: "Humeur" },
  { key: "nutrition", label: "Alimentation (hier)" },
];

type FormState = Record<CriterionKey, string> & { sleep_hours: string };

function defaultForm(): FormState {
  return {
    sleep_hours: "8",
    sleep_quality: "3",
    energy: "3",
    soreness: "3",
    stress: "3",
    mood: "3",
    nutrition: "3",
  };
}

export default function Wellness() {
  const { profile } = useAuth();
  const athleteId = profile!.id;
  const today = toISODate(new Date());

  const [form, setForm] = useState<FormState>(defaultForm());
  const [todayEntry, setTodayEntry] = useState<WellnessLog | null>(null);
  const [history, setHistory] = useState<WellnessLog[]>([]);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    const windowStart = toISODate(addDays(new Date(), -30));
    const { data } = await supabase
      .from("wellness_logs")
      .select("*")
      .eq("athlete_id", athleteId)
      .gte("date", windowStart)
      .order("date");
    const rows = (data as WellnessLog[]) ?? [];
    setHistory(rows);
    const todayRow = rows.find((r) => r.date === today) ?? null;
    setTodayEntry(todayRow);
    if (todayRow) {
      setForm({
        sleep_hours: todayRow.sleep_hours?.toString() ?? "8",
        sleep_quality: String(todayRow.sleep_quality),
        energy: String(todayRow.energy),
        soreness: String(todayRow.soreness),
        stress: String(todayRow.stress),
        mood: String(todayRow.mood),
        nutrition: String(todayRow.nutrition),
      });
    }
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [athleteId]);

  async function handleSave() {
    setSaving(true);
    await supabase.from("wellness_logs").upsert(
      {
        athlete_id: athleteId,
        date: today,
        sleep_hours: form.sleep_hours ? Number(form.sleep_hours) : null,
        sleep_quality: Number(form.sleep_quality),
        energy: Number(form.energy),
        soreness: Number(form.soreness),
        stress: Number(form.stress),
        mood: Number(form.mood),
        nutrition: Number(form.nutrition),
      },
      { onConflict: "athlete_id,date" },
    );
    setSaving(false);
    setEditing(false);
    load();
  }

  const totalToday = CRITERIA.reduce((sum, c) => sum + Number(form[c.key] || 0), 0);

  const chartPoints: PerformancePoint[] = history.map((r) => ({
    id: r.id,
    date: r.date,
    value_kg: r.sleep_quality + r.energy + r.soreness + r.stress + r.mood + r.nutrition,
  }));

  const showForm = editing || !todayEntry;

  return (
    <div className="flex flex-col gap-4 pb-6">
      <h1 className="text-xl font-semibold text-gray-900">Mon wellness</h1>

      {loading && <p className="text-sm text-gray-400">Chargement...</p>}

      {!loading && (
        <div className="bg-white rounded-2xl shadow-sm p-5">
          {!showForm && todayEntry ? (
            <>
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-medium text-gray-700">
                  Wellness du jour enregistré — score {totalToday}/30
                </span>
                <button onClick={() => setEditing(true)} className="text-sm text-toec-green-dark hover:underline shrink-0">
                  Modifier
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {CRITERIA.map((c) => (
                  <div key={c.key} className="text-sm text-gray-600">
                    {c.label} : <span className="font-medium text-gray-800">{form[c.key]}/5</span>
                  </div>
                ))}
              </div>
              {todayEntry.sleep_hours !== null && (
                <p className="text-sm text-gray-600 mt-2">Sommeil : {todayEntry.sleep_hours} h</p>
              )}
            </>
          ) : (
            <>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Heures de sommeil (approx.)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="14"
                  value={form.sleep_hours}
                  onChange={(e) => setForm((f) => ({ ...f, sleep_hours: e.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-toec-green"
                />
              </div>

              {CRITERIA.map((c) => (
                <ScaleInput
                  key={c.key}
                  label={c.label}
                  value={form[c.key]}
                  min={1}
                  max={5}
                  onChange={(v) => setForm((f) => ({ ...f, [c.key]: v }))}
                />
              ))}

              <p className="text-sm text-gray-500 mb-2">Score du jour : {totalToday}/30</p>

              <button
                onClick={handleSave}
                disabled={saving}
                className="w-full bg-toec-green hover:bg-toec-green-dark text-white font-medium rounded-lg py-2 disabled:opacity-60"
              >
                {saving ? "Enregistrement..." : "Enregistrer"}
              </button>
            </>
          )}
        </div>
      )}

      {!loading && history.length > 0 && (
        <div className="bg-white rounded-2xl shadow-sm p-5">
          <h2 className="text-sm font-semibold text-gray-700 mb-2">Tendance (30 derniers jours)</h2>
          <PerfChart points={chartPoints} unit="pts" />
          <p className="text-xs text-gray-400 mt-1">
            Dernière saisie : {formatFRDate(history[history.length - 1].date)}
          </p>
        </div>
      )}
    </div>
  );
}

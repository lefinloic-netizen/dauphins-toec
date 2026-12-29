import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { startOfWeek, addDays, toISODate, formatFRDate } from "../lib/dates";

interface SessionStub {
  id: string;
  name: string;
  date: string;
}

export default function WeeklyResponseRate({ athleteId, groupIds }: { athleteId: string; groupIds: string[] }) {
  const [sessions, setSessions] = useState<SessionStub[]>([]);
  const [respondedIds, setRespondedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const groupIdsKey = groupIds.join(",");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      if (groupIds.length === 0) {
        setSessions([]);
        setRespondedIds(new Set());
        setLoading(false);
        return;
      }
      const weekStart = startOfWeek(new Date());
      const start = toISODate(weekStart);
      const end = toISODate(addDays(weekStart, 6));
      const { data: sessionsData } = await supabase
        .from("sessions")
        .select("id, name, date")
        .eq("is_template", false)
        .in("group_id", groupIds)
        .gte("date", start)
        .lte("date", end)
        .order("date");
      const sessionList = (sessionsData as SessionStub[]) ?? [];
      if (cancelled) return;
      setSessions(sessionList);

      if (sessionList.length > 0) {
        const { data: notesData } = await supabase
          .from("session_athlete_notes")
          .select("session_id")
          .eq("athlete_id", athleteId)
          .in(
            "session_id",
            sessionList.map((s) => s.id),
          );
        if (cancelled) return;
        setRespondedIds(new Set(((notesData as { session_id: string }[]) ?? []).map((n) => n.session_id)));
      } else {
        setRespondedIds(new Set());
      }
      setLoading(false);
    }
    load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [athleteId, groupIdsKey]);

  if (loading) return <p className="text-sm text-gray-400">Chargement...</p>;
  if (sessions.length === 0) return <p className="text-sm text-gray-400">Aucune séance prévue cette semaine.</p>;

  const respondedCount = sessions.filter((s) => respondedIds.has(s.id)).length;
  const missing = sessions.filter((s) => !respondedIds.has(s.id));
  const pct = Math.round((respondedCount / sessions.length) * 100);

  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-sm font-medium text-gray-700">
          {respondedCount}/{sessions.length} séance{sessions.length > 1 ? "s" : ""} renseignée
          {respondedCount > 1 ? "s" : ""} cette semaine
        </span>
        <span className="text-sm font-semibold text-toec-green-dark shrink-0">{pct}%</span>
      </div>
      <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
        <div className="h-full bg-toec-green transition-all" style={{ width: `${pct}%` }} />
      </div>
      {missing.length > 0 && (
        <p className="text-xs text-gray-400 mt-1.5">
          À compléter : {missing.map((s) => `${s.name} (${formatFRDate(s.date)})`).join(", ")}
        </p>
      )}
    </div>
  );
}

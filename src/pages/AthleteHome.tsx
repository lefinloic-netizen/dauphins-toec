import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";
import { useAuth } from "../context/AuthContext";
import { calcAge } from "../lib/age";
import { addDays, toISODate } from "../lib/dates";
import type { Athlete } from "../types/database";
import type { AthleteTagRow } from "../types/views";
import AthleteSessionList, { type SessionWithWarmup } from "../components/athlete/AthleteSessionList";
import WeightTracker from "../components/athlete/WeightTracker";
import WeeklyResponseRate from "../components/WeeklyResponseRate";

const tagStyles: Record<string, string> = {
  fort: "bg-green-100 text-green-800",
  faible: "bg-red-100 text-red-800",
  a_travailler: "bg-orange-100 text-orange-800",
};

const tagTitles: Record<string, string> = {
  fort: "Points forts",
  faible: "Points faibles",
  a_travailler: "À travailler",
};

const slotLabels: Record<string, string> = { matin: "Matin", apres_midi: "Après-midi", soir: "Soir" };

export default function AthleteHome() {
  const { profile } = useAuth();
  const athleteId = profile!.id;

  const [athlete, setAthlete] = useState<Athlete | null>(null);
  const [groupBadges, setGroupBadges] = useState<{ id: string; name: string; color: string }[]>([]);
  const [tags, setTags] = useState<AthleteTagRow[]>([]);
  const [upcoming, setUpcoming] = useState<SessionWithWarmup[]>([]);
  const [wellnessDoneToday, setWellnessDoneToday] = useState(true);

  async function loadAll() {
    const { data: athleteData } = await supabase.from("athletes").select("*").eq("id", athleteId).single();
    setAthlete((athleteData as Athlete) ?? null);

    const { data: groupsData } = await supabase
      .from("athlete_groups")
      .select("group:groups(id, name, color)")
      .eq("athlete_id", athleteId);
    const groupsList = ((groupsData as unknown as { group: { id: string; name: string; color: string } }[]) ?? []).map(
      (g) => g.group,
    );
    setGroupBadges(groupsList);

    const { data: tagsData } = await supabase
      .from("athlete_tags")
      .select("id, athlete_id, type, label, source")
      .eq("athlete_id", athleteId);
    setTags((tagsData as AthleteTagRow[]) ?? []);

    const { data: wellnessData } = await supabase
      .from("wellness_logs")
      .select("id")
      .eq("athlete_id", athleteId)
      .eq("date", toISODate(new Date()))
      .maybeSingle();
    setWellnessDoneToday(!!wellnessData);

    if (groupsList.length > 0) {
      const groupIds = groupsList.map((g) => g.id);
      const windowStart = toISODate(addDays(new Date(), -7));
      const { data: sessionsData } = await supabase
        .from("sessions")
        .select("id, name, date, duration_minutes, time_slot, is_template, warmup_text, group:groups(id, name, color)")
        .eq("is_template", false)
        .in("group_id", groupIds)
        .gte("date", windowStart)
        .order("date", { ascending: false })
        .limit(15);
      setUpcoming((sessionsData as unknown as SessionWithWarmup[]) ?? []);
    }
  }

  useEffect(() => {
    loadAll();
  }, [athleteId]);

  const age = calcAge(athlete?.birth_date ?? null);
  const todayIso = toISODate(new Date());
  const todaySession = upcoming.find((s) => s.date === todayIso);
  const isWellnessDay = new Date().getDay() !== 0; // pas de rappel le dimanche

  return (
    <div className="flex flex-col gap-4 pb-6">
      <div>
        <h1 className="text-xl font-semibold text-gray-900">Bonjour {profile!.first_name} 👋</h1>
        <div className="flex flex-wrap gap-1.5 mt-1.5">
          {groupBadges.map((g) => (
            <span key={g.id} className="text-xs font-medium text-white rounded-full px-2 py-0.5" style={{ backgroundColor: g.color }}>
              {g.name}
            </span>
          ))}
        </div>
      </div>

      {isWellnessDay && !wellnessDoneToday && (
        <Link
          to="/wellness"
          className="bg-orange-50 border border-orange-200 text-orange-800 rounded-2xl shadow-sm p-4 flex items-center justify-between gap-2 hover:bg-orange-100 transition-colors"
        >
          <span className="text-sm font-medium">📝 N'oublie pas de remplir ton wellness du matin</span>
          <span className="text-sm font-semibold shrink-0">→</span>
        </Link>
      )}

      <div className="bg-toec-green text-white rounded-2xl shadow-sm p-5">
        <div className="text-xs font-medium uppercase tracking-wide opacity-80 mb-1">Aujourd'hui</div>
        {todaySession ? (
          <>
            <div className="text-lg font-semibold">{todaySession.name}</div>
            <div className="text-sm opacity-90">
              {todaySession.group?.name ?? "Sans groupe"} · {slotLabels[todaySession.time_slot ?? "matin"]}
              {todaySession.duration_minutes ? ` · ${todaySession.duration_minutes} min` : ""}
            </div>
          </>
        ) : (
          <p className="text-sm opacity-90">Pas de séance prévue aujourd'hui.</p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Link
          to="/protocole"
          className="bg-white rounded-2xl shadow-sm p-4 flex flex-col items-center justify-center text-center text-toec-green-dark font-medium hover:bg-toec-green-light transition-colors"
        >
          <span>📋</span>
          <span className="text-sm">Mon protocole</span>
        </Link>
        <Link
          to="/protocoles"
          className="bg-white rounded-2xl shadow-sm p-4 flex flex-col items-center justify-center text-center text-toec-green-dark font-medium hover:bg-toec-green-light transition-colors"
        >
          <span>🎥</span>
          <span className="text-sm">Échauffements & renfo</span>
        </Link>
      </div>

      <div className="bg-white rounded-2xl shadow-sm p-5">
        <div className="grid grid-cols-3 gap-3 text-center">
          <div>
            <div className="text-xs text-gray-400">Âge</div>
            <div className="font-semibold text-gray-800">{age !== null ? `${age} ans` : "—"}</div>
          </div>
          <div>
            <div className="text-xs text-gray-400">Poids</div>
            <div className="font-semibold text-gray-800">{athlete?.weight_kg ? `${athlete.weight_kg} kg` : "—"}</div>
          </div>
          <div>
            <div className="text-xs text-gray-400">Taille</div>
            <div className="font-semibold text-gray-800">{athlete?.height_cm ? `${athlete.height_cm} cm` : "—"}</div>
          </div>
        </div>
      </div>

      <WeightTracker athleteId={athleteId} />

      <div className="bg-white rounded-2xl shadow-sm p-5">
        <WeeklyResponseRate athleteId={athleteId} groupIds={groupBadges.map((g) => g.id)} />
      </div>

      <div className="bg-white rounded-2xl shadow-sm p-5 flex flex-col gap-3">
        {(["fort", "faible", "a_travailler"] as const).map((type) => (
          <div key={type}>
            <h3 className="text-sm font-semibold text-gray-700 mb-1.5">{tagTitles[type]}</h3>
            <div className="flex flex-wrap gap-1.5">
              {tags.filter((t) => t.type === type).length === 0 && <span className="text-xs text-gray-400">—</span>}
              {tags
                .filter((t) => t.type === type)
                .map((t) => (
                  <span key={t.id} className={`text-xs font-medium rounded-full px-2 py-1 ${tagStyles[type]}`}>
                    {t.label}
                  </span>
                ))}
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl shadow-sm p-5">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-semibold text-gray-700">Mes séances récentes</h2>
          <Link to="/mon-historique" className="text-sm text-toec-green-dark hover:underline">
            Tout l'historique →
          </Link>
        </div>
        <p className="text-xs text-gray-400 -mt-1 mb-2">Les 7 derniers jours et les séances à venir.</p>
        <AthleteSessionList athleteId={athleteId} sessions={upcoming} onLogged={loadAll} />
      </div>
    </div>
  );
}

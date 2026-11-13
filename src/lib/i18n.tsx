import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Lang = "ar" | "en";

const dict = {
  modePublic: { ar: "الإحصائيات العامة", en: "Public Stats" },
  modeLab: { ar: "معمل المدرب واللاعب", en: "Coach & Player Lab" },
  modeExec: { ar: "إدارة النادي", en: "Club Executive" },
  tabStats: { ar: "الإحصائيات", en: "Statistics" },
  tabPitch: { ar: "الملعب التكتيكي", en: "Tactical Pitch" },
  tabPlayers: { ar: "اللاعبين", en: "Players" },
  tabAi: { ar: "رؤى FEDS", en: "AI Insights" },
  momentum: { ar: "زخم المباراة", en: "Match momentum" },
  momentumNote: { ar: "الزخم دقيقة بدقيقة يحتاج مصدر أحداث بالتوقيت (غير متاح حاليًا). المعروض: نصيب كل فريق من كل مؤشر حقيقي.", en: "Minute-by-minute momentum needs a timed event feed (not available yet). Shown: each team's share of every real metric." },
  pitchHint: { ar: "اختر مؤشرًا لعرضه على الملعب — حجم الدائرة = قيمة اللاعب (مواقع تقريبية حسب المركز).", en: "Pick a metric to plot — circle size = player value (approximate spots by position)." },
  unavailable: { ar: "غير متاح", en: "Unavailable" },
  distance: { ar: "المسافة المقطوعة", en: "Distance covered" },
  xgot: { ar: "xGOT", en: "xGOT" },
  standout: { ar: "الأبرز في المباراة", en: "Standout performers" },
  dominance: { ar: "سيطرة الفريق", en: "Team dominance" },
  edgeNote: { ar: "تفوق واضح في", en: "Clear edge in" },
  radarTitle: { ar: "بصمة الفريقين", en: "Team fingerprint" },
  scorers: { ar: "الهدافون", en: "Scorers" },
  matches: { ar: "المباريات", en: "Matches" },
  table: { ar: "الترتيب", en: "Table" },
  players: { ar: "اللاعبين", en: "Players" },
  coach: { ar: "المدرب", en: "Coach Hub" },
  club: { ar: "الإدارة", en: "Club Office" },
  fantasy: { ar: "الفانتازي", en: "Fantasy" },
  gameweek: { ar: "الجولة", en: "Gameweek" },
  prediction: { ar: "التوقع", en: "Prediction" },
  home: { ar: "صاحب الأرض", en: "Home" },
  draw: { ar: "تعادل", en: "Draw" },
  away: { ar: "الضيف", en: "Away" },
  likelyScore: { ar: "النتيجة الأرجح", en: "Likely score" },
  ft: { ar: "انتهت", en: "FT" },
  live: { ar: "مباشر", en: "LIVE" },
  team: { ar: "الفريق", en: "Team" },
  pts: { ar: "نقاط", en: "Pts" },
  played: { ar: "لعب", en: "P" },
  won: { ar: "فاز", en: "W" },
  drawn: { ar: "تعادل", en: "D" },
  lost: { ar: "خسر", en: "L" },
  gd: { ar: "الفارق", en: "GD" },
  form: { ar: "الفورمة", en: "Form" },
  search: { ar: "ابحث عن لاعب…", en: "Search player…" },
  goals: { ar: "أهداف", en: "Goals" },
  assists: { ar: "صناعة", en: "Assists" },
  minutes: { ar: "دقائق", en: "Minutes" },
  price: { ar: "السعر", en: "Price" },
  points: { ar: "النقاط", en: "Points" },
  xg: { ar: "xG", en: "xG" },
  xa: { ar: "xA", en: "xA" },
  squad: { ar: "القائمة", en: "Squad" },
  fixtures: { ar: "المباريات القادمة", en: "Upcoming fixtures" },
  results: { ar: "آخر النتائج", en: "Recent results" },
  aiProfile: { ar: "التحليل الذكي", en: "AI Scouting Report" },
  generate: { ar: "حلّل الآن", en: "Generate analysis" },
  analyzing: { ar: "جاري التحليل…", en: "Analyzing…" },
  strengths: { ar: "نقاط القوة", en: "Strengths" },
  weaknesses: { ar: "نقاط الضعف", en: "Weaknesses" },
  improvement: { ar: "خطة التطوير", en: "Development plan" },
  pastPerf: { ar: "تحليل الأداء السابق", en: "Past performance" },
  nextPrediction: { ar: "توقع المباراة القادمة", en: "Next match forecast" },
  matchup: { ar: "المواجهة المباشرة", en: "Direct matchup" },
  howToExploit: { ar: "إزاي تستغل عيوبه", en: "How to exploit" },
  pointsHistory: { ar: "النقاط في كل جولة", en: "Points per gameweek" },
  pickTeam: { ar: "اختار الفريق", en: "Choose team" },
  nextOpponent: { ar: "المنافس القادم", en: "Next opponent" },
  formation: { ar: "التشكيل والخطة", en: "Formation & lineup" },
  ownTeam: { ar: "تحليل فريقك", en: "Your team analysis" },
  opponent: { ar: "تحليل المنافس", en: "Opponent analysis" },
  keys: { ar: "مفاتيح المباراة", en: "Match keys" },
  budget: { ar: "الميزانية (مليون £)", en: "Budget (£m)" },
  needs: { ar: "المراكز المطلوبة / ملاحظات", en: "Positions needed / notes" },
  clubDna: { ar: "DNA النادي", en: "Club DNA" },
  suggestPlayers: { ar: "اقترح لاعبين", en: "Suggest players" },
  suggestCoach: { ar: "اقترح مدرب", en: "Suggest a coach" },
  fit: { ar: "التوافق", en: "Fit" },
  bestSquad: { ar: "أفضل تشكيلة للجولة القادمة", en: "Optimal squad for next gameweek" },
  captain: { ar: "الكابتن", en: "Captain" },
  vice: { ar: "نائب الكابتن", en: "Vice" },
  bench: { ar: "الدكة", en: "Bench" },
  chips: { ar: "خطة الـ Chips", en: "Chip strategy" },
  topPicks: { ar: "أفضل الاختيارات", en: "Top picks" },
  differentials: { ar: "اختيارات مختلفة (ملكية قليلة)", en: "Differentials (low ownership)" },
  fdr: { ar: "صعوبة المباريات القادمة", en: "Fixture difficulty" },
  cost: { ar: "التكلفة", en: "Cost" },
  expected: { ar: "النقاط المتوقعة", en: "Expected pts" },
  owned: { ar: "الملكية", en: "Owned" },
  dataSource: { ar: "بيانات حية من الدوري الإنجليزي", en: "Live Premier League data" },
  error: { ar: "حصل خطأ، جرّب تاني.", en: "Something went wrong, try again." },
  all: { ar: "الكل", en: "All" },
  notStarted: { ar: "الماتش لسه ما بدأش — الإحصائيات هتظهر أول ما يبدأ.", en: "Match not started yet — stats appear once it kicks off." },
  teamStats: { ar: "إحصائيات الفريقين", en: "Team stats" },
  tacklesShort: { ar: "تدخل", en: "Tkl" },
  recShort: { ar: "استرداد", en: "Rec" },
  advancedNote: { ar: "الاستحواذ ودقة التمريرات والتسديدات والأخطاء والخرائط الحرارية محتاجة ربط مصدر بيانات متقدم (زي Sportmonks).", en: "Possession, pass accuracy, shots, fouls and heatmaps require connecting an advanced data provider (e.g. Sportmonks)." },
  matchLog: { ar: "سجل المباريات (أداء كل ماتش)", en: "Match log (per-match performance)" },
  opp: { ar: "المنافس", en: "Opp" },
  rating: { ar: "التقييم", en: "Rating" },
  predicted: { ar: "النقاط المتوقعة (نموذج FEDS)", en: "Predicted points (FEDS model)" },
  captaincy: { ar: "ترشيحات الكابتن", en: "Captaincy picks" },
  alerts: { ar: "تنبيهات الإصابات والإيقافات", en: "Injury & suspension alerts" },
  topPredicted: { ar: "أعلى نقاط متوقعة", en: "Top predicted scorers" },
  clickMatch: { ar: "اضغط على أي ماتش لتفاصيله", en: "Click any match for full details" },
  matchEvents: { ar: "أحداث الماتش", en: "Match events" },
  evGoals: { ar: "أهداف", en: "Goals" },
  evAssists: { ar: "صناعة", en: "Assists" },
  evOwnGoals: { ar: "أهداف عكسية", en: "Own goals" },
  evPenSaved: { ar: "بلانتيات متصدى لها", en: "Penalties saved" },
  evPenMissed: { ar: "بلانتيات ضايعة", en: "Penalties missed" },
  evYellow: { ar: "كروت صفراء", en: "Yellow cards" },
  evRed: { ar: "كروت حمراء", en: "Red cards" },
  evSaves: { ar: "تصديات", en: "Saves" },
  evBonus: { ar: "نقاط البونص", en: "Bonus points" },
  noEvents: { ar: "لسه مفيش أحداث مسجلة للماتش ده.", en: "No events recorded for this match yet." },
} as const;

export type DictKey = keyof typeof dict;

const POS = {
  1: { ar: "حارس", en: "GK" },
  2: { ar: "مدافع", en: "DEF" },
  3: { ar: "وسط", en: "MID" },
  4: { ar: "مهاجم", en: "FWD" },
} as const;

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (k: DictKey) => string; pos: (n: number) => string };
const I18nContext = createContext<Ctx | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("ar");
  useEffect(() => {
    const saved = window.localStorage.getItem("feds-lang");
    if (saved === "en" || saved === "ar") setLangState(saved);
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);
  const setLang = (l: Lang) => {
    setLangState(l);
    window.localStorage.setItem("feds-lang", l);
  };
  const value: Ctx = {
    lang,
    setLang,
    t: (k) => dict[k][lang],
    pos: (n) => POS[n as 1 | 2 | 3 | 4]?.[lang] ?? "",
  };
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n outside provider");
  return ctx;
}

import React, { useState, useEffect, useMemo } from "react";
import {
  Plus,
  TrendingUp,
  Target,
  Beaker,
  CheckCircle2,
  XCircle,
  Zap,
  Trash2,
  ChevronDown,
  ChevronUp,
  BarChart3,
  Calendar,
  Trophy,
  Layers,
  Send,
  X,
  Inbox,
  Archive as ArchiveIcon,
  Flag,
  PauseCircle,
  Undo2,
} from "lucide-react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  BarChart,
  Bar,
  Cell,
  Legend,
} from "recharts";

const STORAGE_KEY = "weekly_ops_tracker_v1";
const DEFAULT_CHANNELS = ["Meta", "Native", "Google", "Applovin", "Email"];
const PREV_DEFAULT_CHANNELS = [
  "Paid Ads",
  "Email/CRM",
  "Organic Social",
  "SEO/Content",
  "CRO/Site",
  "Retention",
];

const STATUSES = [
  { id: "idea", label: "Idea", color: "#94a3b8", bg: "#f1f5f9" },
  { id: "parked", label: "Parked", color: "#6b21a8", bg: "#f3e8ff" },
  { id: "selected", label: "Selected", color: "#7c2d12", bg: "#fed7aa" },
  { id: "in-progress", label: "In Progress", color: "#a16207", bg: "#fef9c3" },
  { id: "live", label: "Live", color: "#1d4ed8", bg: "#dbeafe" },
  { id: "completed", label: "Completed", color: "#15803d", bg: "#dcfce7" },
  { id: "killed", label: "Killed", color: "#991b1b", bg: "#fee2e2" },
];

const getStatus = (id) => STATUSES.find((s) => s.id === id) || STATUSES[0];

/* ============ HELPERS ============ */
function getISOWeek(date) {
  const target = new Date(date.valueOf());
  const dayNr = (date.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNr + 3);
  const firstThursday = target.valueOf();
  target.setMonth(0, 1);
  if (target.getDay() !== 4) {
    target.setMonth(0, 1 + ((4 - target.getDay()) + 7) % 7);
  }
  return 1 + Math.ceil((firstThursday - target) / 604800000);
}

function getISOWeekYear(date) {
  const target = new Date(date.valueOf());
  target.setDate(target.getDate() + 3 - ((date.getDay() + 6) % 7));
  return target.getFullYear();
}

function getDateFromISOWeek(year, week) {
  const jan4 = new Date(year, 0, 4);
  const jan4Day = jan4.getDay() || 7;
  return new Date(year, 0, 4 - (jan4Day - 1) + (week - 1) * 7);
}

function getPeriodKey(test, granularity) {
  if (granularity === "week") {
    return `${test.year}-W${String(test.weekNumber).padStart(2, "0")}`;
  }
  const date = getDateFromISOWeek(test.year, test.weekNumber);
  if (granularity === "month") {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  }
  return `${date.getFullYear()}-Q${Math.floor(date.getMonth() / 3) + 1}`;
}

function getAvailablePeriods(tests, granularity) {
  const set = new Set();
  tests.forEach((t) => set.add(getPeriodKey(t, granularity)));
  const now = new Date();
  if (granularity === "week") {
    set.add(`${getISOWeekYear(now)}-W${String(getISOWeek(now)).padStart(2, "0")}`);
  } else if (granularity === "month") {
    set.add(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`);
  } else {
    set.add(`${now.getFullYear()}-Q${Math.floor(now.getMonth() / 3) + 1}`);
  }
  return Array.from(set).sort();
}

function formatPeriodLong(key, granularity) {
  if (granularity === "week") {
    const [y, w] = key.split("-W");
    return `Week ${parseInt(w, 10)} · ${y}`;
  }
  if (granularity === "month") {
    const [y, m] = key.split("-");
    const date = new Date(parseInt(y, 10), parseInt(m, 10) - 1, 1);
    return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  }
  const [y, q] = key.split("-");
  return `${q} · ${y}`;
}

function formatPeriodShort(key, granularity) {
  if (granularity === "week") {
    const [, w] = key.split("-W");
    return `W${parseInt(w, 10)}`;
  }
  if (granularity === "month") {
    const [y, m] = key.split("-");
    const date = new Date(parseInt(y, 10), parseInt(m, 10) - 1, 1);
    return date.toLocaleDateString("en-US", { month: "short" }) + " '" + y.slice(2);
  }
  const [y, q] = key.split("-");
  return `${q} '${y.slice(2)}`;
}

function calcICE(i, c, e) {
  return ((Number(i) + Number(c) + Number(e)) / 3).toFixed(1);
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function groupTestsByChannel(tests) {
  const groups = {};
  tests.forEach((t) => {
    const ch = t.channel || "Unassigned";
    if (!groups[ch]) groups[ch] = [];
    groups[ch].push(t);
  });
  Object.keys(groups).forEach((ch) => {
    groups[ch].sort(
      (a, b) =>
        calcICE(b.impact, b.confidence, b.ease) -
        calcICE(a.impact, a.confidence, a.ease)
    );
  });
  return Object.entries(groups).sort(([a, aTests], [b, bTests]) => {
    if (a === "Unassigned") return 1;
    if (b === "Unassigned") return -1;
    return bTests.length - aTests.length;
  });
}

const CHANNEL_PALETTE = [
  "#1c1917",
  "#15803d",
  "#1d4ed8",
  "#a16207",
  "#7c2d12",
  "#581c87",
  "#0e7490",
  "#9d174d",
  "#0f766e",
  "#b91c1c",
];

function channelColor(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return CHANNEL_PALETTE[Math.abs(hash) % CHANNEL_PALETTE.length];
}

function computeStats(tests) {
  const completed = tests.filter((t) => t.result);
  const total = completed.length;
  const moved = completed.filter((t) => t.result.metricMoved).length;
  const correct = completed.filter((t) => t.result.hypothesisCorrect).length;
  const avgICE =
    total > 0
      ? (
          completed.reduce(
            (s, t) => s + Number(calcICE(t.impact, t.confidence, t.ease)),
            0
          ) / total
        ).toFixed(1)
      : "0.0";
  return {
    total,
    winRate: total > 0 ? Math.round((moved / total) * 100) : 0,
    hypothesisAccuracy: total > 0 ? Math.round((correct / total) * 100) : 0,
    avgICE,
    activeTests: tests.filter((t) =>
      ["selected", "in-progress", "live"].includes(t.status)
    ).length,
    pipelineCount: tests.filter((t) => t.status === "idea").length,
  };
}

/* ============ MAIN COMPONENT ============ */
export default function WeeklyOpsTracker() {
  const [tests, setTests] = useState([]);
  const [channels, setChannels] = useState(DEFAULT_CHANNELS);
  const [loading, setLoading] = useState(true);
  const [saveStatus, setSaveStatus] = useState("idle");
  const [view, setView] = useState("pipeline");
  const [activeChannel, setActiveChannel] = useState("all");
  const [expanded, setExpanded] = useState(null);
  const [resultModal, setResultModal] = useState(null);
  const [showChannelManager, setShowChannelManager] = useState(false);

  const today = new Date();
  const currentWeek = getISOWeek(today);
  const currentYear = getISOWeekYear(today);
  const [selectedWeek, setSelectedWeek] = useState(currentWeek);
  const [selectedYear, setSelectedYear] = useState(currentYear);

  const [form, setForm] = useState({
    title: "",
    description: "",
    hypothesis: "",
    targetMetric: "",
    impact: 5,
    confidence: 5,
    ease: 5,
    channel: DEFAULT_CHANNELS[0],
  });

  // Load
  useEffect(() => {
    (async () => {
      try {
        const result = await window.storage.get(STORAGE_KEY);
        if (result?.value) {
          const parsed = JSON.parse(result.value);
          let migrated = (parsed.tests || []).map((t) => ({
            ...t,
            channel: t.channel || "Unassigned",
          }));
          let chs = parsed.channels || DEFAULT_CHANNELS;

          // One-time migration: replace old default channel list with new defaults
          const onPrevDefaults =
            chs.length === PREV_DEFAULT_CHANNELS.length &&
            chs.every((c, i) => c === PREV_DEFAULT_CHANNELS[i]);
          if (onPrevDefaults) {
            chs = [...DEFAULT_CHANNELS];
            // Reassign any tests that were on the old defaults
            migrated = migrated.map((t) =>
              PREV_DEFAULT_CHANNELS.includes(t.channel)
                ? { ...t, channel: "Unassigned" }
                : t
            );
          }

          if (
            migrated.some((t) => t.channel === "Unassigned") &&
            !chs.includes("Unassigned")
          ) {
            chs = [...chs, "Unassigned"];
          }

          setTests(migrated);
          setChannels(chs);
        }
      } catch (err) {
        // Empty state
      }
      setLoading(false);
    })();
  }, []);

  // Save
  useEffect(() => {
    if (loading) return;
    (async () => {
      setSaveStatus("saving");
      try {
        await window.storage.set(
          STORAGE_KEY,
          JSON.stringify({ tests, channels, lastUpdated: Date.now() })
        );
        setSaveStatus("saved");
        setTimeout(() => setSaveStatus("idle"), 1200);
      } catch (err) {
        setSaveStatus("error");
      }
    })();
  }, [tests, channels, loading]);

  /* Mutations */
  const addTest = () => {
    if (!form.title.trim()) return;
    const newTest = {
      id: uid(),
      weekNumber: currentWeek,
      year: currentYear,
      channel: form.channel || channels[0],
      title: form.title.trim(),
      description: form.description.trim(),
      hypothesis: form.hypothesis.trim(),
      targetMetric: form.targetMetric.trim(),
      impact: Number(form.impact),
      confidence: Number(form.confidence),
      ease: Number(form.ease),
      status: "idea",
      createdAt: new Date().toISOString(),
      result: null,
    };
    setTests([newTest, ...tests]);
    setForm((f) => ({
      ...f,
      title: "",
      description: "",
      hypothesis: "",
      targetMetric: "",
      impact: 5,
      confidence: 5,
      ease: 5,
    }));
  };

  const updateTest = (id, updates) => {
    setTests((prev) => prev.map((t) => (t.id === id ? { ...t, ...updates } : t)));
  };

  const deleteTest = (id) => {
    setTests((prev) => prev.filter((t) => t.id !== id));
    if (expanded === id) setExpanded(null);
  };

  const promoteTest = (id, week, year) => {
    updateTest(id, {
      status: "selected",
      weekNumber: week,
      year,
      selectedAt: new Date().toISOString(),
    });
  };

  const completeTest = (id, result) => {
    updateTest(id, {
      status: "completed",
      result: { ...result, completedAt: new Date().toISOString() },
    });
    setResultModal(null);
  };

  const parkTest = (id) => {
    updateTest(id, {
      status: "parked",
      parkedAt: new Date().toISOString(),
    });
  };

  const unparkTest = (id) => {
    updateTest(id, {
      status: "idea",
      parkedAt: null,
    });
  };

  const addChannel = (name) => {
    const trimmed = name.trim();
    if (!trimmed || channels.includes(trimmed)) return;
    setChannels([...channels, trimmed]);
  };

  const removeChannel = (name) => {
    if (channels.length <= 1) return;
    const inUse = tests.some((t) => t.channel === name);
    if (inUse) {
      setTests((prev) =>
        prev.map((t) => (t.channel === name ? { ...t, channel: "Unassigned" } : t))
      );
      const filtered = channels.filter((c) => c !== name);
      if (!filtered.includes("Unassigned")) {
        setChannels([...filtered, "Unassigned"]);
      } else {
        setChannels(filtered);
      }
    } else {
      setChannels(channels.filter((c) => c !== name));
    }
    if (activeChannel === name) setActiveChannel("all");
  };

  /* Channel filtering */
  const channelTests = useMemo(() => {
    if (activeChannel === "all") return tests;
    return tests.filter((t) => t.channel === activeChannel);
  }, [tests, activeChannel]);

  const lifetimeStats = useMemo(() => computeStats(channelTests), [channelTests]);

  const isLeadView = activeChannel !== "all";

  if (loading) {
    return (
      <div
        className="min-h-screen flex items-center justify-center"
        style={{ backgroundColor: "#faf7f2", fontFamily: "'DM Sans', sans-serif" }}
      >
        <div className="text-stone-500 text-sm tracking-widest uppercase">Loading…</div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen"
      style={{
        backgroundColor: "#faf7f2",
        fontFamily: "'DM Sans', system-ui, sans-serif",
        backgroundImage:
          "radial-gradient(circle at 1px 1px, rgba(0,0,0,0.03) 1px, transparent 0)",
        backgroundSize: "24px 24px",
      }}
    >
      <link
        href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600;9..144,700;9..144,900&family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap"
        rel="stylesheet"
      />

      {/* Header */}
      <header
        className="border-b"
        style={{ borderColor: "#e7e2d6", backgroundColor: "#faf7f2" }}
      >
        <div className="max-w-7xl mx-auto px-6 py-5 flex items-center justify-between">
          <div className="flex items-baseline gap-4">
            <div
              className="text-3xl font-black tracking-tight"
              style={{ fontFamily: "'Fraunces', serif", color: "#1c1917" }}
            >
              The Operator
            </div>
            <div className="text-xs uppercase tracking-[0.2em] text-stone-500">
              Weekly test ledger
            </div>
          </div>
          <div className="flex items-center gap-6">
            <HeaderStat
              label={isLeadView ? `${activeChannel} win rate` : "Win Rate"}
              value={`${lifetimeStats.winRate}%`}
              color="#15803d"
            />
            <HeaderStat
              label="Hypothesis"
              value={`${lifetimeStats.hypothesisAccuracy}%`}
              color="#1c1917"
            />
            <HeaderStat
              label="Tests run"
              value={lifetimeStats.total}
              color="#1c1917"
            />
            <div className="text-[10px] text-stone-400 tracking-wider uppercase w-16 text-right">
              {saveStatus === "saving" && "Saving…"}
              {saveStatus === "saved" && "✓ Saved"}
              {saveStatus === "error" && "⚠ Error"}
            </div>
          </div>
        </div>

        {/* Channel switcher */}
        <ChannelSwitcher
          channels={channels}
          activeChannel={activeChannel}
          setActiveChannel={setActiveChannel}
          tests={tests}
          onManage={() => setShowChannelManager(true)}
        />

        {/* Tabs */}
        <div className="max-w-7xl mx-auto px-6 flex gap-1">
          {[
            { id: "pipeline", label: "Pipeline", icon: Inbox },
            { id: "parked", label: "Parked", icon: PauseCircle },
            { id: "week", label: "This Week", icon: Calendar },
            { id: "analytics", label: "Analytics", icon: BarChart3 },
            { id: "archive", label: "Archive", icon: ArchiveIcon },
          ].map((t) => {
            const Icon = t.icon;
            const active = view === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setView(t.id)}
                className="px-4 py-3 text-sm font-medium flex items-center gap-2 border-b-2 transition-colors"
                style={{
                  borderColor: active ? "#1c1917" : "transparent",
                  color: active ? "#1c1917" : "#78716c",
                }}
              >
                <Icon size={14} />
                {t.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        {view === "pipeline" && (
          <PipelineView
            channelTests={channelTests}
            channels={channels}
            activeChannel={activeChannel}
            form={form}
            setForm={setForm}
            addTest={addTest}
            updateTest={updateTest}
            deleteTest={deleteTest}
            promoteTest={promoteTest}
            parkTest={parkTest}
            currentWeek={currentWeek}
            currentYear={currentYear}
            expanded={expanded}
            setExpanded={setExpanded}
            setResultModal={setResultModal}
          />
        )}
        {view === "parked" && (
          <ParkedView
            channelTests={channelTests}
            activeChannel={activeChannel}
            unparkTest={unparkTest}
            updateTest={updateTest}
            deleteTest={deleteTest}
            setResultModal={setResultModal}
            expanded={expanded}
            setExpanded={setExpanded}
          />
        )}
        {view === "week" && (
          <WeekView
            channelTests={channelTests}
            selectedWeek={selectedWeek}
            selectedYear={selectedYear}
            setSelectedWeek={setSelectedWeek}
            setSelectedYear={setSelectedYear}
            currentWeek={currentWeek}
            currentYear={currentYear}
            tests={tests}
            updateTest={updateTest}
            deleteTest={deleteTest}
            expanded={expanded}
            setExpanded={setExpanded}
            setResultModal={setResultModal}
            activeChannel={activeChannel}
          />
        )}
        {view === "analytics" && (
          <AnalyticsView
            tests={tests}
            channels={channels}
            activeChannel={activeChannel}
          />
        )}
        {view === "archive" && (
          <ArchiveView
            channelTests={channelTests}
            updateTest={updateTest}
            deleteTest={deleteTest}
            setResultModal={setResultModal}
            activeChannel={activeChannel}
          />
        )}
      </main>

      {resultModal && (
        <ResultModal
          test={resultModal}
          onSave={(result) => completeTest(resultModal.id, result)}
          onClose={() => setResultModal(null)}
        />
      )}

      {showChannelManager && (
        <ChannelManager
          channels={channels}
          tests={tests}
          onAdd={addChannel}
          onRemove={removeChannel}
          onClose={() => setShowChannelManager(false)}
        />
      )}
    </div>
  );
}

/* ============ HEADER STAT ============ */
function HeaderStat({ label, value, color }) {
  return (
    <div className="text-right">
      <div className="text-[10px] uppercase tracking-widest text-stone-500">
        {label}
      </div>
      <div
        className="text-xl font-bold"
        style={{ fontFamily: "'JetBrains Mono', monospace", color }}
      >
        {value}
      </div>
    </div>
  );
}

/* ============ CHANNEL SWITCHER ============ */
function ChannelSwitcher({ channels, activeChannel, setActiveChannel, tests, onManage }) {
  return (
    <div
      className="border-t"
      style={{ borderColor: "#e7e2d6", backgroundColor: "#f5f0e6" }}
    >
      <div className="max-w-7xl mx-auto px-6 py-2 flex items-center gap-2 overflow-x-auto">
        <ChannelPill
          label="All Channels"
          active={activeChannel === "all"}
          onClick={() => setActiveChannel("all")}
          icon={Layers}
          color="#1c1917"
          count={tests.length}
        />
        <div
          className="h-6 w-px mx-1"
          style={{ backgroundColor: "#d6d3c5" }}
        />
        {channels.map((c) => {
          const count = tests.filter((t) => t.channel === c).length;
          return (
            <ChannelPill
              key={c}
              label={c}
              active={activeChannel === c}
              onClick={() => setActiveChannel(c)}
              color={channelColor(c)}
              count={count}
            />
          );
        })}
        <button
          onClick={onManage}
          className="ml-auto flex-shrink-0 px-3 py-1.5 text-xs text-stone-600 hover:text-stone-900 flex items-center gap-1"
        >
          <Plus size={12} />
          Manage channels
        </button>
      </div>
    </div>
  );
}

function ChannelPill({ label, active, onClick, icon: Icon, color, count }) {
  return (
    <button
      onClick={onClick}
      className="flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-medium flex items-center gap-2 transition-colors border"
      style={{
        backgroundColor: active ? color : "white",
        color: active ? "white" : "#1c1917",
        borderColor: active ? color : "#e7e2d6",
      }}
    >
      {Icon && <Icon size={11} />}
      {!Icon && (
        <span
          className="w-1.5 h-1.5 rounded-full"
          style={{ backgroundColor: active ? "white" : color }}
        />
      )}
      <span>{label}</span>
      {count !== undefined && count > 0 && (
        <span
          className="px-1.5 py-0.5 rounded-full text-[10px] font-bold"
          style={{
            backgroundColor: active ? "rgba(255,255,255,0.2)" : "#f1f5f9",
            color: active ? "white" : "#78716c",
            fontFamily: "'JetBrains Mono', monospace",
          }}
        >
          {count}
        </span>
      )}
    </button>
  );
}

/* ============ PIPELINE VIEW ============ */
function PipelineView({
  channelTests,
  channels,
  activeChannel,
  form,
  setForm,
  addTest,
  updateTest,
  deleteTest,
  promoteTest,
  parkTest,
  currentWeek,
  currentYear,
  expanded,
  setExpanded,
  setResultModal,
}) {
  // Default form channel based on active filter
  useEffect(() => {
    if (activeChannel !== "all" && form.channel !== activeChannel) {
      setForm((f) => ({ ...f, channel: activeChannel }));
    } else if (activeChannel === "all" && !channels.includes(form.channel)) {
      setForm((f) => ({ ...f, channel: channels[0] || DEFAULT_CHANNELS[0] }));
    }
  }, [activeChannel]);

  const ideas = useMemo(
    () =>
      channelTests
        .filter((t) => t.status === "idea")
        .sort(
          (a, b) =>
            calcICE(b.impact, b.confidence, b.ease) -
            calcICE(a.impact, a.confidence, a.ease)
        ),
    [channelTests]
  );

  const liveICE = calcICE(form.impact, form.confidence, form.ease);

  return (
    <div>
      <div className="mb-8">
        <div className="text-xs uppercase tracking-[0.2em] text-stone-500 mb-2">
          Idea backlog · ranked by ICE
        </div>
        <h1
          className="text-5xl font-black tracking-tight leading-none"
          style={{ fontFamily: "'Fraunces', serif" }}
        >
          What should we test?
        </h1>
        <div className="mt-2 text-sm text-stone-600">
          Brain-dump ideas here. Score them. Promote the strongest to this week's
          execution list when you're ready to commit.
        </div>
      </div>

      {/* Add idea form */}
      <div
        className="mb-8 bg-white border rounded-lg p-6"
        style={{ borderColor: "#e7e2d6" }}
      >
        <div className="flex items-center gap-2 mb-4">
          <Plus size={16} style={{ color: "#1c1917" }} />
          <h2
            className="text-lg font-bold tracking-tight"
            style={{ fontFamily: "'Fraunces', serif" }}
          >
            New idea
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2 grid grid-cols-3 gap-4">
            <div className="col-span-2">
              <Label>Title</Label>
              <input
                type="text"
                placeholder="e.g. Add countdown timer to checkout"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full px-3 py-2 bg-stone-50 border rounded-md text-sm focus:outline-none focus:border-stone-900"
                style={{ borderColor: "#e7e2d6" }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) addTest();
                }}
              />
            </div>
            <div>
              <Label>Channel</Label>
              <select
                value={form.channel}
                onChange={(e) => setForm({ ...form, channel: e.target.value })}
                className="w-full px-3 py-2 bg-stone-50 border rounded-md text-sm focus:outline-none focus:border-stone-900"
                style={{ borderColor: "#e7e2d6" }}
              >
                {channels.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <Label>Hypothesis</Label>
            <textarea
              placeholder="I think this will… because…"
              value={form.hypothesis}
              onChange={(e) => setForm({ ...form, hypothesis: e.target.value })}
              rows={2}
              className="w-full px-3 py-2 bg-stone-50 border rounded-md text-sm focus:outline-none focus:border-stone-900 resize-none"
              style={{ borderColor: "#e7e2d6" }}
            />
          </div>

          <div>
            <Label>Target metric</Label>
            <input
              type="text"
              placeholder="e.g. Checkout conversion rate"
              value={form.targetMetric}
              onChange={(e) =>
                setForm({ ...form, targetMetric: e.target.value })
              }
              className="w-full px-3 py-2 bg-stone-50 border rounded-md text-sm focus:outline-none focus:border-stone-900"
              style={{ borderColor: "#e7e2d6" }}
            />
            <Label className="mt-3">Description (optional)</Label>
            <input
              type="text"
              placeholder="Extra context, links, notes…"
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              className="w-full px-3 py-2 bg-stone-50 border rounded-md text-sm focus:outline-none focus:border-stone-900"
              style={{ borderColor: "#e7e2d6" }}
            />
          </div>

          <div
            className="md:col-span-2 grid grid-cols-4 gap-4 items-end mt-2 pt-4 border-t"
            style={{ borderColor: "#e7e2d6" }}
          >
            <ScoreInput
              label="Impact"
              value={form.impact}
              onChange={(v) => setForm({ ...form, impact: v })}
            />
            <ScoreInput
              label="Confidence"
              value={form.confidence}
              onChange={(v) => setForm({ ...form, confidence: v })}
            />
            <ScoreInput
              label="Ease"
              value={form.ease}
              onChange={(v) => setForm({ ...form, ease: v })}
            />
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-widest text-stone-500 mb-1">
                ICE Score
              </div>
              <div
                className="text-4xl font-bold leading-none"
                style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  color:
                    liveICE >= 7
                      ? "#15803d"
                      : liveICE >= 5
                      ? "#a16207"
                      : "#78716c",
                }}
              >
                {liveICE}
              </div>
            </div>
          </div>

          <div className="md:col-span-2 flex justify-end gap-2 pt-2">
            <button
              onClick={addTest}
              disabled={!form.title.trim()}
              className="px-5 py-2 bg-stone-900 text-white rounded-md text-sm font-medium hover:bg-stone-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              Add to pipeline
            </button>
          </div>
        </div>
      </div>

      {/* Idea list */}
      <div className="flex items-baseline justify-between mb-4">
        <h2
          className="text-2xl font-bold tracking-tight"
          style={{ fontFamily: "'Fraunces', serif" }}
        >
          Backlog
          <span className="text-stone-400 font-normal text-base ml-3">
            {ideas.length} {ideas.length === 1 ? "idea" : "ideas"}
            {activeChannel !== "all" && ` · ${activeChannel}`}
          </span>
        </h2>
      </div>

      {ideas.length === 0 ? (
        <div
          className="bg-white border-2 border-dashed rounded-lg p-12 text-center"
          style={{ borderColor: "#e7e2d6" }}
        >
          <Inbox size={32} className="mx-auto mb-3 text-stone-300" />
          <div className="text-stone-600 text-sm">
            Pipeline is empty. Add ideas above as they come up.
          </div>
        </div>
      ) : activeChannel === "all" ? (
        <div className="space-y-8">
          {groupTestsByChannel(ideas).map(([channelName, channelIdeas]) => (
            <div key={channelName}>
              <ChannelSectionHeader
                channel={channelName}
                count={channelIdeas.length}
                label="ideas"
              />
              <div className="space-y-3">
                {channelIdeas.map((test, idx) => (
                  <TestCard
                    key={test.id}
                    test={test}
                    rank={idx + 1}
                    expanded={expanded === test.id}
                    onToggle={() =>
                      setExpanded(expanded === test.id ? null : test.id)
                    }
                    updateTest={updateTest}
                    deleteTest={deleteTest}
                    setResultModal={setResultModal}
                    promoteAction={() =>
                      promoteTest(test.id, currentWeek, currentYear)
                    }
                    parkAction={() => parkTest(test.id)}
                    showChannel={false}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {ideas.map((test, idx) => (
            <TestCard
              key={test.id}
              test={test}
              rank={idx + 1}
              expanded={expanded === test.id}
              onToggle={() =>
                setExpanded(expanded === test.id ? null : test.id)
              }
              updateTest={updateTest}
              deleteTest={deleteTest}
              setResultModal={setResultModal}
              promoteAction={() =>
                promoteTest(test.id, currentWeek, currentYear)
              }
              parkAction={() => parkTest(test.id)}
              showChannel
            />
          ))}
        </div>
      )}
    </div>
  );
}

/* ============ PARKED VIEW ============ */
function ParkedView({
  channelTests,
  activeChannel,
  unparkTest,
  updateTest,
  deleteTest,
  setResultModal,
  expanded,
  setExpanded,
}) {
  const parkedTests = useMemo(
    () =>
      channelTests
        .filter((t) => t.status === "parked")
        .sort(
          (a, b) =>
            calcICE(b.impact, b.confidence, b.ease) -
            calcICE(a.impact, a.confidence, a.ease)
        ),
    [channelTests]
  );

  return (
    <div>
      <div className="mb-8">
        <div className="text-xs uppercase tracking-[0.2em] text-stone-500 mb-2">
          Parked ideas {activeChannel !== "all" && `· ${activeChannel}`}
        </div>
        <h1
          className="text-5xl font-black tracking-tight leading-none"
          style={{ fontFamily: "'Fraunces', serif" }}
        >
          On hold for now.
        </h1>
        <div className="mt-2 text-sm text-stone-600">
          Ideas you don't want to commit to yet but don't want to lose. Move them
          back to the pipeline anytime.
        </div>
      </div>

      {parkedTests.length === 0 ? (
        <div
          className="bg-white border-2 border-dashed rounded-lg p-12 text-center"
          style={{ borderColor: "#e7e2d6" }}
        >
          <PauseCircle size={32} className="mx-auto mb-3 text-stone-300" />
          <div className="text-stone-600 text-sm mb-1">
            Nothing parked.
          </div>
          <div className="text-stone-500 text-xs">
            Use the Park button on any pipeline idea to set it aside.
          </div>
        </div>
      ) : activeChannel === "all" ? (
        <div className="space-y-8">
          {groupTestsByChannel(parkedTests).map(([channelName, tests]) => (
            <div key={channelName}>
              <ChannelSectionHeader
                channel={channelName}
                count={tests.length}
                label="parked"
              />
              <div className="space-y-3">
                {tests.map((test, idx) => (
                  <TestCard
                    key={test.id}
                    test={test}
                    rank={idx + 1}
                    expanded={expanded === test.id}
                    onToggle={() =>
                      setExpanded(expanded === test.id ? null : test.id)
                    }
                    updateTest={updateTest}
                    deleteTest={deleteTest}
                    setResultModal={setResultModal}
                    unparkAction={() => unparkTest(test.id)}
                    showChannel={false}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {parkedTests.map((test, idx) => (
            <TestCard
              key={test.id}
              test={test}
              rank={idx + 1}
              expanded={expanded === test.id}
              onToggle={() =>
                setExpanded(expanded === test.id ? null : test.id)
              }
              updateTest={updateTest}
              deleteTest={deleteTest}
              setResultModal={setResultModal}
              unparkAction={() => unparkTest(test.id)}
              showChannel
            />
          ))}
        </div>
      )}
    </div>
  );
}

/* ============ WEEK VIEW (execution) ============ */
function WeekView({
  channelTests,
  selectedWeek,
  selectedYear,
  setSelectedWeek,
  setSelectedYear,
  currentWeek,
  currentYear,
  tests,
  updateTest,
  deleteTest,
  expanded,
  setExpanded,
  setResultModal,
  activeChannel,
}) {
  const weekTests = useMemo(
    () =>
      channelTests
        .filter(
          (t) =>
            t.status !== "idea" &&
            t.weekNumber === selectedWeek &&
            t.year === selectedYear
        )
        .sort(
          (a, b) =>
            calcICE(b.impact, b.confidence, b.ease) -
            calcICE(a.impact, a.confidence, a.ease)
        ),
    [channelTests, selectedWeek, selectedYear]
  );

  const allWeeks = useMemo(() => {
    const set = new Set();
    tests.forEach((t) => {
      if (t.status !== "idea") set.add(`${t.year}-${t.weekNumber}`);
    });
    set.add(`${currentYear}-${currentWeek}`);
    return Array.from(set)
      .map((w) => {
        const [y, wn] = w.split("-").map(Number);
        return { year: y, week: wn };
      })
      .sort((a, b) => b.year - a.year || b.week - a.week);
  }, [tests, currentWeek, currentYear]);

  const isCurrentWeek =
    selectedWeek === currentWeek && selectedYear === currentYear;

  const statusBreakdown = STATUSES.filter((s) => s.id !== "idea").map((s) => ({
    ...s,
    count: weekTests.filter((t) => t.status === s.id).length,
  }));

  return (
    <div>
      <div className="flex items-end justify-between mb-8">
        <div>
          <div className="text-xs uppercase tracking-[0.2em] text-stone-500 mb-2">
            {isCurrentWeek ? "Current Week" : "Past Week"}
            {activeChannel !== "all" && ` · ${activeChannel}`}
          </div>
          <h1
            className="text-5xl font-black tracking-tight leading-none"
            style={{ fontFamily: "'Fraunces', serif", color: "#1c1917" }}
          >
            Week {selectedWeek}
            <span className="text-stone-400 font-normal italic"> · {selectedYear}</span>
          </h1>
          <div className="mt-2 text-sm text-stone-600">
            {weekTests.length} {weekTests.length === 1 ? "test" : "tests"} committed
            this week
          </div>
        </div>
        <select
          value={`${selectedYear}-${selectedWeek}`}
          onChange={(e) => {
            const [y, w] = e.target.value.split("-").map(Number);
            setSelectedYear(y);
            setSelectedWeek(w);
          }}
          className="px-4 py-2 bg-white border rounded-md text-sm"
          style={{
            borderColor: "#e7e2d6",
            fontFamily: "'JetBrains Mono', monospace",
          }}
        >
          {allWeeks.map((w) => (
            <option key={`${w.year}-${w.week}`} value={`${w.year}-${w.week}`}>
              W{String(w.week).padStart(2, "0")} · {w.year}
              {w.year === currentYear && w.week === currentWeek
                ? " (current)"
                : ""}
            </option>
          ))}
        </select>
      </div>

      {/* Status pipeline summary */}
      {weekTests.length > 0 && (
        <div
          className="bg-white border rounded-lg p-4 mb-6 grid grid-cols-5 gap-2"
          style={{ borderColor: "#e7e2d6" }}
        >
          {statusBreakdown.map((s) => (
            <div key={s.id} className="text-center">
              <div
                className="text-3xl font-bold"
                style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  color: s.color,
                }}
              >
                {s.count}
              </div>
              <div
                className="text-[10px] uppercase tracking-widest mt-1"
                style={{ color: s.color }}
              >
                {s.label}
              </div>
            </div>
          ))}
        </div>
      )}

      {weekTests.length === 0 ? (
        <div
          className="bg-white border-2 border-dashed rounded-lg p-12 text-center"
          style={{ borderColor: "#e7e2d6" }}
        >
          <Send size={32} className="mx-auto mb-3 text-stone-300" />
          <div className="text-stone-600 text-sm mb-1">
            No tests committed for this week.
          </div>
          <div className="text-stone-500 text-xs">
            Promote ideas from the Pipeline tab to commit them.
          </div>
        </div>
      ) : activeChannel === "all" ? (
        <div className="space-y-8">
          {groupTestsByChannel(weekTests).map(([channelName, channelTests]) => (
            <div key={channelName}>
              <ChannelSectionHeader
                channel={channelName}
                count={channelTests.length}
                label="tests"
              />
              <div className="space-y-3">
                {channelTests.map((test, idx) => (
                  <TestCard
                    key={test.id}
                    test={test}
                    rank={idx + 1}
                    expanded={expanded === test.id}
                    onToggle={() =>
                      setExpanded(expanded === test.id ? null : test.id)
                    }
                    updateTest={updateTest}
                    deleteTest={deleteTest}
                    setResultModal={setResultModal}
                    showChannel={false}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {weekTests.map((test, idx) => (
            <TestCard
              key={test.id}
              test={test}
              rank={idx + 1}
              expanded={expanded === test.id}
              onToggle={() =>
                setExpanded(expanded === test.id ? null : test.id)
              }
              updateTest={updateTest}
              deleteTest={deleteTest}
              setResultModal={setResultModal}
              showChannel
            />
          ))}
        </div>
      )}
    </div>
  );
}

/* ============ ANALYTICS VIEW ============ */
function AnalyticsView({ tests, channels, activeChannel }) {
  const [granularity, setGranularity] = useState("week");
  const [fromPeriod, setFromPeriod] = useState("");
  const [toPeriod, setToPeriod] = useState("");

  const channelTests = useMemo(() => {
    if (activeChannel === "all") return tests;
    return tests.filter((t) => t.channel === activeChannel);
  }, [tests, activeChannel]);

  const allPeriods = useMemo(
    () => getAvailablePeriods(channelTests, granularity),
    [channelTests, granularity]
  );

  useEffect(() => {
    setFromPeriod("");
    setToPeriod("");
  }, [granularity]);

  const filteredTests = useMemo(() => {
    return channelTests.filter((t) => {
      const period = getPeriodKey(t, granularity);
      if (fromPeriod && period < fromPeriod) return false;
      if (toPeriod && period > toPeriod) return false;
      return true;
    });
  }, [channelTests, granularity, fromPeriod, toPeriod]);

  const filteredStats = useMemo(() => {
    const completed = filteredTests.filter((t) => t.result);
    const total = completed.length;
    const moved = completed.filter((t) => t.result.metricMoved).length;
    const correct = completed.filter((t) => t.result.hypothesisCorrect).length;
    const avgICE =
      total > 0
        ? (
            completed.reduce(
              (s, t) =>
                s + Number(calcICE(t.impact, t.confidence, t.ease)),
              0
            ) / total
          ).toFixed(1)
        : "0.0";

    const trendMap = {};
    completed.forEach((t) => {
      const key = getPeriodKey(t, granularity);
      if (!trendMap[key]) {
        trendMap[key] = { period: key, total: 0, correct: 0, moved: 0 };
      }
      trendMap[key].total += 1;
      if (t.result.hypothesisCorrect) trendMap[key].correct += 1;
      if (t.result.metricMoved) trendMap[key].moved += 1;
    });
    const trendData = Object.values(trendMap)
      .sort((a, b) => a.period.localeCompare(b.period))
      .map((p) => ({
        ...p,
        label: formatPeriodShort(p.period, granularity),
        accuracy: Math.round((p.correct / p.total) * 100),
        winRate: Math.round((p.moved / p.total) * 100),
      }));

    return {
      total,
      winRate: total > 0 ? Math.round((moved / total) * 100) : 0,
      hypothesisAccuracy: total > 0 ? Math.round((correct / total) * 100) : 0,
      avgICE,
      trendData,
      activeTests: filteredTests.filter((t) =>
        ["selected", "in-progress", "live"].includes(t.status)
      ).length,
      totalInRange: filteredTests.length,
    };
  }, [filteredTests, granularity]);

  // Channel leaderboard data (only when viewing All)
  const channelLeaderboard = useMemo(() => {
    if (activeChannel !== "all") return [];
    return channels
      .map((c) => {
        const channelFiltered = filteredTests.filter((t) => t.channel === c);
        const stats = computeStats(channelFiltered);
        return {
          channel: c,
          color: channelColor(c),
          ...stats,
          totalInRange: channelFiltered.length,
        };
      })
      .filter((c) => c.totalInRange > 0)
      .sort((a, b) => b.winRate - a.winRate);
  }, [channels, filteredTests, activeChannel]);

  // Per-channel trend (for All view)
  const channelTrendData = useMemo(() => {
    if (activeChannel !== "all") return [];
    const periodSet = new Set();
    const completedByChannelPeriod = {};
    filteredTests
      .filter((t) => t.result)
      .forEach((t) => {
        const period = getPeriodKey(t, granularity);
        periodSet.add(period);
        const key = `${t.channel}|${period}`;
        if (!completedByChannelPeriod[key]) {
          completedByChannelPeriod[key] = { total: 0, moved: 0 };
        }
        completedByChannelPeriod[key].total += 1;
        if (t.result.metricMoved) completedByChannelPeriod[key].moved += 1;
      });
    const periods = Array.from(periodSet).sort();
    return periods.map((period) => {
      const row = { label: formatPeriodShort(period, granularity), period };
      channels.forEach((c) => {
        const data = completedByChannelPeriod[`${c}|${period}`];
        if (data && data.total > 0) {
          row[c] = Math.round((data.moved / data.total) * 100);
        }
      });
      return row;
    });
  }, [filteredTests, channels, granularity, activeChannel]);

  const statusCounts = STATUSES.map((s) => ({
    name: s.label,
    value: filteredTests.filter((t) => t.status === s.id).length,
    color: s.color,
  })).filter((s) => s.value > 0);

  const rangeLabel = useMemo(() => {
    if (!fromPeriod && !toPeriod) return "All time";
    const from = fromPeriod
      ? formatPeriodLong(fromPeriod, granularity)
      : "Start";
    const to = toPeriod ? formatPeriodLong(toPeriod, granularity) : "Now";
    return `${from} → ${to}`;
  }, [fromPeriod, toPeriod, granularity]);

  const hasFilter = fromPeriod || toPeriod;
  const isAllChannels = activeChannel === "all";

  return (
    <div>
      <div className="mb-8">
        <div className="text-xs uppercase tracking-[0.2em] text-stone-500 mb-2">
          {isAllChannels ? "Cross-channel ledger" : `${activeChannel} ledger`} · {rangeLabel}
        </div>
        <h1
          className="text-5xl font-black tracking-tight leading-none"
          style={{ fontFamily: "'Fraunces', serif" }}
        >
          {isAllChannels
            ? "Are the right teams winning?"
            : `Is ${activeChannel} solving the right problems?`}
        </h1>
      </div>

      {/* Filter bar */}
      <div
        className="bg-white border rounded-lg p-4 mb-6 flex flex-wrap items-end gap-5"
        style={{ borderColor: "#e7e2d6" }}
      >
        <div>
          <Label>Group by</Label>
          <div
            className="inline-flex border rounded-md overflow-hidden"
            style={{ borderColor: "#e7e2d6" }}
          >
            {["week", "month", "quarter"].map((g) => (
              <button
                key={g}
                onClick={() => setGranularity(g)}
                className="px-4 py-1.5 text-sm capitalize transition-colors"
                style={{
                  backgroundColor: granularity === g ? "#1c1917" : "white",
                  color: granularity === g ? "white" : "#78716c",
                  fontWeight: granularity === g ? 600 : 400,
                }}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        <div>
          <Label>From</Label>
          <select
            value={fromPeriod}
            onChange={(e) => setFromPeriod(e.target.value)}
            className="px-3 py-2 bg-stone-50 border rounded-md text-sm focus:outline-none focus:border-stone-900 min-w-[160px]"
            style={{
              borderColor: "#e7e2d6",
              fontFamily: "'JetBrains Mono', monospace",
            }}
          >
            <option value="">Earliest</option>
            {allPeriods.map((p) => (
              <option key={p} value={p}>
                {formatPeriodLong(p, granularity)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <Label>To</Label>
          <select
            value={toPeriod}
            onChange={(e) => setToPeriod(e.target.value)}
            className="px-3 py-2 bg-stone-50 border rounded-md text-sm focus:outline-none focus:border-stone-900 min-w-[160px]"
            style={{
              borderColor: "#e7e2d6",
              fontFamily: "'JetBrains Mono', monospace",
            }}
          >
            <option value="">Latest</option>
            {allPeriods.map((p) => (
              <option key={p} value={p}>
                {formatPeriodLong(p, granularity)}
              </option>
            ))}
          </select>
        </div>

        <div className="ml-auto flex items-center gap-3">
          <div className="text-xs text-stone-500">
            <span
              className="font-bold text-stone-900"
              style={{ fontFamily: "'JetBrains Mono', monospace" }}
            >
              {filteredStats.totalInRange}
            </span>{" "}
            tests ·{" "}
            <span
              className="font-bold text-stone-900"
              style={{ fontFamily: "'JetBrains Mono', monospace" }}
            >
              {filteredStats.total}
            </span>{" "}
            with results
          </div>
          {hasFilter && (
            <button
              onClick={() => {
                setFromPeriod("");
                setToPeriod("");
              }}
              className="text-xs text-stone-600 hover:text-stone-900 underline underline-offset-2"
            >
              Clear range
            </button>
          )}
        </div>
      </div>

      {/* Big stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <BigStat
          label="Win rate"
          value={`${filteredStats.winRate}%`}
          sub="metric moved"
          color="#15803d"
          icon={Trophy}
        />
        <BigStat
          label="Hypothesis accuracy"
          value={`${filteredStats.hypothesisAccuracy}%`}
          sub="you predicted right"
          color="#1c1917"
          icon={Zap}
        />
        <BigStat
          label="Avg ICE shipped"
          value={filteredStats.avgICE}
          sub="of completed tests"
          color="#a16207"
          icon={TrendingUp}
        />
        <BigStat
          label="Active tests"
          value={filteredStats.activeTests}
          sub={`of ${filteredStats.totalInRange} in range`}
          color="#1d4ed8"
          icon={Beaker}
        />
      </div>

      {/* Channel Leaderboard (All view only) */}
      {isAllChannels && channelLeaderboard.length > 0 && (
        <div
          className="bg-white border rounded-lg p-6 mb-6"
          style={{ borderColor: "#e7e2d6" }}
        >
          <h2
            className="text-2xl font-bold tracking-tight mb-1"
            style={{ fontFamily: "'Fraunces', serif" }}
          >
            Channel leaderboard
          </h2>
          <div className="text-sm text-stone-600 mb-6">
            Which team leads are picking the right problems to solve?
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr
                  className="text-left border-b text-[10px] uppercase tracking-widest text-stone-500"
                  style={{ borderColor: "#e7e2d6" }}
                >
                  <th className="pb-3 font-medium">Channel</th>
                  <th className="pb-3 font-medium text-center">Tests</th>
                  <th className="pb-3 font-medium text-center">Completed</th>
                  <th className="pb-3 font-medium text-center">Win rate</th>
                  <th className="pb-3 font-medium text-center">Hypothesis</th>
                  <th className="pb-3 font-medium text-center">Avg ICE</th>
                </tr>
              </thead>
              <tbody>
                {channelLeaderboard.map((c, idx) => (
                  <tr
                    key={c.channel}
                    className="border-b last:border-0"
                    style={{ borderColor: "#f3eddf" }}
                  >
                    <td className="py-3">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2 h-2 rounded-full flex-shrink-0"
                          style={{ backgroundColor: c.color }}
                        />
                        <span
                          className="font-semibold"
                          style={{ fontFamily: "'Fraunces', serif" }}
                        >
                          {c.channel}
                        </span>
                        {idx === 0 && c.total > 0 && (
                          <Trophy
                            size={12}
                            style={{ color: "#a16207" }}
                            className="ml-1"
                          />
                        )}
                      </div>
                    </td>
                    <td
                      className="py-3 text-center"
                      style={{ fontFamily: "'JetBrains Mono', monospace" }}
                    >
                      {c.totalInRange}
                    </td>
                    <td
                      className="py-3 text-center"
                      style={{ fontFamily: "'JetBrains Mono', monospace" }}
                    >
                      {c.total}
                    </td>
                    <td className="py-3 text-center">
                      <WinBar value={c.winRate} color="#15803d" />
                    </td>
                    <td className="py-3 text-center">
                      <WinBar value={c.hypothesisAccuracy} color="#1c1917" />
                    </td>
                    <td
                      className="py-3 text-center font-bold"
                      style={{ fontFamily: "'JetBrains Mono', monospace" }}
                    >
                      {c.avgICE}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Trend chart */}
      <div
        className="bg-white border rounded-lg p-6 mb-6"
        style={{ borderColor: "#e7e2d6" }}
      >
        <h2
          className="text-2xl font-bold tracking-tight mb-1"
          style={{ fontFamily: "'Fraunces', serif" }}
        >
          {granularity === "week"
            ? "Week-over-week"
            : granularity === "month"
            ? "Month-over-month"
            : "Quarter-over-quarter"}{" "}
          {isAllChannels ? "win rate by channel" : "accuracy"}
        </h2>
        <div className="text-sm text-stone-600 mb-6">
          {isAllChannels
            ? "Win rate (% metric moved) tracked per channel over time"
            : "% hypothesis correct + % metric moved by " + granularity}
        </div>
        {isAllChannels ? (
          channelTrendData.length === 0 ? (
            <div className="text-sm text-stone-500 py-12 text-center">
              No completed tests in this range yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={320}>
              <LineChart data={channelTrendData}>
                <CartesianGrid
                  stroke="#e7e2d6"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  tick={{
                    fontSize: 11,
                    fontFamily: "JetBrains Mono",
                    fill: "#78716c",
                  }}
                  stroke="#e7e2d6"
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{
                    fontSize: 11,
                    fontFamily: "JetBrains Mono",
                    fill: "#78716c",
                  }}
                  stroke="#e7e2d6"
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#1c1917",
                    border: "none",
                    borderRadius: "6px",
                    fontSize: "12px",
                  }}
                  labelStyle={{ color: "#fafaf9" }}
                  itemStyle={{ color: "#fafaf9" }}
                />
                <Legend
                  wrapperStyle={{ fontSize: 11, fontFamily: "DM Sans" }}
                />
                {channels
                  .filter((c) =>
                    channelTrendData.some((d) => d[c] !== undefined)
                  )
                  .map((c) => (
                    <Line
                      key={c}
                      type="monotone"
                      dataKey={c}
                      stroke={channelColor(c)}
                      strokeWidth={2.5}
                      dot={{ fill: channelColor(c), r: 3 }}
                      connectNulls
                    />
                  ))}
              </LineChart>
            </ResponsiveContainer>
          )
        ) : filteredStats.trendData.length === 0 ? (
          <div className="text-sm text-stone-500 py-12 text-center">
            No completed tests in this range yet.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={filteredStats.trendData}>
              <CartesianGrid
                stroke="#e7e2d6"
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="label"
                tick={{
                  fontSize: 11,
                  fontFamily: "JetBrains Mono",
                  fill: "#78716c",
                }}
                stroke="#e7e2d6"
              />
              <YAxis
                domain={[0, 100]}
                tick={{
                  fontSize: 11,
                  fontFamily: "JetBrains Mono",
                  fill: "#78716c",
                }}
                stroke="#e7e2d6"
                tickFormatter={(v) => `${v}%`}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#1c1917",
                  border: "none",
                  borderRadius: "6px",
                  fontSize: "12px",
                }}
                labelStyle={{ color: "#fafaf9" }}
                itemStyle={{ color: "#fafaf9" }}
              />
              <Legend wrapperStyle={{ fontSize: 11, fontFamily: "DM Sans" }} />
              <Line
                type="monotone"
                dataKey="accuracy"
                stroke="#1c1917"
                strokeWidth={2.5}
                dot={{ fill: "#1c1917", r: 4 }}
                name="Hypothesis %"
              />
              <Line
                type="monotone"
                dataKey="winRate"
                stroke="#15803d"
                strokeWidth={2.5}
                dot={{ fill: "#15803d", r: 4 }}
                name="Win rate %"
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Pipeline */}
      {statusCounts.length > 0 && (
        <div
          className="bg-white border rounded-lg p-6"
          style={{ borderColor: "#e7e2d6" }}
        >
          <h2
            className="text-2xl font-bold tracking-tight mb-1"
            style={{ fontFamily: "'Fraunces', serif" }}
          >
            Pipeline
          </h2>
          <div className="text-sm text-stone-600 mb-6">
            Tests by current status within selected range
          </div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={statusCounts}>
              <CartesianGrid
                stroke="#e7e2d6"
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11, fontFamily: "DM Sans", fill: "#78716c" }}
                stroke="#e7e2d6"
              />
              <YAxis
                tick={{
                  fontSize: 11,
                  fontFamily: "JetBrains Mono",
                  fill: "#78716c",
                }}
                stroke="#e7e2d6"
                allowDecimals={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#1c1917",
                  border: "none",
                  borderRadius: "6px",
                  fontSize: "12px",
                }}
                labelStyle={{ color: "#fafaf9" }}
                itemStyle={{ color: "#fafaf9" }}
              />
              <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                {statusCounts.map((entry, i) => (
                  <Cell key={i} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

function WinBar({ value, color }) {
  return (
    <div className="flex items-center gap-2 justify-center">
      <div
        className="w-16 h-1.5 rounded-full overflow-hidden"
        style={{ backgroundColor: "#f1f5f9" }}
      >
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${value}%`, backgroundColor: color }}
        />
      </div>
      <span
        className="text-xs font-bold w-9 text-right"
        style={{ fontFamily: "'JetBrains Mono', monospace", color }}
      >
        {value}%
      </span>
    </div>
  );
}

/* ============ ARCHIVE VIEW ============ */
function ArchiveView({
  channelTests,
  updateTest,
  deleteTest,
  setResultModal,
  activeChannel,
}) {
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("ice");
  const [expanded, setExpanded] = useState(null);

  const filtered = useMemo(() => {
    let arr = [...channelTests];
    if (filter !== "all") arr = arr.filter((t) => t.status === filter);
    if (sort === "ice") {
      arr.sort(
        (a, b) =>
          calcICE(b.impact, b.confidence, b.ease) -
          calcICE(a.impact, a.confidence, a.ease)
      );
    } else if (sort === "newest") {
      arr.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    } else if (sort === "week") {
      arr.sort((a, b) => b.year - a.year || b.weekNumber - a.weekNumber);
    }
    return arr;
  }, [channelTests, filter, sort]);

  return (
    <div>
      <div className="mb-8">
        <div className="text-xs uppercase tracking-[0.2em] text-stone-500 mb-2">
          Archive {activeChannel !== "all" && `· ${activeChannel}`}
        </div>
        <h1
          className="text-5xl font-black tracking-tight leading-none"
          style={{ fontFamily: "'Fraunces', serif" }}
        >
          Every test, ever.
        </h1>
      </div>

      <div className="flex gap-3 mb-6 flex-wrap">
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="px-3 py-2 bg-white border rounded-md text-sm"
          style={{ borderColor: "#e7e2d6" }}
        >
          <option value="all">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="px-3 py-2 bg-white border rounded-md text-sm"
          style={{ borderColor: "#e7e2d6" }}
        >
          <option value="ice">Sort by ICE</option>
          <option value="newest">Newest first</option>
          <option value="week">By week</option>
        </select>
        <div className="ml-auto text-sm text-stone-600 self-center">
          {filtered.length} {filtered.length === 1 ? "test" : "tests"}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div
          className="bg-white border-2 border-dashed rounded-lg p-12 text-center"
          style={{ borderColor: "#e7e2d6" }}
        >
          <div className="text-stone-600 text-sm">
            No tests match this filter.
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((test, i) => (
            <div key={test.id}>
              <div
                className="text-[10px] uppercase tracking-widest text-stone-400 mb-1 ml-4 flex items-center gap-2"
                style={{ fontFamily: "'JetBrains Mono', monospace" }}
              >
                <span>
                  W{String(test.weekNumber).padStart(2, "0")} · {test.year}
                </span>
                <span>·</span>
                <span>{test.channel}</span>
              </div>
              <TestCard
                test={test}
                rank={i + 1}
                expanded={expanded === test.id}
                onToggle={() =>
                  setExpanded(expanded === test.id ? null : test.id)
                }
                updateTest={updateTest}
                deleteTest={deleteTest}
                setResultModal={setResultModal}
                showChannel
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ============ TEST CARD ============ */
function TestCard({
  test,
  rank,
  expanded,
  onToggle,
  updateTest,
  deleteTest,
  setResultModal,
  promoteAction,
  parkAction,
  unparkAction,
  showChannel,
}) {
  const ice = calcICE(test.impact, test.confidence, test.ease);
  const status = getStatus(test.status);
  const iceColor =
    Number(ice) >= 7 ? "#15803d" : Number(ice) >= 5 ? "#a16207" : "#78716c";
  const chColor = test.channel ? channelColor(test.channel) : "#94a3b8";

  const isStaticStatus = test.status === "idea" || test.status === "parked";
  const dropdownStatusIds = new Set([
    "in-progress",
    "live",
    "completed",
    "killed",
    test.status,
  ]);
  const dropdownOptions = STATUSES.filter((s) =>
    dropdownStatusIds.has(s.id)
  );

  const showLogResultBtn =
    !test.result && !["idea", "parked", "killed"].includes(test.status);

  return (
    <div
      className="bg-white border rounded-lg overflow-hidden transition-shadow hover:shadow-sm"
      style={{ borderColor: "#e7e2d6" }}
    >
      <div className="p-4 flex items-start gap-4">
        <div className="flex-shrink-0 w-8 text-center">
          <div
            className="text-xs uppercase tracking-widest text-stone-400 mb-1"
            style={{ fontFamily: "'JetBrains Mono', monospace" }}
          >
            #{rank}
          </div>
        </div>

        <div
          className="flex-shrink-0 w-20 border-r pr-4 text-center"
          style={{ borderColor: "#e7e2d6" }}
        >
          <div className="text-[9px] uppercase tracking-widest text-stone-500 mb-1">
            ICE
          </div>
          <div
            className="text-3xl font-bold leading-none"
            style={{ fontFamily: "'JetBrains Mono', monospace", color: iceColor }}
          >
            {ice}
          </div>
          <div
            className="text-[10px] text-stone-500 mt-2"
            style={{ fontFamily: "'JetBrains Mono', monospace" }}
          >
            {test.impact}·{test.confidence}·{test.ease}
          </div>
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-3">
            <button onClick={onToggle} className="text-left flex-1 group">
              {showChannel && test.channel && (
                <div className="flex items-center gap-1.5 mb-1">
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: chColor }}
                  />
                  <span
                    className="text-[10px] uppercase tracking-widest font-medium"
                    style={{ color: chColor }}
                  >
                    {test.channel}
                  </span>
                </div>
              )}
              <h3
                className="text-lg font-semibold text-stone-900 leading-snug group-hover:underline decoration-stone-300"
                style={{ fontFamily: "'Fraunces', serif" }}
              >
                {test.title}
              </h3>
              {test.targetMetric && (
                <div className="flex items-center gap-2 mt-1 text-xs text-stone-600">
                  <Target size={11} />
                  <span>Target: {test.targetMetric}</span>
                </div>
              )}
            </button>

            <div className="flex items-center gap-2 flex-shrink-0">
              {test.status === "idea" && promoteAction && (
                <button
                  onClick={promoteAction}
                  className="text-xs px-3 py-1.5 rounded-md flex items-center gap-1.5 font-medium transition-colors"
                  style={{ backgroundColor: "#1c1917", color: "white" }}
                  title="Commit this idea to the current week"
                >
                  <Send size={12} />
                  Run this week
                </button>
              )}
              {test.status === "idea" && parkAction && (
                <button
                  onClick={parkAction}
                  className="text-xs px-2.5 py-1.5 border rounded-md hover:bg-stone-100 text-stone-700 flex items-center gap-1.5 transition-colors"
                  style={{ borderColor: "#e7e2d6" }}
                  title="Set aside without committing — you can revive it later"
                >
                  <PauseCircle size={12} />
                  Park
                </button>
              )}
              {test.status === "parked" && unparkAction && (
                <button
                  onClick={unparkAction}
                  className="text-xs px-3 py-1.5 rounded-md flex items-center gap-1.5 font-medium transition-colors"
                  style={{ backgroundColor: "#1c1917", color: "white" }}
                  title="Move back to the active pipeline"
                >
                  <Undo2 size={12} />
                  Move back
                </button>
              )}
              {showLogResultBtn && (
                <button
                  onClick={() => setResultModal(test)}
                  className="text-xs px-2.5 py-1 border rounded-md hover:bg-stone-900 hover:text-white hover:border-stone-900 text-stone-700 flex items-center gap-1.5 transition-colors"
                  style={{ borderColor: "#e7e2d6" }}
                  title="Log the outcome of this test"
                >
                  <CheckCircle2 size={12} />
                  Log result
                </button>
              )}
              {isStaticStatus ? (
                <span
                  className="px-2.5 py-1 text-xs font-medium rounded-full"
                  style={{ backgroundColor: status.bg, color: status.color }}
                >
                  {status.label}
                </span>
              ) : (
                <select
                  value={test.status}
                  onChange={(e) => {
                    const newStatus = e.target.value;
                    if (newStatus === "completed" && !test.result) {
                      setResultModal(test);
                    } else {
                      updateTest(test.id, { status: newStatus });
                    }
                  }}
                  className="px-2 py-1 text-xs font-medium rounded-full border-0 cursor-pointer"
                  style={{
                    backgroundColor: status.bg,
                    color: status.color,
                  }}
                >
                  {dropdownOptions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              )}
              <button
                onClick={onToggle}
                className="p-1.5 hover:bg-stone-100 rounded text-stone-500"
              >
                {expanded ? (
                  <ChevronUp size={16} />
                ) : (
                  <ChevronDown size={16} />
                )}
              </button>
            </div>
          </div>

          {test.hypothesis && !expanded && (
            <div className="mt-2 text-sm text-stone-600 italic line-clamp-1">
              "{test.hypothesis}"
            </div>
          )}

          {test.result && (
            <div className="mt-3 flex items-center gap-3 text-xs">
              <div className="flex items-center gap-1.5">
                {test.result.metricMoved ? (
                  <CheckCircle2 size={14} style={{ color: "#15803d" }} />
                ) : (
                  <XCircle size={14} style={{ color: "#991b1b" }} />
                )}
                <span className="text-stone-700">
                  Metric {test.result.metricMoved ? "moved" : "didn't move"}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {test.result.hypothesisCorrect ? (
                  <CheckCircle2 size={14} style={{ color: "#15803d" }} />
                ) : (
                  <XCircle size={14} style={{ color: "#991b1b" }} />
                )}
                <span className="text-stone-700">
                  Hypothesis{" "}
                  {test.result.hypothesisCorrect ? "correct" : "wrong"}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {expanded && (
        <div
          className="border-t bg-stone-50/50 p-5 space-y-4"
          style={{ borderColor: "#e7e2d6" }}
        >
          {test.hypothesis && (
            <div>
              <div className="text-[10px] uppercase tracking-widest text-stone-500 mb-1">
                Hypothesis
              </div>
              <div
                className="text-stone-800"
                style={{ fontFamily: "'Fraunces', serif", fontStyle: "italic" }}
              >
                "{test.hypothesis}"
              </div>
            </div>
          )}

          {test.description && (
            <div>
              <div className="text-[10px] uppercase tracking-widest text-stone-500 mb-1">
                Description
              </div>
              <div className="text-sm text-stone-700">{test.description}</div>
            </div>
          )}

          <div className="grid grid-cols-3 gap-4 pt-2">
            <ScoreEdit
              label="Impact"
              value={test.impact}
              onChange={(v) => updateTest(test.id, { impact: v })}
            />
            <ScoreEdit
              label="Confidence"
              value={test.confidence}
              onChange={(v) => updateTest(test.id, { confidence: v })}
            />
            <ScoreEdit
              label="Ease"
              value={test.ease}
              onChange={(v) => updateTest(test.id, { ease: v })}
            />
          </div>

          {test.result && (
            <div
              className="mt-4 p-4 rounded-lg border"
              style={{ borderColor: "#e7e2d6", backgroundColor: "#fafaf7" }}
            >
              <div className="text-[10px] uppercase tracking-widest text-stone-500 mb-2 flex items-center gap-2">
                <Trophy size={11} />
                Outcome
              </div>
              {test.result.actualResult && (
                <div className="text-sm text-stone-700 mb-2">
                  {test.result.actualResult}
                </div>
              )}
              <div className="flex flex-wrap gap-3 text-xs">
                <span
                  className="px-2 py-1 rounded"
                  style={{
                    backgroundColor: test.result.metricMoved
                      ? "#dcfce7"
                      : "#fee2e2",
                    color: test.result.metricMoved ? "#15803d" : "#991b1b",
                  }}
                >
                  {test.result.metricMoved ? "✓" : "✗"} Metric{" "}
                  {test.result.metricMoved ? "moved" : "didn't move"}
                </span>
                <span
                  className="px-2 py-1 rounded"
                  style={{
                    backgroundColor: test.result.hypothesisCorrect
                      ? "#dcfce7"
                      : "#fee2e2",
                    color: test.result.hypothesisCorrect ? "#15803d" : "#991b1b",
                  }}
                >
                  {test.result.hypothesisCorrect ? "✓" : "✗"} Hypothesis{" "}
                  {test.result.hypothesisCorrect ? "correct" : "wrong"}
                </span>
              </div>
            </div>
          )}

          <div
            className="flex justify-between pt-3 border-t"
            style={{ borderColor: "#e7e2d6" }}
          >
            <button
              onClick={() => deleteTest(test.id)}
              className="text-xs text-red-700 hover:text-red-900 flex items-center gap-1.5"
            >
              <Trash2 size={12} />
              Delete
            </button>
            {showLogResultBtn && (
              <button
                onClick={() => setResultModal(test)}
                className="px-4 py-2 bg-stone-900 text-white rounded-md text-sm font-medium hover:bg-stone-800 flex items-center gap-2"
              >
                <CheckCircle2 size={14} />
                Log result
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ============ RESULT MODAL ============ */
function ResultModal({ test, onSave, onClose }) {
  const [metricMoved, setMetricMoved] = useState(null);
  const [hypothesisCorrect, setHypothesisCorrect] = useState(null);
  const [actualResult, setActualResult] = useState("");

  const canSave = metricMoved !== null && hypothesisCorrect !== null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(28, 25, 23, 0.6)" }}
      onClick={onClose}
    >
      <div
        className="bg-white rounded-lg max-w-lg w-full p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="text-xs uppercase tracking-[0.2em] text-stone-500 mb-2">
          Log result · {test.channel}
        </div>
        <h2
          className="text-2xl font-bold tracking-tight mb-1 leading-tight"
          style={{ fontFamily: "'Fraunces', serif" }}
        >
          {test.title}
        </h2>
        {test.hypothesis && (
          <div
            className="text-sm text-stone-600 italic mb-6"
            style={{ fontFamily: "'Fraunces', serif" }}
          >
            "{test.hypothesis}"
          </div>
        )}

        <div className="space-y-5">
          <BoolGroup
            label={`Did "${test.targetMetric || "the target metric"}" actually move?`}
            value={metricMoved}
            onChange={setMetricMoved}
          />
          <BoolGroup
            label="Was your hypothesis correct?"
            value={hypothesisCorrect}
            onChange={setHypothesisCorrect}
          />
          <div>
            <Label>What actually happened?</Label>
            <textarea
              value={actualResult}
              onChange={(e) => setActualResult(e.target.value)}
              rows={3}
              placeholder="The actual numbers, surprises, learnings…"
              className="w-full px-3 py-2 bg-stone-50 border rounded-md text-sm focus:outline-none focus:border-stone-900 resize-none"
              style={{ borderColor: "#e7e2d6" }}
            />
          </div>
        </div>

        <div
          className="flex justify-end gap-2 mt-6 pt-4 border-t"
          style={{ borderColor: "#e7e2d6" }}
        >
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm text-stone-600 hover:text-stone-900"
          >
            Cancel
          </button>
          <button
            onClick={() =>
              onSave({
                metricMoved,
                hypothesisCorrect,
                actualResult: actualResult.trim(),
              })
            }
            disabled={!canSave}
            className="px-5 py-2 bg-stone-900 text-white rounded-md text-sm font-medium hover:bg-stone-800 disabled:opacity-30 disabled:cursor-not-allowed"
          >
            Save result
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============ CHANNEL MANAGER MODAL ============ */
function ChannelManager({ channels, tests, onAdd, onRemove, onClose }) {
  const [newName, setNewName] = useState("");

  const handleAdd = () => {
    if (newName.trim()) {
      onAdd(newName);
      setNewName("");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(28, 25, 23, 0.6)" }}
      onClick={onClose}
    >
      <div
        className="bg-white rounded-lg max-w-md w-full p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-1">
          <div className="text-xs uppercase tracking-[0.2em] text-stone-500">
            Settings
          </div>
          <button
            onClick={onClose}
            className="text-stone-400 hover:text-stone-900"
          >
            <X size={16} />
          </button>
        </div>
        <h2
          className="text-2xl font-bold tracking-tight mb-4"
          style={{ fontFamily: "'Fraunces', serif" }}
        >
          Manage channels
        </h2>

        <div className="space-y-2 mb-4 max-h-64 overflow-y-auto">
          {channels.map((c) => {
            const count = tests.filter((t) => t.channel === c).length;
            return (
              <div
                key={c}
                className="flex items-center justify-between p-3 border rounded-md"
                style={{ borderColor: "#e7e2d6" }}
              >
                <div className="flex items-center gap-2">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: channelColor(c) }}
                  />
                  <span className="text-sm font-medium">{c}</span>
                  <span
                    className="text-xs text-stone-500"
                    style={{ fontFamily: "'JetBrains Mono', monospace" }}
                  >
                    {count} test{count !== 1 ? "s" : ""}
                  </span>
                </div>
                {channels.length > 1 && (
                  <button
                    onClick={() => onRemove(c)}
                    className="text-xs text-red-700 hover:text-red-900"
                    title={
                      count > 0
                        ? "Tests will be moved to Unassigned"
                        : "Remove channel"
                    }
                  >
                    Remove
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div
          className="border-t pt-4"
          style={{ borderColor: "#e7e2d6" }}
        >
          <Label>Add new channel</Label>
          <div className="flex gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAdd()}
              placeholder="e.g. Affiliate, Podcast, Direct Mail"
              className="flex-1 px-3 py-2 bg-stone-50 border rounded-md text-sm focus:outline-none focus:border-stone-900"
              style={{ borderColor: "#e7e2d6" }}
            />
            <button
              onClick={handleAdd}
              disabled={!newName.trim()}
              className="px-4 py-2 bg-stone-900 text-white rounded-md text-sm font-medium hover:bg-stone-800 disabled:opacity-30"
            >
              Add
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============ BUILDING BLOCKS ============ */
function Label({ children, className = "" }) {
  return (
    <label
      className={`block text-[10px] uppercase tracking-widest text-stone-500 mb-1.5 ${className}`}
    >
      {children}
    </label>
  );
}

function ScoreInput({ label, value, onChange }) {
  return (
    <div>
      <Label>{label}</Label>
      <input
        type="number"
        min="1"
        max="10"
        value={value}
        onChange={(e) =>
          onChange(Math.max(1, Math.min(10, Number(e.target.value) || 1)))
        }
        className="w-full px-3 py-2 bg-stone-50 border rounded-md text-lg font-bold text-center focus:outline-none focus:border-stone-900"
        style={{
          borderColor: "#e7e2d6",
          fontFamily: "'JetBrains Mono', monospace",
        }}
      />
    </div>
  );
}

function ScoreEdit({ label, value, onChange }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-widest text-stone-500 mb-1">
        {label}
      </div>
      <input
        type="number"
        min="1"
        max="10"
        value={value}
        onChange={(e) =>
          onChange(Math.max(1, Math.min(10, Number(e.target.value) || 1)))
        }
        className="w-full px-3 py-1.5 bg-white border rounded text-sm font-bold focus:outline-none focus:border-stone-900"
        style={{
          borderColor: "#e7e2d6",
          fontFamily: "'JetBrains Mono', monospace",
        }}
      />
    </div>
  );
}

function BigStat({ label, value, sub, color, icon: Icon }) {
  return (
    <div
      className="bg-white border rounded-lg p-5"
      style={{ borderColor: "#e7e2d6" }}
    >
      <div className="flex items-center justify-between mb-3">
        <div className="text-[10px] uppercase tracking-widest text-stone-500">
          {label}
        </div>
        <Icon size={14} style={{ color }} />
      </div>
      <div
        className="text-4xl font-bold leading-none mb-2"
        style={{ fontFamily: "'JetBrains Mono', monospace", color }}
      >
        {value}
      </div>
      <div className="text-xs text-stone-500">{sub}</div>
    </div>
  );
}

function BoolGroup({ label, value, onChange }) {
  return (
    <div>
      <Label>{label}</Label>
      <div className="flex gap-2">
        <button
          onClick={() => onChange(true)}
          className="flex-1 py-2.5 rounded-md text-sm font-medium border transition-colors flex items-center justify-center gap-2"
          style={{
            borderColor: value === true ? "#15803d" : "#e7e2d6",
            backgroundColor: value === true ? "#dcfce7" : "white",
            color: value === true ? "#15803d" : "#78716c",
          }}
        >
          <CheckCircle2 size={14} /> Yes
        </button>
        <button
          onClick={() => onChange(false)}
          className="flex-1 py-2.5 rounded-md text-sm font-medium border transition-colors flex items-center justify-center gap-2"
          style={{
            borderColor: value === false ? "#991b1b" : "#e7e2d6",
            backgroundColor: value === false ? "#fee2e2" : "white",
            color: value === false ? "#991b1b" : "#78716c",
          }}
        >
          <XCircle size={14} /> No
        </button>
      </div>
    </div>
  );
}

function ChannelSectionHeader({ channel, count, label }) {
  return (
    <div
      className="flex items-baseline gap-3 mb-3 pb-2 border-b"
      style={{ borderColor: "#e7e2d6" }}
    >
      <span
        className="w-2.5 h-2.5 rounded-full self-center flex-shrink-0"
        style={{ backgroundColor: channelColor(channel) }}
      />
      <h3
        className="text-xl font-bold tracking-tight"
        style={{ fontFamily: "'Fraunces', serif", color: "#1c1917" }}
      >
        {channel}
      </h3>
      <span
        className="text-[10px] uppercase tracking-widest text-stone-500"
        style={{ fontFamily: "'JetBrains Mono', monospace" }}
      >
        {count} {count === 1 ? label.replace(/s$/, "") : label}
      </span>
    </div>
  );
}

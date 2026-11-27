import React, { useState, useEffect, useMemo } from "react";
import {
  FaUsers,
  FaUserTie,
  FaBriefcase,
  FaUserShield,
  FaSync,
  FaArrowUp,
  FaArrowDown,
  FaCheckCircle,
  FaExclamationCircle,
  FaChartPie,
  FaRegSmile,
} from "react-icons/fa";
import { FiChevronRight, FiTrendingUp } from "react-icons/fi";
import axios, { AxiosError } from "axios";
import localforage from "localforage";
import { useNavigate, Link } from "react-router-dom";
import { toast, Toaster } from "react-hot-toast";
import Api from "../components/Api";

const USERS_ENDPOINT = `${Api}/admin/getUsers`;
const ASSISTANTS_ENDPOINT = `${Api}/admin/getAssistant`;
const ADMINS_ENDPOINT = `${Api}/admin/getAdmins`;
const DEEP = "#17231a";

// --------------------------------------------------
// Types
// --------------------------------------------------

interface Plan {
  name: string;
  expiresAt: string;
}

interface UserRecord {
  _id: string;
  firstname: string;
  lastname: string;
  email: string;
  plan?: Plan | null;
  jobs?: string[];
  assistant?: string | null;
  createdAt: string;
}

interface AssistantRecord {
  _id: string;
  firstname: string;
  lastname: string;
  email: string;
  status?: "online" | "offline" | "busy" | "away";
  clients?: string[];
  jobs?: string[];
  createdAt: string;
}

interface AdminRecord {
  _id: string;
  firstname: string;
  lastname: string;
  email: string;
  role?: string;
  createdAt?: string;
}

interface ApiEnvelope<T> {
  success?: boolean;
  data?: T[] | { [k: string]: T[] };
  users?: T[];
  admins?: T[];
  message?: string;
}

// --------------------------------------------------
// Helpers
// --------------------------------------------------

const extractArray = <T,>(payload: ApiEnvelope<T> | T[] | any): T[] => {
  if (Array.isArray(payload)) return payload as T[];
  if (Array.isArray(payload?.data)) return payload.data as T[];
  if (payload?.data && Array.isArray(payload.data.admins))
    return payload.data.admins as T[];
  if (payload?.data && Array.isArray(payload.data.users))
    return payload.data.users as T[];
  if (Array.isArray(payload?.users)) return payload.users as T[];
  if (Array.isArray(payload?.admins)) return payload.admins as T[];
  return [];
};

const formatNumber = (n: number) =>
  n >= 1000 ? n.toLocaleString("en-GB") : String(n);

const isPlanExpired = (plan?: Plan | null) => {
  if (!plan?.expiresAt) return false;
  try {
    return new Date(plan.expiresAt) < new Date();
  } catch {
    return false;
  }
};

const getInitials = (first?: string, last?: string) => {
  const a = (first || "").charAt(0) || "?";
  const b = (last || "").charAt(0) || "";
  return `${a}${b}`.toUpperCase();
};

const startOfDay = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate());

const daysAgo = (n: number) => {
  const d = startOfDay(new Date());
  d.setDate(d.getDate() - n);
  return d;
};

// --------------------------------------------------
// UI primitives (mirrors JobScreen)
// --------------------------------------------------

const SectionHeader: React.FC<{ title: string; description?: string }> = ({
  title,
  description,
}) => (
  <div className="mb-4">
    <div className="flex items-center gap-2">
      <span className="w-1 h-5 bg-[#4eaa3c] rounded-full" />
      <h2 className="font-bold text-gray-900 text-lg">{title}</h2>
    </div>
    {description && (
      <p className="text-xs text-gray-400 mt-1 pl-3">{description}</p>
    )}
  </div>
);

const StatCard: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  tint: string;
  trend?: { value: number; label?: string };
  href?: string;
}> = ({ icon, label, value, tint, trend, href }) => {
  const inner = (
    <div className="group relative overflow-hidden rounded-2xl border border-gray-100 bg-white p-5 shadow-sm transition hover:border-emerald-200 hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-xl ${tint}`}
        >
          {icon}
        </div>
        {href && (
          <FiChevronRight className="text-gray-300 transition group-hover:translate-x-0.5 group-hover:text-gray-500" />
        )}
      </div>

      <p className="mt-3 text-xs font-semibold text-gray-500">{label}</p>
      <p className="mt-0.5 text-3xl font-bold leading-tight text-[#17231a]">
        {value}
      </p>

      {trend && (
        <div className="mt-2 flex items-center gap-1 text-[11px] font-semibold">
          {trend.value >= 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">
              <FaArrowUp className="text-[8px]" />+{trend.value}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-rose-700">
              <FaArrowDown className="text-[8px]" />
              {trend.value}
            </span>
          )}
          <span className="text-gray-400">{trend.label || "this week"}</span>
        </div>
      )}
    </div>
  );

  return href ? (
    <Link to={href} className="block">
      {inner}
    </Link>
  ) : (
    inner
  );
};

const MiniStat: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  tint: string;
}> = ({ icon, label, value, tint }) => (
  <div className="flex items-center gap-3">
    <div
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tint}`}
    >
      {icon}
    </div>
    <div className="min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
        {label}
      </p>
      <p className="text-sm font-bold text-[#17231a] leading-tight">{value}</p>
    </div>
  </div>
);

// Donut (SVG) — pure CSS/SVG, no libs
const DonutChart: React.FC<{
  data: { label: string; value: number; color: string }[];
  size?: number;
  trackColor?: string;
  textColor?: string;
}> = ({ data, size = 140, trackColor = "#f3f4f6", textColor = DEEP }) => {
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const radius = size / 2 - 12;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="flex items-center gap-5">
      <svg width={size} height={size} className="-rotate-90 shrink-0">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={12}
        />
        {data.map((d) => {
          const len = (d.value / total) * circumference;
          const dash = `${len} ${circumference - len}`;
          const dashOffset = -offset;
          offset += len;
          return (
            <circle
              key={d.label}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={d.color}
              strokeWidth={12}
              strokeDasharray={dash}
              strokeDashoffset={dashOffset}
              strokeLinecap="round"
            />
          );
        })}
        <text
          x="50%"
          y="50%"
          textAnchor="middle"
          dominantBaseline="middle"
          className="rotate-90"
          style={{
            transform: "rotate(90deg)",
            transformOrigin: "center",
            fontSize: 18,
            fontWeight: 700,
            fill: textColor,
          }}
        >
          {total}
        </text>
      </svg>

      <div className="min-w-0 flex-1 space-y-2">
        {data.map((d) => (
          <div
            key={d.label}
            className="flex items-center justify-between gap-3 text-[11px]"
          >
            <span className="flex items-center gap-2 truncate">
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: d.color }}
              />
              <span className="truncate font-semibold opacity-80">
                {d.label}
              </span>
            </span>
            <span className="shrink-0 font-bold">{d.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

const EmptyBlock: React.FC<{ label: string }> = ({ label }) => (
  <div className="rounded-xl border border-dashed border-gray-200 p-6 text-center text-xs italic text-gray-400">
    {label}
  </div>
);

// --------------------------------------------------
// Main
// --------------------------------------------------

const OverviewPage: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [assistants, setAssistants] = useState<AssistantRecord[]>([]);
  const [admins, setAdmins] = useState<AdminRecord[]>([]);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const fetchAll = async () => {
    try {
      setLoading(true);
      setError(null);

      const token = await localforage.getItem<string>("authToken");
      const headers = token ? { Authorization: `Bearer ${token}` } : undefined;

      const [usersRes, assistantsRes, adminsRes] = await Promise.allSettled([
        axios.get<ApiEnvelope<UserRecord>>(USERS_ENDPOINT, { headers }),
        axios.get<ApiEnvelope<AssistantRecord>>(ASSISTANTS_ENDPOINT, {
          headers,
        }),
        axios.get<ApiEnvelope<AdminRecord>>(ADMINS_ENDPOINT, { headers }),
      ]);

      if (usersRes.status === "fulfilled")
        setUsers(extractArray<UserRecord>(usersRes.value.data));
      else console.warn("Users fetch failed", usersRes.reason);

      if (assistantsRes.status === "fulfilled")
        setAssistants(extractArray<AssistantRecord>(assistantsRes.value.data));
      else console.warn("Assistants fetch failed", assistantsRes.reason);

      if (adminsRes.status === "fulfilled")
        setAdmins(extractArray<AdminRecord>(adminsRes.value.data));
      else console.warn("Admins fetch failed", adminsRes.reason);

      setLastUpdated(new Date());

      const authErr = [usersRes, assistantsRes, adminsRes].find(
        (r) =>
          r.status === "rejected" &&
          (r.reason as AxiosError)?.response?.status === 401,
      );
      if (authErr) {
        await localforage.removeItem("authToken");
        toast.error("Your session has expired.");
        navigate("/", { replace: true });
        return;
      }

      const anyRejected = [usersRes, assistantsRes, adminsRes].some(
        (r) => r.status === "rejected",
      );
      if (anyRejected) setError("Some records could not be loaded.");
    } catch (err: any) {
      console.error("Overview fetch error:", err);
      setError(err?.message || "Failed to load overview data.");
      toast.error("Failed to load overview data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --------------------------------------------------
  // Derived analytics (trimmed)
  // --------------------------------------------------

  const analytics = useMemo(() => {
    const today = startOfDay(new Date());

    const totalUsers = users.length;
    const usersWithPlan = users.filter((u) => u.plan?.name);
    const usersWithoutPlan = totalUsers - usersWithPlan.length;
    const activePlanCount = usersWithPlan.filter(
      (u) => !isPlanExpired(u.plan),
    ).length;
    const expiredPlanCount = usersWithPlan.length - activePlanCount;
    const usersWithJobs = users.filter((u) => (u.jobs?.length || 0) > 0).length;
    const usersWithAssistant = users.filter((u) => !!u.assistant).length;
    const totalJobs = users.reduce((sum, u) => sum + (u.jobs?.length || 0), 0);
    const newUsers7d = users.filter(
      (u) => new Date(u.createdAt) >= daysAgo(6),
    ).length;

    // Plan breakdown
    const planMap = new Map<string, number>();
    usersWithPlan.forEach((u) => {
      const name = u.plan!.name;
      planMap.set(name, (planMap.get(name) || 0) + 1);
    });
    const planBreakdown = Array.from(planMap.entries())
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value);

    const totalAssistants = assistants.length;
    const onlineAssistants = assistants.filter(
      (a) => a.status === "online",
    ).length;
    const totalAdmins = admins.length;

    // 14-day user signup trend
    const trendDays = 14;
    const trendLabels: string[] = [];
    const userTrend: number[] = [];

    for (let i = trendDays - 1; i >= 0; i--) {
      const day = daysAgo(i);
      const next = new Date(day);
      next.setDate(next.getDate() + 1);
      trendLabels.push(
        day.toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
        }),
      );
      userTrend.push(
        users.filter((u) => {
          const d = new Date(u.createdAt);
          return d >= day && d < next;
        }).length,
      );
    }

    // Recent users
    const recentUsers = [...users]
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      )
      .slice(0, 6);

    return {
      totalUsers,
      usersWithPlan: usersWithPlan.length,
      usersWithoutPlan,
      activePlanCount,
      expiredPlanCount,
      usersWithJobs,
      usersWithAssistant,
      totalJobs,
      newUsers7d,
      planBreakdown,
      totalAssistants,
      onlineAssistants,
      totalAdmins,
      trendLabels,
      userTrend,
      recentUsers,
      // kept for potential future use but not rendered:
      _today: today,
    };
  }, [users, assistants, admins]);

  // --------------------------------------------------
  // Loading skeleton
  // --------------------------------------------------

  if (loading) {
    return (
      <div className="w-full max-w-[1400px] mx-auto space-y-6 px-2 py-2">
        <Toaster position="top-center" />
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="h-8 w-56 rounded-md bg-gray-100 animate-pulse" />
            <div className="h-4 w-72 rounded-md bg-gray-100 animate-pulse" />
          </div>
        </section>
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm"
            >
              <div className="h-10 w-10 rounded-xl bg-gray-100 animate-pulse" />
              <div className="mt-3 h-3 w-20 rounded bg-gray-100 animate-pulse" />
              <div className="mt-2 h-8 w-16 rounded bg-gray-100 animate-pulse" />
            </div>
          ))}
        </section>
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm"
            >
              <div className="h-4 w-28 rounded bg-gray-100 animate-pulse" />
              <div className="mt-4 h-32 rounded bg-gray-100 animate-pulse" />
            </div>
          ))}
        </section>
      </div>
    );
  }

  // --------------------------------------------------
  // Page
  // --------------------------------------------------

  const a = analytics;

  return (
    <div className="w-full max-w-[1400px] mx-auto space-y-6 px-4 sm:px-6 py-6">
      <Toaster position="top-center" />

      {/* Header */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#17231a] tracking-tight">
            Overview
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            A snapshot of your workspace •{" "}
            {lastUpdated
              ? `Updated ${lastUpdated.toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}`
              : "—"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {error && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-[11px] font-semibold text-amber-700">
              <FaExclamationCircle className="text-[9px]" />
              Partial data
            </span>
          )}
          <button
            onClick={fetchAll}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-xs font-semibold text-gray-700 transition hover:bg-gray-50"
          >
            <FaSync className="text-[10px]" />
            Refresh
          </button>
        </div>
      </section>

      {/* Top KPI cards */}
      <section className="grid grid-cols-2 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          icon={<FaUsers className="text-blue-600 text-sm" />}
          label="Total users"
          value={formatNumber(a.totalUsers)}
          tint="bg-blue-50"
          trend={{ value: a.newUsers7d, label: "new this week" }}
          href="/admin/users"
        />
        <StatCard
          icon={<FaUserTie className="text-[#4eaa3c] text-sm" />}
          label="Assistants"
          value={formatNumber(a.totalAssistants)}
          tint="bg-emerald-50"
          trend={{
            value: a.onlineAssistants,
            label: "online now",
          }}
          href="/admin/assistant"
        />
        <StatCard
          icon={<FaBriefcase className="text-violet-600 text-sm" />}
          label="Jobs assigned"
          value={formatNumber(a.totalJobs)}
          tint="bg-violet-50"
        />
        <StatCard
          icon={<FaUserShield className="text-amber-600 text-sm" />}
          label="Administrators"
          value={formatNumber(a.totalAdmins)}
          tint="bg-amber-50"
          href="/admin/profile"
        />
      </section>

      {/* Plan status KPIs */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <MiniStat
            icon={<FaUsers className="text-[#4eaa3c] text-sm" />}
            label="With a plan"
            value={a.usersWithPlan}
            tint="bg-emerald-50"
          />
        </div>
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <MiniStat
            icon={<FaRegSmile className="text-gray-500 text-sm" />}
            label="No plan"
            value={a.usersWithoutPlan}
            tint="bg-gray-50"
          />
        </div>
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <MiniStat
            icon={<FaCheckCircle className="text-emerald-600 text-sm" />}
            label="Active plans"
            value={a.activePlanCount}
            tint="bg-emerald-50"
          />
        </div>
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <MiniStat
            icon={<FaExclamationCircle className="text-rose-600 text-sm" />}
            label="Expired plans"
            value={a.expiredPlanCount}
            tint="bg-rose-50"
          />
        </div>
      </section>

      {/* Plan distribution (now using the dark card treatment) + recent users */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Plan distribution — dark card, carried over from old Snapshot banner */}
        <div className="relative overflow-hidden rounded-2xl bg-[#14251a] p-5 sm:p-7 text-white shadow-lg shadow-green-950/10">
          <div className="pointer-events-none absolute -right-12 -top-16 h-64 w-64 rounded-full bg-[#4eaa3c]/20 blur-3xl" />
          <div className="pointer-events-none absolute right-0 bottom-0 opacity-[0.07]">
            <FaChartPie size={180} />
          </div>

          <div className="relative z-10">
            <div className="mb-5 flex items-center gap-2">
              <span className="h-5 w-1 rounded-full bg-[#4eaa3c]" />
              <h2 className="text-lg font-bold text-white">
                Plan distribution
              </h2>
            </div>
            <p className="-mt-3 mb-5 pl-3 text-[11px] text-gray-400">
              How your users are subscribed.
            </p>

            {a.planBreakdown.length > 0 ? (
              <DonutChart
                data={a.planBreakdown.map((p, i) => ({
                  label: p.label,
                  value: p.value,
                  color: ["#4eaa3c", "#60a5fa", "#a78bfa", "#fbbf24"][i % 4],
                }))}
                trackColor="rgba(255,255,255,0.08)"
                textColor="#ffffff"
              />
            ) : (
              <div className="rounded-xl border border-dashed border-white/15 p-6 text-center text-xs italic text-gray-400">
                No active plans yet.
              </div>
            )}
          </div>
        </div>

        {/* Recent users */}
        <div className="rounded-2xl border border-gray-100 bg-white p-5 sm:p-7 shadow-sm">
          <SectionHeader
            title="Recent users"
            description="Newest registrations."
          />
          {a.recentUsers.length > 0 ? (
            <div className="divide-y divide-gray-100">
              {a.recentUsers.map((u) => (
                <div key={u._id} className="flex items-center gap-3 py-3">
                  <div
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[10px] font-bold text-white"
                    style={{ backgroundColor: DEEP }}
                  >
                    {getInitials(u.firstname, u.lastname)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[#17231a]">
                      {u.firstname} {u.lastname}
                    </p>
                    <p className="truncate text-[11px] text-gray-400">
                      {u.email}
                    </p>
                  </div>
                  <span className="shrink-0 text-[10px] font-semibold text-gray-400">
                    {new Date(u.createdAt).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                    })}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyBlock label="No users yet." />
          )}
        </div>
      </section>

      {/* User signups — 14-day trend */}
      <section className="rounded-2xl border border-gray-100 bg-white p-5 sm:p-7 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <SectionHeader
            title="User signups — last 14 days"
            description="New users joining each day."
          />
          <div className="flex items-center gap-2 text-[11px] font-semibold text-gray-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#4eaa3c]" />
              Users
            </span>
            <span className="ml-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">
              <FiTrendingUp className="text-[9px]" />
              {a.newUsers7d} in last 7d
            </span>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto -mx-5 sm:-mx-7 px-5 sm:px-7">
          <div className="flex items-end gap-2 min-w-[640px] h-40">
            {a.trendLabels.map((label, i) => {
              const u = a.userTrend[i] || 0;
              const max = Math.max(1, ...a.userTrend);
              const uh = Math.round((u / max) * 100);
              return (
                <div
                  key={label}
                  className="flex-1 flex flex-col items-center gap-1"
                >
                  <div className="flex h-32 w-full items-end justify-center">
                    <div
                      className="w-3 rounded-t-md bg-[#4eaa3c] transition-all"
                      style={{ height: `${uh}%` }}
                      title={`${u} users`}
                    />
                  </div>
                  <span className="text-[9px] font-semibold text-gray-400 whitespace-nowrap">
                    {label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Assignment snapshot (mini KPI row) */}
      <section className="grid grid-cols-2 gap-4">
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <MiniStat
            icon={<FaBriefcase className="text-violet-600 text-sm" />}
            label="Users with jobs"
            value={a.usersWithJobs}
            tint="bg-violet-50"
          />
        </div>
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <MiniStat
            icon={<FaUserTie className="text-[#4eaa3c] text-sm" />}
            label="Users with assistant"
            value={a.usersWithAssistant}
            tint="bg-emerald-50"
          />
        </div>
      </section>
    </div>
  );
};

export default OverviewPage;

import React, { useState, useEffect, useMemo } from "react";
import {
  FaUser,
  FaCalendar,
  FaSearch,
  FaSync,
  FaEye,
  FaUserFriends,
  FaBriefcase,
  FaComments,
  FaCircle,
  FaUserCheck,
  FaEnvelope,
  FaShieldAlt,
  FaChevronDown,
  FaArrowLeft,
} from "react-icons/fa";
import { IoClose } from "react-icons/io5";
import { FiChevronRight } from "react-icons/fi";
import axios, { AxiosError } from "axios";
import { toast, Toaster } from "react-hot-toast";
import Api from "../components/Api";

const ASSISTANTS_ENDPOINT = `${Api}/admin/getAssistant`;
const PRIMARY_COLOR = "#4eaa3c";
const DEEP = "#17231a";

// --------------------------------------------------
// Types
// --------------------------------------------------

interface Assistant {
  _id: string;
  firstname: string;
  lastname: string;
  email: string;
  status: "online" | "offline" | "busy" | "away";
  clients: string[];
  jobs: string[];
  notifications: any[];
  messages: string[];
  resetCode?: string | null;
  resetCodeExpires?: string | null;
  createdAt: string;
  updatedAt: string;
  __v: number;
}

interface ApiResponse {
  success: boolean;
  data?: Assistant[];
  message?: string;
}

// --------------------------------------------------
// Helpers
// --------------------------------------------------

const getSafeAssistantName = (a: Assistant) =>
  `${a.firstname || "Unknown"} ${a.lastname || "Assistant"}`;

const getAssistantInitials = (a: Assistant) => {
  const first = a.firstname?.charAt(0) || "A";
  const last = a.lastname?.charAt(0) || "A";
  return `${first}${last}`.toUpperCase();
};

const getSafeEmail = (a: Assistant) => a.email || "N/A";
const getSafeStatus = (a: Assistant) => a.status || "offline";
const getClientCount = (a: Assistant) => a.clients?.length || 0;
const getJobCount = (a: Assistant) => a.jobs?.length || 0;
const getMessageCount = (a: Assistant) => a.messages?.length || 0;
const getSafeCreatedAt = (a: Assistant) =>
  a.createdAt || new Date().toISOString();

const getStatusText = (status: string) => {
  if (!status) return "Unknown";
  return status.charAt(0).toUpperCase() + status.slice(1);
};

const formatDate = (dateString: string) => {
  if (!dateString) return "N/A";
  try {
    return new Date(dateString).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "Invalid Date";
  }
};

const formatSimpleDate = (dateString: string) => {
  if (!dateString) return "N/A";
  try {
    return new Date(dateString).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "Invalid Date";
  }
};

// Status pill + dot styles (mirrors JobScreen STATUS_STYLES rhythm)
const STATUS_PILL: Record<string, string> = {
  online: "bg-emerald-50 text-emerald-700",
  offline: "bg-gray-100 text-gray-600",
  busy: "bg-rose-50 text-rose-700",
  away: "bg-amber-50 text-amber-700",
};

const STATUS_DOT: Record<string, string> = {
  online: "bg-emerald-500",
  offline: "bg-gray-400",
  busy: "bg-rose-500",
  away: "bg-amber-500",
};

// --------------------------------------------------
// Reusable UI pieces (mirrors JobScreen)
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

const baseInput =
  "w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-[#4eaa3c] focus:ring-4 focus:ring-green-50";

const DetailRow: React.FC<{
  icon: React.ReactNode;
  label: string;
  value?: React.ReactNode;
}> = ({ icon, label, value }) => (
  <div className="flex items-start gap-3 py-3">
    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-[#4eaa3c] text-xs">
      {icon}
    </div>
    <div className="min-w-0 flex-1">
      <p className="text-xs font-semibold text-gray-500">{label}</p>
      <div className="mt-0.5 break-words text-sm font-semibold text-gray-900">
        {value || <span className="text-gray-400 font-normal">Not set</span>}
      </div>
    </div>
  </div>
);

const StatusPill = ({ status }: { status: string }) => {
  const key = status.toLowerCase();
  const pill = STATUS_PILL[key] || "bg-gray-100 text-gray-600";
  const dot = STATUS_DOT[key] || "bg-gray-400";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold ${pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {getStatusText(status)}
    </span>
  );
};

const StatCard: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: number;
  tint: string;
}> = ({ icon, label, value, tint }) => (
  <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
    <div className="flex items-center gap-3">
      <div
        className={`flex h-10 w-10 items-center justify-center rounded-xl ${tint}`}
      >
        {icon}
      </div>
      <div>
        <p className="text-xs font-semibold text-gray-500">{label}</p>
        <p className="text-2xl font-bold text-[#17231a] leading-tight">
          {value}
        </p>
      </div>
    </div>
  </div>
);

// --------------------------------------------------
// Main
// --------------------------------------------------

const AssistantsPage: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [assistants, setAssistants] = useState<Assistant[]>([]);
  const [filteredAssistants, setFilteredAssistants] = useState<Assistant[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState<string>("all");
  const [selectedAssistant, setSelectedAssistant] = useState<Assistant | null>(
    null,
  );
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(10);

  const extractAssistantsFromResponse = (
    response: ApiResponse,
  ): Assistant[] => {
    if (Array.isArray(response?.data)) return response.data;
    console.warn("Unexpected API response structure:", response);
    return [];
  };

  const fetchAssistants = async () => {
    try {
      setLoading(true);
      const { data } = await axios.get<ApiResponse>(ASSISTANTS_ENDPOINT);
      const assistantList = extractAssistantsFromResponse(data);
      setAssistants(assistantList.reverse());
      setFilteredAssistants(assistantList);
      if (assistantList.length === 0) toast.error("No assistants found");
    } catch (error) {
      const err = error as AxiosError;
      console.error(
        "Fetch assistants error:",
        err.response?.data || err.message,
      );
      if (err.response?.status === 401)
        toast.error("Access denied. Please check permissions.");
      else if (err.response?.status === 403)
        toast.error("Forbidden access to assistants data.");
      else if (err.response?.status === 404)
        toast.error("Assistants endpoint not found.");
      else if (err.response?.status === 500)
        toast.error("Server error. Please try again later.");
      else toast.error("Failed to load assistants data.");
      setAssistants([]);
      setFilteredAssistants([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAssistants();
  }, []);

  // Apply filters
  useEffect(() => {
    let result = [...assistants];

    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase();
      result = result.filter((assistant) => {
        const name = getSafeAssistantName(assistant).toLowerCase();
        const email = getSafeEmail(assistant).toLowerCase();
        return name.includes(searchLower) || email.includes(searchLower);
      });
    }

    if (statusFilter !== "all") {
      result = result.filter((assistant) => {
        const status = getSafeStatus(assistant).toLowerCase();
        return status === statusFilter.toLowerCase();
      });
    }

    if (dateFilter !== "all") {
      const now = new Date();
      const today = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
      );
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      const last7Days = new Date(today);
      last7Days.setDate(last7Days.getDate() - 7);
      const last30Days = new Date(today);
      last30Days.setDate(last30Days.getDate() - 30);

      result = result.filter((assistant) => {
        const assistantDate = new Date(getSafeCreatedAt(assistant));
        switch (dateFilter) {
          case "today":
            return assistantDate >= today;
          case "yesterday":
            return assistantDate >= yesterday && assistantDate < today;
          case "last7":
            return assistantDate >= last7Days;
          case "last30":
            return assistantDate >= last30Days;
          default:
            return true;
        }
      });
    }

    setFilteredAssistants(result);
    setCurrentPage(1);
  }, [assistants, searchTerm, statusFilter, dateFilter]);

  const stats = useMemo(() => {
    const total = assistants.length;
    const online = assistants.filter(
      (a) => getSafeStatus(a) === "online",
    ).length;
    const offline = assistants.filter(
      (a) => getSafeStatus(a) === "offline",
    ).length;
    const busy = assistants.filter((a) => getSafeStatus(a) === "busy").length;
    const away = assistants.filter((a) => getSafeStatus(a) === "away").length;
    const totalClients = assistants.reduce(
      (sum, a) => sum + getClientCount(a),
      0,
    );
    const totalJobs = assistants.reduce(
      (sum, a) => sum + getJobCount(a),
      0,
    );
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const newToday = assistants.filter(
      (a) => new Date(a.createdAt) >= today,
    ).length;
    return {
      total,
      online,
      offline,
      busy,
      away,
      totalClients,
      totalJobs,
      newToday,
    };
  }, [assistants]);

  // --------------------------------------------------
  // Assistant detail modal
  // --------------------------------------------------

  const AssistantDetailModal = () => {
    if (!selectedAssistant) return null;
    const assistant = selectedAssistant;
    const status = getSafeStatus(assistant);

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
        <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white shadow-2xl">
          {/* Sticky header */}
          <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-gray-100 bg-white px-5 sm:px-7 py-4">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white"
                style={{ backgroundColor: DEEP }}
              >
                {getAssistantInitials(assistant)}
              </div>
              <div className="min-w-0">
                <h3 className="truncate text-base font-bold text-[#17231a]">
                  {getSafeAssistantName(assistant)}
                </h3>
                <p className="text-xs text-gray-500 truncate">
                  ID: {assistant._id}
                </p>
              </div>
            </div>
            <button
              onClick={() => setSelectedAssistant(null)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-gray-200 text-gray-500 hover:bg-gray-50 transition"
              aria-label="Close"
            >
              <IoClose className="text-lg" />
            </button>
          </div>

          <div className="p-5 sm:p-7 space-y-6">
            {/* Basic info */}
            <div>
              <SectionHeader
                title="Basic information"
                description="Identity and presence."
              />
              <div className="rounded-2xl border border-gray-100 bg-white p-2 sm:p-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6">
                  <div className="divide-y divide-gray-100">
                    <DetailRow
                      icon={<FaUser className="text-[10px]" />}
                      label="Full name"
                      value={getSafeAssistantName(assistant)}
                    />
                    <DetailRow
                      icon={<FaEnvelope className="text-[10px]" />}
                      label="Email"
                      value={getSafeEmail(assistant)}
                    />
                  </div>
                  <div className="divide-y divide-gray-100">
                    <DetailRow
                      icon={
                        <span
                          className={`h-2 w-2 rounded-full ${STATUS_DOT[status.toLowerCase()] || "bg-gray-400"}`}
                        />
                      }
                      label="Status"
                      value={<StatusPill status={status} />}
                    />
                    <DetailRow
                      icon={<FaCalendar className="text-[10px]" />}
                      label="Member since"
                      value={formatDate(assistant.createdAt)}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Activity + dark credentials-style card */}
            <div>
              <SectionHeader
                title="Activity snapshot"
                description="Workload and engagement at a glance."
              />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Left: stat tiles */}
                <div className="rounded-2xl border border-gray-100 bg-white p-5">
                  <div className="grid grid-cols-3 gap-3">
                    <div className="text-center">
                      <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-[#4eaa3c]">
                        <FaUserFriends className="text-sm" />
                      </div>
                      <p className="mt-2 text-lg font-bold text-[#17231a]">
                        {getClientCount(assistant)}
                      </p>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                        Clients
                      </p>
                    </div>
                    <div className="text-center">
                      <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                        <FaBriefcase className="text-sm" />
                      </div>
                      <p className="mt-2 text-lg font-bold text-[#17231a]">
                        {getJobCount(assistant)}
                      </p>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                        Jobs
                      </p>
                    </div>
                    <div className="text-center">
                      <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                        <FaComments className="text-sm" />
                      </div>
                      <p className="mt-2 text-lg font-bold text-[#17231a]">
                        {getMessageCount(assistant)}
                      </p>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                        Messages
                      </p>
                    </div>
                  </div>
                </div>

                {/* Right: dark account card (mirrors JobScreen credentials) */}
                <div className="relative overflow-hidden rounded-2xl bg-[#14251a] p-5 sm:p-6 text-white shadow-lg shadow-green-950/10">
                  <div className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-[#4eaa3c]/20 blur-3xl" />
                  <div className="pointer-events-none absolute right-0 bottom-0 opacity-[0.07]">
                    <FaShieldAlt size={160} />
                  </div>
                  <div className="relative z-10 space-y-3">
                    <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                        Account ID
                      </p>
                      <p className="mt-0.5 break-all font-mono text-sm font-semibold text-white">
                        {assistant._id}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                        Last updated
                      </p>
                      <p className="mt-0.5 text-sm font-semibold text-white">
                        {formatDate(assistant.updatedAt)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                          Presence
                        </p>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            status.toLowerCase() === "online"
                              ? "bg-emerald-400/15 text-emerald-300"
                              : status.toLowerCase() === "busy"
                                ? "bg-rose-500/20 text-rose-300"
                                : status.toLowerCase() === "away"
                                  ? "bg-amber-400/15 text-amber-300"
                                  : "bg-white/10 text-gray-300"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[status.toLowerCase()] || "bg-gray-400"}`}
                          />
                          {getStatusText(status)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-sm font-semibold text-white">
                        {assistant.notifications?.length || 0} pending
                        notifications
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Assigned clients */}
            <div>
              <SectionHeader
                title="Assigned clients"
                description={`${getClientCount(assistant)} ${
                  getClientCount(assistant) === 1 ? "client" : "clients"
                } under this assistant.`}
              />
              <div className="rounded-2xl border border-gray-100 bg-white p-2 sm:p-4">
                {getClientCount(assistant) > 0 ? (
                  <div className="divide-y divide-gray-100">
                    {assistant.clients.map((clientId, index) => (
                      <div
                        key={index}
                        className="flex items-center justify-between gap-3 py-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white text-xs font-bold"
                            style={{ backgroundColor: DEEP }}
                          >
                            <FaUser className="text-[10px]" />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[#17231a]">
                              Client #{index + 1}
                            </p>
                            <p className="truncate text-[11px] text-gray-400">
                              {clientId}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-bold text-blue-700">
                          {clientId.substring(0, 8)}…
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-8 text-center text-xs italic text-gray-400">
                    No clients assigned.
                  </div>
                )}
              </div>
            </div>

            {/* Assigned jobs */}
            <div>
              <SectionHeader
                title="Assigned jobs"
                description={`${getJobCount(assistant)} ${
                  getJobCount(assistant) === 1 ? "job" : "jobs"
                } in this assistant's queue.`}
              />
              <div className="rounded-2xl border border-gray-100 bg-white p-2 sm:p-4">
                {getJobCount(assistant) > 0 ? (
                  <div className="divide-y divide-gray-100">
                    {assistant.jobs.map((jobId, index) => (
                      <div
                        key={index}
                        className="flex items-center justify-between gap-3 py-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white text-xs font-bold"
                            style={{ backgroundColor: DEEP }}
                          >
                            <FaBriefcase className="text-[10px]" />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[#17231a]">
                              Job #{index + 1}
                            </p>
                            <p className="truncate text-[11px] text-gray-400">
                              {jobId}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700">
                          {jobId.substring(0, 8)}…
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-8 text-center text-xs italic text-gray-400">
                    No jobs assigned.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // --------------------------------------------------
  // Desktop table
  // --------------------------------------------------

  const DesktopView = () => {
    const indexOfLastItem = currentPage * itemsPerPage;
    const indexOfFirstItem = indexOfLastItem - itemsPerPage;
    const currentAssistants = filteredAssistants.slice(
      indexOfFirstItem,
      indexOfLastItem,
    );
    const totalPages = Math.ceil(filteredAssistants.length / itemsPerPage);

    return (
      <>
        <div className="hidden md:block overflow-x-auto -mx-5 sm:-mx-7 px-5 sm:px-7">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-left text-[10px] font-bold uppercase tracking-wider text-gray-400">
                <th className="py-2.5 pr-3">Assistant</th>
                <th className="py-2.5 pr-3">Contact</th>
                <th className="py-2.5 pr-3">Status</th>
                <th className="py-2.5 pr-3">Workload</th>
                <th className="py-2.5 pr-3">Joined</th>
                <th className="py-2.5 pr-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {currentAssistants.map((assistant) => {
                const status = getSafeStatus(assistant);
                return (
                  <tr
                    key={assistant._id}
                    className="border-b border-gray-50 last:border-0 hover:bg-gray-50/60"
                  >
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-3">
                        <div
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white"
                          style={{ backgroundColor: DEEP }}
                        >
                          {getAssistantInitials(assistant)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[#17231a]">
                            {getSafeAssistantName(assistant)}
                          </p>
                          <p className="truncate text-[11px] text-gray-400">
                            ID: {assistant._id.substring(0, 8)}…
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-3">
                      <p className="text-sm text-gray-800">
                        {getSafeEmail(assistant)}
                      </p>
                    </td>
                    <td className="py-3 pr-3">
                      <StatusPill status={status} />
                    </td>
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-3 text-[11px]">
                        <div>
                          <p className="font-bold text-[#17231a]">
                            {getClientCount(assistant)}
                          </p>
                          <p className="text-gray-400">Clients</p>
                        </div>
                        <div className="h-6 w-px bg-gray-100" />
                        <div>
                          <p className="font-bold text-[#17231a]">
                            {getJobCount(assistant)}
                          </p>
                          <p className="text-gray-400">Jobs</p>
                        </div>
                        <div className="h-6 w-px bg-gray-100" />
                        <div>
                          <p className="font-bold text-[#17231a]">
                            {getMessageCount(assistant)}
                          </p>
                          <p className="text-gray-400">Msgs</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap text-xs text-gray-500">
                      {formatSimpleDate(getSafeCreatedAt(assistant))}
                    </td>
                    <td className="py-3 pr-3 text-right">
                      <button
                        onClick={() => setSelectedAssistant(assistant)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-600 transition hover:border-emerald-200 hover:bg-emerald-50 hover:text-[#4eaa3c]"
                        title="View details"
                      >
                        <FaEye className="text-[10px]" />
                        View
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="mt-5 flex items-center justify-center gap-2">
            <button
              onClick={() =>
                setCurrentPage((prev) => Math.max(prev - 1, 1))
              }
              disabled={currentPage === 1}
              className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>
            <span className="text-xs text-gray-500">
              Page {currentPage} of {totalPages}
            </span>
            <button
              onClick={() =>
                setCurrentPage((prev) => Math.min(prev + 1, totalPages))
              }
              disabled={currentPage === totalPages}
              className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}
      </>
    );
  };

  // --------------------------------------------------
  // Mobile list
  // --------------------------------------------------

  const MobileView = () => (
    <div className="md:hidden space-y-3">
      {filteredAssistants
        .slice(0, itemsPerPage * currentPage)
        .map((assistant) => {
          const status = getSafeStatus(assistant);
          return (
            <button
              key={assistant._id}
              onClick={() => setSelectedAssistant(assistant)}
              className="group w-full rounded-2xl border border-gray-100 bg-white p-4 text-left shadow-sm transition hover:border-emerald-200 hover:shadow-md"
            >
              <div className="flex items-start gap-3">
                <div
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white"
                  style={{ backgroundColor: DEEP }}
                >
                  {getAssistantInitials(assistant)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-[#17231a] group-hover:text-[#4eaa3c] transition">
                    {getSafeAssistantName(assistant)}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-gray-500">
                    {getSafeEmail(assistant)}
                  </p>
                  <div className="mt-1.5">
                    <StatusPill status={status} />
                  </div>
                </div>
                <FiChevronRight className="shrink-0 text-gray-300 transition group-hover:translate-x-0.5 group-hover:text-gray-500" />
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
                <div>
                  <p className="font-semibold text-gray-400">Clients</p>
                  <p className="mt-0.5 font-bold text-[#17231a]">
                    {getClientCount(assistant)}
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-gray-400">Jobs</p>
                  <p className="mt-0.5 font-bold text-[#17231a]">
                    {getJobCount(assistant)}
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-gray-400">Joined</p>
                  <p className="mt-0.5 font-semibold text-gray-700">
                    {formatSimpleDate(getSafeCreatedAt(assistant))}
                  </p>
                </div>
              </div>
            </button>
          );
        })}

      {filteredAssistants.length > itemsPerPage * currentPage && (
        <button
          onClick={() => setCurrentPage((prev) => prev + 1)}
          className="w-full rounded-xl bg-[#17231a] py-2.5 text-sm font-semibold text-white transition hover:bg-[#263d2a]"
        >
          Load more
        </button>
      )}
    </div>
  );

  // --------------------------------------------------
  // Loading
  // --------------------------------------------------

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center">
        <div className="w-12 h-12 border-4 border-gray-200 border-t-[#4eaa3c] rounded-full animate-spin" />
        <p className="mt-4 text-sm text-gray-500">Loading assistants…</p>
      </div>
    );
  }

  // --------------------------------------------------
  // Page
  // --------------------------------------------------

  return (
    <div className="w-full max-w-[1400px] mx-auto space-y-6 px-2 py-2">
      <Toaster position="top-center" />
      <AssistantDetailModal />

      {/* Stats */}
      <section className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          icon={<FaUser className="text-blue-600 text-sm" />}
          label="Total assistants"
          value={stats.total}
          tint="bg-blue-50"
        />
        <StatCard
          icon={<FaUserCheck className="text-[#4eaa3c] text-sm" />}
          label="Online now"
          value={stats.online}
          tint="bg-emerald-50"
        />
        <StatCard
          icon={<FaUserFriends className="text-violet-600 text-sm" />}
          label="Total clients"
          value={stats.totalClients}
          tint="bg-violet-50"
        />
        <StatCard
          icon={<FaCalendar className="text-amber-600 text-sm" />}
          label="New today"
          value={stats.newToday}
          tint="bg-amber-50"
        />
      </section>

      {/* Filters */}
      <section className="rounded-2xl border border-gray-100 bg-white p-4 sm:p-5 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6 relative">
            <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400">
              <FaSearch className="text-xs" />
            </div>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by name or email…"
              className={`${baseInput} pl-9`}
            />
          </div>

          <div className="md:col-span-3 relative">
            <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400">
              <FaUser className="text-xs" />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={`${baseInput} pl-9 appearance-none pr-9`}
            >
              <option value="all">All statuses</option>
              <option value="online">Online</option>
              <option value="offline">Offline</option>
              <option value="busy">Busy</option>
              <option value="away">Away</option>
            </select>
            <FaChevronDown className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-[10px]" />
          </div>

          <div className="md:col-span-3 relative">
            <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400">
              <FaCalendar className="text-xs" />
            </div>
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className={`${baseInput} pl-9 appearance-none pr-9`}
            >
              <option value="all">All time</option>
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="last7">Last 7 days</option>
              <option value="last30">Last 30 days</option>
            </select>
            <FaChevronDown className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-[10px]" />
          </div>
        </div>
      </section>

      {/* Assistants list */}
      <section className="rounded-2xl border border-gray-100 bg-white p-5 sm:p-7 shadow-sm">
        <SectionHeader
          title="Assistants directory"
          description={
            filteredAssistants.length > 0
              ? `${filteredAssistants.length} ${
                  filteredAssistants.length === 1 ? "result" : "results"
                } • ${stats.totalClients} total clients • ${stats.totalJobs} total jobs`
              : "No assistants match the current filters."
          }
        />

        {filteredAssistants.length === 0 ? (
          <div className="rounded-2xl border border-gray-100 bg-white p-12 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#4eaa3c]">
              <FaUserFriends size={18} />
            </div>
            <p className="mt-4 text-sm font-bold text-[#17231a]">
              {searchTerm || statusFilter !== "all" || dateFilter !== "all"
                ? "No matching assistants found"
                : "No assistants found"}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              {searchTerm || statusFilter !== "all" || dateFilter !== "all"
                ? "Try adjusting your filters."
                : "Assistants will appear here once they register."}
            </p>
            <button
              onClick={fetchAssistants}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#17231a] hover:bg-[#263d2a] text-white px-5 py-2.5 text-xs font-semibold transition"
            >
              <FaSync className="text-[10px]" />
              Refresh list
            </button>
          </div>
        ) : (
          <>
            <DesktopView />
            <MobileView />
          </>
        )}
      </section>
    </div>
  );
};

export default AssistantsPage;
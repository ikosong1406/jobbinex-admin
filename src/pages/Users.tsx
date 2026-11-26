import React, { useState, useEffect, useMemo } from "react";
import {
  FaUser,
  FaPhone,
  FaCalendar,
  FaBriefcase,
  FaSearch,
  FaSync,
  FaEye,
  FaFileAlt,
  FaUserTag,
  FaEnvelope,
  FaBuilding,
  FaMapMarkerAlt,
  FaExternalLinkAlt,
  FaShieldAlt,
  FaCheckCircle,
  FaExclamationCircle,
  FaLock,
  FaArrowLeft,
  FaChevronDown,
} from "react-icons/fa";
import { IoClose } from "react-icons/io5";
import { FiChevronRight } from "react-icons/fi";
import axios, { AxiosError } from "axios";
import { toast, Toaster } from "react-hot-toast";
import Api from "../components/Api";

const USERS_ENDPOINT = `${Api}/admin/getUsers`;
const PRIMARY_COLOR = "#4eaa3c";
const DEEP = "#17231a";

// --------------------------------------------------
// Types
// --------------------------------------------------

interface User {
  _id: string;
  firstname: string;
  lastname: string;
  email: string;
  phonenumber: string;
  jobEmail?: string | null;
  jobPassword?: string | null;
  cv?: string | null;
  preferredIndustries?: string | null;
  preferredRoles?: string | null;
  preferredLocations?: string | null;
  plan?: {
    name: string;
    expiresAt: string;
  } | null;
  assistant?: string | null;
  jobs: string[];
  notifications: any[];
  messages: any[];
  resetCode?: string | null;
  resetCodeExpires?: string | null;
  createdAt: string;
  updatedAt: string;
  __v: number;
}

interface ApiResponse {
  success: boolean;
  data?: User[];
  message?: string;
}

// --------------------------------------------------
// Helpers
// --------------------------------------------------

const getSafeUserName = (user: User) =>
  `${user.firstname || "Unknown"} ${user.lastname || "User"}`;

const getUserInitials = (user: User) => {
  const first = user.firstname?.charAt(0) || "U";
  const last = user.lastname?.charAt(0) || "U";
  return `${first}${last}`.toUpperCase();
};

const getSafeEmail = (user: User) => user.email || "N/A";
const getSafePhone = (user: User) => user.phonenumber || "N/A";
const getSafePlanName = (user: User) => user.plan?.name || "No Plan";
const getJobCount = (user: User) => user.jobs?.length || 0;
const getSafeCreatedAt = (user: User) =>
  user.createdAt || new Date().toISOString();
const getSafeIndustries = (user: User) =>
  user.preferredIndustries || "Not specified";
const getSafeRoles = (user: User) => user.preferredRoles || "Not specified";
const getSafeLocations = (user: User) =>
  user.preferredLocations || "Not specified";
const getHasAssistant = (user: User) => (user.assistant ? "Yes" : "No");

const getPlanExpiry = (user: User) => {
  if (!user.plan?.expiresAt) return "No active plan";
  return new Date(user.plan.expiresAt).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const isPlanExpired = (user: User) => {
  if (!user.plan?.expiresAt) return false;
  try {
    return new Date(user.plan.expiresAt) < new Date();
  } catch {
    return false;
  }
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

// Matches JobScreen plan pill styles
const PLAN_STYLES: Record<string, string> = {
  Elite: "bg-violet-50 text-violet-700 ring-violet-100",
  Professional: "bg-blue-50 text-blue-700 ring-blue-100",
  Premium: "bg-blue-50 text-blue-700 ring-blue-100",
  Starter: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  Basic: "bg-emerald-50 text-emerald-700 ring-emerald-100",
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

const baseLabel =
  "flex items-center gap-1.5 text-xs font-semibold text-gray-600 mb-1.5";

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

const PlanPill = ({ user }: { user: User }) => {
  const name = getSafePlanName(user);
  if (name === "No Plan") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-1 text-[10px] font-bold text-gray-500">
        No plan
      </span>
    );
  }
  const expired = isPlanExpired(user);
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={`inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 ring-inset ${
          PLAN_STYLES[name] || "bg-gray-50 text-gray-600 ring-gray-100"
        }`}
      >
        {name}
      </span>
      <span
        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
          expired
            ? "bg-rose-50 text-rose-700"
            : "bg-emerald-50 text-emerald-700"
        }`}
      >
        {expired ? (
          <FaExclamationCircle className="text-[8px]" />
        ) : (
          <FaCheckCircle className="text-[8px]" />
        )}
        {expired ? "Expired" : "Active"}
      </span>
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

const UsersPage: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<User[]>([]);
  const [filteredUsers, setFilteredUsers] = useState<User[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [planFilter, setPlanFilter] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState<string>("all");
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(10);

  const extractUsersFromResponse = (response: ApiResponse): User[] => {
    if (Array.isArray(response?.data)) return response.data;
    console.warn("Unexpected API response structure:", response);
    return [];
  };

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const { data } = await axios.get<ApiResponse>(USERS_ENDPOINT);
      const userList = extractUsersFromResponse(data);
      setUsers(userList.reverse());
      setFilteredUsers(userList);
      if (userList.length === 0) toast.error("No users found");
    } catch (error) {
      const err = error as AxiosError;
      console.error("Fetch users error:", err.response?.data || err.message);
      toast.error("Failed to load user data.");
      if (err.response?.status === 401)
        toast.error("Access denied. Please check permissions.");
      else if (err.response?.status === 403)
        toast.error("Forbidden access to users data.");
      else if (err.response?.status === 404)
        toast.error("Users endpoint not found.");
      else if (err.response?.status === 500)
        toast.error("Server error. Please try again later.");
      setUsers([]);
      setFilteredUsers([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  // Apply filters
  useEffect(() => {
    let result = [...users];

    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase();
      result = result.filter((user) => {
        const userName = getSafeUserName(user).toLowerCase();
        const userEmail = getSafeEmail(user).toLowerCase();
        const userPhone = getSafePhone(user).toLowerCase();
        const industries = getSafeIndustries(user).toLowerCase();
        const roles = getSafeRoles(user).toLowerCase();
        const locations = getSafeLocations(user).toLowerCase();
        return (
          userName.includes(searchLower) ||
          userEmail.includes(searchLower) ||
          userPhone.includes(searchLower) ||
          industries.includes(searchLower) ||
          roles.includes(searchLower) ||
          locations.includes(searchLower)
        );
      });
    }

    if (planFilter !== "all") {
      result = result.filter((user) => {
        const planName = getSafePlanName(user).toLowerCase();
        if (planFilter === "active")
          return user.plan?.name && user.plan?.expiresAt;
        if (planFilter === "none") return !user.plan?.name;
        return planName.includes(planFilter.toLowerCase());
      });
    }

    if (dateFilter !== "all") {
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      const last7Days = new Date(today);
      last7Days.setDate(last7Days.getDate() - 7);
      const last30Days = new Date(today);
      last30Days.setDate(last30Days.getDate() - 30);

      result = result.filter((user) => {
        const userDate = new Date(getSafeCreatedAt(user));
        switch (dateFilter) {
          case "today":
            return userDate >= today;
          case "yesterday":
            return userDate >= yesterday && userDate < today;
          case "last7":
            return userDate >= last7Days;
          case "last30":
            return userDate >= last30Days;
          default:
            return true;
        }
      });
    }

    setFilteredUsers(result);
    setCurrentPage(1);
  }, [users, searchTerm, planFilter, dateFilter]);

  const stats = useMemo(() => {
    const total = users.length;
    const withPlan = users.filter((u) => u.plan?.name).length;
    const withJobs = users.filter((u) => u.jobs?.length > 0).length;
    const withAssistant = users.filter((u) => u.assistant).length;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const newToday = users.filter((u) => new Date(u.createdAt) >= today).length;
    return { total, withPlan, withJobs, withAssistant, newToday };
  }, [users]);

  // --------------------------------------------------
  // User Detail Modal
  // --------------------------------------------------

  const UserDetailModal = () => {
    if (!selectedUser) return null;
    const user = selectedUser;

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
        <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white shadow-2xl">
          {/* Modal header */}
          <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-gray-100 bg-white px-5 sm:px-7 py-4">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white"
                style={{ backgroundColor: DEEP }}
              >
                {getUserInitials(user)}
              </div>
              <div className="min-w-0">
                <h3 className="truncate text-base font-bold text-[#17231a]">
                  {getSafeUserName(user)}
                </h3>
                <p className="text-xs text-gray-500 truncate">ID: {user._id}</p>
              </div>
            </div>
            <button
              onClick={() => setSelectedUser(null)}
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
                description="Identity and contact details."
              />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 rounded-2xl border border-gray-100 bg-white p-2 sm:p-4">
                <div className="divide-y divide-gray-100">
                  <DetailRow
                    icon={<FaUser className="text-[10px]" />}
                    label="Full name"
                    value={getSafeUserName(user)}
                  />
                  <DetailRow
                    icon={<FaEnvelope className="text-[10px]" />}
                    label="Email"
                    value={getSafeEmail(user)}
                  />
                </div>
                <div className="divide-y divide-gray-100">
                  <DetailRow
                    icon={<FaPhone className="text-[10px]" />}
                    label="Phone number"
                    value={getSafePhone(user)}
                  />
                  <DetailRow
                    icon={<FaCalendar className="text-[10px]" />}
                    label="Member since"
                    value={formatDate(user.createdAt)}
                  />
                </div>
              </div>
            </div>

            {/* Plan info */}
            <div>
              <SectionHeader
                title="Plan & account"
                description="Subscription and usage snapshot."
              />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-gray-100 bg-white p-5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                    Current plan
                  </p>
                  <div className="mt-2">
                    <PlanPill user={user} />
                  </div>
                  <p className="mt-2 text-xs text-gray-500">
                    Expires:{" "}
                    <span className="font-semibold text-gray-700">
                      {getPlanExpiry(user)}
                    </span>
                  </p>
                </div>

                <div className="rounded-2xl border border-gray-100 bg-white p-5">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                        Job applications
                      </p>
                      <p className="mt-1 text-lg font-bold text-[#17231a]">
                        {getJobCount(user)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                        Assistant
                      </p>
                      <p className="mt-1 text-lg font-bold text-[#17231a]">
                        {getHasAssistant(user)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Preferences */}
            <div>
              <SectionHeader
                title="Job preferences"
                description="What this user is looking for."
              />
              <div className="rounded-2xl border border-gray-100 bg-white p-2 sm:p-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6">
                  <div className="divide-y divide-gray-100">
                    <DetailRow
                      icon={<FaBuilding className="text-[10px]" />}
                      label="Preferred industries"
                      value={getSafeIndustries(user)}
                    />
                    <DetailRow
                      icon={<FaBriefcase className="text-[10px]" />}
                      label="Preferred roles"
                      value={getSafeRoles(user)}
                    />
                  </div>
                  <div className="divide-y divide-gray-100">
                    <DetailRow
                      icon={<FaMapMarkerAlt className="text-[10px]" />}
                      label="Preferred locations"
                      value={getSafeLocations(user)}
                    />
                    <DetailRow
                      icon={<FaFileAlt className="text-[10px]" />}
                      label="CV uploaded"
                      value={user.cv ? "Yes" : "No"}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Credentials (dark card — same treatment as JobScreen) */}
            <div>
              <SectionHeader
                title="Application account"
                description="Credentials used on the user's behalf."
              />
              <div className="relative overflow-hidden rounded-2xl bg-[#14251a] p-5 sm:p-7 text-white shadow-lg shadow-green-950/10">
                <div className="pointer-events-none absolute -right-12 -top-16 h-64 w-64 rounded-full bg-[#4eaa3c]/20 blur-3xl" />
                <div className="pointer-events-none absolute right-0 bottom-0 opacity-[0.07]">
                  <FaShieldAlt size={180} />
                </div>

                <div className="relative z-10 space-y-3">
                  <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                      Job email
                    </p>
                    <p className="mt-0.5 break-all text-sm font-semibold text-white">
                      {user.jobEmail || "—"}
                    </p>
                  </div>

                  <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                      Job password
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-white">
                      {user.jobPassword
                        ? "•".repeat(Math.min(user.jobPassword.length, 12))
                        : "—"}
                    </p>
                  </div>

                  {user.cv && (
                    <a
                      href={user.cv}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-3 transition hover:bg-white/10"
                    >
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                          CV
                        </p>
                        <p className="mt-0.5 truncate text-sm font-semibold text-white">
                          Open user's CV
                        </p>
                      </div>
                      <FaExternalLinkAlt className="shrink-0 text-[10px] text-white/60" />
                    </a>
                  )}

                  <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                      Last updated
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-white">
                      {formatDate(user.updatedAt)}
                    </p>
                  </div>
                </div>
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
    const currentUsers = filteredUsers.slice(indexOfFirstItem, indexOfLastItem);
    const totalPages = Math.ceil(filteredUsers.length / itemsPerPage);

    return (
      <>
        <div className="hidden md:block overflow-x-auto -mx-5 sm:-mx-7 px-5 sm:px-7">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-left text-[10px] font-bold uppercase tracking-wider text-gray-400">
                <th className="py-2.5 pr-3">User</th>
                <th className="py-2.5 pr-3">Contact</th>
                <th className="py-2.5 pr-3">Plan</th>
                <th className="py-2.5 pr-3">Activity</th>
                <th className="py-2.5 pr-3">Joined</th>
                <th className="py-2.5 pr-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {currentUsers.map((user) => (
                <tr
                  key={user._id}
                  className="border-b border-gray-50 last:border-0 hover:bg-gray-50/60"
                >
                  <td className="py-3 pr-3">
                    <div className="flex items-center gap-3">
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white"
                        style={{ backgroundColor: DEEP }}
                      >
                        {getUserInitials(user)}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#17231a]">
                          {getSafeUserName(user)}
                        </p>
                        <p className="truncate text-[11px] text-gray-400">
                          ID: {user._id.substring(0, 8)}…
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 pr-3">
                    <p className="text-sm text-gray-800">
                      {getSafeEmail(user)}
                    </p>
                    <p className="mt-0.5 flex items-center text-[11px] text-gray-500">
                      <FaPhone className="mr-1 text-[9px]" />
                      {getSafePhone(user)}
                    </p>
                  </td>
                  <td className="py-3 pr-3">
                    <PlanPill user={user} />
                  </td>
                  <td className="py-3 pr-3">
                    <p className="text-sm font-semibold text-[#17231a]">
                      {getJobCount(user)} jobs
                    </p>
                    <p className="text-[11px] text-gray-500">
                      {getHasAssistant(user)} assistant
                    </p>
                  </td>
                  <td className="py-3 pr-3 whitespace-nowrap text-xs text-gray-500">
                    {formatSimpleDate(getSafeCreatedAt(user))}
                  </td>
                  <td className="py-3 pr-3 text-right">
                    <button
                      onClick={() => setSelectedUser(user)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-600 transition hover:border-emerald-200 hover:bg-emerald-50 hover:text-[#4eaa3c]"
                      title="View details"
                    >
                      <FaEye className="text-[10px]" />
                      View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="mt-5 flex items-center justify-center gap-2">
            <button
              onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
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
      {filteredUsers.slice(0, itemsPerPage * currentPage).map((user) => (
        <button
          key={user._id}
          onClick={() => setSelectedUser(user)}
          className="group w-full rounded-2xl border border-gray-100 bg-white p-4 text-left shadow-sm transition hover:border-emerald-200 hover:shadow-md"
        >
          <div className="flex items-start gap-3">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white"
              style={{ backgroundColor: DEEP }}
            >
              {getUserInitials(user)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-[#17231a] group-hover:text-[#4eaa3c] transition">
                {getSafeUserName(user)}
              </p>
              <p className="mt-0.5 truncate text-xs text-gray-500">
                {getSafeEmail(user)}
              </p>
              <p className="mt-0.5 flex items-center text-[11px] text-gray-500">
                <FaPhone className="mr-1 text-[9px]" />
                {getSafePhone(user)}
              </p>
            </div>
            <FiChevronRight className="shrink-0 text-gray-300 transition group-hover:translate-x-0.5 group-hover:text-gray-500" />
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <PlanPill user={user} />
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
            <div>
              <p className="font-semibold text-gray-400">Jobs</p>
              <p className="mt-0.5 font-bold text-[#17231a]">
                {getJobCount(user)} applied
              </p>
            </div>
            <div>
              <p className="font-semibold text-gray-400">Joined</p>
              <p className="mt-0.5 font-semibold text-gray-700">
                {formatSimpleDate(getSafeCreatedAt(user))}
              </p>
            </div>
          </div>
        </button>
      ))}

      {filteredUsers.length > itemsPerPage * currentPage && (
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
        <p className="mt-4 text-sm text-gray-500">Loading users…</p>
      </div>
    );
  }

  // --------------------------------------------------
  // Page
  // --------------------------------------------------

  return (
    <div className="w-full max-w-[1400px] mx-auto space-y-6 px-2 py-2">
      <Toaster position="top-center" />
      <UserDetailModal />

      {/* Stats */}
      <section className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          icon={<FaUser className="text-blue-600 text-sm" />}
          label="Total users"
          value={stats.total}
          tint="bg-blue-50"
        />
        <StatCard
          icon={<FaBriefcase className="text-[#4eaa3c] text-sm" />}
          label="Active plans"
          value={stats.withPlan}
          tint="bg-emerald-50"
        />
        <StatCard
          icon={<FaFileAlt className="text-violet-600 text-sm" />}
          label="With job applications"
          value={stats.withJobs}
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
              placeholder="Search by name, email, phone, or preferences…"
              className={`${baseInput} pl-9`}
            />
          </div>

          <div className="md:col-span-3 relative">
            <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400">
              <FaUserTag className="text-xs" />
            </div>
            <select
              value={planFilter}
              onChange={(e) => setPlanFilter(e.target.value)}
              className={`${baseInput} pl-9 appearance-none pr-9`}
            >
              <option value="all">All plans</option>
              <option value="active">Active plans</option>
              <option value="elite">Elite</option>
              <option value="professional">Professional</option>
              <option value="premium">Premium</option>
              <option value="starter">Starter</option>
              <option value="basic">Basic</option>
              <option value="none">No plan</option>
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

      {/* Users list */}
      <section className="rounded-2xl border border-gray-100 bg-white p-5 sm:p-7 shadow-sm">
        <SectionHeader
          title="User directory"
          description={
            filteredUsers.length > 0
              ? `${filteredUsers.length} ${
                  filteredUsers.length === 1 ? "result" : "results"
                }`
              : "No users match the current filters."
          }
        />

        {filteredUsers.length === 0 ? (
          <div className="rounded-2xl border border-gray-100 bg-white p-12 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#4eaa3c]">
              <FaUser size={18} />
            </div>
            <p className="mt-4 text-sm font-bold text-[#17231a]">
              {searchTerm || planFilter !== "all" || dateFilter !== "all"
                ? "No matching users found"
                : "No users found"}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              {searchTerm || planFilter !== "all" || dateFilter !== "all"
                ? "Try adjusting your filters."
                : "Users will appear here once they register."}
            </p>
            <button
              onClick={fetchUsers}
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

export default UsersPage;

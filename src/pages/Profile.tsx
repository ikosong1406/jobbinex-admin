import React, { useState, useEffect, useMemo } from "react";
import {
  FaUser,
  FaEnvelope,
  FaTrash,
  FaSearch,
  FaSync,
  FaPhone,
  FaUserShield,
  FaClock,
  FaUserCheck,
} from "react-icons/fa";
import { FiChevronRight } from "react-icons/fi";
import axios, { AxiosError } from "axios";
import localforage from "localforage";
import { useNavigate } from "react-router-dom";
import { toast, Toaster } from "react-hot-toast";
import Api from "../components/Api";

const ADMINS_ENDPOINT = `${Api}/admin/getAdmins`;
const DELETE_ADMIN_ENDPOINT = `${Api}/admin/deleteAdmin`;
const PRIMARY_COLOR = "#4eaa3c";
const DEEP = "#17231a";

// --------------------------------------------------
// Types
// --------------------------------------------------

interface Admin {
  _id: string;
  firstname: string;
  lastname: string;
  email: string;
  phonenumber: string;
  role?: string;
  createdAt?: string;
  updatedAt?: string;
}

interface ApiResponse {
  success: boolean;
  admins?: Admin[];
  message?: string;
  users?: Admin[];
  data?: Admin[] | { admins: Admin[] };
}

// --------------------------------------------------
// Helpers
// --------------------------------------------------

const getAdminName = (a: Admin) =>
  `${a.firstname || "Unknown"} ${a.lastname || "Admin"}`;

const getAdminInitials = (a: Admin) => {
  const first = a.firstname?.charAt(0) || "A";
  const last = a.lastname?.charAt(0) || "A";
  return `${first}${last}`.toUpperCase();
};

const getSafeEmail = (a: Admin) => a.email || "N/A";
const getSafePhone = (a: Admin) => a.phonenumber || "N/A";
const getSafeRole = (a: Admin) => a.role || "Admin";

const formatDate = (dateString?: string) => {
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

const RolePill = ({ role }: { role: string }) => (
  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-100">
    {role}
  </span>
);

const StatCard: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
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

const AdminsPage: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [admins, setAdmins] = useState<Admin[]>([]);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const extractAdminsFromResponse = (response: ApiResponse): Admin[] => {
    if (Array.isArray(response)) return response as unknown as Admin[];
    if (Array.isArray(response?.admins)) return response.admins;
    if (Array.isArray(response?.users)) return response.users;
    if (Array.isArray(response?.data)) return response.data;
    if (response?.data && Array.isArray((response.data as any)?.admins))
      return (response.data as any).admins;
    console.warn("Unexpected API response structure:", response);
    return [];
  };

  const fetchAdmins = async () => {
    try {
      setLoading(true);
      const { data } = await axios.get<ApiResponse>(ADMINS_ENDPOINT);
      const adminList = extractAdminsFromResponse(data);
      setAdmins(adminList);
      setLastUpdated(new Date());
      if (adminList.length === 0) toast.error("No admins found");
    } catch (error) {
      const err = error as AxiosError;
      console.error("Fetch admins error:", err.response?.data || err.message);
      toast.error("Failed to load admin data.");
      if (err.response?.status === 401) navigate("/login", { replace: true });
      setAdmins([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdmins();
  }, []);

  const handleDeleteAdmin = async (adminId: string, adminName: string) => {
    if (!window.confirm(`Are you sure you want to delete ${adminName}?`))
      return;

    try {
      setDeletingId(adminId);
      const token = await localforage.getItem("authToken");
      if (!token) {
        toast.error("Authentication required");
        return;
      }

      await axios.post(`${DELETE_ADMIN_ENDPOINT}`, { id: adminId });
      toast.success("Admin deleted successfully");
      setAdmins(admins.filter((admin) => admin._id !== adminId));
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Failed to delete admin");
      console.error("Delete error:", error);
    } finally {
      setDeletingId(null);
    }
  };

  const filteredAdmins = useMemo(
    () =>
      Array.isArray(admins)
        ? admins.filter(
            (admin) =>
              `${admin.firstname} ${admin.lastname}`
                .toLowerCase()
                .includes(searchTerm.toLowerCase()) ||
              admin.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
              (admin.phonenumber || "")
                .toLowerCase()
                .includes(searchTerm.toLowerCase()) ||
              (admin.role || "")
                .toLowerCase()
                .includes(searchTerm.toLowerCase()),
          )
        : [],
    [admins, searchTerm],
  );

  // --------------------------------------------------
  // Loading
  // --------------------------------------------------

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center">
        <div className="w-12 h-12 border-4 border-gray-200 border-t-[#4eaa3c] rounded-full animate-spin" />
        <p className="mt-4 text-sm text-gray-500">Loading admins…</p>
      </div>
    );
  }

  // --------------------------------------------------
  // Desktop table
  // --------------------------------------------------

  const DesktopView = () => (
    <div className="hidden md:block overflow-x-auto -mx-5 sm:-mx-7 px-5 sm:px-7">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-100 text-left text-[10px] font-bold uppercase tracking-wider text-gray-400">
            <th className="py-2.5 pr-3">Admin</th>
            <th className="py-2.5 pr-3">Contact</th>
            <th className="py-2.5 pr-3">Role</th>
            <th className="py-2.5 pr-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {filteredAdmins.map((admin) => (
            <tr
              key={admin._id}
              className="border-b border-gray-50 last:border-0 hover:bg-gray-50/60"
            >
              <td className="py-3 pr-3">
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white"
                    style={{ backgroundColor: DEEP }}
                  >
                    {getAdminInitials(admin)}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#17231a]">
                      {getAdminName(admin)}
                    </p>
                    <p className="truncate text-[11px] text-gray-400">
                      ID: {admin._id.substring(0, 8)}…
                    </p>
                  </div>
                </div>
              </td>
              <td className="py-3 pr-3">
                <p className="text-sm text-gray-800 truncate">
                  {getSafeEmail(admin)}
                </p>
                <p className="mt-0.5 flex items-center text-[11px] text-gray-500">
                  <FaPhone className="mr-1 text-[9px]" />
                  {getSafePhone(admin)}
                </p>
              </td>
              <td className="py-3 pr-3">
                <RolePill role={getSafeRole(admin)} />
              </td>
              <td className="py-3 pr-3 text-right">
                <button
                  onClick={() =>
                    handleDeleteAdmin(admin._id, getAdminName(admin))
                  }
                  disabled={deletingId === admin._id}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-50"
                  title="Delete admin"
                >
                  <FaTrash className="text-[10px]" />
                  {deletingId === admin._id ? "Deleting…" : "Delete"}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  // --------------------------------------------------
  // Mobile cards
  // --------------------------------------------------

  const MobileView = () => (
    <div className="md:hidden space-y-3">
      {filteredAdmins.map((admin) => (
        <div
          key={admin._id}
          className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm"
        >
          <div className="flex items-start gap-3">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white"
              style={{ backgroundColor: DEEP }}
            >
              {getAdminInitials(admin)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-[#17231a]">
                {getAdminName(admin)}
              </p>
              <p className="mt-0.5 truncate text-xs text-gray-500">
                {getSafeEmail(admin)}
              </p>
              <p className="mt-0.5 flex items-center text-[11px] text-gray-500">
                <FaPhone className="mr-1 text-[9px]" />
                {getSafePhone(admin)}
              </p>
            </div>
            <button
              onClick={() => handleDeleteAdmin(admin._id, getAdminName(admin))}
              disabled={deletingId === admin._id}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-gray-200 text-gray-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-50"
              title="Delete admin"
            >
              <FaTrash className="text-[10px]" />
            </button>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-gray-100 pt-3">
            <RolePill role={getSafeRole(admin)} />
            <span className="text-[10px] font-semibold text-gray-400">
              {deletingId === admin._id ? "Deleting…" : "Active"}
            </span>
          </div>
        </div>
      ))}
    </div>
  );

  // --------------------------------------------------
  // Page
  // --------------------------------------------------

  return (
    <div className="w-full max-w-[1400px] mx-auto space-y-6 px-2 py-2">
      <Toaster position="top-center" />

      {/* Stats */}
      <section className="grid grid-cols-2 sm:grid-cols-2 gap-4">
        <StatCard
          icon={<FaUserShield className="text-blue-600 text-sm" />}
          label="Total admins"
          value={admins.length}
          tint="bg-blue-50"
        />
        <StatCard
          icon={<FaUserCheck className="text-[#4eaa3c] text-sm" />}
          label="Showing"
          value={filteredAdmins.length}
          tint="bg-emerald-50"
        />
      </section>

      {/* Filters */}
      <section className="rounded-2xl border border-gray-100 bg-white p-4 sm:p-5 shadow-sm">
        <div className="relative">
          <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400">
            <FaSearch className="text-xs" />
          </div>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by name, email, phone, or role…"
            className={`${baseInput} pl-9`}
          />
        </div>
      </section>

      {/* Admins list */}
      <section className="rounded-2xl border border-gray-100 bg-white p-5 sm:p-7 shadow-sm">
        <SectionHeader
          title="Administrators"
          description={
            filteredAdmins.length > 0
              ? `${filteredAdmins.length} ${
                  filteredAdmins.length === 1 ? "result" : "results"
                }`
              : "No administrators match the current search."
          }
        />

        {filteredAdmins.length === 0 ? (
          <div className="rounded-2xl border border-gray-100 bg-white p-12 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#4eaa3c]">
              <FaUser size={18} />
            </div>
            <p className="mt-4 text-sm font-bold text-[#17231a]">
              {searchTerm ? "No matching admins" : "No administrators found"}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              {searchTerm
                ? "Try adjusting your search terms."
                : "Add your first administrator to get started."}
            </p>
            <button
              onClick={fetchAdmins}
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

export default AdminsPage;

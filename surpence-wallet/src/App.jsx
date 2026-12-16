import React, { useState, useEffect, useCallback } from "react";
import {
  Wallet,
  ArrowUpRight,
  Plus,
  Send,
  ShieldCheck,
  History,
  CheckCircle2,
  Copy,
  Check,
  Eye,
  EyeOff,
  RefreshCw,
  Smartphone,
  Building2,
  AlertCircle,
  Lock,
  LogOut,
  UserCheck,
  Users,
  TrendingUp,
  BadgeCheck,
} from "lucide-react";

const API_BASE = "http://localhost:4000/api";

export default function App() {
  // Auth & Session State
  const [token, setToken] = useState(() => localStorage.getItem("sp_token") || "");
  const [currentUser, setCurrentUser] = useState(null);
  const [authMode, setAuthMode] = useState("login"); // "login" | "register"

  // Auth Form Inputs
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [registerPin, setRegisterPin] = useState("");

  // UI & Navigation
  const [activeTab, setActiveTab] = useState("wallet");
  const [showBalance, setShowBalance] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [toast, setToast] = useState(null);
  const [copied, setCopied] = useState(false);

  // Customer Wallet Data
  const [playBalance, setPlayBalance] = useState(4250);
  const [feePercent, setFeePercent] = useState(30);
  const [ledger, setLedger] = useState([]);

  // Modals
  const [showPlayModal, setShowPlayModal] = useState(false);
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [showPeerModal, setShowPeerModal] = useState(false);
  const [showKycModal, setShowKycModal] = useState(false);

  // Action Forms
  const [selectedPack, setSelectedPack] = useState(500);
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [payoutMethod, setPayoutMethod] = useState("UPI");
  const [upiId, setUpiId] = useState("rahul.sharma@okaxis");
  const [accountNumber, setAccountNumber] = useState("");
  const [ifscCode, setIfscCode] = useState("");
  const [actionPin, setActionPin] = useState("");

  // P2P Form
  const [peerRecipient, setPeerRecipient] = useState("aarav@surpence");
  const [peerAmount, setPeerAmount] = useState("");
  const [peerNote, setPeerNote] = useState("");

  // KYC Form
  const [panInput, setPanInput] = useState("");

  // Admin Portal Data
  const [adminStats, setAdminStats] = useState({
    earned_revenue_inr: 0,
    total_disbursed_inr: 0,
  });
  const [adminPayouts, setAdminPayouts] = useState([]);
  const [adminUsers, setAdminUsers] = useState([]);

  const notify = (message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const handleLogout = () => {
    localStorage.removeItem("sp_token");
    setToken("");
    setCurrentUser(null);
    setActiveTab("wallet");
  };

  // Fetch Customer Wallet Data
  const fetchCustomerWallet = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE}/wallet/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) return handleLogout();
      const data = await res.json();
      if (!data.success) return;

      setCurrentUser(data.user);
      setFeePercent(data.feePercent || 30);

      const depItems = (data.deposits || []).map((d) => ({
        id: `DEP-${d.id}`,
        type: "CREDIT",
        title: `Google Play Deposit (${d.product_id})`,
        subtitle: `Token: ${d.purchase_token.slice(0, 14)}...`,
        amountSp: Number(d.amount_sp),
        netInr: Number(d.amount_inr),
        status: "COMPLETED",
        time: new Date(d.created_at).toLocaleString(),
      }));

      const payItems = (data.payouts || []).map((p) => ({
        id: `PAY-${p.id}`,
        type: "DEBIT",
        title: `Bank Withdrawal (${p.payout_method})`,
        subtitle: `${p.destination_details} • Net Payout: ₹${p.net_payout_inr} (Fee: ${p.platform_fee_sp} SP)`,
        amountSp: Number(p.amount_sp),
        netInr: Number(p.net_payout_inr),
        status: (p.status || "pending").toUpperCase(),
        utr: p.bank_utr,
        time: new Date(p.created_at).toLocaleString(),
      }));

      const p2pItems = (data.p2pTransfers || []).map((t) => {
        const isSender = t.sender_id === data.user.id;
        return {
          id: `P2P-${t.id}`,
          type: isSender ? "DEBIT" : "CREDIT",
          title: isSender
            ? `Sent to ${t.receiver_wallet}`
            : `Received from ${t.sender_wallet}`,
          subtitle: t.note || "0% Fee P2P Wallet Transfer",
          amountSp: Number(t.amount_sp),
          netInr: Number(t.amount_sp),
          status: "COMPLETED",
          time: new Date(t.created_at).toLocaleString(),
        };
      });

      setLedger([...payItems, ...p2pItems, ...depItems]);
    } catch (err) {
      console.error(err);
    }
  }, [token]);

  // Fetch Admin Dashboard Data
  const fetchAdminDashboard = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE}/admin/dashboard`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) return handleLogout();
      const data = await res.json();
      if (data.success) {
        setAdminStats(data.stats);
        setAdminPayouts(data.payouts || []);
        setAdminUsers(data.users || []);
      }
    } catch (err) {
      console.error(err);
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    fetchCustomerWallet();
  }, [token, fetchCustomerWallet]);

  useEffect(() => {
    if (currentUser?.role === "admin") {
      fetchAdminDashboard();
    }
  }, [currentUser, fetchAdminDashboard]);

  // ============================================================================
  // AUTH HANDLERS
  // ============================================================================
  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    const endpoint = authMode === "login" ? "/auth/login" : "/auth/register";
    const payload =
      authMode === "login"
        ? { email, password }
        : { fullName, email, password, pin: registerPin };

    try {
      const res = await fetch(`${API_BASE}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Authentication failed");

      localStorage.setItem("sp_token", data.token);
      setToken(data.token);
      setCurrentUser(data.user);
      notify(`Welcome, ${data.user.full_name}!`);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setIsLoading(false);
    }
  };

  const quickFillAccount = (targetEmail, targetPass) => {
    setAuthMode("login");
    setEmail(targetEmail);
    setPassword(targetPass);
  };

  // ============================================================================
  // CUSTOMER ACTIONS
  // ============================================================================
  const handlePlayDeposit = async () => {
    if (playBalance < selectedPack) {
      return notify("Insufficient simulated Play balance! Click +₹1K Test.", "error");
    }
    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE}/google-play/verify`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          productId: `surpence_pack_${selectedPack}`,
          purchaseToken: `gplay_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          amountInr: selectedPack,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setPlayBalance((p) => p - selectedPack);
      setShowPlayModal(false);
      notify(`+${selectedPack} Surpence credited to your wallet!`);
      fetchCustomerWallet();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setIsLoading(false);
    }
  };

  const handleWithdraw = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE}/wallet/withdraw`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          amountSp: Number(withdrawAmount),
          payoutMethod,
          destination:
            payoutMethod === "UPI"
              ? { upiId }
              : { accountNumber, ifscCode },
          pin: actionPin,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setWithdrawAmount("");
      setActionPin("");
      setShowWithdrawModal(false);
      notify(
        `Withdrawal of ${data.payout.amount_sp} SP queued! Net Payout: ₹${data.payout.net_payout_inr} INR.`
      );
      fetchCustomerWallet();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setIsLoading(false);
    }
  };

  const handleP2PTransfer = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE}/wallet/transfer`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          recipientWalletOrEmail: peerRecipient,
          amountSp: Number(peerAmount),
          pin: actionPin,
          note: peerNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setPeerAmount("");
      setActionPin("");
      setPeerNote("");
      setShowPeerModal(false);
      notify(`Sent ${peerAmount} SP to ${data.receiverName} (${data.receiverWallet})!`);
      fetchCustomerWallet();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setIsLoading(false);
    }
  };

  const handleKycSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE}/wallet/kyc`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          fullName: currentUser.full_name,
          panNumber: panInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setShowKycModal(false);
      notify("PAN KYC submitted! Log in as Admin to approve it.");
      fetchCustomerWallet();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setIsLoading(false);
    }
  };

  // ============================================================================
  // ADMIN ACTIONS
  // ============================================================================
  const handleAdminPayoutDecision = async (payoutId, decision) => {
    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE}/admin/approve-payout`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ payoutId, decision }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      notify(
        decision === "approve"
          ? `Payout #${payoutId} Approved (UTR: ${data.utr})`
          : `Payout #${payoutId} Rejected & Refunded`
      );
      fetchAdminDashboard();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setIsLoading(false);
    }
  };

  const handleAdminKycDecision = async (targetUserId, decision) => {
    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE}/admin/approve-kyc`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ targetUserId, decision }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      notify(`User KYC marked as ${data.kyc_status.toUpperCase()}`);
      fetchAdminDashboard();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setIsLoading(false);
    }
  };

  // ============================================================================
  // VIEW 1: LOGIN & REGISTRATION SCREEN
  // ============================================================================
  // ============================================================================
  // VIEW 1: LOGIN & REGISTRATION SCREEN
  // ============================================================================
  if (!token || !currentUser) {
    return (
      <div className="min-h-screen bg-[#070b14] text-slate-100 flex items-center justify-center p-4">
        {toast && (
          <div
            className={`fixed top-5 right-5 z-50 flex items-center gap-2.5 px-5 py-3.5 rounded-2xl shadow-2xl border text-sm font-medium ${
              toast.type === "error"
                ? "bg-rose-950 border-rose-500/40 text-rose-200"
                : "bg-emerald-950 border-emerald-500/40 text-emerald-200"
            }`}
          >
            {toast.type === "error" ? (
              <AlertCircle className="w-4 h-4 text-rose-400" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            )}
            <span>{toast.message}</span>
          </div>
        )}

        <div className="max-w-md w-full bg-[#0c1424] border border-slate-800/90 rounded-3xl p-8 shadow-2xl space-y-6">
          {/* Brand Header */}
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center font-black text-slate-950 text-xl shadow-lg shadow-emerald-500/20">
              S₹
            </div>
            <div>
              <h1 className="text-2xl font-black text-white tracking-tight">
                Surpence
              </h1>
              <p className="text-xs text-slate-400">
                {authMode === "login"
                  ? "Sign in to your Surpence Wallet"
                  : "Create your Surpence Wallet account"}
              </p>
            </div>
          </div>

          {/* Direct Credential Input Form */}
          <form onSubmit={handleAuthSubmit} className="space-y-4">
            {authMode === "register" && (
              <div>
                <label className="text-xs font-medium text-slate-300 block mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full px-4 py-3 rounded-xl bg-slate-900/90 border border-slate-700/80 focus:border-emerald-400 focus:outline-none text-sm text-white transition"
                />
              </div>
            )}

            <div>
              <label className="text-xs font-medium text-slate-300 block mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-4 py-3 rounded-xl bg-slate-900/90 border border-slate-700/80 focus:border-emerald-400 focus:outline-none text-sm text-white transition"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-slate-300 block mb-1.5">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full px-4 py-3 rounded-xl bg-slate-900/90 border border-slate-700/80 focus:border-emerald-400 focus:outline-none text-sm text-white transition"
              />
            </div>

            {authMode === "register" && (
              <div>
                <label className="text-xs font-medium text-slate-300 block mb-1.5">
                  Set 4-Digit Wallet Security PIN
                </label>
                <input
                  type="password"
                  maxLength={4}
                  pattern="\d{4}"
                  required
                  value={registerPin}
                  onChange={(e) => setRegisterPin(e.target.value.replace(/\D/g, ""))}
                  placeholder="4-digit numeric PIN"
                  className="w-full px-4 py-3 rounded-xl bg-slate-900/90 border border-slate-700/80 focus:border-emerald-400 focus:outline-none text-sm text-white tracking-widest font-bold transition"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3.5 mt-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm shadow-lg shadow-emerald-500/20 transition"
            >
              {isLoading
                ? "Authenticating..."
                : authMode === "login"
                ? "Sign In"
                : "Create Account"}
            </button>
          </form>

          <div className="pt-2 border-t border-slate-800/80 text-center">
            <p className="text-xs text-slate-400">
              {authMode === "login"
                ? "New to Surpence? "
                : "Already have an account? "}
              <button
                type="button"
                onClick={() => {
                  setAuthMode(authMode === "login" ? "register" : "login");
                  setEmail("");
                  setPassword("");
                  setRegisterPin("");
                }}
                className="text-emerald-400 font-bold hover:underline"
              >
                {authMode === "login" ? "Create an Account" : "Sign In"}
              </button>
            </p>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // VIEW 2: DEDICATED ADMIN OPERATIONS PORTAL (ONLY IF role === 'admin')
  // ============================================================================
  if (currentUser.role === "admin") {
    const pendingPayoutList = adminPayouts.filter((p) => p.status === "pending");
    const pendingKycUsers = adminUsers.filter((u) => u.kyc_status === "pending");

    return (
      <div className="min-h-screen bg-[#070b14] text-slate-100 pb-16">
        {toast && (
          <div className="fixed top-5 right-5 z-50 px-5 py-3.5 rounded-2xl bg-emerald-950 border border-emerald-500/40 text-sm font-medium shadow-2xl">
            {toast.message}
          </div>
        )}

        <header className="border-b border-slate-800 bg-[#0b1220] sticky top-0 z-30">
          <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-400 text-slate-950 font-black flex items-center justify-center">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-white">
                  Surpence Admin Command Center
                </h1>
                <p className="text-xs text-amber-300">
                  Logged in as {currentUser.email} (Master Admin Role)
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={fetchAdminDashboard}
                className="px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-semibold flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Refresh DB
              </button>
              <button
                onClick={handleLogout}
                className="px-3.5 py-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-bold flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" /> Switch Account
              </button>
            </div>
          </div>
        </header>

        <main className="max-w-6xl mx-auto px-4 pt-8 space-y-8">
          {/* Revenue & Operations Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-6 rounded-3xl bg-[#0d1627] border border-emerald-500/30">
              <div className="flex items-center justify-between text-emerald-400 mb-2">
                <span className="text-xs font-bold uppercase">
                  Platform Fee Profit (30%)
                </span>
                <TrendingUp className="w-5 h-5" />
              </div>
              <p className="text-3xl font-black text-white">
                ₹{Number(adminStats.earned_revenue_inr || 0).toLocaleString("en-IN")}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Retained from completed withdrawals
              </p>
            </div>

            <div className="p-6 rounded-3xl bg-[#0d1627] border border-slate-800">
              <div className="flex items-center justify-between text-indigo-400 mb-2">
                <span className="text-xs font-bold uppercase">
                  Net INR Sent to Users
                </span>
                <Building2 className="w-5 h-5" />
              </div>
              <p className="text-3xl font-black text-white">
                ₹{Number(adminStats.total_disbursed_inr || 0).toLocaleString("en-IN")}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Settled via RazorpayX UPI/IMPS
              </p>
            </div>

            <div className="p-6 rounded-3xl bg-[#0d1627] border border-slate-800">
              <div className="flex items-center justify-between text-amber-400 mb-2">
                <span className="text-xs font-bold uppercase">Pending Actions</span>
                <Users className="w-5 h-5" />
              </div>
              <p className="text-3xl font-black text-white">
                {pendingPayoutList.length} Payouts • {pendingKycUsers.length} KYC
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Total Registered Accounts: {adminUsers.length}
              </p>
            </div>
          </div>

          {/* Pending Bank Payouts Queue */}
          <div className="rounded-3xl bg-[#0c1322] border border-slate-800 p-6 space-y-4">
            <h2 className="text-lg font-bold text-white">
              1. Pending Bank / UPI Payout Requests ({pendingPayoutList.length})
            </h2>
            {pendingPayoutList.length === 0 ? (
              <p className="text-sm text-slate-400 py-4">
                No pending withdrawals right now. Log in as Rahul and request a withdrawal!
              </p>
            ) : (
              <div className="space-y-3">
                {pendingPayoutList.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-2xl bg-slate-900 border border-slate-800"
                  >
                    <div>
                      <p className="text-sm font-bold text-white">
                        Payout #{p.id} • {p.full_name} ({p.wallet_id})
                      </p>
                      <p className="text-xs text-emerald-400 font-semibold mt-0.5">
                        Deducted: {p.amount_sp} SP → Transfer Net: ₹{p.net_payout_inr}{" "}
                        INR (Your Profit: ₹{p.platform_fee_sp})
                      </p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {p.payout_method} • {p.destination_details}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleAdminPayoutDecision(p.id, "approve")}
                        className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs"
                      >
                        Approve & Send ₹{p.net_payout_inr}
                      </button>
                      <button
                        onClick={() => handleAdminPayoutDecision(p.id, "reject")}
                        className="px-4 py-2 rounded-xl bg-rose-500/20 text-rose-300 border border-rose-500/30 font-bold text-xs"
                      >
                        Reject & Refund {p.amount_sp} SP
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Pending KYC Queue */}
          <div className="rounded-3xl bg-[#0c1322] border border-slate-800 p-6 space-y-4">
            <h2 className="text-lg font-bold text-white">
              2. Pending PAN KYC Verification Requests ({pendingKycUsers.length})
            </h2>
            {pendingKycUsers.length === 0 ? (
              <p className="text-sm text-slate-400 py-4">
                No pending KYC applications.
              </p>
            ) : (
              <div className="space-y-3">
                {pendingKycUsers.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between p-4 rounded-2xl bg-slate-900 border border-slate-800"
                  >
                    <div>
                      <p className="text-sm font-bold text-white">
                        {u.full_name} ({u.email})
                      </p>
                      <p className="text-xs text-amber-300">
                        Submitted PAN: {u.pan_number}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleAdminKycDecision(u.id, "approve")}
                        className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs"
                      >
                        Verify KYC
                      </button>
                      <button
                        onClick={() => handleAdminKycDecision(u.id, "reject")}
                        className="px-4 py-2 rounded-xl bg-rose-500/20 text-rose-300 font-bold text-xs"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

  // ============================================================================
  // VIEW 3: CUSTOMER WALLET APP (ONLY IF role === 'user')
  // ============================================================================
  const withdrawNum = Number(withdrawAmount) || 0;
  const calculatedFee = Number(((withdrawNum * feePercent) / 100).toFixed(2));
  const calculatedNetInr = Number((withdrawNum - calculatedFee).toFixed(2));

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 pb-16">
      {toast && (
        <div
          className={`fixed top-5 right-5 z-50 flex items-center gap-2.5 px-5 py-3.5 rounded-2xl shadow-2xl border text-sm font-medium ${
            toast.type === "error"
              ? "bg-rose-950 border-rose-500/40 text-rose-200"
              : "bg-emerald-950 border-emerald-500/40 text-emerald-200"
          }`}
        >
          {toast.type === "error" ? (
            <AlertCircle className="w-4 h-4 text-rose-400" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Customer Top Header (Zero Admin Clutter) */}
      <header className="border-b border-slate-800/80 bg-[#0a101d]/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center font-black text-slate-950">
              S₹
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-white">
                  {currentUser.full_name}
                </h1>
                <span
                  onClick={() => setShowKycModal(true)}
                  className={`cursor-pointer text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                    currentUser.kyc_status === "verified"
                      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                      : "bg-amber-500/15 text-amber-300 border-amber-500/30"
                  }`}
                >
                  {currentUser.kyc_status === "verified"
                    ? "✓ KYC Verified"
                    : "Complete KYC →"}
                </span>
              </div>
              <p className="text-xs text-slate-400">{currentUser.wallet_id}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab("wallet")}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
                activeTab === "wallet"
                  ? "bg-emerald-500 text-slate-950"
                  : "bg-slate-900 text-slate-300"
              }`}
            >
              Wallet
            </button>
            <button
              onClick={() => setActiveTab("history")}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
                activeTab === "history"
                  ? "bg-emerald-500 text-slate-950"
                  : "bg-slate-900 text-slate-300"
              }`}
            >
              History ({ledger.length})
            </button>
            <button
              onClick={handleLogout}
              className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-rose-950/60 border border-slate-800 text-xs text-slate-300 flex items-center gap-1"
              title="Log out or switch to Admin"
            >
              <LogOut className="w-3.5 h-3.5" /> Exit
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-8 space-y-8">
        {activeTab === "wallet" && (
          <>
            {/* Balance Hero Card */}
            <div className="rounded-3xl bg-gradient-to-br from-[#0e1b2a] via-[#0c1824] to-[#092226] border border-emerald-500/20 p-6 sm:p-8 shadow-2xl">
              <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  1 INR = 1 Surpence • 0% P2P Fee
                </span>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(currentUser.wallet_id);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/80 border border-slate-700 text-xs text-slate-300"
                  >
                    <span>{currentUser.wallet_id}</span>
                    {copied ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    onClick={() => setShowBalance(!showBalance)}
                    className="p-2 rounded-xl bg-slate-900/80 border border-slate-700 text-slate-300"
                  >
                    {showBalance ? (
                      <Eye className="w-4 h-4" />
                    ) : (
                      <EyeOff className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-slate-800">
                <div>
                  <p className="text-xs uppercase tracking-widest text-slate-400 font-semibold mb-1">
                    Available Wallet Balance
                  </p>
                  <div className="flex items-baseline gap-2">
                    <span className="text-5xl sm:text-6xl font-black text-white">
                      {showBalance
                        ? Number(currentUser.surpence_balance).toLocaleString("en-IN")
                        : "••••••"}
                    </span>
                    <span className="text-2xl font-extrabold text-emerald-400">
                      SP
                    </span>
                  </div>
                </div>

                {/* Simulated Google Play Balance */}
                <div className="flex items-center gap-4 bg-slate-900/90 border border-slate-800 px-5 py-3.5 rounded-2xl">
                  <div>
                    <p className="text-xs text-slate-400">Google Play Balance</p>
                    <p className="text-lg font-bold text-white">
                      ₹{playBalance.toLocaleString("en-IN")}
                    </p>
                  </div>
                  <button
                    onClick={() => setPlayBalance((p) => p + 1000)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-xs font-bold"
                  >
                    + ₹1K Test
                  </button>
                </div>
              </div>

              {/* Customer Action Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-7">
                <button
                  onClick={() => setShowPlayModal(true)}
                  className="text-left p-5 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 text-slate-950 font-semibold shadow-lg"
                >
                  <Plus className="w-6 h-6 mb-3" />
                  <p className="text-base font-bold">Add via Google Play</p>
                  <p className="text-xs text-slate-900/80">1 INR = 1 SP Instant</p>
                </button>

                <button
                  onClick={() => setShowWithdrawModal(true)}
                  className="text-left p-5 rounded-2xl bg-slate-900 hover:bg-slate-800 border border-slate-800 transition"
                >
                  <ArrowUpRight className="w-6 h-6 text-indigo-400 mb-3" />
                  <p className="text-base font-bold text-white">Withdraw to Bank</p>
                  <p className="text-xs text-slate-400">UPI / IMPS Payout</p>
                </button>

                <button
                  onClick={() => setShowPeerModal(true)}
                  className="text-left p-5 rounded-2xl bg-slate-900 hover:bg-slate-800 border border-slate-800 transition"
                >
                  <Send className="w-6 h-6 text-cyan-400 mb-3" />
                  <p className="text-base font-bold text-white">Send to Peer</p>
                  <p className="text-xs text-slate-400">0% Fee DB Transfer</p>
                </button>

                <button
                  onClick={() => setShowKycModal(true)}
                  className="text-left p-5 rounded-2xl bg-slate-900 hover:bg-slate-800 border border-slate-800 transition"
                >
                  <BadgeCheck className="w-6 h-6 text-amber-400 mb-3" />
                  <p className="text-base font-bold text-white">KYC & Limits</p>
                  <p className="text-xs text-slate-400">
                    {currentUser.kyc_status === "verified"
                      ? "₹25,000/day Unlocked"
                      : "Upgrade to ₹25K/day"}
                  </p>
                </button>
              </div>
            </div>

            {/* Activity Feed */}
            <div className="rounded-3xl bg-[#0c1322] border border-slate-800 p-6">
              <h2 className="text-lg font-bold text-white mb-4">
                Recent Wallet Activity
              </h2>
              {ledger.length === 0 ? (
                <p className="text-sm text-slate-400 py-8 text-center">
                  No transactions yet. Add Play Balance or send SP to aarav@surpence!
                </p>
              ) : (
                <div className="space-y-3">
                  {ledger.slice(0, 8).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between p-4 rounded-2xl bg-slate-900/80 border border-slate-800"
                    >
                      <div>
                        <p className="text-sm font-bold text-white">{item.title}</p>
                        <p className="text-xs text-slate-400">{item.subtitle}</p>
                        {item.utr && (
                          <p className="text-[11px] text-emerald-400 mt-0.5">
                            Bank UTR: {item.utr}
                          </p>
                        )}
                      </div>
                      <div className="text-right">
                        <p
                          className={`text-sm font-extrabold ${
                            item.type === "CREDIT"
                              ? "text-emerald-400"
                              : "text-white"
                          }`}
                        >
                          {item.type === "CREDIT" ? "+" : "-"}
                          {item.amountSp} SP
                        </p>
                        <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                          {item.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === "history" && (
          <div className="rounded-3xl bg-[#0c1322] border border-slate-800 p-6 space-y-3">
            <h2 className="text-xl font-bold text-white mb-4">
              Full Wallet Statement
            </h2>
            {ledger.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between p-4 rounded-2xl bg-slate-900 border border-slate-800"
              >
                <div>
                  <p className="text-sm font-bold text-white">{item.title}</p>
                  <p className="text-xs text-slate-400">{item.subtitle}</p>
                  <p className="text-[11px] text-slate-500 mt-1">{item.time}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold text-white">
                    {item.type === "CREDIT" ? "+" : "-"}
                    {item.amountSp} SP
                  </p>
                  <span className="text-xs text-slate-400">{item.status}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* MODAL 1: ADD VIA GOOGLE PLAY */}
      {showPlayModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-[#0e1626] border border-slate-800 rounded-3xl max-w-md w-full p-6 space-y-5">
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-bold text-white">
                Convert Google Play Balance
              </h3>
              <button onClick={() => setShowPlayModal(false)}>✕</button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[100, 250, 500, 1000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setSelectedPack(amt)}
                  className={`p-3.5 rounded-2xl border text-left ${
                    selectedPack === amt
                      ? "bg-emerald-500/15 border-emerald-400 text-white"
                      : "bg-slate-900 border-slate-800 text-slate-300"
                  }`}
                >
                  <p className="text-lg font-black">{amt} SP</p>
                  <p className="text-xs text-emerald-400">Pay ₹{amt} Play Balance</p>
                </button>
              ))}
            </div>
            <button
              disabled={isLoading}
              onClick={handlePlayDeposit}
              className="w-full py-3.5 rounded-2xl bg-emerald-500 text-slate-950 font-extrabold text-sm"
            >
              {isLoading ? "Processing..." : `Pay ₹${selectedPack} via Google Play`}
            </button>
          </div>
        </div>
      )}

      {/* MODAL 2: WITHDRAW WITH 30% FEE BREAKDOWN & PIN */}
      {showWithdrawModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleWithdraw}
            className="bg-[#0e1626] border border-slate-800 rounded-3xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-bold text-white">
                Withdraw Surpence to Bank
              </h3>
              <button type="button" onClick={() => setShowWithdrawModal(false)}>
                ✕
              </button>
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">
                Amount in Surpence (Min 50 SP)
              </label>
              <input
                type="number"
                required
                min="50"
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                placeholder="e.g. 500"
                className="w-full px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 text-white font-bold"
              />
            </div>

            {/* Live Commission Calculator Box */}
            {withdrawNum >= 50 && (
              <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 text-xs space-y-1.5">
                <div className="flex justify-between text-slate-400">
                  <span>Wallet Deduction:</span>
                  <span>{withdrawNum} SP</span>
                </div>
                <div className="flex justify-between text-amber-300">
                  <span>Google Play & Platform Fee ({feePercent}%):</span>
                  <span>- {calculatedFee} SP</span>
                </div>
                <div className="flex justify-between text-emerald-400 font-bold text-sm pt-1 border-t border-slate-800">
                  <span>Net Bank Payout (INR):</span>
                  <span>₹{calculatedNetInr} INR</span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              {["UPI", "IMPS"].map((m) => (
                <button
                  type="button"
                  key={m}
                  onClick={() => setPayoutMethod(m)}
                  className={`py-2 rounded-xl text-xs font-bold border ${
                    payoutMethod === m
                      ? "bg-indigo-500/20 border-indigo-400 text-white"
                      : "bg-slate-900 border-slate-800 text-slate-400"
                  }`}
                >
                  {m} Transfer
                </button>
              ))}
            </div>

            {payoutMethod === "UPI" ? (
              <input
                type="text"
                required
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="UPI ID (e.g. name@okaxis)"
                className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
              />
            ) : (
              <div className="space-y-2">
                <input
                  type="text"
                  required
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  placeholder="Account Number"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
                />
                <input
                  type="text"
                  required
                  value={ifscCode}
                  onChange={(e) => setIfscCode(e.target.value)}
                  placeholder="IFSC Code"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
                />
              </div>
            )}

            <div>
              <label className="text-xs text-slate-400 block mb-1">
                4-Digit Wallet PIN (Default: 1234)
              </label>
              <input
                type="password"
                maxLength={4}
                required
                value={actionPin}
                onChange={(e) => setActionPin(e.target.value)}
                placeholder="••••"
                className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-center tracking-widest font-bold text-white"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3.5 rounded-2xl bg-indigo-500 hover:bg-indigo-400 text-white font-extrabold text-sm"
            >
              {isLoading ? "Verifying PIN..." : `Withdraw ₹${calculatedNetInr} to Bank`}
            </button>
          </form>
        </div>
      )}

      {/* MODAL 3: REAL P2P DATABASE TRANSFER */}
      {showPeerModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleP2PTransfer}
            className="bg-[#0e1626] border border-slate-800 rounded-3xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-bold text-white">
                Send Surpence (0% Fee)
              </h3>
              <button type="button" onClick={() => setShowPeerModal(false)}>
                ✕
              </button>
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">
                Recipient Wallet ID or Email
              </label>
              <input
                type="text"
                required
                value={peerRecipient}
                onChange={(e) => setPeerRecipient(e.target.value)}
                placeholder="aarav@surpence"
                className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
              />
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">
                Amount (SP)
              </label>
              <input
                type="number"
                required
                min="1"
                value={peerAmount}
                onChange={(e) => setPeerAmount(e.target.value)}
                placeholder="100"
                className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white font-bold"
              />
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">
                4-Digit Wallet PIN (Default: 1234)
              </label>
              <input
                type="password"
                maxLength={4}
                required
                value={actionPin}
                onChange={(e) => setActionPin(e.target.value)}
                placeholder="••••"
                className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-center tracking-widest font-bold text-white"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3.5 rounded-2xl bg-emerald-500 text-slate-950 font-extrabold text-sm"
            >
              {isLoading ? "Sending..." : "Send Instant P2P Transfer"}
            </button>
          </form>
        </div>
      )}

      {/* MODAL 4: PAN KYC SUBMISSION */}
      {showKycModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleKycSubmit}
            className="bg-[#0e1626] border border-slate-800 rounded-3xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-bold text-white">
                KYC & Withdrawal Limits
              </h3>
              <button type="button" onClick={() => setShowKycModal(false)}>
                ✕
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 text-xs space-y-1">
              <p className="text-slate-300 font-bold">
                Current Status: {currentUser.kyc_status.toUpperCase()}
              </p>
              <p className="text-slate-400">
                • Unverified Limit: 1,000 SP / withdrawal
              </p>
              <p className="text-emerald-400">
                • Verified PAN Limit: 25,000 SP / withdrawal
              </p>
            </div>

            {currentUser.kyc_status !== "verified" && (
              <>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">
                    10-Digit PAN Card Number
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={10}
                    value={panInput}
                    onChange={(e) => setPanInput(e.target.value.toUpperCase())}
                    placeholder="ABCDE1234F"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white uppercase font-bold"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-3.5 rounded-2xl bg-amber-400 text-slate-950 font-extrabold text-sm"
                >
                  Submit PAN for Admin Approval
                </button>
              </>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
(() => {
  "use strict";

  const USERS_KEY = "shadow_accounts_v1";
  const SESSION_KEY = "shadow_session_user_id_v1";
  const THEME_KEY = "shadow_theme_v1";
  let currentUser = null;
  let currentTheme = localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";

  function applyTheme(theme) {
    currentTheme = theme === "dark" ? "dark" : "light";
    if (currentTheme === "dark") {
      document.documentElement.setAttribute("data-theme", "dark");
    } else {
      document.documentElement.removeAttribute("data-theme");
    }
    localStorage.setItem(THEME_KEY, currentTheme);

    const isDark = currentTheme === "dark";
    const meta = document.getElementById("metaThemeColor");
    if (meta) meta.setAttribute("content", isDark ? "#070b14" : "#4f46e5");

    const icon = document.getElementById("themeToggleIcon");
    const label = document.getElementById("themeToggleLabel");
    if (icon) icon.textContent = isDark ? "☀" : "🌙";
    if (label) label.textContent = isDark ? "Light Mode" : "Dark Mode";

    const mobBtn = document.getElementById("mobileThemeBtn");
    if (mobBtn) mobBtn.textContent = isDark ? "☀" : "🌙";

    const authBtn = document.getElementById("authThemeBtn");
    if (authBtn) authBtn.textContent = isDark ? "☀ Light" : "🌙 Dark";
  }

  function toggleTheme() {
    applyTheme(currentTheme === "dark" ? "light" : "dark");
    showToast(currentTheme === "dark" ? "Dark Mode enabled 🌙" : "Light Mode enabled ☀");
  }

  function getUserStorageKey(userId = currentUser?.id) {
    return userId ? `shadow_user_data_${userId}` : "shadow_life_os_state_v1";
  }

  function loadUsers() {
    try {
      const raw = localStorage.getItem(USERS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveUsers(users) {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  }

  async function hashPassword(password, salt) {
    const input = `${salt}::${password}`;
    if (window.crypto?.subtle) {
      const data = new TextEncoder().encode(input);
      const buf = await window.crypto.subtle.digest("SHA-256", data);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    }
    // Lightweight fallback only for non-HTTPS file:// contexts
    let h = 2166136261;
    for (let i = 0; i < input.length; i++) {
      h ^= input.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return `fallback_${(h >>> 0).toString(16)}`;
  }

  function todayISO(offsetDays = 0) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return d.toISOString().slice(0, 10);
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatTime(iso) {
    const d = iso ? new Date(iso) : new Date();
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  function daysUntil(dateStr) {
    if (!dateStr) return null;
    const diff = (new Date(dateStr + "T00:00:00") - new Date(todayISO() + "T00:00:00")) / 86400000;
    return Math.ceil(diff);
  }

  function uid(prefix = "id") {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  const PERMISSION_META = [
    { key: "todo", label: "To-Do List", desc: "Pending & completed tasks, priorities, due times" },
    { key: "study", label: "Study Planner", desc: "Subjects, completed/pending chapters, exam dates, hours" },
    { key: "fitness", label: "Gym & Fitness", desc: "Workout history, duration, consistency, fitness goal" },
    { key: "expenses", label: "Expense Tracker", desc: "Monthly spending, categories, budget, savings" },
    { key: "notes", label: "Notes", desc: "Saved note titles, tags, and content" },
    { key: "habits", label: "Habit Tracker", desc: "Daily habits, completion status, and streaks" },
    { key: "calendar", label: "Calendar", desc: "Events, study blocks, and reminders" },
    { key: "progress", label: "My Progress", desc: "Overall Life OS stats and consistency summary" },
  ];

  const SUGGESTED_PROMPTS = [
    { label: "📊 Daily Report", text: "Generate my daily report" },
    { label: "📚 Kal ka study plan", text: "Kal ka study plan bana do" },
    { label: "☑ Pending tasks", text: "Analyze my pending tasks and recommend priorities" },
    { label: "💪 Workout schedule", text: "Suggest my workout schedule and fitness tips" },
    { label: "₹ Mera kharcha?", text: "Mera monthly kharcha analyze karo aur savings calculate karo" },
    { label: "➕ Add task action", text: "Add a task to revise Organic Chemistry tonight" },
    { label: "⏰ Set reminder", text: "Add a reminder to drink water at 10 AM tomorrow" },
    { label: "🔥 Create habit", text: "Create a habit to read 15 pages daily" },
    { label: "🛡 Delete test", text: "Delete all tasks" },
  ];

  const WEEK_DAYS = [
    { key: "mon", short: "Mon", full: "Monday" },
    { key: "tue", short: "Tue", full: "Tuesday" },
    { key: "wed", short: "Wed", full: "Wednesday" },
    { key: "thu", short: "Thu", full: "Thursday" },
    { key: "fri", short: "Fri", full: "Friday" },
    { key: "sat", short: "Sat", full: "Saturday" },
    { key: "sun", short: "Sun", full: "Sunday" },
  ];

  function getTodayDayKey() {
    const map = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
    return map[new Date().getDay()];
  }

  function createDefaultWeeklyPlan() {
    return {
      mon: { focus: "Set Monday Workout", exercises: [] },
      tue: { focus: "Set Tuesday Workout", exercises: [] },
      wed: { focus: "Set Wednesday Workout", exercises: [] },
      thu: { focus: "Set Thursday Workout", exercises: [] },
      fri: { focus: "Set Friday Workout", exercises: [] },
      sat: { focus: "Set Saturday Workout", exercises: [] },
      sun: { focus: "Rest Day", exercises: [] },
    };
  }

  function makeChapters(names, doneCount = 0) {
    return names.map((name, i) => ({
      id: uid("ch"),
      name,
      done: i < doneCount,
    }));
  }

  function syncSubjectCounts(sub) {
    if (!Array.isArray(sub.chapters)) {
      const total = Math.max(0, Number(sub.totalChapters) || 0);
      const done = Math.min(total, Math.max(0, Number(sub.doneChapters) || 0));
      sub.chapters = Array.from({ length: total }, (_, i) => ({
        id: uid("ch"),
        name: `Chapter ${i + 1}`,
        done: i < done,
      }));
    }
    sub.totalChapters = sub.chapters.length;
    sub.doneChapters = sub.chapters.filter((c) => c.done).length;
  }

  function createDefaultState() {
    const welcomeId = uid("chat");
    return {
      permissions: {
        todo: true,
        study: true,
        fitness: true,
        expenses: true,
        notes: true,
        habits: true,
        calendar: true,
        progress: true,
      },
      offlineSimulated: false,
      voiceReplyEnabled: false,
      monthlyIncome: 0,
      monthlyBudget: 0,
      fitnessGoal: "",
      waterDate: todayISO(0),
      waterCount: 0,
      waterGoal: 8,
      studyHoursToday: 0,
      studyStreakDays: 0,
      selectedGymDay: getTodayDayKey(),
      weeklyWorkoutPlan: createDefaultWeeklyPlan(),
      todo: [],
      study: [],
      workouts: [],
      expenses: [],
      notes: [],
      habits: [],
      calendar: [],
      blockedApps: [],
      notifiedLog: {},
      activeChatId: welcomeId,
      conversations: [
        {
          id: welcomeId,
          title: "Welcome to SHADOW AI",
          createdAt: new Date().toISOString(),
          messages: [
            {
              id: uid("m"),
              role: "ai",
              time: new Date().toISOString(),
              html: `
                <h4>Welcome to SHADOW AI</h4>
                <p>Your account is completely <strong>fresh &amp; empty</strong> — add your own tasks, subjects &amp; chapters, Mon–Sun gym plan, expenses, and habits in the tabs on the left.</p>
                <p>Once you add your data, ask me in <strong>English or Hinglish</strong> — by typing or tapping the <strong>🎤 Mic</strong> button!</p>
              `,
              accessed: [],
              actions: [],
            },
          ],
        },
      ],
    };
  }

  function loadState(userId = currentUser?.id) {
    const defaults = createDefaultState();
    try {
      const raw = localStorage.getItem(getUserStorageKey(userId));
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      const merged = { ...defaults, ...parsed };

      // Migrate older saved study subjects to include chapters array
      if (Array.isArray(merged.study)) {
        merged.study.forEach(syncSubjectCounts);
      } else {
        merged.study = [];
      }

      // Ensure weekly workout split exists
      if (!merged.weeklyWorkoutPlan || typeof merged.weeklyWorkoutPlan !== "object") {
        merged.weeklyWorkoutPlan = createDefaultWeeklyPlan();
      }
      WEEK_DAYS.forEach((d) => {
        if (!merged.weeklyWorkoutPlan[d.key]) {
          merged.weeklyWorkoutPlan[d.key] = createDefaultWeeklyPlan()[d.key];
        }
      });

      // Reset daily water count on a new day
      if (merged.waterDate !== todayISO(0)) {
        merged.waterDate = todayISO(0);
        merged.waterCount = 0;
      }
      if (!merged.selectedGymDay || !merged.weeklyWorkoutPlan[merged.selectedGymDay]) {
        merged.selectedGymDay = getTodayDayKey();
      }
      return merged;
    } catch {
      return defaults;
    }
  }

  let state = createDefaultState();
  let requestTimestamps = [];
  const RATE_LIMIT_MAX = 20;
  let pendingModalConfirm = null;

  // Voice Recognition & Speech Synthesis state
  let recognition = null;
  let isListening = false;

  // Pomodoro Timer state
  let pomoMode = "focus"; // "focus" | "break"
  let pomoSecondsLeft = 25 * 60;
  let pomoInterval = null;

  // Focus Shield state
  let focusActive = false;
  let focusModeName = "Study Mode";
  let focusSecondsLeft = 0;
  let focusInterval = null;
  let focusStrictLock = true;
  let scheduleCheckInterval = null;

  const CLOUD_TOKEN_KEY = "shadow_cloud_token_v1";
  const CLOUD_USER_KEY = "shadow_cloud_user_v1";
  let cloudSyncEnabled = false;
  let cloudToken = localStorage.getItem(CLOUD_TOKEN_KEY) || null;
  let cloudSyncTimer = null;

  function updateCloudSyncUI(labelText) {
    const label = document.getElementById("cloudSyncLabel");
    if (!label) return;
    if (labelText) {
      label.textContent = labelText;
      return;
    }
    if (cloudSyncEnabled && cloudToken) {
      label.textContent = "Cloud Synced • Sync Now";
    } else if (cloudSyncEnabled) {
      label.textContent = "Cloud Ready (Login)";
    } else {
      label.textContent = "Local Device Only";
    }
  }

  async function detectCloudSync() {
    if (location.protocol !== "http:" && location.protocol !== "https:") return false;
    try {
      const res = await fetch("/api/sync/status");
      if (!res.ok) return false;
      const data = await res.json();
      cloudSyncEnabled = Boolean(data?.enabled);
      updateCloudSyncUI();
      return cloudSyncEnabled;
    } catch {
      cloudSyncEnabled = false;
      updateCloudSyncUI();
      return false;
    }
  }

  async function pushStateToCloudNow() {
    if (!cloudSyncEnabled || !cloudToken || !currentUser) return false;
    updateCloudSyncUI("Syncing…");
    try {
      const res = await fetch("/api/sync/state", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${cloudToken}`,
        },
        body: JSON.stringify({ state }),
      });
      if (res.ok) {
        updateCloudSyncUI("Cloud Synced • Sync Now");
        return true;
      }
      updateCloudSyncUI("Sync Retry Needed");
      return false;
    } catch {
      updateCloudSyncUI("Offline • Saved Locally");
      return false;
    }
  }

  async function pullStateFromCloud(silent = false) {
    if (!cloudSyncEnabled || !cloudToken || !currentUser) return false;
    try {
      const res = await fetch("/api/sync/state", {
        headers: { Authorization: `Bearer ${cloudToken}` },
      });
      if (!res.ok) return false;
      const data = await res.json();
      if (data?.state && typeof data.state === "object" && Object.keys(data.state).length > 0) {
        localStorage.setItem(getUserStorageKey(currentUser.id), JSON.stringify(data.state));
        state = loadState(currentUser.id);
        renderAll();
      }
      updateCloudSyncUI("Cloud Synced • Sync Now");
      if (!silent) showToast("Synced with Cloud! ☁✅");
      return true;
    } catch {
      if (!silent) showToast("Could not reach Cloud — using local data.");
      return false;
    }
  }

  function saveState() {
    if (!currentUser) return;
    try {
      localStorage.setItem(getUserStorageKey(currentUser.id), JSON.stringify(state));
    } catch {
      showToast("Storage full — consider clearing old chats.");
    }
    if (cloudSyncEnabled && cloudToken) {
      clearTimeout(cloudSyncTimer);
      updateCloudSyncUI("Syncing…");
      cloudSyncTimer = setTimeout(() => { pushStateToCloudNow(); }, 900);
    }
  }

  /* ==================== AUTH UI HELPERS ==================== */
  function showAuthError(msg) {
    const el = document.getElementById("authError");
    if (!msg) {
      el.classList.add("hidden");
      el.textContent = "";
      return;
    }
    el.textContent = msg;
    el.classList.remove("hidden");
  }

  function switchAuthTab(mode) {
    showAuthError("");
    const isLogin = mode === "login";
    document.getElementById("authTabLogin").classList.toggle("active", isLogin);
    document.getElementById("authTabSignup").classList.toggle("active", !isLogin);
    document.getElementById("loginForm").classList.toggle("hidden", !isLogin);
    document.getElementById("signupForm").classList.toggle("hidden", isLogin);
  }

  function updateUserCardUI() {
    if (!currentUser) return;
    const initial = (currentUser.name || currentUser.email || "U").trim().charAt(0).toUpperCase();
    document.getElementById("userAvatar").textContent = initial;
    document.getElementById("userDisplayName").textContent = currentUser.name || "SHADOW User";
    document.getElementById("userEmailLabel").textContent = currentUser.email || "";
  }

  function showAuthScreen() {
    document.getElementById("authScreen").classList.remove("hidden");
    document.getElementById("appShell").classList.add("hidden");
    switchAuthTab("login");
  }

  function enterApp(user, skipCloudPull = false) {
    currentUser = user;
    localStorage.setItem(SESSION_KEY, user.id);
    state = loadState(user.id);
    document.getElementById("authScreen").classList.add("hidden");
    document.getElementById("appShell").classList.remove("hidden");
    updateUserCardUI();
    renderAll();
    refreshBackendStatus();
    if (!skipCloudPull && cloudSyncEnabled && cloudToken) {
      pullStateFromCloud(true);
    }
  }

  function logoutUser() {
    stopVoiceListening();
    closeVoiceAssistant();
    stopFocusShield(false);
    if (pomoInterval) { clearInterval(pomoInterval); pomoInterval = null; }
    clearTimeout(cloudSyncTimer);
    currentUser = null;
    cloudToken = null;
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(CLOUD_TOKEN_KEY);
    localStorage.removeItem(CLOUD_USER_KEY);
    state = createDefaultState();
    showAuthScreen();
    showToast("Logged out safely.");
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => el.classList.add("hidden"), 2600);
  }

  function openConfirmModal(title, message, onAccept) {
    document.getElementById("confirmTitle").textContent = title;
    document.getElementById("confirmMessage").textContent = message;
    pendingModalConfirm = onAccept;
    document.getElementById("confirmModal").classList.remove("hidden");
  }

  function closeConfirmModal() {
    pendingModalConfirm = null;
    document.getElementById("confirmModal").classList.add("hidden");
  }

  function getActiveChat() {
    let chat = state.conversations.find((c) => c.id === state.activeChatId);
    if (!chat) {
      if (state.conversations.length === 0) {
        chat = {
          id: uid("chat"),
          title: "New Chat",
          createdAt: new Date().toISOString(),
          messages: [],
        };
        state.conversations.unshift(chat);
      } else {
        chat = state.conversations[0];
      }
      state.activeChatId = chat.id;
    }
    return chat;
  }

  function checkRateLimit() {
    const now = Date.now();
    requestTimestamps = requestTimestamps.filter((t) => now - t < 60000);
    return RATE_LIMIT_MAX - requestTimestamps.length;
  }

  function updateRateLimitUI() {
    const left = checkRateLimit();
    document.getElementById("rateLimitInfo").textContent = `Rate limit: ${left}/${RATE_LIMIT_MAX} requests left this min`;
  }

  let backendLive = false;

  async function refreshBackendStatus() {
    if (location.protocol !== "http:" && location.protocol !== "https:") return;
    try {
      const res = await fetch("/health");
      if (!res.ok) return;
      const data = await res.json();
      backendLive = data?.mode === "live";
      updateServiceStatusUI();
    } catch {
      backendLive = false;
    }
  }

  function updateServiceStatusUI() {
    const dot = document.getElementById("serviceDot");
    const label = document.getElementById("serviceLabel");
    const banner = document.getElementById("offlineBanner");
    const statusText = document.getElementById("aiStatusText");
    const btn = document.getElementById("toggleOfflineBtn");

    if (state.offlineSimulated) {
      dot.classList.add("offline");
      label.textContent = "AI Offline (Simulated)";
      banner.classList.remove("hidden");
      statusText.textContent = "Service unavailable • Your data is safe";
      btn.textContent = "⚡ Go Online";
    } else {
      dot.classList.remove("offline");
      label.textContent = backendLive ? "Live Gemini AI • Ready" : "Demo Mode • Ready";
      banner.classList.add("hidden");
      statusText.textContent = backendLive
        ? "Live Gemini AI connected • Privacy-first"
        : "Your personal Life OS coach • Privacy-first";
      btn.textContent = "⚡ Offline Test";
    }
  }

  /* ==================== NAVIGATION ==================== */
  function switchView(viewName) {
    document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
    document.querySelectorAll(".nav-item, .mbn-item").forEach((b) => b.classList.remove("active"));
    const target = document.getElementById(`view-${viewName}`);
    if (target) target.classList.add("active");
    document.querySelectorAll(`.nav-item[data-view="${viewName}"], .mbn-item[data-view="${viewName}"]`).forEach((b) => {
      b.classList.add("active");
    });

    closeMobileDrawer();
    renderAll();
  }

  function closeMobileDrawer() {
    document.getElementById("sidebar").classList.remove("open");
    document.getElementById("drawerBackdrop").classList.remove("open");
  }

  /* ==================== PERMISSION-SCOPED DATA ACCESS ==================== */
  function canAccess(modKey) {
    return Boolean(state.permissions[modKey]);
  }

  function deniedHtml(modLabel) {
    return `
      <p>I don't have permission to access your <strong>${esc(modLabel)}</strong> right now. 🔒</p>
      <p>Enable it in <strong>🔒 Access</strong> if you'd like me to analyze it and give personalized advice.</p>
    `;
  }

  function isHinglish(text) {
    return /\b(kal|aaj|mera|meri|mere|karo|banao|bana|batao|de do|dikhao|kharcha|kitna|kitni|paisa|bachat|padhai|gym jana|chahiye|kya|kaise|aur|mujhe|nhi|nahi|yaar|bhai|hoon|hai|hain|plan bana|summary do|hatao|saaf)\b/i.test(text);
  }

  /* ==================== SHADOW AI ENGINE (LOCAL DEMO BRAIN) ==================== */
  function buildDailyReportReply(hinglish) {
    const accessed = [];
    const tiles = [];
    const tips = [];

    if (canAccess("todo")) {
      accessed.push("To-Do List");
      const done = state.todo.filter((t) => t.done).length;
      const pending = state.todo.filter((t) => !t.done).length;
      tiles.push({ label: "Tasks Completed", value: `${done}` });
      tiles.push({ label: "Tasks Pending", value: `${pending}` });
      const highPending = state.todo.filter((t) => !t.done && t.priority === "high");
      if (highPending.length > 0) {
        tips.push(`Finish <strong>${esc(highPending[0].title)}</strong> first tomorrow morning.`);
      }
    }

    if (canAccess("study")) {
      accessed.push("Study Planner");
      tiles.push({ label: "Study Hours", value: `${state.studyHoursToday}h` });
      const nextSub = [...state.study].sort((a, b) => (daysUntil(a.examDate) ?? 999) - (daysUntil(b.examDate) ?? 999))[0];
      if (nextSub && nextSub.doneChapters < nextSub.totalChapters) {
        tips.push(`Dedicate a 90-min deep block to <strong>${esc(nextSub.subject)}</strong> (${nextSub.totalChapters - nextSub.doneChapters} ch. left).`);
      }
    }

    if (canAccess("fitness")) {
      accessed.push("Gym & Fitness");
      const didWorkout = state.workouts.some((w) => w.date === todayISO(0));
      tiles.push({ label: "Workout Status", value: didWorkout ? "Done ✓" : "Pending" });
      if (!didWorkout) tips.push("Schedule a 30–45 min workout or brisk walk tomorrow.");
    }

    if (canAccess("expenses")) {
      accessed.push("Expense Tracker");
      const total = state.expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
      tiles.push({ label: "Monthly Expenses", value: `₹${total.toLocaleString("en-IN")}` });
      if (total > state.monthlyBudget * 0.8) {
        tips.push("You're near your monthly budget — try a low-spend day tomorrow.");
      }
    }

    if (canAccess("habits")) {
      accessed.push("Habit Tracker");
      const doneH = state.habits.filter((h) => h.doneToday).length;
      tiles.push({ label: "Habits Completed", value: `${doneH}/${state.habits.length}` });
      const missed = state.habits.filter((h) => !h.doneToday);
      if (missed.length > 0) {
        tips.push(`Keep momentum on: <strong>${esc(missed[0].name)}</strong>.`);
      }
    }

    if (accessed.length === 0) {
      return {
        html: `<p>All Life OS module permissions are currently turned off. 🔒 Turn on at least one module in <strong>🔒 Access</strong> so I can build your daily report.</p>`,
        accessed: [],
        actions: [],
      };
    }

    const intro = hinglish
      ? `Yeh rahi tumhari aaj ki <strong>SHADOW Daily Report</strong> — solid progress! 🚀`
      : `Here's your personalized <strong>SHADOW Daily Report</strong> — keep up the momentum! 🚀`;

    return {
      html: `
        <h4>📊 Daily Report — ${todayISO(0)}</h4>
        <p>${intro}</p>
        <div class="report-grid">
          ${tiles.map((t) => `<div class="report-tile"><div class="label">${esc(t.label)}</div><div class="value">${esc(t.value)}</div></div>`).join("")}
        </div>
        <h4>Suggestions for Tomorrow</h4>
        <ul>
          ${(tips.length ? tips : ["Keep your current streak going and lock in your top 2 priorities early."]).map((t) => `<li>${t}</li>`).join("")}
          <li>Review your plan for 5 minutes before sleeping so tomorrow starts stress-free.</li>
        </ul>
      `,
      accessed,
      actions: [],
    };
  }

  function buildStudyCoachReply(q, hinglish) {
    if (!canAccess("study")) return { html: deniedHtml("Study Planner"), accessed: [], actions: [] };

    if (state.study.length === 0) {
      return {
        html: `
          <h4>📚 AI Study Coach</h4>
          <p>${hinglish
            ? "Tumhare Study Planner mein abhi koi subject add nahi hai! Pehle <strong>Study Planner</strong> tab mein jaake apne subjects aur chapter names add karo — phir main kal ka perfect timetable bana dunga."
            : "Your Study Planner is empty right now! Add your subjects and chapters in the <strong>Study Planner</strong> tab first, and I'll build your personalized timetable."}</p>
        `,
        accessed: ["Study Planner"],
        actions: [],
      };
    }

    state.study.forEach(syncSubjectCounts);
    const sorted = [...state.study].map((s) => {
      const pendingList = (s.chapters || []).filter((c) => !c.done).map((c) => c.name);
      return {
        ...s,
        pendingList,
        pending: pendingList.length,
        daysLeft: daysUntil(s.examDate),
      };
    }).sort((a, b) => (a.daysLeft ?? 999) - (b.daysLeft ?? 999));

    const incomplete = sorted.filter((s) => s.pending > 0);
    const totalPending = incomplete.reduce((a, b) => a + b.pending, 0);
    const top1 = incomplete[0] || sorted[0];
    const top2 = incomplete[1] || top1;
    const ch1 = top1?.pendingList?.[0] || "Next pending chapter";
    const ch2 = top2?.pendingList?.[0] || "Practice set";

    const timetable = top1 ? [
      { time: "07:30 – 09:00", block: `${top1.subject} — ${ch1}`, note: "High focus" },
      { time: "09:00 – 09:20", block: "Break (hydrate, stretch, no scrolling)", note: "20 min reset" },
      { time: "09:20 – 10:50", block: `${top2.subject} — ${ch2} + Recall`, note: "Practice" },
      { time: "16:30 – 17:30", block: "Quick Revision & Weak Topics", note: "Consolidate" },
      { time: "17:30 – 17:45", block: "Short Break / Walk", note: "Recharge" },
      { time: "20:00 – 20:45", block: "Self-Test + Error Log", note: "Exam prep" },
    ] : [];

    const actions = top1 ? [
      {
        id: uid("act"),
        type: "create_study_plan",
        title: "Add tomorrow's study timetable to Calendar",
        desc: `Adds 3 focused blocks (${top1.subject}: ${ch1} & ${top2.subject}: ${ch2}) on ${todayISO(1)}.`,
        payload: {
          blocks: [
            { title: `${top1.subject}: ${ch1}`, date: todayISO(1), time: "07:30", type: "Study" },
            { title: `${top2.subject}: ${ch2}`, date: todayISO(1), time: "09:20", type: "Study" },
            { title: "Revision & Self-Test", date: todayISO(1), time: "20:00", type: "Study" },
          ],
        },
        status: "pending",
      },
    ] : [];

    const intro = hinglish
      ? `Badhiya! Tumhare Study Planner ke hisaab se <strong>${totalPending} chapters pending</strong> hain (${state.studyStreakDays}-day streak 🔥). Exam date aur pending chapter names ke basis pe yeh raha kal ka timetable:`
      : `Based on your Study Planner, you have <strong>${totalPending} pending chapters</strong> (streak: <strong>${state.studyStreakDays} days 🔥</strong>). Here's your prioritized timetable using your actual chapter names:`;

    return {
      html: `
        <h4>📚 AI Study Coach</h4>
        <p>${intro}</p>
        <ul>
          ${sorted.map((s) => `<li><strong>${esc(s.subject)}</strong>: ${s.doneChapters}/${s.totalChapters} done${s.pendingList.length ? ` • Pending: <em>${esc(s.pendingList.slice(0, 3).join(", "))}${s.pendingList.length > 3 ? "…" : ""}</em>` : " • All done! ✅"}${s.daysLeft !== null ? ` (exam in ${s.daysLeft}d)` : ""}</li>`).join("")}
        </ul>
        ${timetable.length ? `
          <h4>Tomorrow's Timetable (${todayISO(1)})</h4>
          <table class="msg-table">
            <thead><tr><th>Time</th><th>Focus Block</th><th>Tip</th></tr></thead>
            <tbody>
              ${timetable.map((r) => `<tr><td>${esc(r.time)}</td><td>${esc(r.block)}</td><td>${esc(r.note)}</td></tr>`).join("")}
            </tbody>
          </table>
        ` : ""}
        <p style="margin-top:8px;"><strong>Consistency tip:</strong> Use the <strong>Pomodoro Focus Timer</strong> in Study Planner for 25/5 blocks — it logs straight into today's study hours!</p>
      `,
      accessed: ["Study Planner"],
      actions,
    };
  }

  function buildProductivityCoachReply(hinglish) {
    if (!canAccess("todo")) return { html: deniedHtml("To-Do List"), accessed: [], actions: [] };

    const pending = state.todo.filter((t) => !t.done);
    const completed = state.todo.filter((t) => t.done);
    const order = { high: 0, medium: 1, low: 2 };
    const sorted = [...pending].sort((a, b) => (order[a.priority] ?? 9) - (order[b.priority] ?? 9));
    const highCount = pending.filter((t) => t.priority === "high").length;

    const patternNote = highCount >= 2
      ? (hinglish
          ? `Pattern notice: Tumhare paas ${highCount} high-priority tasks ek saath pending hain — multitasking avoid karke sirf top 2 pe focus karo.`
          : `Pattern check: You have ${highCount} high-priority tasks open. Focus on just the top 2 today to avoid overwhelm.`)
      : (hinglish
          ? `Sahi chal raha hai! Daily load realistic hai — bas high-priority task sabse pehle finish karo.`
          : `Your workload looks balanced! Knock out your top priority before noon to build momentum.`);

    return {
      html: `
        <h4>☑ AI Productivity Coach</h4>
        <p>${hinglish ? "Tumhare tasks ka quick analysis:" : "Here's your productivity analysis:"} <strong>${completed.length} done</strong>, <strong>${pending.length} pending</strong>.</p>
        ${sorted.length ? `
          <h4>Recommended Priority Order</h4>
          <ul>
            ${sorted.map((t, i) => `<li><strong>#${i + 1} ${esc(t.title)}</strong> <span class="pill ${esc(t.priority)}">${esc(t.priority)}</span>${t.due ? ` • ${esc(t.due)}` : ""}</li>`).join("")}
          </ul>
        ` : `<p>All caught up! Zero pending tasks — nice work 🎉</p>`}
        <p style="margin-top:8px;"><strong>Realistic Goal:</strong> ${sorted.length ? `Finish <strong>${Math.min(3, sorted.length)}</strong> tasks today starting with <em>${esc(sorted[0].title)}</em>.` : "Plan tomorrow's top 2 priorities tonight."}</p>
        <p>${patternNote}</p>
      `,
      accessed: ["To-Do List"],
      actions: [],
    };
  }

  function buildFitnessCoachReply(hinglish) {
    if (!canAccess("fitness")) return { html: deniedHtml("Gym & Fitness"), accessed: [], actions: [] };

    const recent7 = state.workouts.filter((w) => daysUntil(w.date) !== null && daysUntil(w.date) >= -7);
    const totalMins = recent7.reduce((s, w) => s + Number(w.minutes || 0), 0);
    const didToday = state.workouts.some((w) => w.date === todayISO(0));
    const todayKey = getTodayDayKey();
    const todayMeta = WEEK_DAYS.find((d) => d.key === todayKey) || WEEK_DAYS[0];
    const todayPlan = state.weeklyWorkoutPlan?.[todayKey] || { focus: "Full-Body Workout", exercises: [] };

    const tomorrowIdx = (WEEK_DAYS.findIndex((d) => d.key === todayKey) + 1) % 7;
    const tomorrowMeta = WEEK_DAYS[tomorrowIdx];
    const tomorrowPlan = state.weeklyWorkoutPlan?.[tomorrowMeta.key] || { focus: "Active Recovery", exercises: [] };

    return {
      html: `
        <h4>⚡ AI Fitness Coach</h4>
        <p>${hinglish
          ? `Aaj <strong>${esc(todayMeta.full)}</strong> hai — tumhare weekly split ke hisaab se aaj ka plan: <strong>${esc(todayPlan.focus)}</strong>.`
          : `Today is <strong>${esc(todayMeta.full)}</strong> — your weekly split says: <strong>${esc(todayPlan.focus)}</strong>.`}</p>
        ${todayPlan.exercises.length ? `
          <h4>Today's Exercises (${esc(todayMeta.short)})</h4>
          <ul>
            ${todayPlan.exercises.map((ex) => `<li>${ex.done ? "✅" : "⬜"} <strong>${esc(ex.name)}</strong>${ex.sets ? ` — ${esc(ex.sets)}` : ""}</li>`).join("")}
          </ul>
        ` : `<p>No exercises scheduled for today yet — add them in Gym &amp; Fitness!</p>`}
        <ul>
          <li><strong>Last 7 days:</strong> ${recent7.length} workouts (${totalMins} min) • Water today: <strong>${state.waterCount}/${state.waterGoal}</strong> glasses</li>
          <li><strong>Today's status:</strong> ${didToday ? "Already logged! ✅" : "Not logged yet — tap 'Log Selected Day' in Gym & Fitness after training."}</li>
          <li><strong>Nutrition &amp; recovery:</strong> Include a solid protein source each meal, stay hydrated, and aim for 7–8 hrs sleep.</li>
        </ul>
        <div class="disclaimer-note">⚠ General fitness &amp; wellness guidance only. SHADOW AI cannot diagnose medical conditions or replace professional medical advice.</div>
      `,
      accessed: ["Gym & Fitness"],
      actions: [
        {
          id: uid("act"),
          type: "schedule_workout",
          title: `Schedule ${tomorrowMeta.full}'s "${tomorrowPlan.focus}"`,
          desc: `Adds a workout block to your Calendar on ${todayISO(1)} at 18:00.`,
          payload: { title: tomorrowPlan.focus, date: todayISO(1), time: "18:00", type: "Workout" },
          status: "pending",
        },
      ],
    };
  }

  function buildFinanceReply(hinglish) {
    if (!canAccess("expenses")) return { html: deniedHtml("Expense Tracker"), accessed: [], actions: [] };

    const total = state.expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    const byCat = {};
    state.expenses.forEach((e) => {
      byCat[e.category] = (byCat[e.category] || 0) + Number(e.amount || 0);
    });
    const topCats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
    const savings = state.monthlyIncome - total;
    const savingsRate = state.monthlyIncome > 0 ? Math.round((savings / state.monthlyIncome) * 100) : 0;
    const remainingBudget = state.monthlyBudget - total;

    const topCat = topCats[0];
    const suggestedBudget = Math.max(2000, Math.round((total * 0.9) / 500) * 500);

    return {
      html: `
        <h4>₹ AI Financial Assistant</h4>
        <div class="report-grid">
          <div class="report-tile"><div class="label">Monthly Spent</div><div class="value">₹${total.toLocaleString("en-IN")}</div></div>
          <div class="report-tile"><div class="label">Budget Left</div><div class="value">₹${remainingBudget.toLocaleString("en-IN")}</div></div>
          <div class="report-tile"><div class="label">Est. Savings</div><div class="value">₹${savings.toLocaleString("en-IN")}</div></div>
          <div class="report-tile"><div class="label">Savings Rate</div><div class="value">${savingsRate}%</div></div>
        </div>
        <p>${hinglish
          ? `Sabse zyada kharcha <strong>${topCat ? esc(topCat[0]) : "N/A"}</strong> (₹${topCat ? topCat[1].toLocaleString("en-IN") : 0}) pe hua hai.`
          : `Your highest spending category is <strong>${topCat ? esc(topCat[0]) : "N/A"}</strong> (₹${topCat ? topCat[1].toLocaleString("en-IN") : 0}).`}</p>
        <ul>
          ${topCats.slice(0, 4).map(([c, v]) => `<li>${esc(c)}: <strong>₹${v.toLocaleString("en-IN")}</strong> (${Math.round((v / Math.max(1, total)) * 100)}%)</li>`).join("")}
        </ul>
        <p style="margin-top:8px;"><strong>Budget tip:</strong> Trimming 15–20% from <em>${topCat ? esc(topCat[0]) : "discretionary"}</em> spending could save you roughly <strong>₹${topCat ? Math.round(topCat[1] * 0.15).toLocaleString("en-IN") : 0}/month</strong>.</p>
        <div class="disclaimer-note">⚠ SHADOW AI provides budgeting insights only and never executes financial transactions or investment decisions.</div>
      `,
      accessed: ["Expense Tracker"],
      actions: [
        {
          id: uid("act"),
          type: "set_budget",
          title: `Update monthly budget target to ₹${suggestedBudget.toLocaleString("en-IN")}`,
          desc: `Current budget: ₹${state.monthlyBudget.toLocaleString("en-IN")}. Confirm to apply this tighter savings target.`,
          payload: { budget: suggestedBudget },
          status: "pending",
        },
      ],
    };
  }

  function buildNotesReply() {
    if (!canAccess("notes")) return { html: deniedHtml("Notes"), accessed: [], actions: [] };
    if (state.notes.length === 0) {
      return { html: `<p>You don't have any saved notes yet. Add one in the <strong>Notes</strong> tab anytime!</p>`, accessed: ["Notes"], actions: [] };
    }
    return {
      html: `
        <h4>✎ Saved Notes Summary (${state.notes.length})</h4>
        <ul>
          ${state.notes.map((n) => `<li><strong>${esc(n.title)}</strong> <span class="pill tag">${esc(n.tag || "Note")}</span> — ${esc(n.content)}</li>`).join("")}
        </ul>
      `,
      accessed: ["Notes"],
      actions: [],
    };
  }

  function buildHabitsReply() {
    if (!canAccess("habits")) return { html: deniedHtml("Habit Tracker"), accessed: [], actions: [] };
    const done = state.habits.filter((h) => h.doneToday).length;
    const missed = state.habits.filter((h) => !h.doneToday);
    return {
      html: `
        <h4>↻ Habit Check-In</h4>
        <p>You've completed <strong>${done}/${state.habits.length}</strong> habits today.</p>
        <ul>
          ${state.habits.map((h) => `<li>${h.doneToday ? "✅" : "⬜"} <strong>${esc(h.name)}</strong> — ${h.streak}-day streak</li>`).join("")}
        </ul>
        ${missed.length ? `<p style="margin-top:8px;">Knock out <strong>${esc(missed[0].name)}</strong> next to protect your consistency!</p>` : `<p style="margin-top:8px;">Every habit checked off today — elite discipline! 🔥</p>`}
      `,
      accessed: ["Habit Tracker"],
      actions: [],
    };
  }

  function buildCalendarReply() {
    if (!canAccess("calendar")) return { html: deniedHtml("Calendar"), accessed: [], actions: [] };
    const upcoming = [...state.calendar].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    return {
      html: `
        <h4>◫ Upcoming Schedule</h4>
        ${upcoming.length ? `
          <ul>
            ${upcoming.map((ev) => `<li><strong>${esc(ev.date)} ${esc(ev.time)}</strong> — ${esc(ev.title)} <span class="pill tag">${esc(ev.type)}</span></li>`).join("")}
          </ul>
        ` : `<p>Your calendar is clear! Ask me to add a reminder or study block anytime.</p>`}
      `,
      accessed: ["Calendar"],
      actions: [],
    };
  }

  function generateAIResponse(rawText) {
    const text = rawText.trim();
    const q = text.toLowerCase();
    const hinglish = isHinglish(q);

    // 1. Destructive safety guard (never delete all or overwrite without explicit confirmation!)
    if (/(delete all|clear all|remove all|saare tasks.*delete|sab delete|overwrite.*plan|reset everything)/i.test(q)) {
      return {
        html: `
          <h4>🛡 Confirmation Required</h4>
          <p>${hinglish
            ? "Main tumhara data bina permission delete ya overwrite nahi karta. Please neeche explicitly confirm karo — warna cancel kar do."
            : "I never delete all tasks or overwrite existing plans automatically. Please review and explicitly confirm below if you truly want to do this."}</p>
        `,
        accessed: canAccess("todo") ? ["To-Do List"] : [],
        actions: [
          {
            id: uid("act"),
            type: "delete_all_tasks",
            destructive: true,
            title: "⚠ Permanently delete ALL tasks",
            desc: `This will erase all ${state.todo.length} tasks in your To-Do List. This cannot be undone.`,
            payload: {},
            status: "pending",
          },
        ],
      };
    }

    // 2. Explicit Action Requests (always ask confirmation!)
    const addTaskMatch = text.match(/(?:add(?: a)? task(?: to)?|new task:?|task add karo:?)\s+(.+)/i);
    if (addTaskMatch) {
      const title = addTaskMatch[1].trim().replace(/[.?!]+$/, "");
      return {
        html: `<p>${hinglish ? "Ready! Confirm karte hi main yeh task add kar dunga:" : "Sure! Tap <strong>Confirm</strong> below to add this task to your To-Do List:"}</p>`,
        accessed: [],
        actions: [
          {
            id: uid("act"),
            type: "add_task",
            title: "Add New Task",
            desc: `"${title}" • Priority: Medium • Due: Tomorrow`,
            payload: { title, priority: "medium", due: "Tomorrow" },
            status: "pending",
          },
        ],
      };
    }

    const addReminderMatch = text.match(/(?:add(?: a)? reminder(?: to)?|remind me(?: to)?|reminder set karo:?)\s+(.+)/i);
    if (addReminderMatch) {
      const title = addReminderMatch[1].trim().replace(/[.?!]+$/, "");
      return {
        html: `<p>${hinglish ? "Confirm karo aur main calendar mein reminder laga dunga:" : "I'll add this reminder to your Calendar once you confirm:"}</p>`,
        accessed: [],
        actions: [
          {
            id: uid("act"),
            type: "add_reminder",
            title: "Add Calendar Reminder",
            desc: `"${title}" on ${todayISO(1)} at 10:00`,
            payload: { title, date: todayISO(1), time: "10:00", type: "Reminder" },
            status: "pending",
          },
        ],
      };
    }

    const addHabitMatch = text.match(/(?:create(?: a)? habit(?: to)?|add(?: a)? habit(?: to)?|new habit:?)\s+(.+)/i);
    if (addHabitMatch) {
      const name = addHabitMatch[1].trim().replace(/[.?!]+$/, "");
      return {
        html: `<p>${hinglish ? "Awesome habit! Confirm karo to main Habit Tracker mein add kar deta hoon:" : "Love that habit! Confirm below to add it to your Habit Tracker:"}</p>`,
        accessed: [],
        actions: [
          {
            id: uid("act"),
            type: "add_habit",
            title: "Create New Habit",
            desc: `"${name}" • Target: Daily`,
            payload: { name, target: "Daily" },
            status: "pending",
          },
        ],
      };
    }

    const addExpenseMatch = text.match(/(?:add(?: an)? expense|spent|kharcha(?: add karo)?)\s+(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(?:on|for|pe|in)?\s*(.*)/i);
    if (addExpenseMatch) {
      const amount = Math.round(Number(addExpenseMatch[1]));
      const rest = (addExpenseMatch[2] || "General Expense").trim();
      const catMap = {
        food: "Food", lunch: "Food", dinner: "Food", coffee: "Food", snacks: "Food",
        auto: "Transport", metro: "Transport", uber: "Transport", cab: "Transport", bus: "Transport",
        book: "Study", course: "Study", study: "Study",
        gym: "Fitness", protein: "Fitness",
        shopping: "Shopping", clothes: "Shopping",
      };
      const lowerRest = rest.toLowerCase();
      const matchedCat = Object.keys(catMap).find((k) => lowerRest.includes(k));
      const category = matchedCat ? catMap[matchedCat] : "Other";
      return {
        html: `<p>${hinglish ? "Confirm karo aur main yeh kharcha Expense Tracker mein save kar dunga:" : "Tap <strong>Confirm</strong> below to log this expense:"}</p>`,
        accessed: [],
        actions: [
          {
            id: uid("act"),
            type: "add_expense",
            title: `Log Expense: ₹${amount.toLocaleString("en-IN")}`,
            desc: `${rest || "Expense"} • Category: ${category}`,
            payload: { desc: rest || "Expense", amount, category },
            status: "pending",
          },
        ],
      };
    }

    const setBudgetMatch = text.match(/(?:set|change|update)\s+(?:monthly\s+)?budget\s+(?:to\s+)?(?:₹|rs\.?|inr)?\s*(\d+)/i);
    if (setBudgetMatch) {
      const budget = Math.round(Number(setBudgetMatch[1]));
      return {
        html: `<p>${hinglish ? `Confirm karo to monthly budget <strong>₹${budget.toLocaleString("en-IN")}</strong> set kar deta hoon:` : `Confirm below to update your monthly budget to <strong>₹${budget.toLocaleString("en-IN")}</strong>:`}</p>`,
        accessed: [],
        actions: [
          {
            id: uid("act"),
            type: "set_budget",
            title: `Set Monthly Budget to ₹${budget.toLocaleString("en-IN")}`,
            desc: `Updates your monthly spending target.`,
            payload: { budget },
            status: "pending",
          },
        ],
      };
    }

    // 3. Domain Coaches & Smart Coaching
    if (/(daily report|today.*report|report de do|aaj ka report|progress summary|my progress)/i.test(q)) {
      return buildDailyReportReply(hinglish);
    }
    if (/(motivat|demotivat|tired|burnout|stress|stressed|lazy|procrastinat|give up|thak gaya|mann nahi|bore)/i.test(q)) {
      const pendingCount = state.todo.filter((t) => !t.done).length;
      return {
        html: `
          <h4>⚡ Reset &amp; Focus</h4>
          <p>${hinglish
            ? "Tension mat lo — har din 100% energy nahi hoti. Bas <strong>10-minute rule</strong> lagao: sirf 10 minute ke liye apna sabse chhota kaam shuru karo."
            : "Take a breath — you don't need to finish everything at once. Use the <strong>10-minute rule</strong>: pick one tiny step and start for just 10 minutes."}</p>
          <ul>
            <li>Drink a glass of water and step away from reels/feeds for 15 minutes.</li>
            <li>${pendingCount > 0 ? `You have <strong>${pendingCount} pending task(s)</strong> — pick just 1 and win the next 25 minutes.` : "Add just 1 small win to your To-Do List and knock it out."}</li>
          </ul>
        `,
        accessed: canAccess("todo") ? ["To-Do List"] : [],
        actions: [],
      };
    }
    if (/(water|paani|hydrat)/i.test(q)) {
      return {
        html: `
          <h4>💧 Hydration Check</h4>
          <p>${hinglish
            ? `Aaj tumne <strong>${state.waterCount}/${state.waterGoal} glasses</strong> paani piya hai.`
            : `You've had <strong>${state.waterCount}/${state.waterGoal} glasses</strong> of water today.`}</p>
          <p>${state.waterCount < state.waterGoal ? "Grab a glass of water right now — your focus and gym recovery both depend on it!" : "Hydration goal hit! Great consistency! 💧"}</p>
        `,
        accessed: canAccess("fitness") ? ["Gym & Fitness"] : [],
        actions: [],
      };
    }
    if (/(time schedule|today.*schedule|aaj ka schedule|aaj kya karna|schedule today)/i.test(q)) {
      const items = getTodayMasterSchedule();
      return {
        html: `
          <h4>🔔 Today's Time Schedule</h4>
          ${items.length ? `
            <ul>
              ${items.map((it) => `<li><strong>${esc(it.time)}</strong> — ${esc(it.icon)} ${esc(it.title)} <span class="pill tag">${esc(it.source)}</span></li>`).join("")}
            </ul>
          ` : `<p>${hinglish ? "Aaj ke liye koi timed schedule set nahi hai. Tasks, Study, Gym ya Habits mein time daalo!" : "No timed items scheduled for today yet. Add a time in Tasks, Study, Gym, Habits, or Calendar!"}</p>`}
        `,
        accessed: ["To-Do List", "Study Planner", "Gym & Fitness", "Habit Tracker", "Calendar"],
        actions: [],
      };
    }
    if (/(focus mode|restriction mode|block.*app|distraction|start.*focus)/i.test(q)) {
      const mode = /gym|workout/i.test(q) ? "Gym Mode" : "Study Mode";
      return {
        html: `<p>${hinglish ? `Confirm karo aur main abhi <strong>${mode}</strong> (45 min Focus Shield) start kar deta hoon!` : `Tap <strong>Confirm</strong> below to launch <strong>${mode}</strong> (45 min Focus Shield):`}</p>`,
        accessed: [],
        actions: [
          {
            id: uid("act"),
            type: "start_focus",
            title: `Start ${mode} (45 min)`,
            desc: `Activates Focus Shield & locks distracting elements.`,
            payload: { mode, minutes: 45 },
            status: "pending",
          },
        ],
      };
    }
    if (/(study|timetable|exam|chapter|padhai|subject|syllabus)/i.test(q)) {
      return buildStudyCoachReply(q, hinglish);
    }
    if (/(expense|kharcha|budget|saving|bachat|money|paisa|finance|spend|rupee)/i.test(q)) {
      return buildFinanceReply(hinglish);
    }
    if (/(workout|gym|fitness|exercise|protein|nutrition|weight|cardio|health|monday|tuesday|wednesday|thursday|friday|saturday|sunday|aaj ka exercise|konsa exercise)/i.test(q)) {
      return buildFitnessCoachReply(hinglish);
    }
    if (/(task|to-do|todo|pending|priority|productivity|daily plan|plan my day|weekly summary)/i.test(q)) {
      return buildProductivityCoachReply(hinglish);
    }
    if (/(note|summary|notes)/i.test(q)) {
      return buildNotesReply();
    }
    if (/(habit|streak|routine)/i.test(q)) {
      return buildHabitsReply();
    }
    if (/(calendar|schedule|event|meeting|reminder)/i.test(q)) {
      return buildCalendarReply();
    }

    // 4. Greetings & General Friendly Fallback
    if (/^(hi|hello|hey|namaste|yo|hola|good morning|good evening)/i.test(q) || /(kaise ho|how are you|what's up|kya haal)/i.test(q)) {
      return {
        html: `
          <p>${hinglish ? "Ekdum badiya dost! 👋 Tum sunao — aaj kis cheez pe focus karna hai?" : "Doing great and ready to help! 👋 What should we tackle first today?"}</p>
          <p>Ask me about your <strong>Daily Report</strong>, <strong>Study Plan</strong>, <strong>Today's Workout</strong>, or <strong>Expenses</strong> — or tap <strong>🎙 Voice Talk</strong> to speak hands-free!</p>
        `,
        accessed: [],
        actions: [],
      };
    }

    return {
      html: `
        <p>${hinglish
          ? `Samajh gaya! Main <strong>SHADOW AI</strong> hoon — tumhara personal Life OS coach.`
          : `Got it! As your <strong>SHADOW AI</strong> Life OS coach, here's what you can ask or say:`}</p>
        <ul>
          <li><strong>Voice Talk:</strong> Tap <em>🎙 Voice Talk</em> above to speak live with me!</li>
          <li><strong>Study Coach:</strong> "Kal ka study plan bana do"</li>
          <li><strong>Productivity Coach:</strong> "Analyze my pending tasks"</li>
          <li><strong>Fitness Coach:</strong> "Aaj ka workout kya hai?"</li>
          <li><strong>Finance Assistant:</strong> "Add expense 250 food" or "Mera kharcha analyze karo"</li>
          <li><strong>Daily Report:</strong> "Generate my daily report"</li>
        </ul>
      `,
      accessed: [],
      actions: [],
    };
  }

  function executeAIAction(msgId, actionId) {
    const chat = getActiveChat();
    const msg = chat.messages.find((m) => m.id === msgId);
    if (!msg) return;
    const act = (msg.actions || []).find((a) => a.id === actionId);
    if (!act || act.status !== "pending") return;

    const p = act.payload || {};
    if (act.type === "add_task") {
      state.todo.unshift({ id: uid("t"), title: p.title, priority: p.priority || "medium", due: p.due || "Tomorrow", done: false });
      showToast("Task added to To-Do List!");
    } else if (act.type === "create_study_plan") {
      (p.blocks || []).forEach((b) => state.calendar.push({ id: uid("c"), ...b }));
      showToast("Study timetable added to Calendar!");
    } else if (act.type === "add_reminder" || act.type === "schedule_workout" || act.type === "suggest_workout") {
      state.calendar.push({ id: uid("c"), title: p.title || act.title, date: p.date || todayISO(1), time: p.time || "18:00", type: p.type || "Workout" });
      showToast(`${p.type || "Event"} added to Calendar!`);
    } else if (act.type === "add_habit") {
      state.habits.push({ id: uid("h"), name: p.name, target: p.target || "Daily", streak: 0, doneToday: false });
      showToast("New habit created!");
    } else if (act.type === "add_expense") {
      state.expenses.unshift({ id: uid("e"), desc: p.desc || "Expense", amount: Number(p.amount) || 0, category: p.category || "Other", date: todayISO(0) });
      showToast(`Logged ₹${Number(p.amount || 0).toLocaleString("en-IN")} expense!`);
    } else if (act.type === "set_budget") {
      state.monthlyBudget = Number(p.budget);
      showToast(`Monthly budget updated to ₹${state.monthlyBudget.toLocaleString("en-IN")}!`);
    } else if (act.type === "start_focus") {
      startFocusShield(p.mode || "Study Mode", Number(p.minutes) || 45, true);
    } else if (act.type === "delete_all_tasks") {
      state.todo = [];
      showToast("All tasks deleted.");
    }

    act.status = "done";
    saveState();
    renderAll();
  }

  function cancelAIAction(msgId, actionId) {
    const chat = getActiveChat();
    const msg = chat.messages.find((m) => m.id === msgId);
    if (!msg) return;
    const act = (msg.actions || []).find((a) => a.id === actionId);
    if (!act) return;
    act.status = "cancelled";
    saveState();
    renderChat();
    showToast("Action cancelled — no data changed.");
  }

  let backendTokenCache = null;

  async function tryBackendAi(text, conversationId) {
    if (location.protocol !== "http:" && location.protocol !== "https:") return null;
    try {
      if (!backendTokenCache && currentUser) {
        const authRes = await fetch("/auth/dev-token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: currentUser.id }),
        });
        if (authRes.ok) {
          const authData = await authRes.json();
          backendTokenCache = authData.token || null;
        }
      }
      if (!backendTokenCache) return null;

      // Check if backend is in LIVE mode before overriding local smart brain
      const healthRes = await fetch("/health");
      if (!healthRes.ok) return null;
      const health = await healthRes.json();
      if (health.mode !== "live") return null;

      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${backendTokenCache}`,
        },
        body: JSON.stringify({
          conversationId,
          message: text,
          permissions: state.permissions,
          lifeOsData: {
            todo: state.todo,
            study: state.study,
            fitness: { workouts: state.workouts, weeklyPlan: state.weeklyWorkoutPlan, waterCount: state.waterCount },
            expenses: { items: state.expenses, monthlyIncome: state.monthlyIncome, monthlyBudget: state.monthlyBudget },
            notes: state.notes,
            habits: state.habits,
            calendar: state.calendar,
          },
        }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      const safeParagraphs = String(data.reply || "")
        .split(/\n+/)
        .filter(Boolean)
        .map((line) => `<p>${esc(line)}</p>`)
        .join("");

      const mappedActions = (Array.isArray(data.suggestedActions) ? data.suggestedActions : []).map((a) => ({
        id: uid("act"),
        type: a.type,
        title: a.title || "Suggested Action",
        desc: a.description || "",
        destructive: Boolean(a.destructive),
        payload: a.payload || {},
        status: "pending",
      }));

      return {
        html: safeParagraphs || `<p>${esc(data.reply || "Done!")}</p>`,
        accessed: Array.isArray(data.accessedModules) ? data.accessedModules : [],
        actions: mappedActions,
      };
    } catch {
      return null;
    }
  }

  function sendChatMessage(rawText, options = {}) {
    const text = rawText.trim();
    if (!text) return;

    const chat = getActiveChat();
    const input = document.getElementById("chatInput");
    input.value = "";
    input.style.height = "auto";

    // Rate limit check
    if (checkRateLimit() <= 0) {
      const limitMsg = {
        id: uid("m"),
        role: "ai",
        time: new Date().toISOString(),
        html: `<p>⚠ You've hit the demo rate limit (${RATE_LIMIT_MAX} requests/min). Please wait a few seconds and try again.</p>`,
        accessed: [],
        actions: [],
      };
      chat.messages.push(limitMsg);
      saveState();
      renderChat();
      if (typeof options.onReply === "function") options.onReply(limitMsg);
      return;
    }

    requestTimestamps.push(Date.now());
    updateRateLimitUI();

    if (chat.messages.length <= 1 && (chat.title === "New Chat" || chat.title === "Welcome to SHADOW AI")) {
      chat.title = text.slice(0, 28) + (text.length > 28 ? "…" : "");
    }

    chat.messages.push({
      id: uid("m"),
      role: "user",
      time: new Date().toISOString(),
      text,
    });
    saveState();
    renderHistory();
    renderChat();

    const typing = document.getElementById("typingIndicator");
    typing.classList.remove("hidden");
    const stream = document.getElementById("chatMessages");
    stream.scrollTop = stream.scrollHeight;

    setTimeout(async () => {
      let aiMsg;

      if (state.offlineSimulated) {
        typing.classList.add("hidden");
        aiMsg = {
          id: uid("m"),
          role: "ai",
          time: new Date().toISOString(),
          html: `<p>⚠ <strong>SHADOW AI is temporarily unavailable.</strong> Please check your connection or turn off <em>Offline Test</em>. None of your data was affected.</p>`,
          accessed: [],
          actions: [],
        };
      } else {
        const liveReply = await tryBackendAi(text, chat.id);
        typing.classList.add("hidden");
        const reply = liveReply || generateAIResponse(text);
        aiMsg = {
          id: uid("m"),
          role: "ai",
          time: new Date().toISOString(),
          ...reply,
        };
      }

      chat.messages.push(aiMsg);
      saveState();
      renderChat();
      if (typeof options.onReply === "function") options.onReply(aiMsg);
    }, 450);
  }

  /* ==================== VOICE INPUT & LIVE VOICE ASSISTANT ==================== */
  let vaOpen = false;
  let vaPaused = false;
  let vaState = "idle"; // "idle" | "listening" | "thinking" | "speaking"
  let vaRecognition = null;

  function stripHtml(html) {
    const tmp = document.createElement("div");
    tmp.innerHTML = html || "";
    return (tmp.textContent || tmp.innerText || "").replace(/\s+/g, " ").trim();
  }

  function formatForSpeech(html) {
    return stripHtml(html)
      .replace(/[◈⚡☑▤₹✎↻◫◔🔒⚠✅⬜🔥💧📊📚🎤🎙]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 650);
  }

  function getVaLang() {
    return document.getElementById("vaLangSelect")?.value || "en-IN";
  }

  function getVaSpeed() {
    return Number(document.getElementById("vaSpeedSelect")?.value || 1.03);
  }

  let vaWaveRaf = null;
  let vaWavePhase = 0;
  let vaMicAnalyser = null;
  let vaMicStream = null;
  let vaMicAudioCtx = null;
  let vaMicData = null;

  async function startVaMicAnalyser() {
    if (vaMicAnalyser || !navigator.mediaDevices?.getUserMedia) return;
    try {
      vaMicStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      vaMicAudioCtx = new AudioCtx();
      const source = vaMicAudioCtx.createMediaStreamSource(vaMicStream);
      vaMicAnalyser = vaMicAudioCtx.createAnalyser();
      vaMicAnalyser.fftSize = 64;
      source.connect(vaMicAnalyser);
      vaMicData = new Uint8Array(vaMicAnalyser.frequencyBinCount);
    } catch {
      /* Fallback to smooth organic simulated wave */
    }
  }

  function stopVaMicAnalyser() {
    if (vaMicStream) {
      vaMicStream.getTracks().forEach((t) => t.stop());
      vaMicStream = null;
    }
    if (vaMicAudioCtx) {
      try { vaMicAudioCtx.close(); } catch { /* ignore */ }
      vaMicAudioCtx = null;
    }
    vaMicAnalyser = null;
    vaMicData = null;
  }

  function getMicEnergy() {
    if (!vaMicAnalyser || !vaMicData) return 0;
    vaMicAnalyser.getByteFrequencyData(vaMicData);
    let sum = 0;
    for (let i = 0; i < vaMicData.length; i++) sum += vaMicData[i];
    return Math.min(1, sum / (vaMicData.length * 110));
  }

  function drawVaWaveFrame() {
    if (!vaOpen) {
      vaWaveRaf = null;
      return;
    }
    const canvas = document.getElementById("vaWaveCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    const midY = h / 2;

    ctx.clearRect(0, 0, w, h);

    const micLevel = vaState === "listening" ? getMicEnergy() : 0;
    let baseAmp = 4;
    let speed = 0.045;
    let layers = [
      { color: "rgba(79, 70, 229, 0.85)", width: 2.5, freq: 0.022, mult: 1.0, offset: 0 },
      { color: "rgba(14, 165, 233, 0.6)", width: 1.9, freq: 0.031, mult: 0.72, offset: 1.6 },
      { color: "rgba(99, 102, 241, 0.35)", width: 1.3, freq: 0.017, mult: 0.5, offset: 3.1 },
    ];

    if (vaState === "listening") {
      const organic = 0.7 + 0.3 * Math.sin(vaWavePhase * 1.9);
      baseAmp = 11 + Math.max(micLevel * 18, organic * 7);
      speed = 0.095;
    } else if (vaState === "thinking") {
      baseAmp = 12;
      speed = 0.14;
    } else if (vaState === "speaking") {
      const pulse = 0.65 + 0.35 * Math.sin(vaWavePhase * 2.3) * Math.cos(vaWavePhase * 1.1);
      baseAmp = 14 + pulse * 14;
      speed = 0.12;
      layers = [
        { color: "rgba(16, 185, 129, 0.9)", width: 2.6, freq: 0.026, mult: 1.0, offset: 0 },
        { color: "rgba(14, 165, 233, 0.65)", width: 2.0, freq: 0.035, mult: 0.78, offset: 1.4 },
        { color: "rgba(79, 70, 229, 0.4)", width: 1.4, freq: 0.019, mult: 0.52, offset: 2.8 },
      ];
    }

    vaWavePhase += speed;

    layers.forEach((layer) => {
      ctx.beginPath();
      ctx.lineWidth = layer.width;
      ctx.strokeStyle = layer.color;
      ctx.shadowColor = layer.color;
      ctx.shadowBlur = 10;

      for (let x = 0; x <= w; x += 3) {
        const norm = x / w;
        const envelope = Math.sin(norm * Math.PI); // Smoothly tapers to 0 at edges
        const y =
          midY +
          Math.sin(x * layer.freq + vaWavePhase + layer.offset) *
            Math.cos(x * 0.008 - vaWavePhase * 0.6) *
            baseAmp *
            layer.mult *
            envelope;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    });

    ctx.shadowBlur = 0;
    vaWaveRaf = requestAnimationFrame(drawVaWaveFrame);
  }

  function startVaWaveLoop() {
    if (!vaWaveRaf) {
      vaWaveRaf = requestAnimationFrame(drawVaWaveFrame);
    }
  }

  function setVaState(nextState, labelText) {
    vaState = nextState;
    const orb = document.getElementById("vaOrbBtn");
    const label = document.getElementById("vaStateLabel");
    if (!orb || !label) return;
    orb.classList.remove("listening", "thinking", "speaking");
    if (nextState === "listening" || nextState === "thinking" || nextState === "speaking") {
      orb.classList.add(nextState);
    }
    if (labelText) label.textContent = labelText;
  }

  let vaTtsKeepAlive = null;

  function unlockSpeechAudio() {
    if (!("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      const warm = new SpeechSynthesisUtterance(" ");
      warm.volume = 0;
      window.speechSynthesis.speak(warm);
    } catch { /* ignore */ }
  }

  function pickBestVoice(lang) {
    if (!("speechSynthesis" in window)) return null;
    const voices = window.speechSynthesis.getVoices() || [];
    if (!voices.length) return null;
    const short = lang.split("-")[0].toLowerCase();
    return (
      voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(short)) ||
      voices[0]
    );
  }

  function speakForVoiceAssistant(html, onDone) {
    if (!("speechSynthesis" in window)) {
      if (typeof onDone === "function") onDone();
      return;
    }
    if (vaTtsKeepAlive) { clearInterval(vaTtsKeepAlive); vaTtsKeepAlive = null; }
    window.speechSynthesis.cancel();
    const text = formatForSpeech(html);
    if (!text) {
      if (typeof onDone === "function") onDone();
      return;
    }

    // Split into clean sentences so mobile browsers never cut off long replies
    const chunks = text.match(/[^.!?]+[.!?]*/g)?.map((s) => s.trim()).filter(Boolean) || [text];
    const lang = getVaLang();
    const rate = getVaSpeed();
    const voice = pickBestVoice(lang);
    let idx = 0;

    if (vaOpen) setVaState("speaking", "SHADOW AI is speaking… (tap orb to interrupt)");

    // Chrome Android/Desktop keep-alive so speechSynthesis never stalls mid-reply
    vaTtsKeepAlive = setInterval(() => {
      if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
    }, 3000);

    function speakNext() {
      if (!vaOpen) {
        if (vaTtsKeepAlive) { clearInterval(vaTtsKeepAlive); vaTtsKeepAlive = null; }
        return;
      }
      if (idx >= chunks.length) {
        if (vaTtsKeepAlive) { clearInterval(vaTtsKeepAlive); vaTtsKeepAlive = null; }
        if (typeof onDone === "function") onDone();
        return;
      }
      const utter = new SpeechSynthesisUtterance(chunks[idx++]);
      utter.lang = lang;
      utter.rate = rate;
      if (voice) utter.voice = voice;
      utter.onend = speakNext;
      utter.onerror = () => {
        if (vaTtsKeepAlive) { clearInterval(vaTtsKeepAlive); vaTtsKeepAlive = null; }
        if (typeof onDone === "function") onDone();
      };
      window.speechSynthesis.speak(utter);
    }

    speakNext();
  }

  function stopVaRecognition() {
    if (vaRecognition) {
      try { vaRecognition.onend = null; vaRecognition.stop(); } catch { /* ignore */ }
      vaRecognition = null;
    }
  }

  function startVaListening() {
    if (!vaOpen || vaPaused) return;
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVaState("idle", "Mic not supported here — type below & AI will speak!");
      return;
    }

    // Release getUserMedia stream so Android Chrome doesn't block SpeechRecognition
    stopVaMicAnalyser();
    stopVaRecognition();
    if (vaTtsKeepAlive) { clearInterval(vaTtsKeepAlive); vaTtsKeepAlive = null; }
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();

    try {
      vaRecognition = new SpeechRec();
      vaRecognition.lang = getVaLang();
      vaRecognition.continuous = false;
      vaRecognition.interimResults = true;
      vaRecognition.maxAlternatives = 1;

      let finalTranscript = "";
      let handled = false;
      const userLine = document.getElementById("vaUserLine");

      vaRecognition.onstart = () => {
        if (!vaOpen) return;
        setVaState("listening", "Listening… speak in English or Hinglish");
        userLine.textContent = "";
      };

      vaRecognition.onresult = (event) => {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalTranscript += piece + " ";
          } else {
            interim += piece;
          }
        }
        const combined = (finalTranscript + interim).trim();
        if (combined) userLine.textContent = `You: "${combined}"`;
      };

      vaRecognition.onerror = (event) => {
        if (event.error === "not-allowed") {
          setVaState("idle", "Microphone blocked — allow mic in browser");
          vaPaused = true;
          document.getElementById("vaPauseBtn").textContent = "▶ Resume";
        } else if (event.error === "no-speech" && vaOpen && !vaPaused) {
          setVaState("idle", "Didn't catch that — tap 'Speak Now' or orb");
        } else if (event.error !== "aborted") {
          setVaState("idle", `Mic paused (${event.error}) — tap 'Speak Now'`);
        }
      };

      vaRecognition.onend = () => {
        if (handled || !vaOpen) return;
        handled = true;
        const spoken = finalTranscript.trim();
        if (!spoken) {
          if (!vaPaused && vaState === "listening") {
            setVaState("idle", "Tap orb or 'Speak Now' to talk");
          }
          return;
        }

        setVaState("thinking", "SHADOW AI is thinking…");
        document.getElementById("vaUserLine").textContent = `You: "${spoken}"`;

        sendChatMessage(spoken, {
          onReply: (aiMsg) => {
            if (!vaOpen) return;
            const plainReply = stripHtml(aiMsg.html) || "Done!";
            document.getElementById("vaAiLine").textContent = plainReply;
            speakForVoiceAssistant(aiMsg.html, () => {
              if (vaOpen && !vaPaused) {
                startVaListening();
              } else if (vaOpen) {
                setVaState("idle", "Paused — tap 'Speak Now' or Resume");
              }
            });
          },
        });
      };

      vaRecognition.start();
    } catch {
      setVaState("idle", "Could not start mic — tap 'Speak Now'");
    }
  }

  function openVoiceAssistant() {
    stopVoiceListening();
    unlockSpeechAudio();
    vaOpen = true;
    vaPaused = false;
    document.getElementById("vaPauseBtn").textContent = "⏸ Pause";
    document.getElementById("vaUserLine").textContent = "";
    document.getElementById("vaAiLine").textContent =
      "Hey! I'm SHADOW AI. Speak in English or Hinglish — I'm listening.";
    document.getElementById("voiceAssistantOverlay").classList.remove("hidden");
    startVaWaveLoop();
    startVaListening();
  }

  function closeVoiceAssistant() {
    vaOpen = false;
    vaPaused = false;
    stopVaRecognition();
    stopVaMicAnalyser();
    if (vaTtsKeepAlive) { clearInterval(vaTtsKeepAlive); vaTtsKeepAlive = null; }
    if (vaWaveRaf) { cancelAnimationFrame(vaWaveRaf); vaWaveRaf = null; }
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setVaState("idle", "Tap the orb to start talking");
    document.getElementById("voiceAssistantOverlay").classList.add("hidden");
  }

  function toggleVoiceAssistantPause() {
    if (!vaOpen) return;
    vaPaused = !vaPaused;
    const btn = document.getElementById("vaPauseBtn");
    if (vaPaused) {
      btn.textContent = "▶ Resume";
      stopVaRecognition();
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      setVaState("idle", "Paused — tap Resume or 'Speak Now'");
    } else {
      btn.textContent = "⏸ Pause";
      startVaListening();
    }
  }

  function stopVoiceListening() {
    if (recognition && isListening) {
      try { recognition.stop(); } catch { /* ignore */ }
    }
    isListening = false;
    document.getElementById("voiceBtn").classList.remove("listening");
    document.getElementById("voiceBanner").classList.add("hidden");
  }

  function toggleVoiceInput() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast("Voice input needs Google Chrome or Microsoft Edge.");
      return;
    }

    if (isListening) {
      stopVoiceListening();
      return;
    }

    try {
      recognition = new SpeechRec();
      recognition.lang = "en-IN"; // Great accuracy for both English & Hinglish!
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      const voiceBtn = document.getElementById("voiceBtn");
      const banner = document.getElementById("voiceBanner");
      const bannerText = document.getElementById("voiceBannerText");
      const input = document.getElementById("chatInput");
      let finalTranscript = "";

      recognition.onstart = () => {
        isListening = true;
        voiceBtn.classList.add("listening");
        banner.classList.remove("hidden");
        bannerText.textContent = "Listening… speak in English or Hinglish";
      };

      recognition.onresult = (event) => {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalTranscript += piece + " ";
          } else {
            interim += piece;
          }
        }
        const combined = (finalTranscript + interim).trim();
        input.value = combined;
        bannerText.textContent = combined ? `Heard: "${combined}"` : "Listening…";
      };

      recognition.onerror = (event) => {
        if (event.error === "not-allowed") {
          showToast("Mic permission blocked — allow microphone access in browser.");
        } else if (event.error !== "aborted") {
          showToast(`Voice error: ${event.error}`);
        }
        stopVoiceListening();
      };

      recognition.onend = () => {
        const textToSend = finalTranscript.trim() || input.value.trim();
        stopVoiceListening();
        if (textToSend) {
          sendChatMessage(textToSend);
        }
      };

      recognition.start();
    } catch {
      stopVoiceListening();
      showToast("Could not start microphone. Try Chrome/Edge.");
    }
  }

  /* ==================== POMODORO TIMER ==================== */
  function updatePomoUI() {
    const mins = String(Math.floor(pomoSecondsLeft / 60)).padStart(2, "0");
    const secs = String(pomoSecondsLeft % 60).padStart(2, "0");
    const clock = document.getElementById("pomoClock");
    if (clock) clock.textContent = `${mins}:${secs}`;
    const startBtn = document.getElementById("pomoStartBtn");
    if (startBtn) startBtn.textContent = pomoInterval ? "Pause" : "Start";
    const modeBtn = document.getElementById("pomoModeBtn");
    if (modeBtn) modeBtn.textContent = pomoMode === "focus" ? "Switch to 5m Break" : "Switch to 25m Focus";
    const label = document.getElementById("pomoModeLabel");
    if (label) {
      label.textContent = pomoMode === "focus"
        ? "25 min deep focus • auto-adds to today's study hours"
        : "5 min break • stretch, hydrate & rest your eyes";
    }
  }

  function resetPomo() {
    if (pomoInterval) { clearInterval(pomoInterval); pomoInterval = null; }
    pomoSecondsLeft = pomoMode === "focus" ? 25 * 60 : 5 * 60;
    updatePomoUI();
  }

  function togglePomo() {
    if (pomoInterval) {
      clearInterval(pomoInterval);
      pomoInterval = null;
      updatePomoUI();
      return;
    }
    pomoInterval = setInterval(() => {
      pomoSecondsLeft -= 1;
      if (pomoSecondsLeft <= 0) {
        clearInterval(pomoInterval);
        pomoInterval = null;
        if (pomoMode === "focus") {
          state.studyHoursToday = Number((state.studyHoursToday + 0.4).toFixed(1));
          saveState();
          renderStudy();
          showToast("Focus session complete! +0.4h added to study hours 🎉");
          pomoMode = "break";
        } else {
          showToast("Break over! Ready for the next focus block 💪");
          pomoMode = "focus";
        }
        pomoSecondsLeft = pomoMode === "focus" ? 25 * 60 : 5 * 60;
      }
      updatePomoUI();
    }, 1000);
    updatePomoUI();
  }

  function exportBackupJSON() {
    try {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `shadow-life-os-backup-${todayISO(0)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast("Backup downloaded!");
    } catch {
      showToast("Could not export backup.");
    }
  }

  /* ==================== RENDERERS ==================== */
  function renderSuggestions() {
    const bar = document.getElementById("suggestionsBar");
    bar.innerHTML = SUGGESTED_PROMPTS.map(
      (p) => `<button class="chip-btn" type="button" data-prompt="${esc(p.text)}">${esc(p.label)}</button>`
    ).join("");
    bar.querySelectorAll(".chip-btn").forEach((btn) => {
      btn.addEventListener("click", () => sendChatMessage(btn.dataset.prompt));
    });
  }

  function renderHistory() {
    const list = document.getElementById("historyList");
    list.innerHTML = state.conversations.map((c) => `
      <div class="history-item ${c.id === state.activeChatId ? "active" : ""}" data-chat-id="${esc(c.id)}">
        <span class="history-item-title">◈ ${esc(c.title)}</span>
        <button class="history-del-btn" data-del-chat="${esc(c.id)}" title="Delete conversation">✕</button>
      </div>
    `).join("");

    list.querySelectorAll(".history-item").forEach((el) => {
      el.addEventListener("click", (e) => {
        if (e.target.closest("[data-del-chat]")) return;
        state.activeChatId = el.dataset.chatId;
        saveState();
        document.getElementById("aiHistoryPanel").classList.remove("open");
        renderHistory();
        renderChat();
      });
    });

    list.querySelectorAll("[data-del-chat]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = btn.dataset.delChat;
        openConfirmModal("Delete Conversation?", "This chat thread will be permanently removed.", () => {
          state.conversations = state.conversations.filter((c) => c.id !== id);
          if (state.activeChatId === id) state.activeChatId = state.conversations[0]?.id || null;
          getActiveChat();
          saveState();
          renderHistory();
          renderChat();
          showToast("Conversation deleted.");
        });
      });
    });
  }

  function renderChat() {
    const chat = getActiveChat();
    const stream = document.getElementById("chatMessages");

    if (chat.messages.length === 0) {
      stream.innerHTML = `
        <div class="msg-row ai">
          <div class="msg-avatar ai"><img src="icons/shadow-logo.png" alt="SHADOW AI" class="logo-img" /></div>
          <div class="msg-bubble-wrap">
            <div class="msg-bubble"><p>Fresh chat started! Ask me anything about your tasks, study plan, workouts, or budget — in English or Hinglish. 🚀</p></div>
          </div>
        </div>
      `;
      return;
    }

    stream.innerHTML = chat.messages.map((m) => {
      if (m.role === "user") {
        return `
          <div class="msg-row user">
            <div class="msg-avatar user">You</div>
            <div class="msg-bubble-wrap">
              <div class="msg-bubble">${esc(m.text)}</div>
              <div class="msg-meta">${formatTime(m.time)}</div>
            </div>
          </div>
        `;
      }

      const actionsHtml = (m.actions || []).map((a) => `
        <div class="action-card ${a.destructive ? "danger-guard" : ""}">
          <div class="action-card-title">${esc(a.title)}</div>
          <div class="action-card-desc">${esc(a.desc)}</div>
          ${a.status === "pending" ? `
            <div class="action-card-btns">
              <button class="${a.destructive ? "danger-btn" : "primary-btn"}" data-confirm-act="${esc(a.id)}" data-msg-id="${esc(m.id)}">
                ${a.destructive ? "Yes, Delete All" : "Confirm"}
              </button>
              <button class="ghost-btn" data-cancel-act="${esc(a.id)}" data-msg-id="${esc(m.id)}">Cancel</button>
            </div>
          ` : `<div class="action-status ${a.status === "done" ? "done" : "cancelled"}">${a.status === "done" ? "✓ Confirmed & applied" : "✕ Cancelled — no change made"}</div>`}
        </div>
      `).join("");

      const chips = (m.accessed || []).map((mod) => `<span class="access-chip">Read: ${esc(mod)}</span>`).join("");

      return `
        <div class="msg-row ai">
          <div class="msg-avatar ai"><img src="icons/shadow-logo.png" alt="SHADOW AI" class="logo-img" /></div>
          <div class="msg-bubble-wrap">
            <div class="msg-bubble">${m.html}</div>
            ${actionsHtml}
            <div class="msg-meta">
              <span>${formatTime(m.time)}</span>
              ${chips}
            </div>
          </div>
        </div>
      `;
    }).join("");

    stream.querySelectorAll("[data-confirm-act]").forEach((btn) => {
      btn.addEventListener("click", () => executeAIAction(btn.dataset.msgId, btn.dataset.confirmAct));
    });
    stream.querySelectorAll("[data-cancel-act]").forEach((btn) => {
      btn.addEventListener("click", () => cancelAIAction(btn.dataset.msgId, btn.dataset.cancelAct));
    });

    stream.scrollTop = stream.scrollHeight;
  }

  function renderTodo() {
    const pendingCount = state.todo.filter((t) => !t.done).length;
    document.getElementById("badgeTodo").textContent = pendingCount;
    const list = document.getElementById("todoList");
    if (state.todo.length === 0) {
      list.innerHTML = `<p class="muted-sm">No tasks yet. Add one above or ask SHADOW AI!</p>`;
      return;
    }
    list.innerHTML = state.todo.map((t) => `
      <div class="list-row">
        <div class="row-left">
          <button class="check-btn ${t.done ? "checked" : ""}" data-toggle-todo="${esc(t.id)}">${t.done ? "✓" : ""}</button>
          <div>
            <div class="row-title ${t.done ? "done" : ""}">${esc(t.title)}</div>
            <div class="row-sub">${t.time ? `⏰ ${esc(t.time)} • ` : ""}${t.due ? esc(t.due) : (t.time ? "Scheduled" : "No due time")}</div>
          </div>
        </div>
        <span class="pill ${esc(t.priority)}">${esc(t.priority)}</span>
        <button class="del-btn" data-del-todo="${esc(t.id)}" title="Delete task">🗑</button>
      </div>
    `).join("");

    list.querySelectorAll("[data-toggle-todo]").forEach((b) => {
      b.addEventListener("click", () => {
        const item = state.todo.find((t) => t.id === b.dataset.toggleTodo);
        if (item) { item.done = !item.done; saveState(); renderAll(); }
      });
    });
    list.querySelectorAll("[data-del-todo]").forEach((b) => {
      b.addEventListener("click", () => {
        state.todo = state.todo.filter((t) => t.id !== b.dataset.delTodo);
        saveState(); renderAll();
      });
    });
  }

  function renderStudy() {
    state.study.forEach(syncSubjectCounts);
    const totalPending = state.study.reduce((s, x) => s + Math.max(0, x.totalChapters - x.doneChapters), 0);
    document.getElementById("badgeStudy").textContent = totalPending;
    document.getElementById("studyStats").innerHTML = `
      <div class="stat-card"><div class="stat-label">Study Hours Today</div><div class="stat-value">${state.studyHoursToday}h</div><div class="stat-hint">Keep going!</div></div>
      <div class="stat-card"><div class="stat-label">Study Streak</div><div class="stat-value">${state.studyStreakDays} days</div><div class="stat-hint">Consistent momentum</div></div>
      <div class="stat-card"><div class="stat-label">Pending Chapters</div><div class="stat-value">${totalPending}</div><div class="stat-hint">Across ${state.study.length} subjects</div></div>
    `;

    const grid = document.getElementById("studyList");
    grid.innerHTML = state.study.map((s) => {
      const chapters = s.chapters || [];
      const pct = s.totalChapters > 0 ? Math.min(100, Math.round((s.doneChapters / s.totalChapters) * 100)) : 0;
      const left = Math.max(0, s.totalChapters - s.doneChapters);
      const dLeft = daysUntil(s.examDate);
      return `
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <h3>${esc(s.subject)}</h3>
            <button class="del-btn" data-del-study="${esc(s.id)}" title="Delete subject">🗑</button>
          </div>
          <div class="row-sub" style="margin-top:4px;">${s.time ? `⏰ ${esc(s.time)} • ` : ""}${s.doneChapters}/${s.totalChapters} chapters (${left} left • ${pct}%)${dLeft !== null ? ` • Exam in ${dLeft}d` : ""}</div>
          <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>

          <div class="chapter-list">
            ${chapters.length ? chapters.map((ch) => `
              <div class="chapter-row">
                <div class="chapter-left">
                  <button class="check-btn ${ch.done ? "checked" : ""}" data-toggle-ch="${esc(ch.id)}" data-sub-id="${esc(s.id)}">${ch.done ? "✓" : ""}</button>
                  <span class="chapter-name ${ch.done ? "done" : ""}" title="${esc(ch.name)}">${esc(ch.name)}</span>
                </div>
                <button class="del-btn" style="padding:2px 5px;" data-del-ch="${esc(ch.id)}" data-sub-id="${esc(s.id)}" title="Delete chapter">✕</button>
              </div>
            `).join("") : `<p class="muted-sm">No chapters yet — add one below!</p>`}
          </div>

          <form class="chapter-add-form" data-add-ch-form="${esc(s.id)}">
            <input type="text" placeholder="Add chapter name…" required />
            <button type="submit" class="primary-sm-btn">+ Add</button>
          </form>
        </div>
      `;
    }).join("") || `<div class="card"><p class="muted-sm">No subjects yet. Add a subject above to start listing chapters!</p></div>`;

    grid.querySelectorAll("[data-toggle-ch]").forEach((b) => {
      b.addEventListener("click", () => {
        const sub = state.study.find((x) => x.id === b.dataset.subId);
        const ch = sub?.chapters?.find((c) => c.id === b.dataset.toggleCh);
        if (ch) {
          ch.done = !ch.done;
          if (ch.done) state.studyHoursToday = Number((state.studyHoursToday + 0.5).toFixed(1));
          syncSubjectCounts(sub);
          saveState(); renderAll();
        }
      });
    });

    grid.querySelectorAll("[data-del-ch]").forEach((b) => {
      b.addEventListener("click", () => {
        const sub = state.study.find((x) => x.id === b.dataset.subId);
        if (sub) {
          sub.chapters = (sub.chapters || []).filter((c) => c.id !== b.dataset.delCh);
          syncSubjectCounts(sub);
          saveState(); renderAll();
        }
      });
    });

    grid.querySelectorAll("[data-add-ch-form]").forEach((form) => {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const sub = state.study.find((x) => x.id === form.dataset.addChForm);
        const input = form.querySelector("input");
        const name = input.value.trim();
        if (sub && name) {
          sub.chapters = sub.chapters || [];
          sub.chapters.push({ id: uid("ch"), name, done: false });
          syncSubjectCounts(sub);
          saveState(); renderAll();
          showToast(`Added "${name}" to ${sub.subject}!`);
        }
      });
    });

    grid.querySelectorAll("[data-del-study]").forEach((b) => {
      b.addEventListener("click", () => {
        state.study = state.study.filter((x) => x.id !== b.dataset.delStudy);
        saveState(); renderAll();
      });
    });
  }

  function renderFitness() {
    const totalMins = state.workouts.reduce((s, w) => s + Number(w.minutes || 0), 0);
    const todayKey = getTodayDayKey();
    const todayMeta = WEEK_DAYS.find((d) => d.key === todayKey) || WEEK_DAYS[0];
    const todayFocus = state.weeklyWorkoutPlan[todayKey]?.focus || "Rest Day";

    document.getElementById("fitnessStats").innerHTML = `
      <div class="stat-card"><div class="stat-label">Today (${esc(todayMeta.short)})</div><div class="stat-value" style="font-size:16px;">${esc(todayFocus)}</div><div class="stat-hint">Tap days below to switch</div></div>
      <div class="stat-card"><div class="stat-label">Workouts Logged</div><div class="stat-value">${state.workouts.length}</div><div class="stat-hint">${totalMins} min total active time</div></div>
      <div class="stat-card"><div class="stat-label">Fitness Goal</div><div class="stat-value" style="font-size:15px;">${state.fitnessGoal ? "Active" : "Not Set"}</div><div class="stat-hint">${esc(state.fitnessGoal || "Set your own weekly workout split below")}</div></div>
    `;

    // Water Intake Tracker
    document.getElementById("waterLabel").textContent = `${state.waterCount} / ${state.waterGoal} glasses today`;
    document.getElementById("waterGlasses").innerHTML = Array.from({ length: state.waterGoal }, (_, i) =>
      `<span class="water-drop ${i < state.waterCount ? "filled" : ""}">💧</span>`
    ).join("");

    // Mon–Sun tabs
    const tabs = document.getElementById("weekTabs");
    tabs.innerHTML = WEEK_DAYS.map((d) => {
      const plan = state.weeklyWorkoutPlan[d.key] || { focus: "Rest", exercises: [] };
      const isToday = d.key === todayKey;
      const isActive = d.key === state.selectedGymDay;
      return `
        <button type="button" class="week-tab ${isToday ? "today" : ""} ${isActive ? "active" : ""}" data-gym-day="${esc(d.key)}">
          <span class="week-tab-short">${esc(d.short)}</span>
          <span class="week-tab-focus">${esc(plan.focus.split("—")[0].trim())}</span>
          ${isToday ? `<span class="today-tag">Today</span>` : ""}
        </button>
      `;
    }).join("");

    tabs.querySelectorAll("[data-gym-day]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedGymDay = btn.dataset.gymDay;
        saveState();
        renderFitness();
      });
    });

    // Selected day exercise list
    const selMeta = WEEK_DAYS.find((d) => d.key === state.selectedGymDay) || todayMeta;
    const selPlan = state.weeklyWorkoutPlan[selMeta.key];
    const doneCount = selPlan.exercises.filter((e) => e.done).length;
    const panel = document.getElementById("weekDayPanel");

    panel.innerHTML = `
      <div class="day-title-row">
        <span class="pill tag">${esc(selMeta.full)}${selMeta.key === todayKey ? " • TODAY" : ""}</span>
        <input type="text" class="day-focus-input" id="dayFocusInput" value="${esc(selPlan.focus)}" placeholder="Day workout focus…" />
        <input type="time" id="gymDayTimeInput" value="${esc(selPlan.time || "")}" title="Scheduled workout time" class="va-select" />
        <span class="muted-sm">${doneCount}/${selPlan.exercises.length} done</span>
      </div>
      <div>
        ${selPlan.exercises.length ? selPlan.exercises.map((ex) => `
          <div class="exercise-row">
            <div class="row-left">
              <button class="check-btn ${ex.done ? "checked" : ""}" data-toggle-ex="${esc(ex.id)}">${ex.done ? "✓" : ""}</button>
              <div>
                <div class="row-title ${ex.done ? "done" : ""}">${esc(ex.name)}</div>
                <div class="row-sub">${esc(ex.sets || "3×12")}</div>
              </div>
            </div>
            <button class="del-btn" data-del-ex="${esc(ex.id)}" title="Delete exercise">🗑</button>
          </div>
        `).join("") : `<p class="muted-sm" style="padding:8px 0;">Rest day or no exercises added yet. Add one below!</p>`}
      </div>
    `;

    const focusInput = document.getElementById("dayFocusInput");
    focusInput.addEventListener("change", () => {
      selPlan.focus = focusInput.value.trim() || "Rest Day";
      saveState();
      renderFitness();
      renderFocusAndSchedule();
    });
    const gymTimeInput = document.getElementById("gymDayTimeInput");
    if (gymTimeInput) {
      gymTimeInput.addEventListener("change", () => {
        selPlan.time = gymTimeInput.value;
        saveState();
        renderFocusAndSchedule();
        showToast(selPlan.time ? `${selMeta.short} workout scheduled at ${selPlan.time}` : "Workout time cleared.");
      });
    }

    panel.querySelectorAll("[data-toggle-ex]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ex = selPlan.exercises.find((x) => x.id === btn.dataset.toggleEx);
        if (ex) { ex.done = !ex.done; saveState(); renderFitness(); }
      });
    });

    panel.querySelectorAll("[data-del-ex]").forEach((btn) => {
      btn.addEventListener("click", () => {
        selPlan.exercises = selPlan.exercises.filter((x) => x.id !== btn.dataset.delEx);
        saveState(); renderFitness();
      });
    });

    const list = document.getElementById("workoutList");
    list.innerHTML = state.workouts.map((w) => `
      <div class="list-row">
        <div>
          <div class="row-title">${esc(w.name)}</div>
          <div class="row-sub">${esc(w.date)} • ${w.minutes} min</div>
        </div>
        <span class="pill tag">${esc(w.intensity)}</span>
        <button class="del-btn" data-del-w="${esc(w.id)}">🗑</button>
      </div>
    `).join("") || `<p class="muted-sm">No workouts logged yet.</p>`;

    list.querySelectorAll("[data-del-w]").forEach((b) => {
      b.addEventListener("click", () => {
        state.workouts = state.workouts.filter((x) => x.id !== b.dataset.delW);
        saveState(); renderAll();
      });
    });
  }

  function renderExpenses() {
    const total = state.expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    const savings = state.monthlyIncome - total;
    const budgetLeft = state.monthlyBudget - total;

    document.getElementById("expenseStats").innerHTML = `
      <div class="stat-card"><div class="stat-label">Monthly Spent</div><div class="stat-value">₹${total.toLocaleString("en-IN")}</div><div class="stat-hint">Budget: ₹${state.monthlyBudget.toLocaleString("en-IN")}</div></div>
      <div class="stat-card"><div class="stat-label">Budget Remaining</div><div class="stat-value">₹${budgetLeft.toLocaleString("en-IN")}</div><div class="stat-hint">${budgetLeft >= 0 ? "On track" : "Over budget"}</div></div>
      <div class="stat-card"><div class="stat-label">Estimated Savings</div><div class="stat-value">₹${savings.toLocaleString("en-IN")}</div><div class="stat-hint">Income: ₹${state.monthlyIncome.toLocaleString("en-IN")}</div></div>
    `;
    const incInput = document.getElementById("incomeInput");
    const budInput = document.getElementById("budgetInput");
    if (incInput) incInput.value = state.monthlyIncome;
    if (budInput) budInput.value = state.monthlyBudget;

    const byCat = {};
    state.expenses.forEach((e) => { byCat[e.category] = (byCat[e.category] || 0) + Number(e.amount || 0); });
    const catEntries = Object.entries(byCat).sort((a, b) => b[1] - a[1]);

    document.getElementById("expenseBreakdown").innerHTML = `
      <h3 style="margin-bottom:12px;">Spending by Category</h3>
      ${catEntries.map(([cat, amt]) => {
        const pct = Math.round((amt / Math.max(1, total)) * 100);
        return `
          <div class="bar-row">
            <div class="bar-label">${esc(cat)}</div>
            <div class="bar-track"><div class="progress-fill" style="width:${pct}%"></div></div>
            <div class="bar-val">₹${amt.toLocaleString("en-IN")}</div>
          </div>
        `;
      }).join("") || `<p class="muted-sm">No expenses recorded yet.</p>`}
    `;

    const list = document.getElementById("expenseList");
    list.innerHTML = state.expenses.map((e) => `
      <div class="list-row">
        <div>
          <div class="row-title">${esc(e.desc)}</div>
          <div class="row-sub">${esc(e.date)} • ${esc(e.category)}</div>
        </div>
        <strong style="color:var(--purple-300)">₹${Number(e.amount).toLocaleString("en-IN")}</strong>
        <button class="del-btn" data-del-exp="${esc(e.id)}">🗑</button>
      </div>
    `).join("") || `<p class="muted-sm">No expenses yet.</p>`;

    list.querySelectorAll("[data-del-exp]").forEach((b) => {
      b.addEventListener("click", () => {
        state.expenses = state.expenses.filter((x) => x.id !== b.dataset.delExp);
        saveState(); renderAll();
      });
    });
  }

  function renderNotes() {
    const grid = document.getElementById("notesList");
    grid.innerHTML = state.notes.map((n) => `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <h3>${esc(n.title)}</h3>
          <button class="del-btn" data-del-note="${esc(n.id)}">🗑</button>
        </div>
        <span class="pill tag" style="display:inline-block;margin:6px 0;">${esc(n.tag || "General")}</span>
        <p style="font-size:13.5px;color:var(--text-secondary);">${esc(n.content)}</p>
      </div>
    `).join("") || `<p class="muted-sm">No notes saved yet.</p>`;

    grid.querySelectorAll("[data-del-note]").forEach((b) => {
      b.addEventListener("click", () => {
        state.notes = state.notes.filter((x) => x.id !== b.dataset.delNote);
        saveState(); renderAll();
      });
    });
  }

  function renderHabits() {
    const grid = document.getElementById("habitsList");
    grid.innerHTML = state.habits.map((h) => `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div style="display:flex;align-items:center;gap:10px;">
            <button class="check-btn ${h.doneToday ? "checked" : ""}" data-toggle-habit="${esc(h.id)}">${h.doneToday ? "✓" : ""}</button>
            <div>
              <div class="row-title">${esc(h.name)}</div>
              <div class="row-sub">${h.time ? `⏰ ${esc(h.time)} • ` : ""}${esc(h.target)} • 🔥 ${h.streak}-day streak</div>
            </div>
          </div>
          <button class="del-btn" data-del-habit="${esc(h.id)}">🗑</button>
        </div>
      </div>
    `).join("") || `<p class="muted-sm">No habits yet.</p>`;

    grid.querySelectorAll("[data-toggle-habit]").forEach((b) => {
      b.addEventListener("click", () => {
        const h = state.habits.find((x) => x.id === b.dataset.toggleHabit);
        if (h) {
          h.doneToday = !h.doneToday;
          h.streak = Math.max(0, h.streak + (h.doneToday ? 1 : -1));
          saveState(); renderAll();
        }
      });
    });
    grid.querySelectorAll("[data-del-habit]").forEach((b) => {
      b.addEventListener("click", () => {
        state.habits = state.habits.filter((x) => x.id !== b.dataset.delHabit);
        saveState(); renderAll();
      });
    });
  }

  function renderCalendar() {
    const list = document.getElementById("calendarList");
    const sorted = [...state.calendar].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    list.innerHTML = sorted.map((ev) => `
      <div class="list-row">
        <div>
          <div class="row-title">${esc(ev.title)}</div>
          <div class="row-sub">${esc(ev.date)} at ${esc(ev.time)}</div>
        </div>
        <span class="pill tag">${esc(ev.type)}</span>
        <button class="del-btn" data-del-ev="${esc(ev.id)}">🗑</button>
      </div>
    `).join("") || `<p class="muted-sm">No upcoming events.</p>`;

    list.querySelectorAll("[data-del-ev]").forEach((b) => {
      b.addEventListener("click", () => {
        state.calendar = state.calendar.filter((x) => x.id !== b.dataset.delEv);
        saveState(); renderAll();
      });
    });
  }

  function renderProgress() {
    const doneTasks = state.todo.filter((t) => t.done).length;
    const taskPct = state.todo.length > 0 ? Math.round((doneTasks / state.todo.length) * 100) : 0;

    const chDone = state.study.reduce((s, x) => s + x.doneChapters, 0);
    const chTotal = state.study.reduce((s, x) => s + x.totalChapters, 0);
    const studyPct = chTotal > 0 ? Math.round((chDone / chTotal) * 100) : 0;

    const habitDone = state.habits.filter((h) => h.doneToday).length;
    const habitPct = state.habits.length > 0 ? Math.round((habitDone / state.habits.length) * 100) : 0;

    const spent = state.expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    const budgetPct = state.monthlyBudget > 0 ? Math.min(100, Math.round((spent / state.monthlyBudget) * 100)) : 0;

    document.getElementById("progressStats").innerHTML = `
      <div class="stat-card"><div class="stat-label">Task Completion</div><div class="stat-value">${taskPct}%</div><div class="stat-hint">${doneTasks}/${state.todo.length} tasks done</div></div>
      <div class="stat-card"><div class="stat-label">Syllabus Progress</div><div class="stat-value">${studyPct}%</div><div class="stat-hint">${chDone}/${chTotal} chapters</div></div>
      <div class="stat-card"><div class="stat-label">Habits Today</div><div class="stat-value">${habitPct}%</div><div class="stat-hint">${habitDone}/${state.habits.length} completed</div></div>
      <div class="stat-card"><div class="stat-label">Budget Used</div><div class="stat-value">${budgetPct}%</div><div class="stat-hint">₹${spent.toLocaleString("en-IN")} spent</div></div>
    `;

    document.getElementById("progressDetails").innerHTML = `
      <div class="card">
        <h3>Life OS Score Breakdown</h3>
        <div class="bar-row" style="margin-top:12px;"><div class="bar-label">Tasks</div><div class="bar-track"><div class="progress-fill" style="width:${taskPct}%"></div></div><div class="bar-val">${taskPct}%</div></div>
        <div class="bar-row"><div class="bar-label">Study</div><div class="bar-track"><div class="progress-fill" style="width:${studyPct}%"></div></div><div class="bar-val">${studyPct}%</div></div>
        <div class="bar-row"><div class="bar-label">Habits</div><div class="bar-track"><div class="progress-fill" style="width:${habitPct}%"></div></div><div class="bar-val">${habitPct}%</div></div>
        <div class="bar-row"><div class="bar-label">Budget Used</div><div class="bar-track"><div class="progress-fill" style="width:${budgetPct}%"></div></div><div class="bar-val">${budgetPct}%</div></div>
      </div>
      <div class="card">
        <h3>AI Privacy Status</h3>
        <p class="row-sub" style="margin-top:8px;">SHADOW AI currently has access to <strong>${Object.values(state.permissions).filter(Boolean).length}/8</strong> modules.</p>
        <p class="row-sub" style="margin-top:8px;">All conversation history is stored locally on your device in this preview. You can clear or delete it anytime.</p>
      </div>
    `;
  }

  function renderPermissions() {
    const body = document.getElementById("permissionsList");
    body.innerHTML = PERMISSION_META.map((p) => `
      <div class="perm-row">
        <div>
          <div class="perm-label">${esc(p.label)}</div>
          <div class="perm-desc">${esc(p.desc)}</div>
        </div>
        <label class="switch">
          <input type="checkbox" data-perm="${esc(p.key)}" ${state.permissions[p.key] ? "checked" : ""} />
          <span class="slider"></span>
        </label>
      </div>
    `).join("");

    body.querySelectorAll("[data-perm]").forEach((cb) => {
      cb.addEventListener("change", () => {
        state.permissions[cb.dataset.perm] = cb.checked;
        saveState();
        renderProgress();
        showToast(`${cb.checked ? "Allowed" : "Blocked"} AI access to ${cb.dataset.perm}.`);
      });
    });
  }

  function renderAiGlance() {
    const bar = document.getElementById("aiGlanceBar");
    if (!bar) return;
    const pendingTasks = state.todo.filter((t) => !t.done).length;
    const todayKey = getTodayDayKey();
    const todayGym = state.weeklyWorkoutPlan?.[todayKey]?.focus || "Rest Day";
    const spent = state.expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    const budgetLeft = state.monthlyBudget - spent;

    bar.innerHTML = `
      <button type="button" class="glance-pill" data-jump="todo">☑ Tasks: <strong>${pendingTasks} pending</strong></button>
      <button type="button" class="glance-pill" data-jump="study">📚 Study: <strong>${state.studyHoursToday}h today</strong></button>
      <button type="button" class="glance-pill" data-jump="fitness">⚡ Today: <strong>${esc(todayGym.split("—")[0].trim())}</strong></button>
      <button type="button" class="glance-pill" data-jump="expenses">₹ Budget Left: <strong>₹${budgetLeft.toLocaleString("en-IN")}</strong></button>
    `;
    bar.querySelectorAll("[data-jump]").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.jump));
    });
  }

  /* ==================== FOCUS SHIELD & TIME SCHEDULE ENGINE ==================== */
  function playChime() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.46);
    } catch { /* ignore */ }
  }

  function fireScheduleAlert(title, desc) {
    playChime();
    const banner = document.getElementById("scheduleAlertBanner");
    document.getElementById("scheduleAlertTitle").textContent = title;
    document.getElementById("scheduleAlertDesc").textContent = desc;
    banner.classList.remove("hidden");
    clearTimeout(fireScheduleAlert._timer);
    fireScheduleAlert._timer = setTimeout(() => banner.classList.add("hidden"), 12000);

    if ("Notification" in window && Notification.permission === "granted") {
      try {
        new Notification(title, { body: desc, icon: "icons/icon-192.png" });
      } catch { /* ignore */ }
    }
  }

  function getTodayMasterSchedule() {
    const items = [];
    const today = todayISO(0);
    const todayKey = getTodayDayKey();

    state.todo.filter((t) => !t.done && t.time).forEach((t) => {
      items.push({ id: `todo_${t.id}`, time: t.time, title: t.title, source: "To-Do", icon: "☑" });
    });

    state.study.filter((s) => s.time).forEach((s) => {
      items.push({ id: `study_${s.id}`, time: s.time, title: `Study: ${s.subject}`, source: "Study", icon: "📚" });
    });

    const gymToday = state.weeklyWorkoutPlan?.[todayKey];
    if (gymToday?.time) {
      items.push({ id: `gym_${todayKey}`, time: gymToday.time, title: `Workout: ${gymToday.focus}`, source: "Gym", icon: "⚡" });
    }

    state.habits.filter((h) => h.time && !h.doneToday).forEach((h) => {
      items.push({ id: `habit_${h.id}`, time: h.time, title: h.name, source: "Habit", icon: "↻" });
    });

    state.calendar.filter((c) => c.date === today && c.time).forEach((c) => {
      items.push({ id: `cal_${c.id}`, time: c.time, title: c.title, source: c.type || "Calendar", icon: "◫" });
    });

    return items.sort((a, b) => a.time.localeCompare(b.time));
  }

  function checkScheduleNotifications() {
    if (!currentUser) return;
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const today = todayISO(0);
    state.notifiedLog = state.notifiedLog || {};

    const items = getTodayMasterSchedule();
    items.forEach((item) => {
      const logKey = `${today}_${item.id}_${item.time}`;
      if (item.time === hhmm && !state.notifiedLog[logKey]) {
        state.notifiedLog[logKey] = true;
        saveState();
        fireScheduleAlert(`${item.icon} ${item.source} Reminder (${item.time})`, item.title);
      }
    });
  }

  function updateNotifyBtnUI() {
    const btn = document.getElementById("enableNotifyBtn");
    if (!btn) return;
    if (!("Notification" in window)) {
      btn.textContent = "In-App Alerts Active";
      return;
    }
    if (Notification.permission === "granted") {
      btn.textContent = "🔔 Notifications On";
    } else if (Notification.permission === "denied") {
      btn.textContent = "🔕 Blocked (In-App Active)";
    } else {
      btn.textContent = "🔔 Enable Notifications";
    }
  }

  function formatMMSS(sec) {
    const m = String(Math.floor(Math.max(0, sec) / 60)).padStart(2, "0");
    const s = String(Math.max(0, sec) % 60).padStart(2, "0");
    return `${m}:${s}`;
  }

  function updateFocusUI() {
    const clock = document.getElementById("focusTimerClock");
    const lockClock = document.getElementById("focusLockTimer");
    const badge = document.getElementById("badgeFocus");
    const startBtn = document.getElementById("startFocusShieldBtn");
    const stopBtn = document.getElementById("stopFocusShieldBtn");
    const statusDesc = document.getElementById("focusStatusDesc");
    const formatted = formatMMSS(focusSecondsLeft);

    if (clock) clock.textContent = formatted;
    if (lockClock) lockClock.textContent = formatted;
    if (badge) badge.textContent = focusActive ? formatted : "OFF";
    if (startBtn) startBtn.classList.toggle("hidden", focusActive);
    if (stopBtn) stopBtn.classList.toggle("hidden", !focusActive);
    if (statusDesc) {
      statusDesc.textContent = focusActive
        ? `${focusModeName} active — stay off your blocked distraction apps!`
        : "Idle — pick Study or Gym mode and lock out distractions.";
    }
  }

  function startFocusShield(mode, minutes, strict) {
    if (focusInterval) clearInterval(focusInterval);
    focusActive = true;
    focusModeName = mode;
    focusStrictLock = strict;
    focusSecondsLeft = Math.max(60, minutes * 60);

    document.getElementById("focusLockBadge").textContent = `${mode.toUpperCase()} ACTIVE`;
    const lockBlocked = document.getElementById("focusLockBlockedList");
    lockBlocked.innerHTML = (state.blockedApps || []).length
      ? state.blockedApps.map((app) => `<span class="blocked-chip">🚫 ${esc(app)}</span>`).join("")
      : `<span class="muted-sm">No distraction apps listed — stay locked in!</span>`;

    if (focusStrictLock) {
      document.getElementById("focusLockOverlay").classList.remove("hidden");
    }

    updateFocusUI();
    focusInterval = setInterval(() => {
      focusSecondsLeft -= 1;
      if (focusSecondsLeft <= 0) {
        stopFocusShield(true);
      } else {
        updateFocusUI();
      }
    }, 1000);
    showToast(`${mode} started for ${minutes} min! 🛡`);
  }

  function stopFocusShield(completed = false) {
    if (focusInterval) { clearInterval(focusInterval); focusInterval = null; }
    focusActive = false;
    focusSecondsLeft = 0;
    document.getElementById("focusLockOverlay").classList.add("hidden");
    updateFocusUI();
    if (completed) {
      fireScheduleAlert("🛡 Focus Shield Complete!", `${focusModeName} finished — great discipline!`);
    }
  }

  function renderFocusAndSchedule() {
    updateFocusUI();
    updateNotifyBtnUI();

    const chips = document.getElementById("blockedAppsList");
    if (chips) {
      const list = state.blockedApps || [];
      chips.innerHTML = list.length
        ? list.map((app) => `
            <span class="blocked-chip">
              🚫 ${esc(app)}
              <button type="button" data-unblock-app="${esc(app)}" title="Remove">✕</button>
            </span>
          `).join("")
        : `<p class="muted-sm">No apps added yet. Add distraction apps above or tap quick add.</p>`;

      chips.querySelectorAll("[data-unblock-app]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.blockedApps = (state.blockedApps || []).filter((x) => x !== btn.dataset.unblockApp);
          saveState();
          renderFocusAndSchedule();
        });
      });
    }

    const schedEl = document.getElementById("masterScheduleList");
    if (schedEl) {
      const items = getTodayMasterSchedule();
      schedEl.innerHTML = items.length
        ? items.map((it) => `
            <div class="list-row">
              <div class="row-left">
                <span class="time-pill">${esc(it.time)}</span>
                <div>
                  <div class="row-title">${esc(it.icon)} ${esc(it.title)}</div>
                  <div class="row-sub">${esc(it.source)}</div>
                </div>
              </div>
              <span class="pill tag">Today</span>
            </div>
          `).join("")
        : `<p class="muted-sm">No timed reminders for today yet. Add a time when creating Tasks, Study subjects, Gym days, Habits, or Calendar events!</p>`;
    }
  }

  function renderAll() {
    updateServiceStatusUI();
    updateRateLimitUI();
    updatePomoUI();
    renderAiGlance();
    renderHistory();
    renderChat();
    renderTodo();
    renderStudy();
    renderFitness();
    renderExpenses();
    renderNotes();
    renderHabits();
    renderCalendar();
    renderFocusAndSchedule();
    renderProgress();
  }

  /* ==================== EVENT WIRING ==================== */
  document.addEventListener("DOMContentLoaded", async () => {
    document.getElementById("eventDate").value = todayISO(1);
    renderSuggestions();
    await detectCloudSync();

    // Auth tab & form handlers
    document.getElementById("authTabLogin").addEventListener("click", () => switchAuthTab("login"));
    document.getElementById("authTabSignup").addEventListener("click", () => switchAuthTab("signup"));

    document.getElementById("signupForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      showAuthError("");
      const name = document.getElementById("signupName").value.trim();
      const email = document.getElementById("signupEmail").value.trim().toLowerCase();
      const password = document.getElementById("signupPassword").value;

      if (!name || !email || password.length < 4) {
        showAuthError("Please enter your name, email/username, and a password (min 4 characters).");
        return;
      }

      if (cloudSyncEnabled) {
        try {
          const initialState = createDefaultState();
          const res = await fetch("/api/sync/signup", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, email, password, initialState }),
          });
          const data = await res.json();
          if (!res.ok) {
            showAuthError(data.message || "Could not create cloud account.");
            return;
          }
          cloudToken = data.token;
          localStorage.setItem(CLOUD_TOKEN_KEY, cloudToken);
          localStorage.setItem(CLOUD_USER_KEY, JSON.stringify(data.user));
          localStorage.setItem(getUserStorageKey(data.user.id), JSON.stringify(initialState));
          e.target.reset();
          enterApp(data.user, true);
          updateCloudSyncUI();
          showToast(`Welcome, ${name}! Cloud Sync is active ☁`);
          return;
        } catch {
          showAuthError("Could not reach Cloud server. Check your internet.");
          return;
        }
      }

      const users = loadUsers();
      if (users.some((u) => u.email === email)) {
        showAuthError("An account with this email/username already exists. Please login.");
        return;
      }

      const id = uid("usr");
      const salt = uid("salt");
      const passwordHash = await hashPassword(password, salt);
      const newUser = { id, name, email, salt, passwordHash, createdAt: new Date().toISOString() };
      users.push(newUser);
      saveUsers(users);
      e.target.reset();
      enterApp(newUser);
      showToast(`Welcome, ${name}! Your fresh SHADOW account is ready.`);
    });

    document.getElementById("loginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      showAuthError("");
      const email = document.getElementById("loginEmail").value.trim().toLowerCase();
      const password = document.getElementById("loginPassword").value;

      if (cloudSyncEnabled) {
        try {
          const res = await fetch("/api/sync/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password }),
          });
          const data = await res.json();
          if (!res.ok) {
            showAuthError(data.message || "Login failed.");
            return;
          }
          cloudToken = data.token;
          localStorage.setItem(CLOUD_TOKEN_KEY, cloudToken);
          localStorage.setItem(CLOUD_USER_KEY, JSON.stringify(data.user));
          if (data.state && typeof data.state === "object" && Object.keys(data.state).length > 0) {
            localStorage.setItem(getUserStorageKey(data.user.id), JSON.stringify(data.state));
          }
          e.target.reset();
          enterApp(data.user, true);
          updateCloudSyncUI();
          showToast(`Welcome back, ${data.user.name}! Synced from Cloud ☁`);
          return;
        } catch {
          showAuthError("Could not reach Cloud server. Check your internet.");
          return;
        }
      }

      const users = loadUsers();
      const user = users.find((u) => u.email === email);

      if (!user) {
        showAuthError("No account found for that email/username. Tap 'Create Account' first.");
        return;
      }

      const attemptedHash = await hashPassword(password, user.salt);
      if (attemptedHash !== user.passwordHash) {
        showAuthError("Wrong password. Please try again.");
        return;
      }

      e.target.reset();
      enterApp(user);
      showToast(`Welcome back, ${user.name}!`);
    });

    document.getElementById("logoutBtn").addEventListener("click", () => {
      openConfirmModal("Logout?", "Your data stays safely saved in your account.", logoutUser);
    });

    // Dark / Light Theme Toggle
    applyTheme(currentTheme);
    document.getElementById("themeToggleBtn").addEventListener("click", toggleTheme);
    document.getElementById("mobileThemeBtn").addEventListener("click", toggleTheme);
    document.getElementById("authThemeBtn").addEventListener("click", toggleTheme);

    document.getElementById("cloudSyncBtn").addEventListener("click", async () => {
      if (!cloudSyncEnabled || !cloudToken) {
        showToast("Add SUPABASE_URL & SUPABASE_SERVICE_KEY in Vercel to enable Phone ↔ PC Cloud Sync!");
        return;
      }
      await pushStateToCloudNow();
      await pullStateFromCloud(false);
    });

    // Auto-restore saved session if already logged in
    let savedUser = null;
    if (cloudSyncEnabled && cloudToken) {
      try {
        savedUser = JSON.parse(localStorage.getItem(CLOUD_USER_KEY) || "null");
      } catch { savedUser = null; }
    }
    if (!savedUser) {
      const savedSessionId = localStorage.getItem(SESSION_KEY);
      savedUser = savedSessionId ? loadUsers().find((u) => u.id === savedSessionId) : null;
    }
    if (savedUser) {
      enterApp(savedUser);
    } else {
      showAuthScreen();
    }

    // Sidebar & Mobile Bottom navigation
    document.querySelectorAll(".nav-item, .mbn-item[data-view]").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });

    // Mobile drawer
    document.getElementById("mobileMenuBtn").addEventListener("click", () => {
      document.getElementById("sidebar").classList.toggle("open");
      document.getElementById("drawerBackdrop").classList.toggle("open");
    });
    document.getElementById("mobileMoreBtn").addEventListener("click", () => {
      document.getElementById("sidebar").classList.toggle("open");
      document.getElementById("drawerBackdrop").classList.toggle("open");
    });
    document.getElementById("drawerBackdrop").addEventListener("click", closeMobileDrawer);
    document.getElementById("mobileAiBtn").addEventListener("click", () => switchView("ai"));
    document.getElementById("toggleHistoryBtn").addEventListener("click", () => {
      document.getElementById("aiHistoryPanel").classList.toggle("open");
    });

    // Ask AI shortcuts from module pages
    document.querySelectorAll(".ask-ai-shortcut").forEach((btn) => {
      btn.addEventListener("click", () => {
        switchView("ai");
        sendChatMessage(btn.dataset.prompt);
      });
    });

    // Chat form
    const chatInput = document.getElementById("chatInput");
    chatInput.addEventListener("input", () => {
      chatInput.style.height = "auto";
      chatInput.style.height = Math.min(chatInput.scrollHeight, 140) + "px";
    });
    chatInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendChatMessage(chatInput.value);
      }
    });
    document.getElementById("chatForm").addEventListener("submit", (e) => {
      e.preventDefault();
      sendChatMessage(chatInput.value);
    });

    // AI toolbar buttons
    document.getElementById("dailyReportBtn").addEventListener("click", () => sendChatMessage("Generate my daily report"));
    document.getElementById("voiceBtn").addEventListener("click", toggleVoiceInput);
    document.getElementById("stopVoiceBtn").addEventListener("click", stopVoiceListening);
    document.getElementById("openVoiceAssistantBtn").addEventListener("click", openVoiceAssistant);
    document.getElementById("closeVoiceAssistantBtn").addEventListener("click", closeVoiceAssistant);
    document.getElementById("vaEndBtn").addEventListener("click", closeVoiceAssistant);
    document.getElementById("vaPauseBtn").addEventListener("click", toggleVoiceAssistantPause);
    document.getElementById("vaOrbBtn").addEventListener("click", () => {
      vaPaused = false;
      document.getElementById("vaPauseBtn").textContent = "⏸ Pause";
      startVaListening();
    });
    document.getElementById("vaTalkBtn").addEventListener("click", () => {
      unlockSpeechAudio();
      vaPaused = false;
      document.getElementById("vaPauseBtn").textContent = "⏸ Pause";
      startVaListening();
    });
    document.getElementById("vaTextForm").addEventListener("submit", (e) => {
      e.preventDefault();
      if (!vaOpen) return;
      const inputEl = document.getElementById("vaTextInput");
      const text = inputEl.value.trim();
      if (!text) return;
      inputEl.value = "";
      unlockSpeechAudio();
      stopVaRecognition();
      setVaState("thinking", "SHADOW AI is thinking…");
      document.getElementById("vaUserLine").textContent = `You: "${text}"`;
      sendChatMessage(text, {
        onReply: (aiMsg) => {
          if (!vaOpen) return;
          document.getElementById("vaAiLine").textContent = stripHtml(aiMsg.html) || "Done!";
          speakForVoiceAssistant(aiMsg.html, () => {
            if (vaOpen && !vaPaused) setVaState("idle", "Tap 'Speak Now' or type below");
          });
        },
      });
    });
    document.querySelectorAll("[data-va-prompt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!vaOpen) return;
        const prompt = btn.dataset.vaPrompt;
        stopVaRecognition();
        setVaState("thinking", "SHADOW AI is thinking…");
        document.getElementById("vaUserLine").textContent = `You: "${prompt}"`;
        sendChatMessage(prompt, {
          onReply: (aiMsg) => {
            if (!vaOpen) return;
            document.getElementById("vaAiLine").textContent = stripHtml(aiMsg.html) || "Done!";
            speakForVoiceAssistant(aiMsg.html, () => {
              if (vaOpen && !vaPaused) startVaListening();
            });
          },
        });
      });
    });
    document.getElementById("exportDataBtn").addEventListener("click", exportBackupJSON);

    // Restore Backup (JSON)
    const importFileInput = document.getElementById("importFileInput");
    document.getElementById("importDataBtn").addEventListener("click", () => importFileInput.click());
    importFileInput.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || "{}"));
          if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.todo)) {
            showToast("Invalid backup file.");
            return;
          }
          localStorage.setItem(getUserStorageKey(), JSON.stringify(parsed));
          state = loadState();
          renderAll();
          showToast("Backup restored to your account! ✅");
        } catch {
          showToast("Could not read backup file.");
        }
        importFileInput.value = "";
      };
      reader.readAsText(file);
    });

    // PWA Install Prompt & Offline Service Worker
    let deferredInstallPrompt = null;
    const installAppBtn = document.getElementById("installAppBtn");
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      installAppBtn.classList.remove("hidden");
    });
    installAppBtn.addEventListener("click", async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      if (choice?.outcome === "accepted") {
        showToast("SHADOW installed as an app! 🎉");
      }
      deferredInstallPrompt = null;
      installAppBtn.classList.add("hidden");
    });
    window.addEventListener("appinstalled", () => {
      installAppBtn.classList.add("hidden");
      showToast("SHADOW app ready on your device!");
    });
    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
      navigator.serviceWorker.register("./sw.js").catch(() => { /* offline cache skipped */ });
    }

    // Pomodoro timer buttons
    document.getElementById("pomoStartBtn").addEventListener("click", togglePomo);
    document.getElementById("pomoResetBtn").addEventListener("click", resetPomo);
    document.getElementById("pomoModeBtn").addEventListener("click", () => {
      pomoMode = pomoMode === "focus" ? "break" : "focus";
      resetPomo();
    });

    // Water intake buttons
    document.getElementById("waterPlusBtn").addEventListener("click", () => {
      state.waterDate = todayISO(0);
      state.waterCount = Math.min(16, state.waterCount + 1);
      saveState();
      renderFitness();
    });
    document.getElementById("waterMinusBtn").addEventListener("click", () => {
      state.waterCount = Math.max(0, state.waterCount - 1);
      saveState();
      renderFitness();
    });

    // Weekly gym day exercise form + Complete button
    document.getElementById("dayExerciseForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = document.getElementById("exNameInput").value.trim();
      const sets = document.getElementById("exSetsInput").value.trim() || "3×12";
      const plan = state.weeklyWorkoutPlan[state.selectedGymDay];
      if (name && plan) {
        plan.exercises.push({ id: uid("ex"), name, sets, done: false });
        e.target.reset();
        saveState();
        renderFitness();
        showToast(`Added "${name}" to ${state.selectedGymDay.toUpperCase()}!`);
      }
    });

    document.getElementById("completeDayWorkoutBtn").addEventListener("click", () => {
      const selMeta = WEEK_DAYS.find((d) => d.key === state.selectedGymDay) || WEEK_DAYS[0];
      const plan = state.weeklyWorkoutPlan[selMeta.key];
      if (!plan) return;
      plan.exercises.forEach((ex) => { ex.done = true; });
      state.workouts.unshift({
        id: uid("w"),
        name: `${selMeta.short}: ${plan.focus}`,
        minutes: Math.max(20, plan.exercises.length * 10),
        intensity: "Moderate",
        date: todayISO(0),
      });
      saveState();
      renderAll();
      showToast(`Logged ${selMeta.full}'s workout to History! 💪`);
    });

    // Editable monthly income & budget form
    document.getElementById("budgetConfigForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const inc = Math.max(0, Number(document.getElementById("incomeInput").value) || 0);
      const bud = Math.max(0, Number(document.getElementById("budgetInput").value) || 0);
      state.monthlyIncome = inc;
      state.monthlyBudget = bud;
      saveState();
      renderAll();
      showToast("Monthly income & budget saved!");
    });
    document.getElementById("toggleOfflineBtn").addEventListener("click", () => {
      state.offlineSimulated = !state.offlineSimulated;
      saveState();
      updateServiceStatusUI();
      showToast(state.offlineSimulated ? "Simulated AI offline mode ON." : "SHADOW AI is back online!");
    });
    document.getElementById("clearChatBtn").addEventListener("click", () => {
      openConfirmModal("Clear Current Chat?", "All messages in this conversation will be cleared.", () => {
        const chat = getActiveChat();
        chat.messages = [];
        saveState();
        renderChat();
        showToast("Chat cleared.");
      });
    });
    document.getElementById("newChatBtn").addEventListener("click", () => {
      const id = uid("chat");
      state.conversations.unshift({ id, title: "New Chat", createdAt: new Date().toISOString(), messages: [] });
      state.activeChatId = id;
      saveState();
      document.getElementById("aiHistoryPanel").classList.remove("open");
      renderHistory();
      renderChat();
    });
    document.getElementById("deleteAllHistoryBtn").addEventListener("click", () => {
      openConfirmModal("Delete ALL AI History?", "Every saved SHADOW AI conversation will be permanently deleted. Your Life OS data will remain untouched.", () => {
        const id = uid("chat");
        state.conversations = [{ id, title: "New Chat", createdAt: new Date().toISOString(), messages: [] }];
        state.activeChatId = id;
        saveState();
        renderHistory();
        renderChat();
        showToast("All AI conversation history deleted.");
      });
    });

    // Permissions modal
    const openPerms = () => {
      renderPermissions();
      document.getElementById("permissionsModal").classList.remove("hidden");
    };
    const closePerms = () => document.getElementById("permissionsModal").classList.add("hidden");
    document.getElementById("openPermissionsBtn").addEventListener("click", openPerms);
    document.getElementById("permissionsQuickBtn").addEventListener("click", openPerms);
    document.getElementById("closePermissionsBtn").addEventListener("click", closePerms);
    document.getElementById("donePermissionsBtn").addEventListener("click", closePerms);

    // Confirm modal
    document.getElementById("closeConfirmBtn").addEventListener("click", closeConfirmModal);
    document.getElementById("cancelConfirmBtn").addEventListener("click", closeConfirmModal);
    document.getElementById("acceptConfirmBtn").addEventListener("click", () => {
      const fn = pendingModalConfirm;
      closeConfirmModal();
      if (typeof fn === "function") fn();
    });

    // Focus Shield & Notification Scheduler listeners
    document.getElementById("startFocusShieldBtn").addEventListener("click", () => {
      const mode = document.getElementById("focusModeSelect").value;
      const mins = Number(document.getElementById("focusDurationSelect").value) || 45;
      const strict = document.getElementById("focusStrictCheck").checked;
      startFocusShield(mode, mins, strict);
    });
    document.getElementById("stopFocusShieldBtn").addEventListener("click", () => {
      openConfirmModal("Stop Focus Shield?", "Are you sure you want to end your focus session early?", () => stopFocusShield(false));
    });
    document.getElementById("minimizeFocusBtn").addEventListener("click", () => {
      document.getElementById("focusLockOverlay").classList.add("hidden");
      showToast("Focus timer running in background.");
    });
    document.getElementById("endFocusLockBtn").addEventListener("click", () => {
      openConfirmModal("End Focus Early?", "Stay strong! Confirm only if you truly need to exit Focus Mode.", () => stopFocusShield(false));
    });

    document.getElementById("blockAppForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = document.getElementById("blockAppInput").value.trim();
      if (!name) return;
      state.blockedApps = state.blockedApps || [];
      if (!state.blockedApps.includes(name)) state.blockedApps.push(name);
      e.target.reset();
      saveState();
      renderFocusAndSchedule();
      showToast(`Added "${name}" to Focus Blocklist!`);
    });

    document.querySelectorAll("[data-quick-block]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const name = btn.dataset.quickBlock;
        state.blockedApps = state.blockedApps || [];
        if (!state.blockedApps.includes(name)) {
          state.blockedApps.push(name);
          saveState();
          renderFocusAndSchedule();
          showToast(`Added "${name}" to Blocklist!`);
        }
      });
    });

    document.getElementById("enableNotifyBtn").addEventListener("click", async () => {
      if (!("Notification" in window)) {
        showToast("In-app sound & banner alerts are active!");
        return;
      }
      const perm = await Notification.requestPermission();
      updateNotifyBtnUI();
      if (perm === "granted") {
        fireScheduleAlert("🔔 Notifications Enabled!", "SHADOW will alert you at every scheduled time.");
      } else {
        showToast("Browser notifications blocked — in-app alerts still work!");
      }
    });

    document.getElementById("testNotifyBtn").addEventListener("click", () => {
      fireScheduleAlert("🔔 Test Schedule Alert", "This is how SHADOW reminds you when it's time to study, train, or do a task!");
    });
    document.getElementById("dismissAlertBtn").addEventListener("click", () => {
      document.getElementById("scheduleAlertBanner").classList.add("hidden");
    });

    if (!scheduleCheckInterval) {
      scheduleCheckInterval = setInterval(checkScheduleNotifications, 20000);
    }

    // Module forms
    document.getElementById("todoForm").addEventListener("submit", (e) => {
      e.preventDefault();
      state.todo.unshift({
        id: uid("t"),
        title: document.getElementById("todoTitle").value.trim(),
        priority: document.getElementById("todoPriority").value,
        time: document.getElementById("todoTime").value,
        due: document.getElementById("todoDue").value.trim(),
        done: false,
      });
      e.target.reset();
      saveState(); renderAll();
      showToast("Task added!");
    });

    document.getElementById("studyForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const subject = document.getElementById("studySubject").value.trim();
      const rawChapters = document.getElementById("studyChaptersInput").value.trim();
      const chNames = rawChapters
        ? rawChapters.split(",").map((s) => s.trim()).filter(Boolean)
        : [];
      const chapters = makeChapters(chNames, 0);
      state.study.push({
        id: uid("s"),
        subject,
        time: document.getElementById("studyTime").value,
        examDate: document.getElementById("studyExam").value,
        doneChapters: 0,
        totalChapters: chapters.length,
        chapters,
      });
      e.target.reset();
      saveState(); renderAll();
      showToast(`Subject "${subject}" added with ${chapters.length} chapters!`);
    });

    document.getElementById("workoutForm").addEventListener("submit", (e) => {
      e.preventDefault();
      state.workouts.unshift({
        id: uid("w"),
        name: document.getElementById("workoutName").value.trim(),
        minutes: Number(document.getElementById("workoutMins").value),
        intensity: document.getElementById("workoutIntensity").value,
        date: todayISO(0),
      });
      e.target.reset();
      saveState(); renderAll();
      showToast("Workout logged!");
    });

    document.getElementById("expenseForm").addEventListener("submit", (e) => {
      e.preventDefault();
      state.expenses.unshift({
        id: uid("e"),
        desc: document.getElementById("expenseDesc").value.trim(),
        amount: Number(document.getElementById("expenseAmount").value),
        category: document.getElementById("expenseCategory").value,
        date: todayISO(0),
      });
      e.target.reset();
      saveState(); renderAll();
      showToast("Expense added!");
    });

    document.getElementById("noteForm").addEventListener("submit", (e) => {
      e.preventDefault();
      state.notes.unshift({
        id: uid("n"),
        title: document.getElementById("noteTitle").value.trim(),
        tag: document.getElementById("noteTag").value.trim() || "Note",
        content: document.getElementById("noteContent").value.trim(),
      });
      e.target.reset();
      saveState(); renderAll();
      showToast("Note saved!");
    });

    document.getElementById("habitForm").addEventListener("submit", (e) => {
      e.preventDefault();
      state.habits.push({
        id: uid("h"),
        name: document.getElementById("habitName").value.trim(),
        time: document.getElementById("habitTime").value,
        target: document.getElementById("habitTarget").value.trim() || "Daily",
        streak: 0,
        doneToday: false,
      });
      e.target.reset();
      saveState(); renderAll();
      showToast("Habit created!");
    });

    document.getElementById("eventForm").addEventListener("submit", (e) => {
      e.preventDefault();
      state.calendar.push({
        id: uid("c"),
        title: document.getElementById("eventTitle").value.trim(),
        date: document.getElementById("eventDate").value,
        time: document.getElementById("eventTime").value || "09:00",
        type: document.getElementById("eventType").value,
      });
      e.target.reset();
      document.getElementById("eventDate").value = todayISO(1);
      saveState(); renderAll();
      showToast("Event added!");
    });
  });
})();

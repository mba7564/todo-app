const state = {
  user: null,
  tasks: [],
  scope: "all",
  sort: "due_asc",
  reminderSent: new Set(),
};

const els = {
  authView: document.getElementById("authView"),
  appView: document.getElementById("appView"),
  authForm: document.getElementById("authForm"),
  authMsg: document.getElementById("authMsg"),
  logoutBtn: document.getElementById("logoutBtn"),
  themeToggle: document.getElementById("themeToggle"),
  todayDate: document.getElementById("todayDate"),
  taskForm: document.getElementById("taskForm"),
  taskId: document.getElementById("taskId"),
  taskMsg: document.getElementById("taskMsg"),
  taskList: document.getElementById("taskList"),
  scopeFilter: document.getElementById("scopeFilter"),
  sortSelect: document.getElementById("sortSelect"),
  progressPct: document.getElementById("progressPct"),
  progressBar: document.getElementById("progressBar"),
  focusTitle: document.getElementById("focusTitle"),
  focusMeta: document.getElementById("focusMeta"),
  focusAvatar: document.getElementById("focusAvatar"),
  focusCta: document.getElementById("focusCta"),
  focusTimeBadge: document.getElementById("focusTimeBadge"),
  nextLink: document.getElementById("nextLink"),
  openTaskModal: document.getElementById("openTaskModal"),
  taskModal: document.getElementById("taskModal"),
  modalTitle: document.getElementById("modalTitle"),
  toast: document.getElementById("toast"),
};

const api = async (url, options = {}) => {
  const res = await fetch(url, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw data;
  return data;
};

const showToast = (msg) => {
  els.toast.textContent = msg;
  els.toast.classList.remove("hidden");
  clearTimeout(showToast.t);
  showToast.t = setTimeout(() => els.toast.classList.add("hidden"), 2400);
};

const formatDate = (d) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString() : "No due date");
const todayISO = () => new Date().toISOString().slice(0, 10);

const formatLongDate = () => {
  const now = new Date();
  return now.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
};

const dueClass = (task) => {
  if (!task.due_date || task.status === "done") return "";
  const due = new Date(`${task.due_date}T00:00:00`).getTime();
  const now = new Date(`${todayISO()}T00:00:00`).getTime();
  const diffDays = Math.floor((due - now) / 86400000);
  if (diffDays < 0) return "overdue";
  if (diffDays <= 1) return "due-soon";
  return "";
};

const statusLabel = (status) => {
  if (status === "in-progress") return "In Progress";
  if (status === "done") return "Done";
  return "To Do";
};

const statusCycle = (status) => {
  if (status === "todo") return "in-progress";
  if (status === "in-progress") return "done";
  return "todo";
};

const pickFocusTask = () => {
  const today = todayISO();
  return (
    state.tasks.find((t) => t.status !== "done" && t.priority === "high" && t.due_date === today) ||
    state.tasks.find((t) => t.status !== "done" && t.due_date === today) ||
    state.tasks.find((t) => t.status !== "done") ||
    null
  );
};

const renderDashboard = () => {
  const total = state.tasks.length;
  const done = state.tasks.filter((t) => t.status === "done").length;
  const pct = total ? Math.round((done / total) * 100) : 0;

  els.progressPct.textContent = `${pct}%`;
  els.progressBar.style.width = `${pct}%`;

  const focus = pickFocusTask();
  if (focus) {
    els.focusTitle.textContent = focus.title;
    els.focusMeta.textContent = focus.notes || "Stay focused and ship one meaningful task today.";
    const time = Number(focus.estimated_time || 120);
    const hours = Math.max(1, Math.round(time / 60));
    els.focusCta.querySelector(".cta-time").textContent = `${hours} hours`;
    els.focusTimeBadge.textContent = `${hours}h`;
    els.focusAvatar.textContent = focus.title.trim().slice(0, 1).toUpperCase() || "T";
  } else {
    els.focusTitle.textContent = "Study Typography Fundamentals";
    els.focusMeta.textContent = "Learn about font pairing, hierarchy, and readability. Complete the typography exercise in your design workbook.";
    els.focusCta.querySelector(".cta-time").textContent = "2 hours";
    els.focusTimeBadge.textContent = "2h";
    els.focusAvatar.textContent = "T";
  }

  const next = state.tasks.find((t) => t.status === "todo") || state.tasks.find((t) => t.status === "in-progress");
  els.nextLink.textContent = next ? next.title : "Create a Type Specimen Poster";

};

const taskHTML = (task) => {
  const tags = (task.tags || []).map((tag) => `<span class="tag">${tag}</span>`).join("");
  return `
    <article class="task-item ${dueClass(task)}">
      <div class="task-head">
        <p class="task-title">${task.title}</p>
        <span class="status-pill">${statusLabel(task.status)}</span>
      </div>
      ${task.notes ? `<p class="note">${task.notes}</p>` : ""}
      <p class="meta">${formatDate(task.due_date)} | ${task.priority} | ${task.estimated_time || 0} min</p>
      ${tags ? `<div class="tags">${tags}</div>` : ""}
      <div class="actions">
        <button class="pill-btn soft-btn" data-id="${task.id}" data-action="toggle">Toggle</button>
        <button class="pill-btn soft-btn" data-id="${task.id}" data-action="edit">Edit</button>
        <button class="pill-btn soft-btn" data-id="${task.id}" data-action="delete">Delete</button>
      </div>
    </article>
  `;
};

const renderTasks = () => {
  if (!state.tasks.length) {
    els.taskList.innerHTML = `<p class="mini-label">No tasks found for this filter.</p>`;
    return;
  }
  els.taskList.innerHTML = state.tasks.map(taskHTML).join("");
};

const fetchTasks = async () => {
  const params = new URLSearchParams({ scope: state.scope, sort: state.sort });
  const data = await api(`/api/tasks?${params.toString()}`);
  state.tasks = data.items;
  renderTasks();
  renderDashboard();
  runReminders();
};

const runReminders = () => {
  const now = todayISO();
  const dueSoon = state.tasks.filter((t) => t.status !== "done" && t.due_date && t.due_date <= now);
  for (const task of dueSoon) {
    const key = `${task.id}:${task.due_date}`;
    if (state.reminderSent.has(key)) continue;
    state.reminderSent.add(key);

    if ("Notification" in window && Notification.permission === "granted") {
      new Notification("Task reminder", { body: `${task.title} is due.` });
    } else {
      showToast(`Reminder: ${task.title} is due.`);
    }
  }
};

const setTheme = (theme) => {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("theme", theme);
};

const initTheme = () => {
  const saved = localStorage.getItem("theme");
  setTheme(saved || "light");
};

const resetTaskForm = () => {
  els.taskForm.reset();
  els.taskId.value = "";
  document.getElementById("priority").value = "medium";
  document.getElementById("status").value = "todo";
  els.modalTitle.textContent = "Add Task";
};

const openTaskModal = (task = null) => {
  els.taskMsg.textContent = "";
  els.taskModal.classList.remove("hidden");
  els.taskModal.setAttribute("aria-hidden", "false");
  if (!task) {
    resetTaskForm();
    return;
  }

  els.modalTitle.textContent = "Edit Task";
  els.taskId.value = String(task.id);
  document.getElementById("title").value = task.title || "";
  document.getElementById("notes").value = task.notes || "";
  document.getElementById("dueDate").value = task.due_date || "";
  document.getElementById("priority").value = task.priority || "medium";
  document.getElementById("tags").value = (task.tags || []).join(", ");
  document.getElementById("estimatedTime").value = task.estimated_time || "";
  document.getElementById("status").value = task.status || "todo";
};

const closeTaskModal = () => {
  els.taskModal.classList.add("hidden");
  els.taskModal.setAttribute("aria-hidden", "true");
  resetTaskForm();
};

const showApp = (user) => {
  state.user = user;
  document.body.classList.remove("auth-layout");
  document.body.classList.add("app-layout");
  els.authView.classList.add("hidden");
  els.appView.classList.remove("hidden");
  els.todayDate.textContent = formatLongDate();
  fetchTasks().catch(() => showToast("Unable to load tasks"));

  if ("Notification" in window && Notification.permission === "default") {
    Notification.requestPermission();
  }
};

const showAuth = () => {
  state.user = null;
  document.body.classList.remove("app-layout");
  document.body.classList.add("auth-layout");
  els.appView.classList.add("hidden");
  els.authView.classList.remove("hidden");
};

els.authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  els.authMsg.textContent = "";
  const action = e.submitter?.dataset?.action || "login";
  const endpoint = action === "register" ? "/register" : "/login";
  try {
    const user = await api(endpoint, {
      method: "POST",
      body: JSON.stringify({
        username: document.getElementById("username").value,
        password: document.getElementById("password").value,
      }),
    });
    showApp(user);
  } catch (err) {
    els.authMsg.textContent = err.error || "Authentication failed";
  }
});

els.logoutBtn.addEventListener("click", async () => {
  await api("/api/auth/logout", { method: "POST" }).catch(() => {});
  closeTaskModal();
  showAuth();
});

els.openTaskModal.addEventListener("click", () => openTaskModal());

document.querySelectorAll("[data-close-modal]").forEach((node) => {
  node.addEventListener("click", closeTaskModal);
});

els.taskForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  els.taskMsg.textContent = "";

  const payload = {
    title: document.getElementById("title").value,
    notes: document.getElementById("notes").value,
    due_date: document.getElementById("dueDate").value || null,
    priority: document.getElementById("priority").value,
    tags: document.getElementById("tags").value,
    estimated_time: Number(document.getElementById("estimatedTime").value || 0),
    status: document.getElementById("status").value,
  };

  const id = els.taskId.value;
  try {
    if (id) {
      await api(`/api/tasks/${id}`, { method: "PUT", body: JSON.stringify(payload) });
      showToast("Task updated");
    } else {
      await api("/api/tasks", { method: "POST", body: JSON.stringify(payload) });
      showToast("Task created");
    }

    closeTaskModal();
    fetchTasks();
  } catch (err) {
    els.taskMsg.textContent = err.errors ? Object.values(err.errors).join(" | ") : "Save failed";
  }
});

els.taskList.addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-id]");
  if (!btn) return;

  const id = btn.dataset.id;
  const action = btn.dataset.action;
  const task = state.tasks.find((t) => String(t.id) === id);
  if (!task) return;

  try {
    if (action === "delete") {
      await api(`/api/tasks/${id}`, { method: "DELETE" });
      showToast("Task deleted");
    }

    if (action === "toggle") {
      const next = statusCycle(task.status);
      await api(`/api/tasks/${id}`, { method: "PUT", body: JSON.stringify({ status: next }) });
      showToast(`Task moved to ${statusLabel(next)}`);
    }

    if (action === "edit") {
      openTaskModal(task);
      return;
    }

    fetchTasks();
  } catch {
    showToast("Task update failed");
  }
});

els.scopeFilter.addEventListener("change", () => {
  state.scope = els.scopeFilter.value;
  fetchTasks();
});

els.sortSelect.addEventListener("change", () => {
  state.sort = els.sortSelect.value;
  fetchTasks();
});

els.nextLink.addEventListener("click", () => {
  const next = state.tasks.find((t) => t.status === "todo") || state.tasks.find((t) => t.status === "in-progress");
  if (next) {
    openTaskModal(next);
  } else {
    openTaskModal();
  }
});

els.focusCta.addEventListener("click", () => {
  const focus = pickFocusTask();
  if (focus) {
    openTaskModal(focus);
  } else {
    openTaskModal();
  }
});

els.themeToggle.addEventListener("click", () => {
  const current = document.documentElement.getAttribute("data-theme");
  setTheme(current === "light" ? "dark" : "light");
});

const bootstrap = async () => {
  initTheme();
  try {
    const me = await api("/api/auth/me");
    showApp(me);
  } catch {
    showAuth();
  }
  setInterval(runReminders, 60000);
};

bootstrap();

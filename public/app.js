import { answerQuestion } from "./conversation.js";

const householdId = "local-household";
const state = { plan: null };
const $ = (selector) => document.querySelector(selector);
const e = {
  workspace: $(".workspace"), form: $("#composer"), goal: $("#goal"), viewer: $("#viewer"), members: $("#members"),
  due: $("#due"), constraints: $("#constraints"), transcript: $("#transcript"),
  content: $("#plan-content"), title: $("#plan-title"), status: $("#status"),
  planDue: $("#plan-due"), revision: $("#revision"), constraint: $("#constraint"),
  tasks: $("#tasks"), approval: $("#approval"), approvalCopy: $("#approval-copy"),
  approve: $("#approve"), questionForm: $("#question-form"), question: $("#question"), toast: $("#toast"),
};

const future = (days) => {
  const value = new Date();
  value.setDate(value.getDate() + days);
  return value.toISOString().slice(0, 10);
};
const date = (value) => new Intl.DateTimeFormat("en", {
  day: "numeric", month: "short", year: "numeric",
}).format(new Date(`${value}T12:00:00`));

function toast(text, error = false) {
  e.toast.textContent = text;
  e.toast.classList.toggle("error", error);
  e.toast.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { e.toast.hidden = true; }, 3200);
}

function message(speaker, text) {
  const article = document.createElement("article");
  const label = document.createElement("b");
  const paragraph = document.createElement("p");
  article.className = `message ${speaker === "Alexa+" ? "alexa" : "user"}`;
  label.textContent = speaker;
  paragraph.textContent = text;
  article.append(label, paragraph);
  e.transcript.append(article);
  e.transcript.scrollTop = e.transcript.scrollHeight;
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { "content-type": "application/json", ...(options.headers || {}) },
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || "Request failed");
  return payload;
}

function render(plan) {
  state.plan = plan;
  e.workspace.classList.add("has-plan");
  e.content.hidden = false;
  e.title.textContent = plan.goal;
  e.status.textContent = { draft: "Ready for review", approved: "Approved", completed: "Completed" }[plan.status] || plan.status;
  e.status.className = `chip ${plan.status}`;
  e.planDue.textContent = date(plan.dueDate);
  e.revision.textContent = `v${plan.revision}`;
  e.constraint.textContent = plan.constraints.length ? `Constraints: ${plan.constraints.join(" • ")}` : "No constraints added.";
  e.tasks.replaceChildren();

  plan.tasks.forEach((task, index) => {
    const item = document.createElement("li");
    const number = document.createElement("span");
    const details = document.createElement("div");
    const title = document.createElement("strong");
    const owner = document.createElement("em");
    const button = document.createElement("button");
    item.className = `task ${task.status === "completed" ? "done" : ""}`;
    number.textContent = String(index + 1).padStart(2, "0");
    title.textContent = task.title;
    owner.textContent = `${task.owner} • due ${date(task.dueDate)}`;
    details.append(title, owner);
    button.textContent = task.status === "completed" ? "Done" : "Complete";
    button.disabled = plan.status === "draft" || task.status === "completed";
    button.onclick = () => complete(task);
    item.append(number, details, button);
    e.tasks.append(item);
  });

  e.approve.hidden = plan.status !== "draft";
  e.approvalCopy.textContent = plan.status === "draft"
    ? "Review the assignments before approving this plan."
    : plan.status === "approved" ? "Approved in this browser preview. Tasks are active." : "Everything is complete.";
}

e.form.onsubmit = async (event) => {
  event.preventDefault();
  const members = e.members.value.split(",").map((value) => value.trim()).filter(Boolean);
  const input = {
    householdId, goal: e.goal.value.trim(), dueDate: e.due.value, members,
    constraints: e.constraints.value.split(/[;\n]+/).map((value) => value.trim()).filter(Boolean),
  };
  const submit = e.form.querySelector("button[type=submit]");
  message("You", `${input.goal} by ${date(input.dueDate)}. ${members.join(" and ")} can help.`);
  submit.disabled = true;
  try {
    const { plan } = await api("/api/preview/plans", { method: "POST", body: JSON.stringify(input) });
    render(plan);
    message("Alexa+", `I created ${plan.tasks.length} assignments. Review them before approving the plan.`);
    toast("Plan created and ready for review.");
  } catch (error) {
    message("Alexa+", error.message);
    toast(error.message, true);
  } finally {
    submit.disabled = false;
  }
};

e.approve.onclick = async () => {
  try {
    const approver = e.viewer.value.trim();
    if (!approver) return toast("Enter your name before approving.", true);
    const { plan } = await api(`/api/preview/plans/${state.plan.id}/approve`, {
      method: "POST", body: JSON.stringify({ approver, expectedRevision: state.plan.revision }),
    });
    render(plan);
    message("You", "Approve this plan.");
    message("Alexa+", "The plan is approved. I’ll update it as tasks are completed.");
    toast("Plan approved.");
  } catch (error) { toast(error.message, true); }
};

async function complete(task) {
  try {
    const { plan } = await api(`/api/preview/plans/${state.plan.id}/tasks/${task.id}/complete`, { method: "POST", body: "{}" });
    render(plan);
    message("You", `${task.title} is done.`);
    message("Alexa+", plan.status === "completed" ? "That completes the whole plan." : "Got it. I updated the shared plan.");
  } catch (error) { toast(error.message, true); }
}

e.questionForm.onsubmit = (event) => {
  event.preventDefault();
  const question = e.question.value.trim();
  if (!question) return toast("Type a question for Alexa+.", true);
  message("You", question);
  message("Alexa+", answerQuestion(state.plan, question, date, e.viewer.value.trim()));
  e.question.value = "";
};

$("#reset").onclick = () => {
  state.plan = null;
  e.workspace.classList.remove("has-plan");
  e.form.reset();
  e.due.value = future(10);
  e.content.hidden = true;
  e.question.value = "";
  e.title.textContent = "Plan overview";
  e.status.textContent = "Not started";
  e.status.className = "chip waiting";
  e.transcript.replaceChildren();
  message("Alexa+", "Describe your household goal, who can help, and when it needs to be completed.");
  e.goal.focus();
};

e.due.value = future(10);

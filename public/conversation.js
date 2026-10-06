const words = (value) => value
  .toLocaleLowerCase()
  .replace(/[^a-z0-9₹$]+/g, " ")
  .split(/\s+/)
  .filter((word) => word.length > 2);

const taskKeywords = (value) => new Set(words(value).filter((word) =>
  !["the", "and", "for", "with", "what", "when", "who", "does", "need", "task", "tasks"].includes(word),
));

function bestMatchingTask(tasks, question) {
  const questionWords = taskKeywords(question);
  let best;
  let bestScore = 0;
  for (const task of tasks) {
    const score = [...taskKeywords(task.title)].filter((word) => questionWords.has(word)).length;
    if (score > bestScore) {
      best = task;
      bestScore = score;
    }
  }
  return bestScore > 0 ? best : undefined;
}

function relevantTimingConstraint(constraints, question) {
  const timing = constraints.filter((constraint) =>
    /\b(before|after|time|quiet|noise|noisy|morning|afternoon|evening|night|am|pm)\b/i.test(constraint),
  );
  const questionWords = new Set([...taskKeywords(question.replace(/noisy/gi, "noise"))]
    .filter((word) => !["when", "complete", "finish", "work", "task", "tasks", "due"].includes(word)));
  const matched = timing.find((constraint) =>
    [...taskKeywords(constraint.replace(/noisy/gi, "noise"))].some((word) => questionWords.has(word)),
  );
  const hasTimingLanguage = /\b(time|noisy|noise|quiet|before|after|morning|afternoon|evening|night|am|pm)\b/i.test(question);
  return matched || (hasTimingLanguage ? timing[0] : undefined);
}

export function answerQuestion(plan, question, formatDate, viewerName = "") {
  if (!plan) return "Create a plan first, then ask me about its tasks, owners, dates, constraints, or progress.";

  const normalized = question.toLocaleLowerCase().trim();
  const open = plan.tasks.filter((task) => task.status !== "completed");
  const owners = [...new Set(plan.tasks.map((task) => task.owner))];
  const namedOwner = owners.find((owner) => normalized.includes(owner.toLocaleLowerCase()));
  const viewerOwner = owners.find((owner) => owner.toLocaleLowerCase() === viewerName.toLocaleLowerCase());
  const selected = namedOwner ? open.filter((task) => task.owner === namedOwner) : open;
  const timingConstraint = relevantTimingConstraint(plan.constraints, question);

  if (/\b(my tasks?|assigned to me|what (?:do|should) i (?:do|complete|start))\b/.test(normalized)) {
    if (!viewerName) {
      return `I don’t know which household member you are in this preview. Ask using a name, for example: “What does ${owners[0] || "a household member"} need to do?”`;
    }
    const viewerTasks = viewerOwner ? open.filter((task) => task.owner === viewerOwner) : [];
    return viewerTasks.length
      ? `${viewerOwner} has ${viewerTasks.length} open task${viewerTasks.length === 1 ? "" : "s"}: ${viewerTasks.map((task) => task.title).join("; ")}.`
      : `${viewerName} has no open tasks in this plan.`;
  }

  if (namedOwner && /\b(when|due|deadline|date)\b/.test(normalized)) {
    return selected.length
      ? `${namedOwner}’s open tasks are: ${selected.map((task) => `${task.title}, due ${formatDate(task.dueDate)}`).join("; ")}.`
      : `${namedOwner} has no open tasks in this plan.`;
  }
  if (timingConstraint && /\b(when|time|noisy|noise|quiet|before|after|morning|afternoon|evening|night|am|pm)\b/.test(normalized)) {
    const relatedTask = bestMatchingTask(open, question)
      || open.find((task) => /schedule|time|noise|quiet/i.test(task.title));
    return relatedTask
      ? `The requirement is: ${timingConstraint}. The related task is due ${formatDate(relatedTask.dueDate)}.`
      : `The requirement is: ${timingConstraint}.`;
  }
  if (namedOwner) {
    return selected.length
      ? `${namedOwner} has ${selected.length} open task${selected.length === 1 ? "" : "s"}: ${selected.map((task) => task.title).join("; ")}.`
      : `${namedOwner} has no open tasks in this plan.`;
  }
  const mentionedTask = bestMatchingTask(open, question);
  if (mentionedTask && /\b(when|due|deadline|date)\b/.test(normalized)) {
    return `“${mentionedTask.title}” is assigned to ${mentionedTask.owner} and due ${formatDate(mentionedTask.dueDate)}.`;
  }
  if (/\b(progress|status|completed|done|how many)\b/.test(normalized)) {
    const completed = plan.tasks.length - open.length;
    return `${completed} of ${plan.tasks.length} tasks are complete. The plan is ${plan.status}.`;
  }
  if (/\b(when|due|deadline|next|first|start)\b/.test(normalized)) {
    const next = [...open].sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
    return next
      ? `The next task is “${next.title},” assigned to ${next.owner} and due ${formatDate(next.dueDate)}. The final plan deadline is ${formatDate(plan.dueDate)}.`
      : "There are no open tasks.";
  }
  if (/\b(budget|cost|spend|price)\b/.test(normalized)) {
    const budget = plan.constraints.filter((constraint) => /budget|cost|spend|₹|\$|inr|usd/i.test(constraint));
    return budget.length ? `The budget requirement is: ${budget.join("; ")}.` : "This plan has no recorded budget.";
  }
  if (/\b(constraints?|limits?|requirements?)\b/.test(normalized)) {
    return plan.constraints.length ? `The plan constraints are: ${plan.constraints.join("; ")}.` : "This plan has no recorded constraints.";
  }

  const referencedTask = bestMatchingTask(plan.tasks, question);
  if (referencedTask && /\b(who|which person|responsible|handling|assigned)\b/.test(normalized)) {
    return `${referencedTask.owner} is responsible for “${referencedTask.title},” due ${formatDate(referencedTask.dueDate)}.`;
  }

  if (/\b(who|everyone|all|left|remaining|open|pending|tasks?)\b/.test(normalized)) {
    return open.length
      ? `${open.length} tasks remain: ${open.map((task) => `${task.title} — ${task.owner}`).join("; ")}.`
      : "There are no open tasks.";
  }
  return `I can answer questions such as “What does ${owners[0] || "a household member"} need to do?”, “What’s left?”, “When is the next task due?”, or “What’s the progress?”`;
}

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { answerQuestion } from "../public/conversation.js";

const formatDate = (value) => value;
const plan = {
  id: "plan-1",
  goal: "Prepare for arrival of my grandparents",
  dueDate: "2026-10-11",
  status: "approved",
  constraints: ["Finish noisy work before 7 PM", "Keep spending under ₹5,000"],
  tasks: [
    { id: "1", title: "Prepare the guest room and fresh linens", owner: "Jim", dueDate: "2026-10-03", status: "completed" },
    { id: "2", title: "Purchase groceries for planned meals", owner: "Priya", dueDate: "2026-10-05", status: "pending" },
    { id: "3", title: "Clean the kitchen and shared spaces", owner: "Jim", dueDate: "2026-10-07", status: "pending" },
    { id: "4", title: "Schedule noisy cleaning within the stated time limits", owner: "Priya", dueDate: "2026-10-09", status: "pending" },
  ],
};

describe("conversation simulations", () => {
  const cases = [
    ["when should i complete the noisy work?", /Finish noisy work before 7 PM.*2026-10-09/i],
    ["What does Jim need to do?", /Jim has 1 open task.*Clean the kitchen/i],
    ["When are Jim's tasks due?", /Jim’s open tasks.*2026-10-07/i],
    ["What's left?", /3 tasks remain/i],
    ["What is the progress?", /1 of 4 tasks are complete.*approved/i],
    ["What is the budget?", /Keep spending under ₹5,000/i],
    ["When is the next task due?", /Purchase groceries.*Priya.*2026-10-05/i],
    ["Who is handling groceries?", /Priya is responsible.*Purchase groceries.*2026-10-05/i],
    ["Tell me something unrelated", /I can answer questions such as/i],
  ];

  for (const [question, expected] of cases) {
    it(`answers: ${question}`, () => {
      assert.match(answerQuestion(plan, question, formatDate), expected);
    });
  }

  it("does not invent the identity behind first-person questions", () => {
    const response = answerQuestion(plan, "What are my tasks?", formatDate);
    assert.match(response, /don’t know which household member you are/i);
    assert.doesNotMatch(response, /Jim has|Priya has/i);
  });

  it("uses the explicit preview identity for first-person questions", () => {
    assert.match(answerQuestion(plan, "What are my tasks?", formatDate, "Jim"), /Jim has 1 open task.*Clean the kitchen/i);
  });

  it("explains that a plan must exist before questions can be answered", () => {
    assert.match(answerQuestion(null, "What's left?", formatDate), /Create a plan first/i);
  });

  it("reports when a named person has no open work", () => {
    const finishedJim = {
      ...plan,
      tasks: plan.tasks.map((task) => task.owner === "Jim" ? { ...task, status: "completed" } : task),
    };
    assert.equal(answerQuestion(finishedJim, "What does Jim need to do?", formatDate), "Jim has no open tasks in this plan.");
  });

  it("reports that every task is closed", () => {
    const complete = { ...plan, status: "completed", tasks: plan.tasks.map((task) => ({ ...task, status: "completed" })) };
    assert.equal(answerQuestion(complete, "What's left?", formatDate), "There are no open tasks.");
    assert.match(answerQuestion(complete, "What's the progress?", formatDate), /4 of 4 tasks are complete.*completed/i);
  });

  it("distinguishes multiple timing constraints by subject", () => {
    const multiple = { ...plan, constraints: ["Vacuum after 9 AM", "Finish noisy work before 7 PM"] };
    assert.match(answerQuestion(multiple, "When can I vacuum?", formatDate), /Vacuum after 9 AM/i);
    assert.match(answerQuestion(multiple, "When is noisy work due?", formatDate), /Finish noisy work before 7 PM/i);
  });

  it("answers the due date for the task named in the question", () => {
    assert.match(answerQuestion(plan, "When should I clean the kitchen?", formatDate), /Clean the kitchen.*2026-10-07/i);
  });

  it("handles plans without constraints", () => {
    assert.equal(answerQuestion({ ...plan, constraints: [] }, "What are the constraints?", formatDate), "This plan has no recorded constraints.");
    assert.equal(answerQuestion({ ...plan, constraints: [] }, "What is the budget?", formatDate), "This plan has no recorded budget.");
  });
});

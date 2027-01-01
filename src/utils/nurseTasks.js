const PRIORITY = { Urgent: 0, High: 1 };
const rank = (task) => PRIORITY[task.details?.priority] ?? 2;

/** Tasks given before this change saved only a clock time, such as "09:00", with no day. */
const dueAt = (task) => {
  const time = /^\d{2}:\d{2}$/.test(task.dueTime || '') ? NaN : Date.parse(task.dueTime);
  return Number.isNaN(time) ? null : time;
};

export const isOverdue = (task, now) => !task.completed && dueAt(task) !== null && dueAt(task) < now;

/** Urgent first, then what is due soonest. */
export const sortOpenTasks = (tasks) =>
  [...tasks].sort((a, b) =>
    rank(a) - rank(b)
    || (dueAt(a) ?? Infinity) - (dueAt(b) ?? Infinity) || new Date(a.createdAt) - new Date(b.createdAt));

/** Open tasks for this nurse or for any nurse, open ones given to a named colleague, and finished ones. */
export const groupTasks = (tasks, { isNurse, userId }) => {
  const open = sortOpenTasks(tasks.filter((task) => !task.completed));
  const isForMe = (task) => !isNurse || !task.assignedToUser || task.assignedToUser.id === userId;
  return {
    open: open.filter(isForMe),
    others: open.filter((task) => !isForMe(task)),
    done: tasks
      .filter((task) => task.completed)
      .sort((a, b) => String(b.details?.completedAt || b.createdAt).localeCompare(String(a.details?.completedAt || a.createdAt))),
  };
};

export const taskPersonName = (task) =>
  [(task.dependant || task.patient)?.firstName, (task.dependant || task.patient)?.lastName].filter(Boolean).join(' ');

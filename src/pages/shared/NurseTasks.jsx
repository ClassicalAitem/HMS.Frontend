import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { LuCheck, LuClock, LuPlus, LuTrash2, LuUndo2, LuUser } from 'react-icons/lu';
import RoleBasedLayout from '@/layouts/RoleBasedLayout';
import Dialog from '@/components/common/Dialog';
import PatientTagSelector from '@/components/chat/PatientTagSelector';
import { PageIntro } from '@/components/common/shell/PageParts';
import { useNotifications } from '@/contexts/NotificationContext';
import { createTask, getNurses, getTasks, removeTask, setTaskDone } from '@/services/api/taskAPI';
import { useAppSelector } from '@/store/hooks';
import { groupTasks, isOverdue, taskPersonName } from '@/utils/nurseTasks';
import { normalizeRole } from '@/utils/rolePaths';
import { fromLagosInput, lagosDayAndTime, toLagosInput } from '@/utils/shiftTimes';

const CATEGORIES = ['General care', 'Medication', 'Observation', 'Sample collection', 'Wound care', 'Ward Round'];
const SURGICAL_CATEGORIES = ['Pre-Operative', 'Theatre Prep', 'Intra-Operative', 'Post-Operative', 'Ward Round'];
const PRIORITY_BADGE = { Urgent: 'badge-error text-white', High: 'badge-warning' };

// Older tasks saved these times as plain words
const readable = (value) => (Number.isNaN(Date.parse(value)) ? value : lagosDayAndTime(value));
const nameOf = (person) => [person?.firstName, person?.lastName].filter(Boolean).join(' ');

const GiveTaskDialog = ({ isSurgeon, onClose, onGiven }) => {
  const categories = isSurgeon ? SURGICAL_CATEGORIES : CATEGORIES;
  const [nurses, setNurses] = useState([]);
  const [patient, setPatient] = useState(null);
  const [form, setForm] = useState({ title: '', nurseId: '', category: categories[0], priority: 'Normal', due: '' });
  const [saving, setSaving] = useState(false);
  const change = (field) => (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }));

  useEffect(() => {
    getNurses().then(setNurses).catch(() => toast.error('The list of nurses could not be loaded. You can still give it to all nurses.'));
  }, []);

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      await createTask({
        title: form.title.trim(),
        taskType: isSurgeon ? 'SURGICAL' : 'GENERAL',
        assignedToUserId: form.nurseId || undefined,
        patientId: patient?.type === 'patient' ? patient.id : undefined,
        dependantId: patient?.type === 'dependant' ? patient.id : undefined,
        dueTime: form.due ? fromLagosInput(form.due).toISOString() : undefined,
        details: { category: form.category, priority: form.priority },
      });
      toast.success(form.nurseId ? 'Task given. The nurse has been told.' : 'Task given. The nurses have been told.');
      onGiven();
    } catch {
      setSaving(false); // The reason is already shown, and what was typed stays.
    }
  };

  return (
    <Dialog
      title="Give a task"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" form="give-task" className="btn btn-primary" disabled={saving || !form.title.trim()}>
            {saving ? 'Giving task...' : 'Give task'}
          </button>
        </>
      }
    >
      <form id="give-task" onSubmit={save} className="space-y-4">
        <label className="block space-y-1">
          <span className="text-sm font-medium">What needs to be done</span>
          <textarea
            required
            autoFocus
            rows={3}
            maxLength={255}
            className="textarea textarea-bordered w-full"
            placeholder="Check blood pressure every hour until morning"
            value={form.title}
            onChange={change('title')}
          />
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-medium">Who should do it</span>
          <select className="select select-bordered w-full" value={form.nurseId} onChange={change('nurseId')}>
            <option value="">Any nurse</option>
            {nurses.map((nurse) => <option key={nurse.id} value={nurse.id}>{nurse.name}</option>)}
          </select>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="text-sm font-medium">Type</span>
            <select className="select select-bordered w-full" value={form.category} onChange={change('category')}>
              {categories.map((category) => <option key={category}>{category}</option>)}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-medium">Priority</span>
            <select className="select select-bordered w-full" value={form.priority} onChange={change('priority')}>
              {['Normal', 'High', 'Urgent'].map((priority) => <option key={priority}>{priority}</option>)}
            </select>
          </label>
        </div>
        <label className="block space-y-1">
          <span className="text-sm font-medium">Finish by (optional)</span>
          <input
            type="datetime-local"
            className="input input-bordered w-full"
            min={toLagosInput(new Date())}
            value={form.due}
            onChange={change('due')}
          />
        </label>
        <div className="space-y-1">
          <p className="text-sm font-medium">Patient (optional)</p>
          <PatientTagSelector selectedPatient={patient} onSelectPatient={setPatient} label="Choose a patient" />
        </div>
      </form>
    </Dialog>
  );
};

const TaskRow = ({ task, now, userId, busy, onDone, onUndo, onRemove }) => {
  const person = taskPersonName(task);
  const late = isOverdue(task, now);
  const priority = task.details?.priority;
  const nurse = task.assignedToUser;
  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-1.5">
        <p className={`break-words font-medium ${task.completed ? 'text-base-content/60 line-through' : ''}`}>{task.title}</p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-base-content/70">
          {!task.completed && PRIORITY_BADGE[priority] && <span className={`badge badge-sm ${PRIORITY_BADGE[priority]}`}>{priority}</span>}
          {person && (
            <span className="inline-flex items-center gap-1 capitalize">
              <LuUser className="h-3.5 w-3.5" />{person}{task.patient?.hospitalId ? `, ${task.patient.hospitalId}` : ''}
            </span>
          )}
          {task.dueTime && !task.completed && (
            <span className={`inline-flex items-center gap-1 ${late ? 'font-semibold text-error' : ''}`}>
              <LuClock className="h-3.5 w-3.5" />{late ? 'Late, was due' : 'Due'} {readable(task.dueTime)}
            </span>
          )}
          {task.details?.category && <span>{task.details.category}</span>}
        </div>
        <p className="text-xs text-base-content/60">
          {task.completed
            ? `Done${task.details?.completedBy ? ` by ${task.details.completedBy}` : ''}${task.details?.completedAt ? `, ${readable(task.details.completedAt)}` : ''}`
            : `For ${!nurse ? 'any nurse' : nurse.id === userId ? 'you' : nameOf(nurse)}. Given${task.createdByUser ? ` by ${task.createdByUser.id === userId ? 'you' : nameOf(task.createdByUser)}` : ''}, ${lagosDayAndTime(task.createdAt)}`}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {task.canRemove && (
          <button type="button" className="btn btn-ghost btn-sm text-error" disabled={busy} onClick={onRemove}>
            <LuTrash2 className="h-4 w-4" /> Remove
          </button>
        )}
        {onDone && !task.completed && (
          <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={onDone}>
            <LuCheck className="h-4 w-4" /> Mark done
          </button>
        )}
        {task.canUndo && (
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={onUndo}>
            <LuUndo2 className="h-4 w-4" /> Not done
          </button>
        )}
      </div>
    </li>
  );
};

const EMPTY = {
  open: { nurse: 'Nothing to do right now. New tasks will appear here on their own.', giver: 'No open tasks. Use Give a task to send one to the nurses.' },
  others: { nurse: 'No open tasks for other nurses.' },
  done: { nurse: 'No task was finished in the last 7 days.', giver: 'No task was finished in the last 7 days.' },
};

/** One page for both sides: whoever gives the nurses tasks, and the nurses who do them. */
const NurseTasks = () => {
  const { user } = useAppSelector((state) => state.auth);
  const { taskUpdate } = useNotifications();
  const role = normalizeRole(user);
  const isNurse = role === 'nurse';
  const userId = user?.id || user?._id;

  const [tasks, setTasks] = useState(null);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState('open');
  const [giving, setGiving] = useState(false);
  const [removing, setRemoving] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(() => {
    setFailed(false);
    return getTasks().then(setTasks).catch(() => setFailed(true));
  }, []);
  // Again whenever a task is given, finished or removed
  useEffect(() => {
    load();
  }, [load, taskUpdate]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const change = async (task, work, message) => {
    setBusyId(task.id);
    try {
      await work();
      toast.success(message);
    } catch {
      // Already shown. Loading again shows what changed in the meantime.
    }
    await load();
    setBusyId(null);
  };

  const groups = groupTasks(tasks || [], { isNurse, userId });
  const tabs = [
    ['open', isNurse ? 'To do' : 'Waiting'],
    ...(isNurse ? [['others', 'Other nurses']] : []),
    ['done', 'Done'],
  ];
  const shown = groups[tab];

  return (
    <RoleBasedLayout>
      <div className="space-y-5">
        <PageIntro
          title={isNurse ? 'Assigned tasks' : 'Nurse tasks'}
          subtitle={isNurse ? 'What doctors and colleagues asked the nurses to do' : 'Ask the nurses to do something, and see when it is done'}
          actions={
            <button type="button" className={`btn ${isNurse ? 'btn-outline btn-primary' : 'btn-primary'}`} onClick={() => setGiving(true)}>
              <LuPlus className="h-4 w-4" /> Give a task
            </button>
          }
        />
        <div role="tablist" className="tabs tabs-boxed w-fit bg-base-100">
          {tabs.map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} className={`tab ${tab === key ? 'tab-active' : ''}`} onClick={() => setTab(key)}>
              {label}{tasks && ` (${groups[key].length})`}
            </button>
          ))}
        </div>
        {failed && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-error/40 bg-base-100 p-4">
            <p className="text-sm font-medium">{tasks ? 'The newest tasks could not be loaded, so this list may be old.' : 'Tasks could not be loaded.'}</p>
            <button type="button" className="btn btn-primary btn-sm" onClick={load}>Try again</button>
          </div>
        )}
        {!tasks ? (
          !failed && <div className="skeleton h-64 w-full rounded-2xl" />
        ) : shown.length === 0 ? (
          <p className="rounded-2xl border border-base-300 bg-base-100 p-8 text-center text-sm text-base-content/65">{EMPTY[tab][isNurse ? 'nurse' : 'giver']}</p>
        ) : (
          <ul className="divide-y divide-base-300 rounded-2xl border border-base-300 bg-base-100">
            {shown.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                now={now}
                userId={userId}
                busy={busyId === task.id}
                onDone={isNurse ? () => change(task, () => setTaskDone(task.id, true), 'Task done') : null}
                onUndo={() => change(task, () => setTaskDone(task.id, false), 'Task opened again')}
                onRemove={() => setRemoving(task)}
              />
            ))}
          </ul>
        )}
        {role === 'surgeon' && (
          <p className="text-sm text-base-content/65">
            Theatre safety: count swabs and instruments twice with the scrub nurse before closing the wound.
          </p>
        )}
      </div>

      {giving && <GiveTaskDialog isSurgeon={role === 'surgeon'} onClose={() => setGiving(false)} onGiven={() => { setGiving(false); load(); }} />}
      {removing && (
        <Dialog
          title="Remove this task?"
          subtitle="The nurses will no longer see it."
          size="sm"
          dismissible
          onClose={() => setRemoving(null)}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setRemoving(null)}>Keep it</button>
              <button
                type="button"
                className="btn btn-error text-white"
                onClick={() => {
                  change(removing, () => removeTask(removing.id), 'Task removed');
                  setRemoving(null);
                }}
              >
                Remove
              </button>
            </>
          }
        >
          <p className="break-words text-sm">{removing.title}</p>
        </Dialog>
      )}
    </RoleBasedLayout>
  );
};

export default NurseTasks;

import test from 'node:test';
import assert from 'node:assert/strict';
import { groupTasks, isOverdue } from './nurseTasks.js';

const at = (hour) => `2027-01-01T${hour}:00:00.000Z`;
const tasks = [
  { id: 'late', dueTime: at('12'), createdAt: at('01') },
  { id: 'soon', dueTime: at('10'), createdAt: at('02') },
  { id: 'urgent', details: { priority: 'Urgent' }, createdAt: at('03') },
  { id: 'old', dueTime: '09:00', createdAt: at('00') },
  { id: 'mine', assignedToUser: { id: 'n1' }, createdAt: at('04') },
  { id: 'theirs', assignedToUser: { id: 'n2' }, createdAt: at('05') },
  { id: 'done1', completed: true, details: { completedAt: at('06') }, createdAt: at('01') },
  { id: 'done2', completed: true, details: { completedAt: at('07') }, createdAt: at('01') },
];
const ids = (list) => list.map((task) => task.id);

test('a nurse sees their own and shared tasks first, urgent on top', () => {
  const groups = groupTasks(tasks, { isNurse: true, userId: 'n1' });
  assert.deepEqual(ids(groups.open), ['urgent', 'soon', 'late', 'old', 'mine']);
  assert.deepEqual(ids(groups.others), ['theirs']);
  assert.deepEqual(ids(groups.done), ['done2', 'done1']);
});

test('whoever gave the tasks sees them all together', () => {
  const groups = groupTasks(tasks, { isNurse: false, userId: 'd1' });
  assert.equal(groups.open.length, 6);
  assert.equal(groups.others.length, 0);
});

test('only an open task with a real date can be late', () => {
  const now = Date.parse(at('11'));
  assert.equal(isOverdue(tasks[1], now), true);
  assert.equal(isOverdue(tasks[0], now), false);
  assert.equal(isOverdue(tasks[3], now), false);
  assert.equal(isOverdue({ ...tasks[1], completed: true }, now), false);
});

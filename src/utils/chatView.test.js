import test from "node:test";
import assert from "node:assert/strict";
import {
  continuesPrevious,
  describeConversation,
  formatDay,
  formatListTime,
  formatTime,
  matchesChatSearch,
  readableRole,
} from "./chatView.js";

const now = new Date(2026, 11, 23, 12, 0);

test("dates in the chat list", () => {
  const today = new Date(2026, 11, 23, 9, 5);
  assert.equal(formatDay(today, now), "Today");
  assert.equal(formatListTime(today, now), formatTime(today));
  assert.equal(formatListTime(new Date(2026, 11, 22, 23, 0), now), "Yesterday");
  assert.match(formatListTime(new Date(2026, 11, 1), now), /1/);
  assert.equal(formatListTime("not a date", now), "");
  assert.equal(formatListTime(null, now), "");
});

test("a name is only hidden for quick follow-up messages of the same kind", () => {
  const first = { senderId: "a", createdAt: "2026-12-23T10:00:00Z" };
  assert.equal(continuesPrevious(null, first), false);
  assert.equal(continuesPrevious(first, { senderId: "a", createdAt: "2026-12-23T10:02:00Z" }), true);
  assert.equal(continuesPrevious(first, { senderId: "b", createdAt: "2026-12-23T10:02:00Z" }), false);
  assert.equal(continuesPrevious(first, { senderId: "a", createdAt: "2026-12-23T10:06:00Z" }), false);
  assert.equal(
    continuesPrevious(first, { senderId: "a", messageType: "urgent", createdAt: "2026-12-23T10:01:00Z" }),
    false
  );
});

test("chat descriptions", () => {
  assert.equal(readableRole("medical-laboratory"), "Medical laboratory");
  assert.equal(describeConversation({ type: "direct" }, "nurse"), "Direct message");
  assert.equal(
    describeConversation({ type: "role_group", targetRole: "doctor" }, "nurse"),
    "For emergencies between doctors and nurses"
  );
  assert.equal(describeConversation({ type: "role_group", targetRole: "nurse" }, "nurse"), "Department chat");
});

test("chat search skips deleted messages and empty searches", () => {
  assert.equal(matchesChatSearch({ content: "Blood pressure" }, "blood "), true);
  assert.equal(matchesChatSearch({ content: "Blood", isDeleted: true }, "blood"), false);
  assert.equal(matchesChatSearch({ content: "Blood" }, "  "), false);
});

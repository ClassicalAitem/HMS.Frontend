import test from "node:test";
import assert from "node:assert/strict";
import {
  belongsToSubject,
  billMatches,
  receiptMatches,
  summariseBill,
  toList,
  totalBills,
} from "./patientBills.js";

const bill = (extra) => ({
  id: "b1",
  totalAmount: 1000,
  outstandingBill: 1000,
  itemDetails: [{ description: "Malaria test", quantity: 2, price: 500 }],
  ...extra,
});

test("a bill is outstanding, partly paid or paid", () => {
  assert.equal(summariseBill(bill()).status, "Outstanding");

  const part = summariseBill(bill({ outstandingBill: 400 }), [{ billingId: "b1", status: "paid", amountPaid: "600.00" }]);
  assert.deepEqual([part.status, part.paid, part.outstanding], ["Partly paid", 600, 400]);

  const cleared = summariseBill(bill({ isCleared: true }));
  assert.deepEqual([cleared.status, cleared.paid, cleared.outstanding], ["Paid", 1000, 0]);
  assert.equal(cleared.items[0].status, "Paid");
});

test("reversed receipts and other bills' receipts are not counted as payment", () => {
  const receipts = [
    { billingId: "b1", status: "reversed", amountPaid: 1000 },
    { billingId: "b2", status: "paid", amountPaid: 1000 },
  ];
  const summary = summariseBill(bill(), receipts);
  assert.equal(summary.paid, 0);
  assert.equal(summary.receipts.length, 1);
});

test("item totals fall back to price times quantity, and HMO items show as covered", () => {
  const summary = summariseBill(bill({ itemDetails: [{ service: "Scan", price: 300, quantity: 3, hmoStatus: "approved" }] }));
  assert.deepEqual([summary.items[0].total, summary.items[0].status], [900, "Covered"]);
});

test("totals add up across bills", () => {
  assert.deepEqual(totalBills([summariseBill(bill()), summariseBill(bill({ isCleared: true }))]), {
    billed: 2000,
    paid: 1000,
    outstanding: 1000,
  });
});

test("guardian and dependant records stay apart", () => {
  assert.equal(belongsToSubject({ dependantId: "d1" }, "d1"), true);
  assert.equal(belongsToSubject({ billing: { dependantId: "d1" } }, null), false);
  assert.equal(belongsToSubject({ dependantId: null }, null), true);
  assert.equal(belongsToSubject({}, "d1"), false);
});

test("searching and unwrapping lists", () => {
  assert.equal(billMatches(summariseBill(bill()), "malaria"), true);
  assert.equal(billMatches(summariseBill(bill()), "x-ray"), false);
  assert.equal(receiptMatches({ reference: "KOLAK-22", billing: bill() }, "kolak-2"), true);
  assert.equal(toList({ data: { data: [1, 2] } }).length, 2);
  assert.equal(toList({ data: { data: { receipts: [1] } } }, "receipts").length, 1);
});

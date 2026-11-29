import assert from "node:assert/strict";
import test from "node:test";
import { validateProblemInput } from "../server/problem-validation.js";

test("problem validation accepts subjects exposed by the AcadLink dashboard", () => {
  for (const subject of ["JavaScript", "React", "Data Structures"]) {
    assert.equal(
      validateProblemInput({
        title: "A question",
        description: "Some context",
        subject,
      }).subject,
      subject,
    );
  }
});

test("problem validation still rejects unsupported subjects", () => {
  assert.throws(() => validateProblemInput({
    title: "A question",
    description: "Some context",
    subject: "Unlisted subject",
  }), /Choose a valid subject/);
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_INVITATION_TTL_DAYS,
  PERSONAL_CODE_ALPHABET,
  formatPersonalSmsMessage,
  formatSchoolCodeNotice,
  getInvitationStatusMeta,
  normalizeSchoolCode,
  suggestNextSlotLabel,
  summarizeChildFamilyAccess,
  validateInvitationTtlDays,
  validateSchoolCode,
  validateSlotLabel,
} from "../src/lib/family-codes.ts";

test("normalizeSchoolCode trims whitespace and uppercases", () => {
  assert.equal(normalizeSchoolCode("  ceip-sol-26 "), "CEIP-SOL-26");
  assert.equal(normalizeSchoolCode("sol26"), "SOL26");
});

test("validateSchoolCode accepts valid codes and rejects malformed ones", () => {
  assert.equal(validateSchoolCode("CEIP-SOL-26"), null);
  assert.equal(validateSchoolCode("sol26"), null);
  assert.notEqual(validateSchoolCode(""), null);
  assert.notEqual(validateSchoolCode("ABC"), null);
  assert.notEqual(validateSchoolCode("CEIP--SOL"), null);
  assert.notEqual(validateSchoolCode("-CEIP-SOL"), null);
  assert.notEqual(validateSchoolCode("CEIP SOL 26"), null);
  assert.notEqual(validateSchoolCode("A".repeat(33)), null);
});

test("validateInvitationTtlDays enforces 7-30 days inclusive", () => {
  assert.equal(DEFAULT_INVITATION_TTL_DAYS, 14);
  assert.equal(validateInvitationTtlDays(7), null);
  assert.equal(validateInvitationTtlDays(14), null);
  assert.equal(validateInvitationTtlDays(30), null);
  assert.notEqual(validateInvitationTtlDays(6), null);
  assert.notEqual(validateInvitationTtlDays(31), null);
  assert.notEqual(validateInvitationTtlDays(14.5), null);
});

test("validateSlotLabel enforces non-empty 1..40 char labels", () => {
  assert.equal(validateSlotLabel("Tutor 1"), null);
  assert.notEqual(validateSlotLabel("   "), null);
  assert.notEqual(validateSlotLabel("A".repeat(41)), null);
});

test("suggestNextSlotLabel picks Tutor 1 then Tutor 2 then Tutor 3", () => {
  assert.equal(suggestNextSlotLabel([]), "Tutor 1");
  assert.equal(suggestNextSlotLabel([{ slot_label: "Tutor 1" }]), "Tutor 2");
  assert.equal(
    suggestNextSlotLabel([{ slot_label: "tutor 1" }, { slot_label: "Tutor 2" }]),
    "Tutor 3",
  );
});

test("PERSONAL_CODE_ALPHABET excludes ambiguous characters 0, O, 1, I, L", () => {
  for (const ch of ["0", "O", "1", "I", "L"]) {
    assert.equal(PERSONAL_CODE_ALPHABET.includes(ch), false);
  }
  assert.equal(PERSONAL_CODE_ALPHABET.length, 31);
});

test("channel-separated message formatters never mix school code and personal code", () => {
  const sms = formatPersonalSmsMessage({
    childFirstName: "Lucía",
    slotLabel: "Tutor 1",
    personalCode: "K7M3P9W2XH",
    expiresAt: "2026-12-20T12:00:00.000Z",
  });
  assert.match(sms, /K7M3P9W2XH/);
  assert.match(sms, /Lucía/);
  assert.match(sms, /por separado/);
  assert.doesNotMatch(sms, /CEIP-SOL-26/);

  const notice = formatSchoolCodeNotice({
    schoolName: "CEIP El Sol",
    schoolCode: "CEIP-SOL-26",
  });
  assert.match(notice, /CEIP-SOL-26/);
  assert.match(notice, /CEIP El Sol/);
  assert.match(notice, /por separado/);
});

test("getInvitationStatusMeta distinguishes consumed vs consumed-then-revoked links", () => {
  assert.deepEqual(getInvitationStatusMeta("pending"), {
    label: "Pendiente",
    variant: "info",
  });
  assert.deepEqual(getInvitationStatusMeta("consumed", null), {
    label: "Canjeado",
    variant: "success",
  });
  assert.deepEqual(
    getInvitationStatusMeta("consumed", "2026-12-06T12:00:00.000Z"),
    {
      label: "Canjeado · acceso revocado",
      variant: "error",
    },
  );
  assert.deepEqual(getInvitationStatusMeta("revoked"), {
    label: "Revocado",
    variant: "error",
  });
  assert.deepEqual(getInvitationStatusMeta("expired"), {
    label: "Caducado",
    variant: "default",
  });
});

test("summarizeChildFamilyAccess formats compact row counts", () => {
  assert.equal(summarizeChildFamilyAccess(undefined), "Sin accesos");
  assert.equal(
    summarizeChildFamilyAccess({
      child_id: "c1",
      linked_parents_count: 1,
      pending_invitations_count: 0,
      consumed_invitations_count: 1,
    }),
    "1 vinculada",
  );
  assert.equal(
    summarizeChildFamilyAccess({
      child_id: "c1",
      linked_parents_count: 2,
      pending_invitations_count: 1,
      consumed_invitations_count: 2,
    }),
    "2 vinculadas · 1 pendiente",
  );
});

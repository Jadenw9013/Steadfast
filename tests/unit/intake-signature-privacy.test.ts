import { describe, expect, it, vi } from "vitest";
vi.mock("@/lib/queries/signature", () => ({
  getCoachingRequestByToken: async () => ({
    formsTokenExpiresAt: new Date("2099-01-01"),
    consultationStage: "FORMS_SENT",
    prospectName: "Synthetic prospect",
    prospectId: null,
    coachProfile: { user: { firstName: "Synthetic", lastName: "Coach" } },
    formSubmission: { answers: { goal: "Public goal", _coachNotes: "PRIVATE_COACH_NOTE" } },
  }),
}));
vi.mock("@/app/onboarding/sign/[token]/signature-page", () => ({ SignaturePage: () => null }));
import SignRoute from "@/app/onboarding/sign/[token]/page";

describe("signature client props", () => {
  it("does not serialize private coach notes into the client component", async () => {
    const result = await SignRoute({ params: Promise.resolve({ token: "synthetic-token" }) });
    const serialized = JSON.stringify(result);
    expect(serialized).toContain("Public goal");
    expect(serialized).not.toContain("PRIVATE_COACH_NOTE");
    expect(serialized).not.toContain("_coachNotes");
  });
});

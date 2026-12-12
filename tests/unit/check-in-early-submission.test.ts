import { afterEach, describe, expect, it, vi } from "vitest";
import { getClientCadenceStatus, getNextDue, type CadenceConfig } from "@/lib/scheduling/cadence";

const friday: CadenceConfig = {
  type: "weekly",
  dayOfWeek: 5,
  timeOfDay: "08:00",
};
const tz = "America/Los_Angeles";

afterEach(() => vi.useRealTimers());

function at(instant: string) {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(instant));
}

describe("early check-ins satisfy the scheduled day", () => {
  it.each([
    "2026-12-11T05:30:00-08:00",
    "2026-12-11T07:59:59-08:00",
    "2026-12-11T08:00:00-08:00",
    "2026-12-11T08:00:01-08:00",
    "2026-12-11T19:00:00-08:00",
    "2026-12-12T09:00:00-08:00",
    "2026-12-17T23:59:59-08:00",
  ])("keeps a Friday 05:30 submission complete at %s", (now) => {
    at(now);
    const result = getClientCadenceStatus(
      friday,
      { submittedAt: new Date("2026-12-11T05:30:00-08:00"), status: "SUBMITTED" },
      tz
    );
    expect(result.status).toBe("submitted");
    expect(result.label).toBe("Waiting for coach review");
  });

  it("retains reviewed status after the deadline", () => {
    at("2026-12-11T12:00:00-08:00");
    expect(
      getClientCadenceStatus(
        friday,
        {
          submittedAt: new Date("2026-12-11T05:30:00-08:00"),
          status: "REVIEWED",
        },
        tz
      ).status
    ).toBe("reviewed");
  });

  it.each(["00:00:00", "08:00:00", "09:00:00"])(
    "accepts a submission at %s on the scheduled day",
    (time) => {
      at("2026-12-11T12:00:00-08:00");
      expect(
        getClientCadenceStatus(
          friday,
          {
            submittedAt: new Date(`2026-12-11T${time}-08:00`),
            status: "SUBMITTED",
          },
          tz
        ).status
      ).toBe("submitted");
    }
  );

  it.each([
    ["2026-12-18T07:59:59-08:00", "due"],
    ["2026-12-18T08:00:00-08:00", "due"],
    ["2026-12-18T08:00:01-08:00", "overdue"],
  ])("does not count last week's submission at %s", (now, status) => {
    at(now);
    expect(
      getClientCadenceStatus(
        friday,
        {
          submittedAt: new Date("2026-12-11T05:30:00-08:00"),
          status: "REVIEWED",
        },
        tz
      ).status
    ).toBe(status);
  });

  it("does not let Thursday's previous-cycle submission cover Friday", () => {
    at("2026-12-11T08:01:00-08:00");
    expect(
      getClientCadenceStatus(
        friday,
        {
          submittedAt: new Date("2026-12-10T23:59:59-08:00"),
          status: "SUBMITTED",
        },
        tz
      ).status
    ).toBe("overdue");
  });

  it("also accepts an early daily submission but requires a new one tomorrow", () => {
    const daily: CadenceConfig = { type: "daily", timeOfDay: "08:00" };
    const submission = { submittedAt: new Date("2026-12-11T05:30:00-08:00"), status: "SUBMITTED" };
    at("2026-12-11T12:00:00-08:00");
    expect(getClientCadenceStatus(daily, submission, tz).status).toBe("submitted");
    vi.setSystemTime(new Date("2026-12-12T07:00:00-08:00"));
    expect(getClientCadenceStatus(daily, submission, tz).status).toBe("due");
    vi.setSystemTime(new Date("2026-12-12T08:00:01-08:00"));
    expect(getClientCadenceStatus(daily, submission, tz).status).toBe("overdue");
  });

  it.each([
    ["Pacific/Kiritimati", "+14:00"],
    ["Pacific/Honolulu", "-10:00"],
  ])("uses the client's local date in %s, not the UTC date", (zone, offset) => {
    at(`2026-12-11T09:00:00${offset}`);
    expect(
      getClientCadenceStatus(
        friday,
        {
          submittedAt: new Date(`2026-12-11T00:00:00${offset}`),
          status: "SUBMITTED",
        },
        zone
      ).status
    ).toBe("submitted");
    expect(
      getClientCadenceStatus(
        friday,
        {
          submittedAt: new Date(`2026-12-10T23:59:59${offset}`),
          status: "SUBMITTED",
        },
        zone
      ).status
    ).toBe("overdue");
  });
});

describe("calendar deadlines across daylight saving changes", () => {
  it.each([
    ["2026-03-06T09:00:00-08:00", "2026-03-13T08:00:00-07:00"],
    ["2026-10-30T09:00:00-07:00", "2026-11-06T08:00:00-08:00"],
  ])("preserves Friday 08:00 local time after %s", (now, next) => {
    at(now);
    expect(getNextDue(friday, null, tz)).toEqual(new Date(next));
  });

  it.each([
    ["2026-03-08T00:30:00-08:00", "2026-03-08T09:00:00-07:00", "2026-03-09T08:00:00-07:00"],
    ["2026-11-01T00:30:00-07:00", "2026-11-01T09:00:00-08:00", "2026-11-02T08:00:00-08:00"],
  ])("keeps a daily check-in complete across the clock change on %s", (submitted, now, next) => {
    at(now);
    const result = getClientCadenceStatus(
      { type: "daily", timeOfDay: "08:00" },
      {
        submittedAt: new Date(submitted),
        status: "SUBMITTED",
      },
      tz
    );
    expect(result.status).toBe("submitted");
    expect(result.nextDue).toEqual(new Date(next));
  });

  it("preserves the nextDue forecast contract before the deadline", () => {
    at("2026-12-11T06:00:00-08:00");
    expect(
      getClientCadenceStatus(
        friday,
        {
          submittedAt: new Date("2026-12-11T05:30:00-08:00"),
          status: "SUBMITTED",
        },
        tz
      ).nextDue
    ).toEqual(new Date("2026-12-11T08:00:00-08:00"));
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  userFindMany: vi.fn(),
  checkInFindFirst: vi.fn(),
  notificationFindUnique: vi.fn(),
  notificationCreate: vi.fn(),
  claimDailyReminder: vi.fn(),
  dailySms: vi.fn(),
  missedSms: vi.fn(),
  sendEmail: vi.fn(),
  reminderPush: vi.fn(),
  overduePush: vi.fn(),
  sweep: vi.fn(),
  cleanup: vi.fn(),
  reportServerError: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    user: { findMany: mocks.userFindMany },
    checkIn: { findFirst: mocks.checkInFindFirst },
    notificationLog: {
      findUnique: mocks.notificationFindUnique,
      create: mocks.notificationCreate,
    },
  },
}));
vi.mock("@/lib/security/quota", () => ({ claimDailyReminder: mocks.claimDailyReminder }));
vi.mock("@/lib/sms/notify", () => ({
  notifyDailyCheckInReminder: mocks.dailySms,
  notifyMissedCheckInAlert: mocks.missedSms,
}));
vi.mock("@/lib/email/sendEmail", () => ({ sendEmail: mocks.sendEmail }));
vi.mock("@/lib/email/templates", () => ({
  checkinReminderEmail: () => ({ subject: "Due", html: "Synthetic reminder" }),
  checkinOverdueEmail: () => ({ subject: "Overdue", html: "Synthetic reminder" }),
}));
vi.mock("@/lib/notifications/push", () => ({
  pushCheckinReminder: mocks.reminderPush,
  pushCheckinOverdue: mocks.overduePush,
}));
vi.mock("@/lib/account-deletion/sweep", () => ({ sweepAccountDeletions: mocks.sweep }));
vi.mock("@/lib/storage/cleanup-outbox", () => ({ processStorageCleanupOutbox: mocks.cleanup }));
vi.mock("@/lib/observability/report", () => ({ reportServerError: mocks.reportServerError }));

import { GET as checkinReminderCron } from "@/app/api/cron/checkin-reminders/route";

const cadenceConfig = { type: "weekly", dayOfWeek: 5, timeOfDay: "08:00" };
const timezone = "America/Los_Angeles";

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  // Saturday is deliberate: the cron's same-day backstop cannot hide a
  // cadence regression for a Friday check-in submitted before its deadline.
  vi.setSystemTime(new Date("2026-12-12T12:00:00-08:00"));
  vi.stubEnv("CRON_SECRET", "synthetic-early-checkin-secret");
  mocks.userFindMany
    .mockResolvedValueOnce([
      {
        id: "client_early",
        firstName: "Synthetic client",
        email: "client@example.test",
        timezone,
        smsOptIn: true,
        smsDailyCheckInReminder: true,
        smsCheckInReminderTime: "12:00",
        emailCheckInReminders: true,
        pushCheckInReminders: true,
        clientAssignments: [
          { cadenceConfig: null, coach: { cadenceConfig, checkInDaysOfWeek: [5] } },
        ],
      },
    ])
    .mockResolvedValueOnce([
      {
        id: "coach_early",
        timezone,
        smsMissedCheckInAlertTime: "12:00",
        cadenceConfig,
        checkInDaysOfWeek: [5],
        coachAssignments: [
          {
            cadenceConfig: null,
            client: { id: "client_early", firstName: "Synthetic client", timezone },
          },
        ],
      },
    ]);
  mocks.claimDailyReminder.mockResolvedValue(true);
  mocks.dailySms.mockResolvedValue(undefined);
  mocks.missedSms.mockResolvedValue(undefined);
  mocks.sendEmail.mockResolvedValue({ success: true });
  mocks.reminderPush.mockResolvedValue(undefined);
  mocks.overduePush.mockResolvedValue(undefined);
  mocks.notificationFindUnique.mockResolvedValue(null);
  mocks.notificationCreate.mockResolvedValue({});
  mocks.sweep.mockResolvedValue({ processed: 0, errors: 0 });
  mocks.cleanup.mockResolvedValue({ processed: 0, failed: 0, abandoned: 0 });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

async function runWithSubmission(submittedAt: string) {
  mocks.checkInFindFirst.mockImplementation(async (query: { where: { localDate?: string } }) =>
    query.where.localDate ? null : { submittedAt: new Date(submittedAt), status: "SUBMITTED" }
  );
  const response = await checkinReminderCron(
    new NextRequest("https://example.test/api/cron/checkin-reminders", {
      headers: { authorization: "Bearer synthetic-early-checkin-secret" },
    })
  );
  expect(response.status).toBe(200);
  expect(mocks.reportServerError).not.toHaveBeenCalled();
  const result = await response.json();
  expect(result.reminderError).toBeUndefined();
  // Both client and coach paths read the real cadence after the backstop.
  expect(mocks.checkInFindFirst).toHaveBeenCalledTimes(4);
  return result;
}

describe("early submissions suppress false missed-check-in notifications", () => {
  it("suppresses client reminders and coach alerts the day after Friday 05:30 submission", async () => {
    const result = await runWithSubmission("2026-12-11T05:30:00-08:00");
    expect(result).toMatchObject({
      sentClientReminders: 0,
      sentEmailReminders: 0,
      sentCoachAlerts: 0,
    });
    expect(mocks.dailySms).not.toHaveBeenCalled();
    expect(mocks.missedSms).not.toHaveBeenCalled();
    expect(mocks.sendEmail).not.toHaveBeenCalled();
    expect(mocks.reminderPush).not.toHaveBeenCalled();
    expect(mocks.overduePush).not.toHaveBeenCalled();
  });

  it("still sends overdue notifications when only the previous week's submission exists", async () => {
    const result = await runWithSubmission("2026-12-04T05:30:00-08:00");
    expect(result).toMatchObject({
      sentClientReminders: 1,
      sentEmailReminders: 1,
      sentCoachAlerts: 1,
    });
    expect(mocks.dailySms).toHaveBeenCalledWith("client_early");
    expect(mocks.missedSms).toHaveBeenCalledWith("coach_early", "Synthetic client");
    expect(mocks.sendEmail).toHaveBeenCalledWith(expect.objectContaining({ subject: "Overdue" }));
    expect(mocks.overduePush).toHaveBeenCalledWith("client_early");
    expect(mocks.reminderPush).not.toHaveBeenCalled();
  });
});

"use server";

import { assertMessagingAllowed } from "@/lib/messages/permissions";
import { z } from "zod";
import { messageEmailDestination } from "@/lib/email/urls";
import { getCurrentDbUser } from "@/lib/auth/roles";
import { db } from "@/lib/db";
import { parseWeekStartDate } from "@/lib/utils/date";
import { revalidatePath } from "next/cache";

const sendMessageSchema = z.object({
  clientId: z.string().min(1),
  weekStartDate: z.string().min(1),
  body: z.string().min(1).max(5000),
});

export async function sendMessage(input: unknown) {
  const user = await getCurrentDbUser();

  const parsed = sendMessageSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error("Invalid input");
  }

  const { clientId, weekStartDate, body } = parsed.data;
  const weekOf = parseWeekStartDate(weekStartDate);

  let recipientId = clientId;
  // The specific coach this conversation belongs to (CB03) — always the
  // acting coach when a coach sends, or the resolved current coach when a
  // client sends. Never guessed or left to a later, possibly-stale lookup.
  let coachIdForMessage: string;

  // Authorization: client can only send on their own thread
  if (user.activeRole === "CLIENT") {
    if (user.id !== clientId) {
      throw new Error("Not authorized");
    }
    // Require an assigned coach
    const hasCoach = await db.coachClient.findFirst({
      where: { clientId: user.id },
      select: { id: true, coachId: true },
    });
    if (!hasCoach) {
      throw new Error("Connect to a coach before sending messages");
    }
    recipientId = hasCoach.coachId;
    coachIdForMessage = hasCoach.coachId;
  } else if (user.activeRole === "COACH") {
    // Authorization: coach must be assigned to this client
    const assignment = await db.coachClient.findUnique({
      where: {
        coachId_clientId: { coachId: user.id, clientId },
      },
    });
    if (!assignment) throw new Error("Not assigned to this client");
    coachIdForMessage = user.id;
  } else {
    throw new Error("Not authorized");
  }

  await assertMessagingAllowed(user.id, recipientId);

  const message = await db.message.create({
    data: {
      clientId,
      weekOf,
      senderId: user.id,
      body,
      coachId: coachIdForMessage,
    },
  });

  revalidatePath("/coach", "layout");
  revalidatePath("/client", "layout");

  try {
    const senderName =
      user.firstName || (user.activeRole === "COACH" ? "Your coach" : "Your client");
    if (user.activeRole === "COACH") {
      const { notifyCoachMessage } = await import("@/lib/sms/notify");
      notifyCoachMessage(clientId).catch(console.error);

      // Background email to client (preference-gated)
      const client = await db.user.findUnique({
        where: { id: clientId },
        select: { email: true, firstName: true, emailCoachMessages: true, pushCoachMessages: true },
      });
      if (client?.email && client.emailCoachMessages) {
        const { sendEmail } = await import("@/lib/email/sendEmail");
        const { newMessageEmail } = await import("@/lib/email/templates");
        const email = newMessageEmail(
          client.firstName || "there",
          senderName,
          messageEmailDestination("CLIENT", clientId)
        );
        sendEmail({ to: client.email, ...email }).catch(console.error);
      }
      // Background push to client (preference-gated)
      if (client?.pushCoachMessages) {
        const { pushNewMessage } = await import("@/lib/notifications/push");
        pushNewMessage(clientId, senderName).catch(console.error);
      }
    } else {
      const { notifyClientMessage } = await import("@/lib/sms/notify");
      const assignment = await db.coachClient.findFirst({ where: { clientId: user.id } });
      if (assignment?.coachId) {
        notifyClientMessage(assignment.coachId, senderName).catch(console.error);

        // Background email to coach (preference-gated)
        const coach = await db.user.findUnique({
          where: { id: assignment.coachId },
          select: {
            email: true,
            firstName: true,
            emailClientMessages: true,
            pushClientMessages: true,
          },
        });
        if (coach?.email && coach.emailClientMessages) {
          const { sendEmail } = await import("@/lib/email/sendEmail");
          const { newMessageEmail } = await import("@/lib/email/templates");
          const email = newMessageEmail(
            coach.firstName || "Coach",
            senderName,
            messageEmailDestination("COACH", user.id)
          );
          sendEmail({ to: coach.email, ...email }).catch(console.error);
        }
        // Background push to coach (preference-gated)
        if (coach?.pushClientMessages) {
          const { pushNewMessage } = await import("@/lib/notifications/push");
          pushNewMessage(assignment.coachId, senderName).catch(console.error);
        }
      }
    }
  } catch (err) {
    console.error("Failed to trigger message notification", err);
  }

  return { messageId: message.id };
}

"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AccessibleDialog } from "@/components/ui/accessible-dialog";
import { AppButton } from "@/components/ui/app-button";
import { useState } from "react";
import { updateClientProfile } from "@/app/actions/client-profile";

const clientProfileSchema = z.object({
  firstName: z.string().min(1, "First name is required").max(50),
  lastName: z.string().max(50).optional().nullable(),
  clientBio: z.string().max(300, "Bio max 300 characters").optional().nullable(),
  fitnessGoal: z.string().max(100, "Goal max 100 characters").optional().nullable(),
});

type FormValues = z.infer<typeof clientProfileSchema>;

type ClientProfileData = {
  firstName?: string | null;
  lastName?: string | null;
  clientBio?: string | null;
  fitnessGoal?: string | null;
};

export function ClientProfileForm({ initialData }: { initialData: ClientProfileData }) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(clientProfileSchema),
    defaultValues: {
      firstName: initialData.firstName || "",
      lastName: initialData.lastName || "",
      clientBio: initialData.clientBio || "",
      fitnessGoal: initialData.fitnessGoal || "",
    },
  });

  async function onSubmit(data: FormValues) {
    setIsSubmitting(true);
    setMessage(null);
    try {
      await updateClientProfile(data);
      setMessage({ type: "success", text: "Profile updated." });
      setShowEditModal(false);
    } catch {
      setMessage({
        type: "error",
        text: "Couldn’t save your profile. Your changes are still here; please try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
      {/* Toast */}
      {message && (
        <div
          role={message.type === "error" ? "alert" : "status"}
          className={`mb-4 rounded-xl px-4 py-3 text-sm font-medium ${
            message.type === "success"
              ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
              : "bg-red-500/10 text-red-400 border border-red-500/20"
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Action Row */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={() => setShowEditModal(true)}
          className="flex-1 rounded-xl border border-white/[0.1] bg-white/[0.06] px-5 py-3 text-sm font-semibold text-zinc-200 transition-all hover:border-white/[0.16] hover:bg-white/[0.1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
        >
          Edit Profile
        </button>
      </div>

      {/* About Me card */}
      <div className="mt-6 sf-glass-card">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4 sm:px-6">
          <h3 className="text-sm font-semibold text-zinc-200">About Me</h3>
          <button
            type="button"
            onClick={() => setShowEditModal(true)}
            className="min-h-12 min-w-12 rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-zinc-200"
          >
            Edit
          </button>
        </div>
        <div className="space-y-5">
          <DetailRow
            label="Name"
            value={
              `${initialData.firstName || ""} ${initialData.lastName || ""}`.trim() || "Not set"
            }
            muted={!initialData.firstName}
          />
          <DetailRow
            label="Bio"
            value={initialData.clientBio || "Not set"}
            muted={!initialData.clientBio}
            multiline
          />
          <DetailRow
            label="Fitness Goal"
            value={initialData.fitnessGoal || "Not set"}
            muted={!initialData.fitnessGoal}
          />
        </div>
      </div>

      <AccessibleDialog
        open={showEditModal}
        onClose={() => setShowEditModal(false)}
        title="Edit profile"
        closeDisabled={isSubmitting}
      >
        {/* Form */}
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
          {message?.type === "error" && (
            <div
              role="alert"
              className="rounded-lg bg-red-500/10 border border-red-500/20 p-3 text-sm text-red-400"
            >
              {message.text}
            </div>
          )}

          {/* Name fields — stacked on mobile, side-by-side on desktop */}
          <div className="grid gap-4 sm:grid-cols-2 sm:gap-5">
            <div>
              <label
                htmlFor="profile-firstName"
                className="mb-1.5 block text-sm font-medium text-zinc-300"
              >
                First Name
              </label>
              <input
                {...form.register("firstName")}
                id="profile-firstName"
                aria-invalid={!!form.formState.errors.firstName}
                aria-describedby={
                  form.formState.errors.firstName ? "profile-firstName-error" : undefined
                }
                type="text"
                className="sf-input w-full"
                style={{ fontSize: "max(1rem, 16px)" }}
              />
              {form.formState.errors.firstName && (
                <p id="profile-firstName-error" className="mt-1 text-sm text-red-300">
                  {form.formState.errors.firstName.message}
                </p>
              )}
            </div>
            <div>
              <label
                htmlFor="profile-lastName"
                className="mb-1.5 block text-sm font-medium text-zinc-300"
              >
                Last Name
              </label>
              <input
                {...form.register("lastName")}
                id="profile-lastName"
                aria-invalid={!!form.formState.errors.lastName}
                aria-describedby={
                  form.formState.errors.lastName ? "profile-lastName-error" : undefined
                }
                type="text"
                className="sf-input w-full"
                style={{ fontSize: "max(1rem, 16px)" }}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="profile-clientBio"
              className="mb-1.5 block text-sm font-medium text-zinc-300"
            >
              Bio
            </label>
            <textarea
              {...form.register("clientBio")}
              id="profile-clientBio"
              aria-invalid={!!form.formState.errors.clientBio}
              aria-describedby={
                form.formState.errors.clientBio ? "profile-clientBio-error" : undefined
              }
              rows={3}
              className="sf-input w-full resize-none"
              placeholder="A little about yourself..."
              style={{ fontSize: "max(1rem, 16px)" }}
            />
            <p className="mt-1.5 text-xs text-zinc-500">Visible to your coach</p>
          </div>

          <div>
            <label
              htmlFor="profile-fitnessGoal"
              className="mb-1.5 block text-sm font-medium text-zinc-300"
            >
              Fitness Goal
            </label>
            <input
              {...form.register("fitnessGoal")}
              id="profile-fitnessGoal"
              aria-invalid={!!form.formState.errors.fitnessGoal}
              aria-describedby={
                form.formState.errors.fitnessGoal ? "profile-fitnessGoal-error" : undefined
              }
              type="text"
              className="sf-input w-full"
              placeholder="e.g. Lose 20 lbs, Run a marathon, Build muscle"
              style={{ fontSize: "max(1rem, 16px)" }}
            />
          </div>

          {(["lastName", "clientBio", "fitnessGoal"] as const).map(
            (field) =>
              form.formState.errors[field] && (
                <p
                  key={field}
                  id={`profile-${field}-error`}
                  role="alert"
                  className="text-sm text-red-300"
                >
                  {form.formState.errors[field]?.message}
                </p>
              )
          )}
          <div className="flex flex-wrap justify-end gap-3 border-t border-white/10 pt-5">
            <AppButton onClick={() => setShowEditModal(false)} disabled={isSubmitting}>
              Cancel
            </AppButton>
            <AppButton
              type="submit"
              variant="primary"
              pending={isSubmitting}
              pendingLabel="Saving profile…"
            >
              Save changes
            </AppButton>
          </div>
        </form>
      </AccessibleDialog>
    </>
  );
}

function DetailRow({
  label,
  value,
  muted = false,
  multiline = false,
}: {
  label: string;
  value: string;
  muted?: boolean;
  multiline?: boolean;
}) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">{label}</p>
      <p
        className={`mt-1.5 text-sm leading-relaxed ${
          muted ? "text-zinc-600 italic" : "text-zinc-200"
        } ${multiline ? "whitespace-pre-wrap" : ""}`}
      >
        {value}
      </p>
    </div>
  );
}

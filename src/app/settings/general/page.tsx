"use client";

import { useState } from "react";
import { usePreferences } from "@/hooks/usePreferences";
import { usePersonalizationStore, type AppLanguage } from "@/stores/personalization-store";
import { Skeleton } from "@/components/ui/skeleton";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsHeader } from "@/components/settings/settings-header";
import { SettingsLinkCard } from "@/components/settings/settings-link-card";
import { SettingsOptionGroup } from "@/components/settings/settings-option-group";
import { SettingsToggle } from "@/components/settings/settings-toggle";
import { DEFAULT_USER_PREFERENCES } from "@/lib/constants";
import type { UserPreference } from "@/types";
import { AlertCircle, CircleUserRound, Globe, Keyboard, ShieldCheck } from "lucide-react";

// The choice is not a translation: it sets the document language for assistive
// technology and hyphenation. Saying so beats promising a localisation that
// does not exist.
const LANGUAGE_OPTIONS: { value: AppLanguage; label: string; note: string }[] = [
    { value: "en-US", label: "English (US)", note: "Document language for assistive tech" },
    { value: "en-GB", label: "English (UK)", note: "Same strings, British document language" },
    {
        value: "ta-IN",
        label: "Tamil (India)",
        note: "Read and hyphenated as Tamil; interface strings stay English",
    },
];

type PreferenceValues = Pick<UserPreference, "sendWithEnter" | "showTokenCount">;

export default function GeneralSettingsPage() {
    const { preferences, loading, error, updatePreferences } = usePreferences();

    // A brand-new account has no preferences row yet (GET answers
    // { preferences: null }). That is not a failure: rendering the defaults is
    // the only way to reach the first save, which creates the row.
    if (loading) {
        return (
            <div role="status" aria-live="polite" className="space-y-4">
                <p className="sr-only">Loading general settings</p>
                <Skeleton className="h-9 w-64" />
                <Skeleton className="h-40 w-full rounded-[1.75rem]" />
            </div>
        );
    }
    if (error) {
        return (
            <div
                role="alert"
                className="flex items-start gap-3 rounded-2xl border border-destructive/40 bg-destructive/10 p-6 text-sm text-destructive"
            >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
            </div>
        );
    }

    return (
        <GeneralSettingsForm
            initialPreferences={preferences ?? DEFAULT_USER_PREFERENCES}
            updatePreferences={updatePreferences}
        />
    );
}

function GeneralSettingsForm({
    initialPreferences,
    updatePreferences,
}: {
    initialPreferences: PreferenceValues;
    updatePreferences: ReturnType<typeof usePreferences>["updatePreferences"];
}) {
    const language = usePersonalizationStore((state) => state.language);
    const setLanguage = usePersonalizationStore((state) => state.setLanguage);
    const [sendWithEnter, setSendWithEnter] = useState(
        initialPreferences.sendWithEnter ?? DEFAULT_USER_PREFERENCES.sendWithEnter
    );
    const [showTokenCount, setShowTokenCount] = useState(
        initialPreferences.showTokenCount ?? DEFAULT_USER_PREFERENCES.showTokenCount
    );
    const [isSaving, setIsSaving] = useState(false);
    const [saveMessage, setSaveMessage] = useState<string | null>(null);

    const isDirty =
        sendWithEnter !== initialPreferences.sendWithEnter ||
        showTokenCount !== initialPreferences.showTokenCount;

    const handleSave = async () => {
        setIsSaving(true);
        setSaveMessage(null);
        try {
            await updatePreferences({ sendWithEnter, showTokenCount });
            setSaveMessage("General settings updated");
        } catch (cause) {
            setSaveMessage(
                cause instanceof Error ? cause.message : "Failed to save settings"
            );
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="space-y-8">
            <SettingsHeader
                kicker="General"
                title="Workspace defaults"
                description="The language the app speaks to assistive technology, and the two behaviors that decide how a conversation is typed and read."
                isDirty={isDirty}
                isSaving={isSaving}
                onSave={handleSave}
            />

            <section className="grid gap-6 xl:grid-cols-2">
                <SettingsCard
                    title="Language"
                    description="Sets the document language for assistive technology and hyphenation. Interface text stays English."
                    icon={Globe}
                >
                    <SettingsOptionGroup
                        label="Document language"
                        value={language}
                        options={LANGUAGE_OPTIONS}
                        onChange={setLanguage}
                        columns={1}
                    />
                </SettingsCard>

                <SettingsCard
                    title="Chat defaults"
                    description="How the composer behaves and how much of each answer is shown."
                    icon={Keyboard}
                >
                    <div className="space-y-3">
                        <SettingsToggle
                            label="Send with Enter"
                            description="Press Shift+Enter for a new line."
                            checked={sendWithEnter}
                            onChange={setSendWithEnter}
                        />
                        <SettingsToggle
                            label="Show token count"
                            description="Surface token usage in message metadata."
                            checked={showTokenCount}
                            onChange={setShowTokenCount}
                        />
                    </div>
                </SettingsCard>
            </section>

            <section className="grid gap-6 xl:grid-cols-2">
                <SettingsCard
                    title="Privacy and data"
                    description="What stays on this machine, what reaches a provider, and what the app never does."
                    icon={ShieldCheck}
                >
                    <SettingsLinkCard
                        href="/settings/privacy"
                        title="Privacy disclosure"
                        description="Read what is stored encrypted and what leaves the workspace."
                        icon={ShieldCheck}
                    />
                </SettingsCard>

                <SettingsCard
                    title="Your account"
                    description="The signed-in identity and the session it runs under."
                    icon={CircleUserRound}
                >
                    <SettingsLinkCard
                        href="/settings/account"
                        title="Account"
                        description="Profile details, authentication and sign-out."
                        icon={CircleUserRound}
                    />
                </SettingsCard>
            </section>

            {saveMessage ? (
                <div className="flex items-center gap-2 rounded-2xl border border-primary/30 bg-primary/10 px-4 py-3 text-sm text-foreground">
                    {saveMessage}
                </div>
            ) : null}
        </div>
    );
}

"use client";

import { useState } from "react";
import { usePreferences } from "@/hooks/usePreferences";
import { usePersonalizationStore } from "@/stores/personalization-store";
import { Skeleton } from "@/components/ui/skeleton";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsHeader } from "@/components/settings/settings-header";
import { DEFAULT_USER_PREFERENCES, DEFAULT_WELCOME_MESSAGE } from "@/lib/constants";
import type { UserPreference } from "@/types";
import { AlertCircle, MessageSquareQuote, Sparkles } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";

type PreferenceValues = Pick<UserPreference, "defaultSystemPrompt">;

export default function PersonalizationSettingsPage() {
    const { preferences, loading, error, updatePreferences } = usePreferences();

    if (loading) {
        return (
            <div role="status" aria-live="polite" className="space-y-4">
                <p className="sr-only">Loading personalization settings</p>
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
        <PersonalizationSettingsForm
            initialPreferences={preferences ?? DEFAULT_USER_PREFERENCES}
            updatePreferences={updatePreferences}
        />
    );
}

function PersonalizationSettingsForm({
    initialPreferences,
    updatePreferences,
}: {
    initialPreferences: PreferenceValues;
    updatePreferences: ReturnType<typeof usePreferences>["updatePreferences"];
}) {
    const welcomeMessage = usePersonalizationStore((state) => state.welcomeMessage);
    const setWelcomeMessage = usePersonalizationStore((state) => state.setWelcomeMessage);
    const [systemPrompt, setSystemPrompt] = useState(
        initialPreferences.defaultSystemPrompt ?? ""
    );
    const [welcomeDraft, setWelcomeDraft] = useState<string | null>(null);
    const localWelcomeMessage = welcomeDraft ?? welcomeMessage;
    const [isSaving, setIsSaving] = useState(false);
    const [saveMessage, setSaveMessage] = useState<string | null>(null);

    const savedSystemPrompt = initialPreferences.defaultSystemPrompt ?? "";
    const isDirty =
        systemPrompt !== savedSystemPrompt || localWelcomeMessage !== welcomeMessage;

    const handleSave = async () => {
        setIsSaving(true);
        setSaveMessage(null);
        try {
            await updatePreferences({
                // An empty prompt keeps the stored one rather than clearing it,
                // which is what the shared preferences route does today.
                defaultSystemPrompt: systemPrompt || undefined,
            });
            setWelcomeMessage(localWelcomeMessage.trim());
            setWelcomeDraft(null);
            setSaveMessage("Personalization updated");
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
                kicker="Personalization"
                title="How OmniChat answers"
                description="The standing instructions every new conversation starts from, and the first line you see in an empty chat."
                isDirty={isDirty}
                isSaving={isSaving}
                onSave={handleSave}
            />

            <section className="grid gap-6 xl:grid-cols-2">
                <SettingsCard
                    title="System prompt"
                    description="The base tone, role, or task framing used for every new conversation."
                    icon={Sparkles}
                >
                    <Textarea
                        value={systemPrompt}
                        onChange={(event) => setSystemPrompt(event.target.value)}
                        rows={10}
                        className="rounded-[1.5rem] border border-input bg-background/60 p-4"
                        placeholder="You are a pragmatic research and engineering assistant..."
                    />
                </SettingsCard>

                <div className="space-y-6">
                    <SettingsCard
                        title="Welcome message"
                        description="The first line shown in the empty chat state. Leave it empty and the standard greeting is used."
                        icon={MessageSquareQuote}
                    >
                        <Textarea
                            value={localWelcomeMessage}
                            onChange={(event) => setWelcomeDraft(event.target.value)}
                            rows={4}
                            className="rounded-[1.5rem] border border-input bg-background/60 p-4"
                            placeholder={DEFAULT_WELCOME_MESSAGE}
                        />
                    </SettingsCard>

                    <SettingsCard
                        title="Private conversations"
                        description="Keeping a chat out of the saved history is a per-conversation switch, and it lives with the rest of the chat controls."
                    >
                        <p className="text-sm leading-6 text-muted-foreground">
                            Open Chats to turn private mode on or off. Turning it on clears the
                            current transcript so nothing from a saved conversation is sent to a
                            provider by accident.
                        </p>
                    </SettingsCard>
                </div>
            </section>

            {saveMessage ? (
                <div className="flex items-center gap-2 rounded-2xl border border-primary/30 bg-primary/10 px-4 py-3 text-sm text-foreground">
                    {saveMessage}
                </div>
            ) : null}
        </div>
    );
}

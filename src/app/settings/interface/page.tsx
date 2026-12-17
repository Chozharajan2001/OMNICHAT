"use client";

import { useEffect, useState } from "react";
import { usePreferences } from "@/hooks/usePreferences";
import { usePersonalizationStore, type ChatDensity, type SidebarDefaultState } from "@/stores/personalization-store";
import { Skeleton } from "@/components/ui/skeleton";
import { SettingsCard } from "@/components/settings/settings-card";
import { SettingsHeader } from "@/components/settings/settings-header";
import { SettingsOptionGroup } from "@/components/settings/settings-option-group";
import { DEFAULT_USER_PREFERENCES } from "@/lib/constants";
import type { UserPreference } from "@/types";
import { AlertCircle, Paintbrush, Rows3 } from "lucide-react";

type ThemeMode = "light" | "dark" | "system";

const THEME_OPTIONS: { value: ThemeMode; label: string }[] = [
    { value: "system", label: "system" },
    { value: "light", label: "light" },
    { value: "dark", label: "dark" },
];

const DENSITY_OPTIONS: { value: ChatDensity; label: string }[] = [
    { value: "comfortable", label: "comfortable" },
    { value: "compact", label: "compact" },
];

const SIDEBAR_OPTIONS: { value: SidebarDefaultState; label: string }[] = [
    { value: "expanded", label: "expanded" },
    { value: "collapsed", label: "collapsed" },
];

type PreferenceValues = Pick<UserPreference, "theme">;

/**
 * The stored theme is a plain string column, so a value the app no longer
 * knows about has to fall back to the default rather than reach the DOM.
 */
function asThemeMode(value: string | null | undefined): ThemeMode {
    return value === "light" || value === "dark" || value === "system"
        ? value
        : DEFAULT_USER_PREFERENCES.theme;
}

export default function InterfaceSettingsPage() {
    const { preferences, loading, error, updatePreferences } = usePreferences();

    if (loading) {
        return (
            <div role="status" aria-live="polite" className="space-y-4">
                <p className="sr-only">Loading interface settings</p>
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
        <InterfaceSettingsForm
            initialPreferences={preferences ?? DEFAULT_USER_PREFERENCES}
            updatePreferences={updatePreferences}
        />
    );
}

function InterfaceSettingsForm({
    initialPreferences,
    updatePreferences,
}: {
    initialPreferences: PreferenceValues;
    updatePreferences: ReturnType<typeof usePreferences>["updatePreferences"];
}) {
    const chatDensity = usePersonalizationStore((state) => state.chatDensity);
    const setChatDensity = usePersonalizationStore((state) => state.setChatDensity);
    const sidebarDefaultState = usePersonalizationStore((state) => state.sidebarDefaultState);
    const setSidebarDefaultState = usePersonalizationStore((state) => state.setSidebarDefaultState);
    const [theme, setTheme] = useState<ThemeMode>(asThemeMode(initialPreferences.theme));
    const [isSaving, setIsSaving] = useState(false);
    const [saveMessage, setSaveMessage] = useState<string | null>(null);

    const isDirty = theme !== initialPreferences.theme;

    // The theme is applied the moment it is picked, and stored in this browser
    // so the next visit starts with it before the server answers. The saved row
    // is what carries it to another device.
    useEffect(() => {
        const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
        const applyTheme = () => {
            document.documentElement.dataset.theme =
                theme === "system"
                    ? mediaQuery.matches
                        ? "dark"
                        : "light"
                    : theme;
        };
        applyTheme();
        window.localStorage.setItem("omnichat-theme", theme);
        mediaQuery.addEventListener("change", applyTheme);
        return () => mediaQuery.removeEventListener("change", applyTheme);
    }, [theme]);

    const handleSave = async () => {
        setIsSaving(true);
        setSaveMessage(null);
        try {
            await updatePreferences({ theme });
            setSaveMessage("Interface settings updated");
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
                kicker="Interface"
                title="Look and feel"
                description="How the workspace is drawn: the color scheme, how dense a conversation reads, and whether the sidebar opens wide."
                isDirty={isDirty}
                isSaving={isSaving}
                onSave={handleSave}
            />

            <section className="grid gap-6 xl:grid-cols-2">
                <SettingsCard
                    title="Appearance"
                    description="The color scheme, applied immediately and remembered on this device."
                    icon={Paintbrush}
                >
                    <SettingsOptionGroup
                        label="Theme"
                        value={theme}
                        options={THEME_OPTIONS}
                        onChange={setTheme}
                    />
                </SettingsCard>

                <SettingsCard
                    title="Density and layout"
                    description="Kept in this browser and applied at once, with no save needed."
                    icon={Rows3}
                >
                    <div className="space-y-5">
                        <SettingsOptionGroup
                            label="Chat density"
                            value={chatDensity}
                            options={DENSITY_OPTIONS}
                            onChange={setChatDensity}
                            columns={2}
                        />
                        <SettingsOptionGroup
                            label="Sidebar default"
                            value={sidebarDefaultState}
                            options={SIDEBAR_OPTIONS}
                            onChange={setSidebarDefaultState}
                            columns={2}
                        />
                    </div>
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

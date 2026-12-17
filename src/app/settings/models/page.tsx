"use client";

import { usePreferences } from "@/hooks/usePreferences";
import { SettingsHeader } from "@/components/settings/settings-header";
import { DefaultModelCard } from "@/components/settings/default-model-card";
import { ProviderConnections } from "@/components/settings/provider-connections";
import { DEFAULT_USER_PREFERENCES } from "@/lib/constants";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertCircle } from "lucide-react";

/**
 * The Models section: the provider and model a new conversation opens with,
 * and the credentials that make those providers reachable.
 */
export default function ModelsSettingsPage() {
    const { preferences, loading, error, updatePreferences } = usePreferences();

    return (
        <div className="space-y-8">
            <SettingsHeader
                kicker="Models"
                title="Models and providers"
                description="Which model new conversations open with, and which providers this workspace can reach. Keys are encrypted before they are stored."
            />

            {loading ? (
                <div role="status" aria-live="polite" className="space-y-4">
                    <p className="sr-only">Loading default model</p>
                    <Skeleton className="h-40 w-full rounded-[1.75rem]" />
                </div>
            ) : null}

            {error ? (
                <div
                    role="alert"
                    className="flex items-start gap-3 rounded-2xl border border-destructive/40 bg-destructive/10 p-6 text-sm text-destructive"
                >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{error}</span>
                </div>
            ) : null}

            {!loading && !error ? (
                <DefaultModelCard
                    initialPreferences={preferences ?? DEFAULT_USER_PREFERENCES}
                    updatePreferences={updatePreferences}
                />
            ) : null}

            <ProviderConnections />
        </div>
    );
}

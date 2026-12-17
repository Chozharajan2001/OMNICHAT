"use client";

import { useMemo, useState } from "react";
import { SettingsCard } from "@/components/settings/settings-card";
import { Button } from "@/components/ui/button";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { usePreferences } from "@/hooks/usePreferences";
import { SUPPORTED_PROVIDERS, getProvider, type ModelDefinition } from "@/lib/mastra/providers";
import type { UserPreference } from "@/types";
import { Sparkles } from "lucide-react";

type PreferenceValues = Pick<UserPreference, "defaultProviderId" | "defaultModelId">;

/**
 * A stored model that no longer resolves -- a column left empty, or an id that
 * has since gone out of the registry -- is displayed as the registry default,
 * never as a blank field. Both the form and the saved side go through here:
 * comparing the raw column against this derived value reported "Unsaved
 * changes" on every mount for such a row, with Save live and nothing touched.
 */
function resolveModelSelection(providerId: string, storedModelId: string): string {
    const models = getProvider(providerId)?.models || [];
    return (
        models.find((model) => model.id === storedModelId)?.id ??
        models.find((model) => model.isDefault)?.id ??
        models[0]?.id ??
        ""
    );
}

/**
 * The model every new conversation opens with. It lives in the Models section
 * because the provider and the default model are one decision: the default
 * names both halves of the pair.
 */
export function DefaultModelCard({
    initialPreferences,
    updatePreferences,
}: {
    initialPreferences: PreferenceValues;
    updatePreferences: ReturnType<typeof usePreferences>["updatePreferences"];
}) {
    const [providerId, setProviderId] = useState(
        initialPreferences.defaultProviderId || "openai"
    );
    const [selectedModelId, setModelId] = useState(
        initialPreferences.defaultModelId || ""
    );
    const [isSaving, setIsSaving] = useState(false);
    const [saveMessage, setSaveMessage] = useState<string | null>(null);

    const availableModels = useMemo<ModelDefinition[]>(() => {
        const provider = getProvider(providerId);
        return provider?.models || [];
    }, [providerId]);
    const modelId = resolveModelSelection(providerId, selectedModelId);

    const savedProviderId = initialPreferences.defaultProviderId || "openai";
    const savedModelId = resolveModelSelection(
        savedProviderId,
        initialPreferences.defaultModelId || ""
    );
    const isDirty = providerId !== savedProviderId || modelId !== savedModelId;

    const handleSave = async () => {
        setIsSaving(true);
        setSaveMessage(null);
        try {
            await updatePreferences({
                defaultProviderId: providerId,
                defaultModelId: modelId,
            });
            setSaveMessage("Default model updated");
        } catch (cause) {
            setSaveMessage(
                cause instanceof Error ? cause.message : "Failed to save the default model"
            );
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <SettingsCard
            title="Default model"
            description="The provider and model used for new conversations. Both halves are stored together, because a default that names one without the other cannot open a chat."
            icon={Sparkles}
        >
            <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                    <div className="text-sm font-medium" id="default-provider-label">
                        Provider
                    </div>
                    <Select value={providerId} onValueChange={setProviderId}>
                        <SelectTrigger
                            id="default-provider"
                            aria-labelledby="default-provider-label"
                            className="h-12 w-full rounded-2xl border-input bg-background/60 px-4"
                        >
                            <SelectValue placeholder="Select a provider" />
                        </SelectTrigger>
                        <SelectContent>
                            {SUPPORTED_PROVIDERS.map((provider) => (
                                <SelectItem key={provider.id} value={provider.id}>
                                    {provider.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                <div className="space-y-2">
                    <div className="text-sm font-medium" id="default-model-label">
                        Model
                    </div>
                    <Select value={modelId} onValueChange={setModelId}>
                        <SelectTrigger
                            id="default-model"
                            aria-labelledby="default-model-label"
                            className="h-12 w-full rounded-2xl border-input bg-background/60 px-4"
                        >
                            <SelectValue placeholder="Select a model" />
                        </SelectTrigger>
                        <SelectContent>
                            {availableModels.map((model) => (
                                <SelectItem key={model.id} value={model.id}>
                                    {model.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
                <Button
                    onClick={handleSave}
                    disabled={!isDirty || isSaving}
                    className="w-full rounded-full px-5 sm:w-auto"
                >
                    {isSaving ? "Saving..." : "Save default model"}
                </Button>
                {isDirty ? (
                    <span className="text-sm text-muted-foreground">Unsaved changes</span>
                ) : null}
                {saveMessage ? (
                    <span className="text-sm text-muted-foreground">{saveMessage}</span>
                ) : null}
            </div>
        </SettingsCard>
    );
}

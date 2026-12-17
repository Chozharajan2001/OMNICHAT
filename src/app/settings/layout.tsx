"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { SettingsNav } from "@/components/settings/settings-nav";
import { settingsSections } from "@/components/settings/settings-sections";
import { ArrowLeft, Sparkles } from "lucide-react";

export default function SettingsLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const router = useRouter();

    return (
        <div className="h-dvh overflow-y-auto px-4 py-6 md:px-6 md:py-8">
            <div className="mx-auto flex max-w-7xl flex-col gap-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <Button
                        variant="ghost"
                        onClick={() => router.back()}
                        className="w-full rounded-full border border-border/70 bg-background/30 px-4 sm:w-auto"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        Back to workspace
                    </Button>
                    <div className="section-kicker flex items-center gap-2 sm:self-auto">
                        <Sparkles className="h-3.5 w-3.5" />
                        Settings and personalization
                    </div>
                </div>

                {/* minmax(0,1fr) and not the implicit auto track: the
                    navigation is a row of cards, and an auto track sizes
                    itself to their widest content instead of to the phone.
                    The page then grew to 1646px and every setting was cut
                    off at the right edge. */}
                <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
                    <aside className="glass-panel min-w-0 rounded-[2rem] border border-border/70 p-4">
                        <div className="mb-6 px-2">
                            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Settings</h1>
                            <p className="mt-2 text-sm leading-6 text-muted-foreground">
                                Tune the workspace, define model defaults, and personalize how
                                OmniChat responds to you.
                            </p>
                        </div>

                        <SettingsNav sections={settingsSections} />
                    </aside>

                    <main className="glass-panel min-w-0 rounded-[2rem] border border-border/70 p-5 md:p-8">
                        {children}
                    </main>
                </div>
            </div>
        </div>
    );
}

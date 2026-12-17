import { Metadata } from "next";
import { EyeOff, KeyRound, MessageSquareMore, Server, ShieldCheck, Trash2 } from "lucide-react";

export const metadata: Metadata = {
    title: "Privacy | OmniChat",
};

const STORED = [
    {
        icon: KeyRound,
        title: "Your API keys",
        body: "Encrypted at rest with AES-256-GCM, the key derived from your ENCRYPTION_SECRET_KEY with PBKDF2. The browser only ever receives a hint (the last four characters); the key itself is decrypted on the server for one thing only - calling the provider you picked.",
    },
    {
        icon: Server,
        title: "Your conversations",
        body: "Messages, titles, projects and preferences live in your own database: SQLite on a desktop install, PostgreSQL when you host it. Deleting a conversation deletes its messages with it.",
    },
    {
        icon: MessageSquareMore,
        title: "Your prompt history",
        body: "Each turn rebuilds the prompt from that conversation's stored messages and sends it to the provider you selected, under that provider's own terms. OmniChat has no model of its own and does not train on anything you write.",
    },
];

const NOT_DONE = [
    "No analytics, no third-party trackers, no telemetry: the app talks to its own origin and to the provider you chose, and to nothing else.",
    "No account required to use a self-hosted install, and no OmniChat account is created for you without asking.",
    "No model training flags are sent to providers. Whether a provider trains on your data is that provider's policy, and OmniChat does not pretend to change it.",
];

export default function PrivacySettingsPage() {
    return (
        <div className="space-y-8">
            <div>
                <div className="section-kicker mb-3">Privacy</div>
                <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">What stays here, and what leaves</h2>
                <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
                    OmniChat holds your keys and your conversations so a chat can happen at all.
                    It sends exactly one thing outward: the prompt for the turn you started.
                    Everything below is what that means in practice.
                </p>
            </div>

            <section className="grid gap-6 xl:grid-cols-3">
                {STORED.map((item) => {
                    const Icon = item.icon;
                    return (
                        <div key={item.title} className="rounded-[1.75rem] border border-border/70 bg-background/30 p-4 sm:p-6">
                            <Icon className="h-5 w-5 text-primary" />
                            <h3 className="mt-4 text-lg font-semibold">{item.title}</h3>
                            <p className="mt-2 text-sm leading-6 text-muted-foreground">{item.body}</p>
                        </div>
                    );
                })}
            </section>

            <section className="rounded-[1.75rem] border border-border/70 bg-background/30 p-4 sm:p-6">
                <div className="mb-4 flex items-center gap-2 text-sm font-medium">
                    <ShieldCheck className="h-4 w-4 text-primary" />
                    What this app does not do
                </div>
                <ul className="space-y-3 text-sm leading-6 text-muted-foreground">
                    {NOT_DONE.map((line) => (
                        <li key={line} className="flex gap-3">
                            <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                            <span>{line}</span>
                        </li>
                    ))}
                </ul>
            </section>

            <section className="rounded-[1.75rem] border border-border/70 bg-background/30 p-4 sm:p-6">
                <div className="mb-4 flex items-center gap-2 text-sm font-medium">
                    <EyeOff className="h-4 w-4 text-primary" />
                    Private chat mode
                </div>
                <p className="text-sm leading-6 text-muted-foreground">
                    A private conversation is never written to the database: the transcript you
                    see is the only copy, and it disappears when you clear it. It does not change
                    what the provider receives - the turn is still sent, because that is how a
                    model answers - but nothing of it is kept on your side.
                </p>
            </section>

            <section className="rounded-[1.75rem] border border-border/70 bg-background/30 p-4 sm:p-6">
                <div className="mb-4 flex items-center gap-2 text-sm font-medium">
                    <Trash2 className="h-4 w-4 text-primary" />
                    Taking it back
                </div>
                <p className="text-sm leading-6 text-muted-foreground">
                    Every conversation can be deleted on its own from the sidebar, and
                    Settings &rarr; Chats has &quot;Delete all conversations&quot; for the lot.
                    Deleting a conversation removes its messages in the same operation; there is
                    no archive of it left behind.
                </p>
            </section>
        </div>
    );
}

import {
    BadgeInfo,
    CircleUserRound,
    KeyRound,
    MessageSquareMore,
    Paintbrush,
    Sparkles,
    Wand2,
} from "lucide-react";
import type { SettingsSection } from "@/components/settings/settings-nav";

// The settings taxonomy: General, Interface, Models, Chats, Personalization,
// Account, About. Privacy and Projects keep their own screens but belong to a
// section, so they hang under it instead of widening the list.
export const settingsSections: SettingsSection[] = [
    {
        href: "/settings/general",
        label: "General",
        description: "Language, chat defaults, and data",
        icon: Wand2,
        children: [{ href: "/settings/privacy", label: "Privacy and data" }],
    },
    {
        href: "/settings/interface",
        label: "Interface",
        description: "Theme, density, and layout",
        icon: Paintbrush,
    },
    {
        href: "/settings/models",
        label: "Models",
        description: "Providers, keys, and default model",
        icon: KeyRound,
    },
    {
        href: "/settings/chats",
        label: "Chats",
        description: "History, archive, and grouping",
        icon: MessageSquareMore,
        children: [{ href: "/settings/projects", label: "Projects" }],
    },
    {
        href: "/settings/personalization",
        label: "Personalization",
        description: "System prompt and greeting",
        icon: Sparkles,
    },
    {
        href: "/settings/account",
        label: "Account",
        description: "Profile and sign-in session",
        icon: CircleUserRound,
    },
    {
        href: "/settings/about",
        label: "About",
        description: "Version, scope, and current status",
        icon: BadgeInfo,
    },
];

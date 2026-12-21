import { redirect } from "next/navigation";

/**
 * The preferences page became the General section. The route stays so an old
 * bookmark, a stale link or a saved shortcut still lands on the settings it
 * used to open.
 */
export default function PreferencesSettingsPage() {
    redirect("/settings/general");
}

import { redirect } from "next/navigation";

/**
 * The settings index opens the first section of the taxonomy, so a bare
 * /settings never lands on an empty shell.
 */
export default function SettingsIndexPage() {
    redirect("/settings/general");
}

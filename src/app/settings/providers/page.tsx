import { redirect } from "next/navigation";

/**
 * The providers page became the Models section, which holds the same keys and
 * providers next to the default model they feed. The route stays so old
 * bookmarks and links still land on it.
 */
export default function ProvidersSettingsPage() {
    redirect("/settings/models");
}

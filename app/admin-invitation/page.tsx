import type { Metadata } from "next";
import { AdministratorInvitationPage } from "./registration";
export const metadata: Metadata = { title: "管理者の招待 | Reserve", robots: { index: false, follow: false }, referrer: "no-referrer" };
export default function Page() { return <AdministratorInvitationPage />; }

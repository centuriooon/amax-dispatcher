import type { Metadata } from "next";
import { CampaignsBoard } from "@/components/campaigns-board";

export const metadata: Metadata = { title: "Campaigns & Logs" };
export default function CampaignsPage() { return <CampaignsBoard />; }

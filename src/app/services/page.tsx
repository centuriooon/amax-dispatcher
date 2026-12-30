import type { Metadata } from "next";
import { ServicesManager } from "@/components/services-manager";

export const metadata: Metadata = { title: "Services & Providers" };
export default function ServicesPage() { return <ServicesManager />; }

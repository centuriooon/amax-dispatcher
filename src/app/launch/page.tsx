import type { Metadata } from "next";
import { LaunchForm } from "@/components/launch-form";

export const metadata: Metadata = { title: "Launch Campaign" };
export default function LaunchPage() { return <LaunchForm />; }

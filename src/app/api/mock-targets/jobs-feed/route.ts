import { NextResponse } from "next/server";

/**
 * MOCK TARGET — junior jobs feed (JSON API). Job list changes over time so
 * the SHA-256 diff monitor detects content changes.
 */

type Job = { id: number; title: string; company: string; location: string; salary: string; postedAt: string };

const COMPANIES = ["NebulaLabs", "ByteForge", "DataCove", "KubeWorks", "PixelPilot", "SolaraSoft", "VectorHub", "OrbitML"];
const ROLES = [
  "Backend Developer (Junior)",
  "Junior Frontend Engineer",
  "QA Automation Junior",
  "Junior DevOps Engineer",
  "Junior Full-Stack Developer",
  "Data Analyst Junior",
  "Support Engineer (Junior)",
  "Junior TypeScript Developer",
];

function jobsAt(slot: number): Job[] {
  const role = ROLES[slot % ROLES.length];
  const company = COMPANIES[(slot * 3 + 1) % COMPANIES.length];
  return [
    {
      id: 1000 + slot,
      title: role,
      company,
      location: "Madrid (Hybrid)",
      salary: "22.000 – 27.000 €/año",
      postedAt: new Date(slot * 86_400_000).toISOString(),
    },
    {
      id: 1000 + slot - 1,
      title: ROLES[(slot + 4) % ROLES.length],
      company: COMPANIES[(slot + 2) % COMPANIES.length],
      location: "Remote (EU)",
      salary: "20.000 – 25.000 €/año",
      postedAt: new Date((slot - 1) * 86_400_000).toISOString(),
    },
  ];
}

export async function GET(): Promise<NextResponse> {
  const slot = Math.floor(Date.now() / (6 * 3_600_000)); // feed rotates every 6h
  const payload = {
    status: "ok",
    updatedSlot: slot,
    count: jobsAt(slot).length,
    jobs: jobsAt(slot),
  };
  return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
}

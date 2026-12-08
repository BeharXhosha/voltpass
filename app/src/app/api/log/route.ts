import { NextResponse } from "next/server";
import { recentCalls } from "@/server/db";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(recentCalls(80));
}

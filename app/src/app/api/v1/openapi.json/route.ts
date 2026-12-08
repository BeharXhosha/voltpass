import { NextResponse } from "next/server";
import { openApiSpec } from "@/server/openapi";
import { config } from "@/server/config";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(openApiSpec(`${config.publicUrl}/api/v1`));
}

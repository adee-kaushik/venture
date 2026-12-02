import { persistent } from "@/lib/database";
import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin-auth";
import { store } from "@/lib/store";
import { whatsappReadiness } from "@/lib/whatsapp-config";

async function handleGET(req: NextRequest) {
  if (!isAdminRequest(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { searchParams } = new URL(req.url);
  const businessId = searchParams.get("businessId") || "biz-coaching-1";
  const business = store.getBusiness(businessId);
  if (!business) return NextResponse.json({ error: "Business not found" }, { status: 404 });
  const whatsapp = whatsappReadiness(business.slug);
  const stats = store.getStats(businessId);
  return NextResponse.json({ success: true, stats, integrations: { replyMode: process.env.ANTHROPIC_API_KEY ? "AI provider connected" : "Knowledge-based replies (AI provider not connected)", whatsapp: whatsapp.configured, whatsappSetup: whatsapp, storage: "PostgreSQL connected" } }, { headers: { 'Cache-Control': 'no-store' } });
}

export const GET = persistent(handleGET);

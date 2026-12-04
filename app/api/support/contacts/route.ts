import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "../../../../lib/supabase/server";

export const runtime = "nodejs";

export async function GET() {
  try {
    const auth = await createServerSupabaseClient();
    const { data: { user }, error: authError } = await auth.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Please sign in to view support contacts." }, { status: 401 });

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceKey) throw new Error("Server-side Supabase service role key is not configured.");
    const admin = createSupabaseClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

    const { data: ownerId, error: ownerError } = await auth.rpc("current_business_owner_id");
    if (ownerError || !ownerId) {
      return NextResponse.json({ error: "Your account is not currently linked to a business." }, { status: 403 });
    }

    const { data: settings, error } = await admin.from("business_settings")
      .select("business_name, support_phone, support_email, support_whatsapp")
      .eq("owner_id", ownerId).maybeSingle();
    if (error) throw error;

    return NextResponse.json({
      business: settings ? {
        name: settings.business_name || "Your business",
        phone: settings.support_phone || "",
        email: settings.support_email || "",
        whatsapp: settings.support_whatsapp || ""
      } : null
    });
  } catch (error) {
    console.error("[support-contacts] GET failed:", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to load support contacts." }, { status: 500 });
  }
}

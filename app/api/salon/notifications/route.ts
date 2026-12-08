import { NextRequest, NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "../../../../lib/supabase/server";

export const runtime = "nodejs";

function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase server credentials are not configured.");
  return createSupabaseClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

function normalizeKenyanPhone(value: string) {
  const digits = value.replace(/[^0-9]/g, "");
  if (digits.startsWith("0") && digits.length === 10) return "254" + digits.slice(1);
  if (digits.startsWith("254") && digits.length === 12) return digits;
  if (digits.startsWith("7") && digits.length === 9) return "254" + digits;
  return "";
}

async function sendSms(to: string, message: string) {
  const username = process.env.AT_USERNAME;
  const apiKey = process.env.AT_API_KEY;
  const sender = process.env.AT_SENDER_ID || "MINGLEPOS";
  if (!username || !apiKey) return { status: "skipped" as const, error: "SMS provider is not configured." };
  const body = new URLSearchParams({ username, to: "+" + to, message, from: sender });
  const response = await fetch("https://api.africastalking.com/version1/messaging", {
    method: "POST",
    headers: { apiKey, Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result?.SMSMessageData?.Recipients?.some((r: any) => r.status !== "Success")) {
    throw new Error(result?.SMSMessageData?.Message || "SMS provider rejected the message.");
  }
  const recipient = result?.SMSMessageData?.Recipients?.[0];
  return { status: "sent" as const, id: recipient?.messageId || "" };
}

async function sendWhatsApp(to: string, customerName: string, businessName: string, serviceName: string, appointmentTime: string) {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const template = process.env.WHATSAPP_APPOINTMENT_TEMPLATE || "salon_appointment_confirmation";
  const language = process.env.WHATSAPP_TEMPLATE_LANGUAGE || "en";
  if (!token || !phoneNumberId) return { status: "skipped" as const, error: "WhatsApp Cloud API is not configured." };
  const response = await fetch(`https://graph.facebook.com/v22.0/${phoneNumberId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp", recipient_type: "individual", to,
      type: "template",
      template: { name: template, language: { code: language }, components: [{
        type: "body", parameters: [
          { type: "text", text: customerName },
          { type: "text", text: businessName },
          { type: "text", text: serviceName },
          { type: "text", text: appointmentTime },
        ],
      }] },
    }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result?.error?.message || "WhatsApp provider rejected the message.");
  return { status: "sent" as const, id: result?.messages?.[0]?.id || "" };
}

export async function POST(request: NextRequest) {
  try {
    const auth = await createServerSupabaseClient();
    const { data: { user }, error: authError } = await auth.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
    const { appointment_id } = await request.json();
    if (typeof appointment_id !== "string") return NextResponse.json({ error: "Appointment ID is required." }, { status: 400 });

    const admin = adminClient();
    const { data: membership, error: membershipError } = await admin.from("business_memberships")
      .select("owner_id, role, active").eq("user_id", user.id).eq("active", true).maybeSingle();
    if (membershipError) throw membershipError;
    if (!membership) return NextResponse.json({ error: "Your account is not linked to a business." }, { status: 403 });

    const ownerId = membership.owner_id;
    const { data: appointment, error: appointmentError } = await admin.from("salon_appointments")
      .select("id, owner_id, customer_name, customer_phone, notification_consent, starts_at, status, service_id")
      .eq("id", appointment_id).eq("owner_id", ownerId).maybeSingle();
    if (appointmentError) throw appointmentError;
    if (!appointment || appointment.status !== "confirmed") return NextResponse.json({ error: "Confirmed appointment not found." }, { status: 404 });
    if (!appointment.notification_consent || !appointment.customer_phone) {
      return NextResponse.json({ success: true, message: "Appointment saved. Customer did not opt in to notifications." });
    }

    const phone = normalizeKenyanPhone(appointment.customer_phone);
    if (!phone) return NextResponse.json({ error: "Customer phone must be a valid Kenyan mobile number." }, { status: 400 });
    const [{ data: service, error: serviceError }, { data: settings }] = await Promise.all([
      admin.from("salon_services").select("name").eq("id", appointment.service_id).eq("owner_id", ownerId).single(),
      admin.from("business_settings").select("business_name").eq("owner_id", ownerId).maybeSingle(),
    ]);
    if (serviceError) throw serviceError;
    const businessName = settings?.business_name || "Your salon";
    const when = new Date(appointment.starts_at).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Nairobi" });
    const message = `Hello ${appointment.customer_name}, your appointment at ${businessName} for ${service.name} is confirmed for ${when}. We look forward to seeing you.`;

    const outcomes = await Promise.all((["sms", "whatsapp"] as const).map(async (channel) => {
      const { data: existing } = await admin.from("salon_notification_logs").select("status")
        .eq("appointment_id", appointment.id).eq("channel", channel).maybeSingle();
      if (existing?.status === "sent") return { channel, status: "sent" };
      let attempt: { status: "sent" | "skipped" | "failed"; id?: string; error?: string };
      try {
        attempt = channel === "sms"
          ? await sendSms(phone, message)
          : await sendWhatsApp(phone, appointment.customer_name, businessName, service.name, when);
      } catch (sendError) {
        attempt = { status: "failed", error: sendError instanceof Error ? sendError.message : "Provider delivery failed." };
      }
      const log = {
        owner_id: ownerId, appointment_id: appointment.id, channel, recipient: "+" + phone,
        status: attempt.status, provider_message_id: attempt.id || "",
        error_message: attempt.error || "", updated_at: new Date().toISOString(),
      };
      const { error: logError } = await admin.from("salon_notification_logs").upsert(log, { onConflict: "appointment_id,channel" });
      if (logError) throw logError;
      return { channel, status: attempt.status };
    }));
    return NextResponse.json({ success: true, notifications: outcomes });
  } catch (error) {
    console.error("[salon-notifications] dispatch failed:", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to send appointment notifications." }, { status: 500 });
  }
}

// ARYANZZ server-side transactional email service.
// Mailtarget is the preferred provider; Resend remains an optional fallback.
// Never return or log API keys from authentication endpoints.
const MAILTARGET_URL = "https://transmission.mailtarget.co/v1/layang/transmissions";
const MAILTARGET_SANDBOX_SENDER = "default@sandbox.mailtarget.co";

export function emailProviderConfig(env = {}) {
  if (String(env.MAILTARGET_API_KEY || "").trim()) {
    const from = String(env.MAILTARGET_FROM_EMAIL || MAILTARGET_SANDBOX_SENDER).trim();
    return {
      name: "mailtarget",
      ready: /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(from),
      sandbox: /@sandbox\.mailtarget\.co$/i.test(from)
    };
  }
  const key = String(env.RESEND_API_KEY || "").trim();
  const from = String(env.AUTH_EMAIL_FROM || "").trim();
  return { name: key ? "resend" : "none", ready: !!key && !!from, sandbox: /onboarding@resend\.dev/i.test(from) };
}

export async function sendAuthEmail(env, { to, subject, text, html }) {
  const provider = emailProviderConfig(env);
  if (!provider.ready) throw new Error("EMAIL_PROVIDER_NOT_CONFIGURED");
  let response;
  if (provider.name === "mailtarget") {
    response = await fetch(MAILTARGET_URL, {
      method: "POST",
      headers: {
        accept: "application/json",
        authorization: "Bearer " + String(env.MAILTARGET_API_KEY).trim(),
        "content-type": "application/json"
      },
      body: JSON.stringify({
        bodyText: text,
        bodyHtml: html,
        from: { email: String(env.MAILTARGET_FROM_EMAIL || MAILTARGET_SANDBOX_SENDER).trim(), name: "ARYANZZ Security" },
        subject,
        to: [{ email: to, name: "" }],
        optionsAttributes: { transactional: true, clickTracking: false, openTracking: false }
      })
    });
  } else {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: "Bearer " + String(env.RESEND_API_KEY), "content-type": "application/json" },
      body: JSON.stringify({ from: String(env.AUTH_EMAIL_FROM), to: [to], subject, text, html })
    });
  }
  if (!response.ok) {
    console.error("[ARYANZZ_AUTH] email_provider_error", provider.name, response.status);
    throw new Error("EMAIL_PROVIDER_SEND_FAILED");
  }
  return true; // Accepted by provider, not proof of inbox delivery.
}

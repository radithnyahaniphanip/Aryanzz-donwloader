const TOKEN_LIFETIME_SECONDS = 7 * 24 * 60 * 60;

function base64Url(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/=/g, "").replace(/\\+/g, "-").replace(/\\//g, "_");
}

function encodeJson(value) {
  return base64Url(new TextEncoder().encode(JSON.stringify(value)));
}

function decodePrivateKey(pem) {
  const normalized = String(pem || "").replace(/\\\\n/g, "\n").trim();
  const match = normalized.match(/^-----BEGIN PRIVATE KEY-----([\\s\\S]+)-----END PRIVATE KEY-----$/);
  if (!match) throw new Error("Invalid Apple Music private key PEM.");
  const encoded = match[1].replace(/\\s+/g, "");
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function createAppleMusicDeveloperToken(env, nowSeconds = Math.floor(Date.now() / 1000)) {
  const teamId = String(env?.APPLE_MUSIC_TEAM_ID || "").trim();
  const keyId = String(env?.APPLE_MUSIC_KEY_ID || "").trim();
  const privateKeyPem = String(env?.APPLE_MUSIC_PRIVATE_KEY_P8 || "").trim();

  if (!teamId || !keyId || !privateKeyPem) {
    throw new Error("Apple Music developer credentials are not configured.");
  }
  if (!/^[A-Za-z0-9]{6,32}$/.test(teamId) || !/^[A-Za-z0-9]{6,32}$/.test(keyId)) {
    throw new Error("Apple Music Team ID or Key ID format is invalid.");
  }

  const header = encodeJson({ alg: "ES256", kid: keyId, typ: "JWT" });
  const issuedAt = Math.max(0, Math.floor(nowSeconds));
  const expiresAt = issuedAt + TOKEN_LIFETIME_SECONDS;
  const payload = encodeJson({ iss: teamId, iat: issuedAt, exp: expiresAt });
  const signingInput = header + "." + payload;

  const key = await crypto.subtle.importKey(
    "pkcs8",
    decodePrivateKey(privateKeyPem),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"]
  );
  const signature = new Uint8Array(await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    new TextEncoder().encode(signingInput)
  ));
  if (signature.length !== 64) {
    throw new Error("Unexpected ES256 signature length.");
  }
  return {
    token: signingInput + "." + base64Url(signature),
    issuedAt,
    expiresAt
  };
}

export async function handleAppleMusicDeveloperToken(request, env) {
  if (request.method !== "GET") {
    return jsonResponse({ ok: false, code: "METHOD_NOT_ALLOWED", error: "Metode tidak diizinkan." }, 405);
  }
  if (String(env?.ARYANZZ_MUSIC_PROVIDER_AUTH_ENABLED || "false").toLowerCase() !== "true") {
    return jsonResponse({ ok: false, code: "PROVIDER_AUTH_DISABLED", error: "Integrasi Apple Music belum diaktifkan." }, 404);
  }
  try {
    const result = await createAppleMusicDeveloperToken(env);
    return jsonResponse({
      ok: true,
      provider: "apple_music",
      tokenType: "Bearer",
      token: result.token,
      expiresAt: new Date(result.expiresAt * 1000).toISOString()
    }, 200);
  } catch (error) {
    // Do not return provider credentials, PEM contents, or crypto error details to clients.
    console.error("[ARYANZZ_MUSIC_AUTH] apple_developer_token_unavailable",
      error instanceof Error ? error.name : "unknown");
    return jsonResponse({
      ok: false,
      code: "APPLE_MUSIC_TOKEN_UNAVAILABLE",
      error: "Token Apple Music belum dapat diterbitkan. Periksa konfigurasi secret pada Worker."
    }, 503);
  }
}

function jsonResponse(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store, max-age=0",
      "pragma": "no-cache",
      "x-content-type-options": "nosniff"
    }
  });
}

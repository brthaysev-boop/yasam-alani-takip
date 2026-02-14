// Netlify Function proxy to Google Apps Script Web App (avoids browser CORS)
export async function handler(event, context) {
  const CORS_HEADERS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS"
  };

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: CORS_HEADERS, body: "" };
  }

  if (event.httpMethod !== "POST") {
    return { statusCode: 405, headers: CORS_HEADERS, body: JSON.stringify({ ok:false, error:"Method not allowed" }) };
  }

  let body = event.body || "";
  // Accept either JSON or x-www-form-urlencoded
  let action = "";
  let payload = {};

  const ct = (event.headers["content-type"] || event.headers["Content-Type"] || "").toLowerCase();

  try {
    if (ct.includes("application/json")) {
      const obj = JSON.parse(body || "{}");
      action = (obj.action || "").trim();
      payload = obj.payload ?? {};
    } else {
      const params = new URLSearchParams(body);
      action = (params.get("action") || "").trim();
      const p = params.get("payload") || "{}";
      payload = JSON.parse(p);
    }
  } catch (e) {
    return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ ok:false, error:"Bad request body" }) };
  }

  // Forward to Apps Script as x-www-form-urlencoded (no preflight server-side anyway)
  const fwd = new URLSearchParams();
  fwd.set("action", action);
  fwd.set("payload", JSON.stringify(payload));

  try {
    const resp = await fetch("https://script.google.com/macros/s/AKfycbx6csAE__0RmmvvcUFKk7CnfmSmDM5e36XI96xPqKzf4S5jLxM_V4CYWkU8uYIUhpbugQ/exec", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8"
      },
      body: fwd.toString()
    });
    const text = await resp.text();
    // Pass through JSON if possible, else wrap
    let out;
    try { out = JSON.parse(text); } catch (e) { out = { ok:false, error:"Non-JSON response", raw: text.slice(0, 500) }; }
    return {
      statusCode: 200,
      headers: { ...CORS_HEADERS, "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(out)
    };
  } catch (e) {
    return {
      statusCode: 502,
      headers: { ...CORS_HEADERS, "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ ok:false, error:"Proxy fetch failed" })
    };
  }
}

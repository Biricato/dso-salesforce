export interface Env {
  SF_TOKEN_URL: string;
  SF_API_VERSION: string;
  ALLOWED_ORIGINS: string;
  SF_CLIENT_ID: string;
  SF_CLIENT_SECRET: string;
  SF_USERNAME: string;
  SF_PASSWORD: string;
}

interface TokenResponse {
  access_token: string;
  instance_url: string;
  issued_at: string;
}

interface CachedToken {
  accessToken: string;
  instanceUrl: string;
  expiresAt: number;
}

let cachedToken: CachedToken | null = null;

const TOKEN_TTL_MS = 90 * 60 * 1000;

interface LeadPayload {
  FirstName?: string;
  LastName: string;
  Email: string;
  AdditionalEmail__c?: string;
  Phone?: string;
  PhoneCountryCode__c?: string;
  MobilePhone?: string;
  CountryCode__c?: string;
  Company?: string;
  BusinessType__c?: string;
  LeadPurpose__c?: string;
  LeadInterest__c?: string;
  LeadSecondaryInterest__c?: string;
  Is_UAE_Resident__c?: string;
  LinkedInURL__c?: string;
  OtherSocialMediaProfiles__c?: string;
  Topic__c?: string;
  SpecifyOtherDetails__c?: string;
  LeadSource?: string;
  Description?: string;
  Comments__c: string;
  LeadChannel__c: string;
  LeadMedium__c: string;
  Touchpoints__c: string;
  LandingPage__c?: string;
  Campaign__c?: string;
  HowDidYouHearAboutUs__c: string;
  MarketingOptIn__c: string;
}

function corsHeaders(origin: string | null, allowed: string[]): HeadersInit {
  const isAllowed = origin && allowed.includes(origin);
  return {
    "Access-Control-Allow-Origin": isAllowed ? origin : allowed[0] ?? "",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(body: unknown, init: ResponseInit & { headers?: HeadersInit } = {}): Response {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
}

async function getToken(env: Env): Promise<CachedToken> {
  if (cachedToken && cachedToken.expiresAt > Date.now()) {
    return cachedToken;
  }

  const body = new URLSearchParams({
    grant_type: "password",
    client_id: env.SF_CLIENT_ID,
    client_secret: env.SF_CLIENT_SECRET,
    username: env.SF_USERNAME,
    password: env.SF_PASSWORD,
  });

  const res = await fetch(env.SF_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Salesforce auth failed: ${res.status} ${text}`);
  }

  const data = (await res.json()) as TokenResponse;
  cachedToken = {
    accessToken: data.access_token,
    instanceUrl: data.instance_url,
    expiresAt: Date.now() + TOKEN_TTL_MS,
  };
  return cachedToken;
}

async function createLead(env: Env, lead: LeadPayload): Promise<{ id: string }> {
  const token = await getToken(env);
  const url = `${token.instanceUrl}/services/data/${env.SF_API_VERSION}/sobjects/Lead`;

  const send = async (accessToken: string) =>
    fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(lead),
    });

  let res = await send(token.accessToken);

  if (res.status === 401) {
    cachedToken = null;
    const fresh = await getToken(env);
    res = await send(fresh.accessToken);
  }

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Lead create failed: ${res.status} ${text}`);
  }

  return (await res.json()) as { id: string };
}

function validate(input: unknown): { ok: true; lead: LeadPayload } | { ok: false; error: string } {
  if (!input || typeof input !== "object") return { ok: false, error: "Invalid body" };
  const b = input as Record<string, unknown>;

  const email = typeof b.Email === "string" ? b.Email.trim() : "";
  const lastName = typeof b.LastName === "string" ? b.LastName.trim() : "";

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Invalid email" };
  if (!lastName) return { ok: false, error: "LastName is required" };

  const pick = (k: string) => (typeof b[k] === "string" ? (b[k] as string).trim() || undefined : undefined);
  const digits = (k: string) => {
    const v = pick(k);
    return v ? v.replace(/\D/g, "") || undefined : undefined;
  };
  const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
  // Drop a malformed optional email rather than failing the whole lead.
  const additionalEmail = (() => {
    const v = pick("AdditionalEmail__c");
    return v && isEmail(v) ? v : undefined;
  })();

  const comments = pick("Comments__c") ?? pick("Description");
  if (!comments) return { ok: false, error: "Message is required" };

  const optIn = pick("MarketingOptIn__c");
  const marketingOptIn = optIn === "Yes" || optIn === "No" || optIn === "Removed" ? optIn : "Unspecified";

  const leadSourceAllowed = new Set([
    "Search",
    "Traditional Marketing",
    "Referral",
    "Social Media",
    "Events & Conferences",
    "FDI Business Development",
    "Other",
    "LinkedIn",
  ]);
  const rawLeadSource = pick("LeadSource");
  const leadSource = rawLeadSource && leadSourceAllowed.has(rawLeadSource) ? rawLeadSource : "Search";

  return {
    ok: true,
    lead: {
      Email: email,
      LastName: lastName,
      FirstName: pick("FirstName"),
      AdditionalEmail__c: additionalEmail,
      Phone: digits("Phone"),
      PhoneCountryCode__c: pick("PhoneCountryCode__c"),
      MobilePhone: digits("MobilePhone"),
      CountryCode__c: pick("CountryCode__c"),
      Company: pick("Company") ?? "Website Lead",
      BusinessType__c: pick("BusinessType__c"),
      LeadPurpose__c: pick("LeadPurpose__c"),
      LeadInterest__c: pick("LeadInterest__c"),
      LeadSecondaryInterest__c: pick("LeadSecondaryInterest__c"),
      Is_UAE_Resident__c: pick("Is_UAE_Resident__c"),
      LinkedInURL__c: pick("LinkedInURL__c"),
      OtherSocialMediaProfiles__c: pick("OtherSocialMediaProfiles__c"),
      Topic__c: pick("Topic__c"),
      SpecifyOtherDetails__c: pick("SpecifyOtherDetails__c"),
      LeadSource: leadSource,
      Description: pick("Description") ?? comments,
      Comments__c: comments,
      LeadChannel__c: pick("LeadChannel__c") ?? "Not Specified",
      LeadMedium__c: pick("LeadMedium__c") ?? "Organic Search",
      Touchpoints__c: pick("Touchpoints__c") ?? "Website",
      LandingPage__c: pick("LandingPage__c"),
      Campaign__c: pick("Campaign__c"),
      HowDidYouHearAboutUs__c: pick("HowDidYouHearAboutUs__c") ?? "Online search",
      MarketingOptIn__c: marketingOptIn,
    },
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const allowed = env.ALLOWED_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean);
    const origin = request.headers.get("Origin");
    const cors = corsHeaders(origin, allowed);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    if (request.method !== "POST") {
      return json({ error: "Method not allowed" }, { status: 405, headers: cors });
    }

    if (origin && !allowed.includes(origin)) {
      return json({ error: "Origin not allowed" }, { status: 403, headers: cors });
    }

    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      return json({ error: "Invalid JSON" }, { status: 400, headers: cors });
    }

    const result = validate(payload);
    if (!result.ok) {
      return json({ error: result.error }, { status: 400, headers: cors });
    }

    try {
      const { id } = await createLead(env, result.lead);
      return json({ ok: true, id }, { status: 200, headers: cors });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("Lead create error:", message);
      return json({ error: "Upstream error" }, { status: 502, headers: cors });
    }
  },
};

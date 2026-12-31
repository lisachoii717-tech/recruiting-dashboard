import crypto from "crypto";

// 인사대시보드 → 채용대시보드로 넘어올 때 로그인을 생략시켜주는 통행증(SSO 토큰)
// 검증 로직입니다. 토큰 형식: `${base64url(JSON({email, exp}))}.${hmacHex}`
// — 인사대시보드 쪽에서 같은 SSO_SHARED_SECRET으로 서명해서 만들어 보내줘야 합니다.
// 유효시간을 짧게(기본 60초) 둬서, 링크가 새거나 재사용돼도 오래 악용되지 않게 합니다.
const MAX_AGE_SECONDS = 60;

function base64UrlDecode(str) {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/").padEnd(str.length + ((4 - (str.length % 4)) % 4), "=");
  return Buffer.from(padded, "base64").toString("utf8");
}

function sign(payloadB64, secret) {
  return crypto.createHmac("sha256", secret).update(payloadB64).digest("hex");
}

// 유효하면 { email } 반환, 아니면 null (이유는 서버 로그에만 남기고 사용자에게는 노출하지 않습니다).
export function verifySsoToken(token) {
  const secret = process.env.SSO_SHARED_SECRET;
  if (!secret) {
    console.error("[verifySsoToken] SSO_SHARED_SECRET이 설정되어 있지 않습니다.");
    return null;
  }
  if (!token || typeof token !== "string" || !token.includes(".")) return null;

  const [payloadB64, signature] = token.split(".");
  const expectedSignature = sign(payloadB64, secret);

  const sigBuf = Buffer.from(signature ?? "", "hex");
  const expectedBuf = Buffer.from(expectedSignature, "hex");
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    console.error("[verifySsoToken] 서명이 일치하지 않습니다.");
    return null;
  }

  let payload;
  try {
    payload = JSON.parse(base64UrlDecode(payloadB64));
  } catch {
    console.error("[verifySsoToken] 페이로드 파싱 실패.");
    return null;
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (!payload.email || !payload.exp || payload.exp < nowSeconds || payload.exp > nowSeconds + MAX_AGE_SECONDS) {
    console.error("[verifySsoToken] 토큰이 만료되었거나 유효기간이 비정상입니다.");
    return null;
  }

  return { email: String(payload.email).trim().toLowerCase() };
}

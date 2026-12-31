// Supabase 주소가 없으면 데모 모드 — 가상 데이터로 모든 화면이 열리고, 저장은 막습니다.
export const IS_DEMO = !process.env.NEXT_PUBLIC_SUPABASE_URL;

// 가상 데이터의 기준 시각. 데모에서는 언제 열어도 같은 화면이 보이도록 "지금"을 이 시각으로 고정합니다.
export const DEMO_NOW = "2026-10-07T01:00:00Z";

export function now() {
  return IS_DEMO ? new Date(DEMO_NOW) : new Date();
}

// 저장 버튼을 눌렀을 때 화면 쪽에서 먼저 호출합니다.
export function assertWritable() {
  if (IS_DEMO) throw new Error("데모에서는 저장되지 않아요. 화면과 검사 기능만 체험할 수 있습니다.");
}

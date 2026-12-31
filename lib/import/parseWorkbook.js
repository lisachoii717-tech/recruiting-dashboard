import { normalizePositionText } from "@/lib/data/positionAliases";
import { manwonFromText, normalizeName, salaryText, toDateOnly, toDateTime } from "./rules";

// 플랫폼에서 받은 엑셀 파일을 그대로 넣으면 어느 플랫폼 파일인지 알아보고, 대시보드에
// 필요한 칸만 뽑아 같은 모양의 행으로 바꿉니다. 전화번호·이메일·학력·생년 같은 칸은
// 여기서 버려서 서버로 보내지도, 저장하지도 않습니다.
//
// 반환: { source, rows, detail } 또는 { source: null, error }
export function parseWorkbook(XLSX, wb, fileName) {
  const greetingSheet = wb.SheetNames.find((n) => headerOf(XLSX, wb.Sheets[n]).includes("지원자 ID"));
  if (greetingSheet) return parseGreeting(XLSX, wb.Sheets[greetingSheet], fileName);

  for (const name of wb.SheetNames) {
    const sheet = sheetRows(XLSX, wb.Sheets[name]);
    if (findHeader(sheet, ["사번", "입사일", "재직상태"]) >= 0) return parseHr(XLSX, sheet, fileName);
    if (surveyColumns(sheet[0] ?? [])) return parseSurvey(XLSX, sheet, fileName);
  }

  const first = wb.Sheets[wb.SheetNames[0]];
  const firstRows = sheetRows(XLSX, first);
  if (findHeader(firstRows, ["지원자명", "접수 일시"]) >= 0) return parseWanted(XLSX, wb, fileName);
  if (findHeader(firstRows, ["지원 포지션명", "지원일", "상태"]) >= 0) return parseGroupby(firstRows, fileName);
  if (findHeader(firstRows, ["진행 단계", "지원/수락 일자"]) >= 0) return parseRemember(firstRows, fileName);

  return {
    source: null,
    error:
      "어떤 파일인지 알아보지 못했어요. 원티드·그룹바이·리멤버·그리팅에서 내려받은 원본, 연봉 설문 응답 시트, 인사 데이터(임직원 마스터) 파일인지 확인해주세요.",
  };
}

// 리멤버 파일은 시트 범위 정보(!ref)가 "A1:A26"처럼 잘못 적혀 있어서, 실제 칸을 훑어서 다시 잡습니다.
function sheetRows(XLSX, ws) {
  const cells = Object.keys(ws).filter((k) => k[0] !== "!");
  if (cells.length) {
    let maxR = 0;
    let maxC = 0;
    cells.forEach((k) => {
      const { r, c } = XLSX.utils.decode_cell(k);
      if (r > maxR) maxR = r;
      if (c > maxC) maxC = c;
    });
    ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } });
  }
  return XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, raw: true, blankrows: false });
}

function headerOf(XLSX, ws) {
  const rows = sheetRows(XLSX, ws);
  return (rows[0] ?? []).map((h) => String(h ?? "").trim());
}

function findHeader(rows, required) {
  const limit = Math.min(rows.length, 15);
  for (let i = 0; i < limit; i++) {
    const cells = (rows[i] ?? []).map((c) => String(c ?? "").trim());
    if (required.every((r) => cells.includes(r))) return i;
  }
  return -1;
}

function tableFrom(rows, headerIdx) {
  const header = rows[headerIdx].map((h) => String(h ?? "").trim());
  return rows.slice(headerIdx + 1).map((r, i) => {
    const obj = { __line: headerIdx + i + 2 };
    header.forEach((h, ci) => {
      if (h && !(h in obj)) obj[h] = r[ci];
    });
    return obj;
  });
}

// 엑셀이 날짜를 숫자(일련번호)로 주는 경우와 글자로 주는 경우를 모두 "YYYY-MM-DD HH:mm"로.
function cellDateTime(XLSX, v) {
  if (typeof v === "number") {
    const d = XLSX.SSF.parse_date_code(v);
    if (!d) return null;
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.y}-${pad(d.m)}-${pad(d.d)} ${pad(d.H)}:${pad(d.M)}`;
  }
  return toDateTime(v);
}

function text(v) {
  const s = String(v ?? "").trim();
  return s || null;
}

// 지원 기록 하나를 가리키는 고유 키 — 같은 사람이 같은 시각에 두 공고에 지원할 수도 있어서
// 공고명까지 넣습니다. 다음 업로드 때 이 키로 같은 기록을 찾아 업데이트합니다.
function recordKey(source, name, positionText, appliedAt) {
  return `${source}:${normalizeName(name)}:${normalizePositionText(positionText)}:${appliedAt}`;
}

function baseRow(fields) {
  return {
    name: null,
    positionText: null,
    postingId: null,
    appliedAt: null,
    stageLabel: null,
    outcome: null,
    rejectedAt: null,
    hireDate: null,
    rejectionReason: null,
    currentSalary: null,
    desiredSalary: null,
    availableDate: null,
    originPath: null,
    greetingId: null,
    sourceKey: null,
    ...fields,
  };
}

// ── 원티드: 월별 시트, 시트마다 같은 머리글 ─────────────────
function parseWanted(XLSX, wb, fileName) {
  const rows = [];
  wb.SheetNames.forEach((sheetName) => {
    const sheetRowsList = sheetRows(XLSX, wb.Sheets[sheetName]);
    const hi = findHeader(sheetRowsList, ["지원자명", "접수 일시"]);
    if (hi < 0) return;
    tableFrom(sheetRowsList, hi).forEach((r) => {
      const name = text(r["지원자명"]);
      if (!name && !text(r["포지션명"])) return;
      const appliedAt = cellDateTime(XLSX, r["접수 일시"]);
      const rejectedAt = cellDateTime(XLSX, r["불합격 일시"]);
      const cancelledAt = cellDateTime(XLSX, r["취소 일시"]);
      const hiredAt = cellDateTime(XLSX, r["최종 합격 일시"]);
      const result = String(r["합격 불합격 여부"] ?? "");
      let outcome = "active";
      if (hiredAt || (/합격/.test(result) && !/불합격/.test(result))) outcome = "hired";
      else if (rejectedAt || /불합격/.test(result)) outcome = "rejected";
      else if (cancelledAt) outcome = "withdrawn";
      rows.push(
        baseRow({
          source: "원티드",
          fileName,
          where: `${sheetName} 시트 ${r.__line}행`,
          name,
          positionText: text(r["포지션명"]),
          appliedAt,
          stageLabel: text(r["현재상태"]) ?? "",
          outcome,
          rejectedAt: toDateOnly(outcome === "withdrawn" ? cancelledAt : rejectedAt),
          hireDate: toDateOnly(hiredAt),
          sourceKey: name && appliedAt ? recordKey("원티드", name, r["포지션명"], appliedAt) : null,
        })
      );
    });
  });
  return { source: "원티드", rows, detail: `시트 ${wb.SheetNames.length}개` };
}

// ── 그룹바이: 1행 제목, 상태 칸에 "불합격 (2026-05-08 14:37)"처럼 결과+날짜 ──
function parseGroupby(sheetRowsList, fileName) {
  const hi = findHeader(sheetRowsList, ["지원 포지션명", "지원일", "상태"]);
  const rows = tableFrom(sheetRowsList, hi)
    .filter((r) => text(r["이름"]) || text(r["지원 포지션명"]))
    .map((r) => {
      const name = text(r["이름"]);
      const appliedAt = toDateTime(r["지원일"]);
      const status = String(r["상태"] ?? "").trim();
      const m = status.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
      const label = (m ? m[1] : status).trim();
      return baseRow({
        source: "그룹바이",
        fileName,
        where: `${r.__line}행`,
        name,
        positionText: text(r["지원 포지션명"]),
        appliedAt,
        stageLabel: label,
        rejectedAt: m ? toDateOnly(m[2]) : null,
        hireDate: m && /합격/.test(label) && !/불합격/.test(label) ? toDateOnly(m[2]) : null,
        sourceKey: name && appliedAt ? recordKey("그룹바이", name, r["지원 포지션명"], appliedAt) : null,
      });
    });
  return { source: "그룹바이", rows, detail: null };
}

// ── 리멤버: 포지션마다 파일 1개. 2행에 공고명, 5행이 머리글, 아래에 안내 문구 ──
function parseRemember(sheetRowsList, fileName) {
  const hi = findHeader(sheetRowsList, ["진행 단계", "지원/수락 일자"]);
  // 머리글 위쪽 제목 줄 중 회사명/담당자/날짜가 아닌 첫 줄이 공고명입니다.
  const title =
    sheetRowsList
      .slice(0, hi)
      .map((r) => String(r?.[0] ?? "").trim())
      .find((t) => t && !/^\(주\)|^담당자|^\d{4}[.-]/.test(t)) ??
    fileName.replace(/_목록.*$/, "").replace(/\s_\s/g, " / ");
  const rows = tableFrom(sheetRowsList, hi)
    .filter((r) => text(r["이름"]) && toDateOnly(r["지원/수락 일자"]))
    .map((r) => {
      const name = text(r["이름"]);
      const appliedAt = toDateOnly(r["지원/수락 일자"]);
      return baseRow({
        source: "리멤버",
        fileName,
        where: `${r.__line}행`,
        name,
        positionText: title,
        appliedAt,
        stageLabel: text(r["진행 단계"]) ?? "",
        currentSalary: salaryText(r["현재 연봉"]),
        sourceKey: recordKey("리멤버", name, title, appliedAt),
      });
    });
  return { source: "리멤버", rows, detail: title };
}

// ── 그리팅: "지원자정보(분리)" 시트. 지원자 ID가 고유해서 그걸로 같은 사람을 찾습니다 ──
function parseGreeting(XLSX, ws, fileName) {
  const sheetRowsList = sheetRows(XLSX, ws);
  const rows = tableFrom(sheetRowsList, 0)
    .filter((r) => text(r["지원자 ID"]))
    .map((r) => {
      const status = String(r["현 지원자 상태"] ?? "").trim();
      const outcome = status === "합격" ? "hired" : status === "불합격" ? "rejected" : "active";
      return baseRow({
        source: "그리팅",
        fileName,
        where: `${r.__line}행`,
        name: text(r["이름"]),
        positionText: text(r["공고명"]),
        postingId: text(r["공고ID"]),
        appliedAt: toDateTime(r["지원자 등록일자"]),
        stageLabel: text(r["현 채용단계"]) ?? "",
        outcome,
        rejectedAt: toDateOnly(r["불합격일자"]),
        hireDate: toDateOnly(r["합격일자"]),
        rejectionReason: text(r["불합격 사유"]),
        currentSalary: salaryText(r["직전연봉(만원)"]),
        desiredSalary: salaryText(r["희망연봉(만원)"]),
        availableDate: toDateOnly(r["입사가능일자"]),
        originPath: text(r["지원경로"]),
        greetingId: text(r["지원자 ID"]),
      });
    });
  return { source: "그리팅", rows, detail: null };
}

// ── 연봉 설문(구글폼 응답 시트): 서류 합격 후 면접 대상자가 적어 낸 현재·희망 연봉 ──
// 질문 문구가 바뀌어도 앞부분("현재연봉", "희망연봉")으로 칸을 찾습니다.
function surveyColumns(header) {
  const cells = header.map((h) => String(h ?? "").replace(/\s+/g, ""));
  const find = (re) => cells.findIndex((c) => re.test(c));
  const cols = {
    timestamp: find(/^타임스탬프/),
    name: find(/^(성함|이름|성명)/),
    position: find(/포지션/),
    current: find(/^현재연봉/),
    desired: find(/^희망연봉/),
    available: find(/^입사가능일/),
  };
  return cols.timestamp >= 0 && cols.current >= 0 && cols.desired >= 0 ? cols : null;
}

// 희망 연봉을 "현재 대비 10~15% 상승"처럼 비율로만 적었으면 현재 연봉 × (1 + 낮은 쪽 비율)로 계산합니다.
function desiredFromText(v, current) {
  const amount = manwonFromText(v);
  if (amount != null || current == null) return amount;
  const pct = String(v ?? "").match(/(\d+(?:\.\d+)?)\s*(?:~\s*\d+(?:\.\d+)?\s*)?(%|퍼센트)/);
  return pct ? Math.round(current * (1 + Number(pct[1]) / 100)) : null;
}

function parseSurvey(XLSX, sheetRowsList, fileName) {
  const cols = surveyColumns(sheetRowsList[0]);
  const at = (r, key) => (cols[key] >= 0 ? r[cols[key]] : null);
  const rows = sheetRowsList
    .slice(1)
    .map((r, i) => ({ r, line: i + 2 }))
    .filter(({ r }) => text(at(r, "current")) || text(at(r, "desired")))
    .map(({ r, line }) =>
      baseRow({
        source: "연봉 설문",
        fileName,
        where: `${line}행`,
        name: text(at(r, "name")),
        positionText: text(at(r, "position")),
        appliedAt: cellDateTime(XLSX, at(r, "timestamp")),
        currentSalary: manwonFromText(at(r, "current")),
        desiredSalary: desiredFromText(at(r, "desired"), manwonFromText(at(r, "current"))),
        availableDate: toDateOnly(at(r, "available")),
        // 숫자로 바꾼 값이 맞는지 검사 화면에서 원문과 비교해볼 수 있게 남깁니다(저장은 안 함).
        salaryText: [text(at(r, "current")), text(at(r, "desired"))].map((t) => t ?? "—").join(" / "),
      })
    );
  return { source: "연봉 설문", rows, detail: null };
}

// ── 인사 데이터(임직원 마스터): 1~2행은 묶음 제목·번호, 3행이 머리글 ──
// 대시보드는 입사경로별 채용 인원·근속만 쓰므로 그에 필요한 칸만 읽습니다.
// (이메일·학력·경력·비고·생년월일 등은 읽지 않음)
function parseHr(XLSX, sheetRowsList, fileName) {
  const hi = findHeader(sheetRowsList, ["사번", "입사일", "재직상태"]);
  const rows = tableFrom(sheetRowsList, hi)
    .filter((r) => text(r["사번"]))
    .map((r) => ({
      source: "인사 데이터",
      fileName,
      where: `${r.__line}행`,
      employeeNo: text(r["사번"]),
      name: text(r["성명"] ?? r["이름"]),
      workType: text(r["근무형태"]),
      status: text(r["재직상태"]),
      hireDate: toDateOnly(cellDateTime(XLSX, r["입사일"])),
      exitDate: toDateOnly(cellDateTime(XLSX, r["퇴사일(계약종료일)"] ?? r["퇴사일"])),
      exitReason: text(r["퇴사 사유"] ?? r["퇴사사유"]),
      hirePlatform: text(r["입사경로"]),
      department: text(r["소속(팀)"] ?? r["소속"]),
      roleTitle: text(r["직무"]),
    }));
  return { source: "인사 데이터", rows, detail: null };
}

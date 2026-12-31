"use client";

import { assertWritable } from "@/lib/demo/mode";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { computePositionsList, computePositionDetail, normalize } from "@/lib/data/compute";
import { POSITION_STATUS_OPTIONS, LEVEL_YEAR_RANGE } from "@/lib/data/constants";
import { fmtDate } from "@/lib/format";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { Badge, PositionStatusBadge, PriorityBadge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { DepartmentSelect } from "@/components/ui/DepartmentSelect";
import { HBarList } from "@/components/charts/HBarList";
import { toggleUrgent, createPosition, updatePosition } from "./actions";

const RECRUITMENT_TYPE_OPTIONS = ["정기채용", "수시채용", "상시채용"];
const POSITION_EDIT_STATUS_OPTIONS = POSITION_STATUS_OPTIONS.filter((s) => s !== "all");

function UrgentStar({ isUrgent, pending, onToggle, size = "text-[15px]" }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={pending}
      title={isUrgent ? "긴급 표시 해제" : "긴급 포지션으로 표시"}
      className={clsx("shrink-0 leading-none disabled:opacity-40", size, isUrgent ? "text-amber-400" : "text-gray-300 hover:text-amber-400")}
    >
      {isUrgent ? "★" : "☆"}
    </button>
  );
}

const selectClass =
  "rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-[12.5px] text-gray-700 focus:outline-none focus:ring-1 focus:ring-blue-500";

// 포지션 목록 / 상세 카드가 항상 같은 세로 크기를 유지하도록 고정하는 높이입니다.
// (내용이 길어지면 카드가 늘어나는 대신, 카드 안에서 스크롤됩니다.)
const PANEL_HEIGHT = "lg:h-[780px]";

function MiniStat({ label, value }) {
  return (
    <div className="rounded-lg bg-gray-50 px-3 py-2.5">
      <div className="text-[11.5px] text-gray-500">{label}</div>
      <div className="mt-0.5 text-[16px] font-bold text-gray-900">{value}</div>
    </div>
  );
}

export function PositionsPageClient({ raw }) {
  const router = useRouter();
  const [department, setDepartment] = useState("all");
  const [status, setStatus] = useState("all");
  const [showClosed, setShowClosed] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [collapsedDepts, setCollapsedDepts] = useState(() => new Set());
  const [pendingUrgentId, setPendingUrgentId] = useState(null);

  async function handleToggleUrgent(e, positionId, currentValue) {
    e.stopPropagation();
    setPendingUrgentId(positionId);
    try {
      assertWritable();
      await toggleUrgent(positionId, !currentValue);
      router.refresh();
    } catch {
      // 실패해도 화면 값은 그대로 두고, 다시 시도할 수 있게 둡니다
    } finally {
      setPendingUrgentId(null);
    }
  }

  function toggleDept(dept) {
    setCollapsedDepts((prev) => {
      const next = new Set(prev);
      if (next.has(dept)) next.delete(dept);
      else next.add(dept);
      return next;
    });
  }

  const { departments } = useMemo(() => normalize(raw), [raw]);
  const list = useMemo(
    () => computePositionsList(raw, { department, status, includeClosed: showClosed }),
    [raw, department, status, showClosed]
  );
  const groupedList = useMemo(() => {
    const groups = [];
    const indexByDept = new Map();
    list.forEach((p) => {
      const key = p.department || "부서 미지정";
      if (!indexByDept.has(key)) {
        indexByDept.set(key, groups.length);
        groups.push({ department: key, positions: [] });
      }
      groups[indexByDept.get(key)].positions.push(p);
    });
    return groups;
  }, [list]);
  const effectiveId = selectedId && list.some((p) => p.positionId === selectedId) ? selectedId : list[0]?.positionId ?? null;
  const detail = useMemo(() => (effectiveId ? computePositionDetail(raw, effectiveId) : null), [raw, effectiveId]);

  const [showNewPosition, setShowNewPosition] = useState(false);
  const [newPosForm, setNewPosForm] = useState({
    title: "",
    department: "",
    level: "",
    employmentType: "정규직",
    recruitmentType: "정기채용",
    headcount: "",
    notionUrl: "",
  });
  const [newPosBusy, setNewPosBusy] = useState(false);
  const [newPosError, setNewPosError] = useState(null);

  function openNewPosition() {
    setNewPosForm({ title: "", department: "", level: "", employmentType: "정규직", recruitmentType: "정기채용", headcount: "", notionUrl: "" });
    setNewPosError(null);
    setShowNewPosition(true);
  }

  async function handleCreateNewPosition() {
    setNewPosBusy(true);
    setNewPosError(null);
    try {
      assertWritable();
      await createPosition({
        title: newPosForm.title,
        department: newPosForm.department,
        level: newPosForm.level || null,
        employmentType: newPosForm.employmentType,
        recruitmentType: newPosForm.recruitmentType,
        headcount: newPosForm.headcount ? Number(newPosForm.headcount) : null,
        notionUrl: newPosForm.notionUrl,
      });
      setShowNewPosition(false);
      router.refresh();
    } catch (err) {
      setNewPosError(err.message);
    } finally {
      setNewPosBusy(false);
    }
  }

  const [editingPositionId, setEditingPositionId] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState(null);

  function openEditPosition(p) {
    setEditForm({
      title: p.title || "",
      department: p.department || "",
      level: p.level || "",
      employmentType: p.employmentType || "정규직",
      recruitmentType: p.recruitmentType || "정기채용",
      status: p.status || "진행중",
      headcount: p.headcount != null ? String(p.headcount) : "",
      openDate: p.openDate || "",
      notionUrl: p.notionUrl || "",
      recruiterName: p.recruiterName || "",
      interviewer1st: p.interviewer1st || "",
      interviewer2nd: p.interviewer2nd || "",
    });
    setEditError(null);
    setEditingPositionId(p.positionId);
  }

  async function handleUpdatePosition() {
    setEditBusy(true);
    setEditError(null);
    try {
      assertWritable();
      await updatePosition(editingPositionId, {
        ...editForm,
        headcount: editForm.headcount ? Number(editForm.headcount) : null,
      });
      setEditingPositionId(null);
      router.refresh();
    } catch (err) {
      setEditError(err.message);
    } finally {
      setEditBusy(false);
    }
  }

  // 포지션 목록/상세 카드 둘 다 같은 고정 높이(PANEL_HEIGHT)를 쓰고, 내용이 길어지면
  // 카드 크기가 늘어나는 대신 카드 안에서만 스크롤되게 합니다.

  const activePipelineLabels = detail ? Object.entries(detail.stageBreakdown).filter(([, v]) => v > 0) : [];
  const channelEntries = detail ? Object.entries(detail.channelBreakdown).sort((a, b) => b[1] - a[1]) : [];

  return (
    <>
      <PageHeader title="채용 포지션" subtitle="포지션별 JD, 담당자, 지원자 현황, 예정 면접을 한 곳에서" />

      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <select className={selectClass} value={department} onChange={(e) => setDepartment(e.target.value)}>
            <option value="all">전체 부서</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <select className={selectClass} value={status} onChange={(e) => setStatus(e.target.value)}>
            {POSITION_STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s === "all" ? "전체 상태" : s}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-1.5 text-[12.5px] text-gray-500">
            <input
              type="checkbox"
              className="h-3.5 w-3.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              checked={showClosed}
              onChange={(e) => setShowClosed(e.target.checked)}
            />
            완료·마감 포지션도 표시
          </label>
          <button
            type="button"
            onClick={openNewPosition}
            className="ml-auto rounded-lg bg-slate-900 px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-slate-800"
          >
            + 새 포지션 등록
          </button>
        </div>
      </Card>

      {list.length === 0 ? (
        <Card>
          <EmptyState title="조건에 맞는 포지션이 없습니다" />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[300px_1fr]">
          <Card title="포지션 목록" subtitle={`${list.length}건`} className={clsx("flex flex-col", PANEL_HEIGHT)}>
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1">
              {groupedList.map((group) => {
                const collapsed = collapsedDepts.has(group.department);
                return (
                <div key={group.department}>
                  <button
                    type="button"
                    onClick={() => toggleDept(group.department)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg bg-gray-100 px-3 py-1.5 text-left hover:bg-gray-200"
                  >
                    <span className="flex items-center gap-1.5 text-[12.5px] font-bold text-gray-700">
                      📍 {group.department}
                      <span className="rounded-full bg-white px-1.5 py-0.5 text-[10.5px] font-semibold text-gray-500">
                        {group.positions.length}
                      </span>
                    </span>
                    <span className={clsx("text-[10px] text-gray-400 transition-transform", collapsed && "-rotate-90")}>▾</span>
                  </button>
                  {!collapsed && (
                  <div className="mt-1 flex flex-col gap-1">
                    {group.positions.map((p) => {
                      const extras = [p.level, p.employmentType && p.employmentType !== "정규직" ? p.employmentType : null].filter(
                        Boolean
                      );
                      return (
                        <div
                          key={p.positionId}
                          onClick={() => setSelectedId(p.positionId)}
                          className={clsx(
                            "flex cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2.5",
                            p.positionId === effectiveId ? "bg-blue-50" : "hover:bg-gray-50"
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-1.5">
                            <UrgentStar
                              isUrgent={p.isUrgent}
                              pending={pendingUrgentId === p.positionId}
                              onToggle={(e) => handleToggleUrgent(e, p.positionId, p.isUrgent)}
                            />
                            <div className="min-w-0">
                              <div className="truncate text-[13px] font-semibold text-gray-900">{p.title}</div>
                              <div className="mt-0.5 truncate text-[11px] text-gray-400">
                                {[...extras, `지원자 ${p.applicants}명`].join(" · ")}
                              </div>
                            </div>
                          </div>
                          <PositionStatusBadge status={p.status} />
                        </div>
                      );
                    })}
                  </div>
                  )}
                </div>
                );
              })}
            </div>
          </Card>

          {detail && (
            <Card className={clsx("flex flex-col overflow-hidden", PANEL_HEIGHT)}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1.5 text-[19px] font-bold tracking-tight text-gray-900">
                    <UrgentStar
                      isUrgent={detail.isUrgent}
                      pending={pendingUrgentId === detail.positionId}
                      onToggle={(e) => handleToggleUrgent(e, detail.positionId, detail.isUrgent)}
                      size="text-[20px]"
                    />
                    {detail.title}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {detail.department && <Badge>{detail.department}</Badge>}
                    {detail.level && <Badge>{detail.level}</Badge>}
                    {detail.employmentType && <Badge>{detail.employmentType}</Badge>}
                    {detail.recruitmentType && <Badge>{detail.recruitmentType}</Badge>}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <PriorityBadge priority={detail.priority} />
                  <PositionStatusBadge status={detail.status} />
                  <button
                    type="button"
                    onClick={() => openEditPosition(detail)}
                    className="rounded-lg border border-gray-200 px-2.5 py-1 text-[12px] font-semibold text-gray-600 hover:bg-gray-50"
                  >
                    수정
                  </button>
                </div>
              </div>

              <div className="mt-4 min-h-0 flex-1 overflow-y-auto">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <MiniStat label="지원자" value={`${detail.applicants}명`} />
                <MiniStat label="충원 현황" value={detail.headcount != null ? `${detail.hired}/${detail.headcount}명` : `${detail.hired}명 (상시)`} />
                <MiniStat label="경과일" value={`${detail.daysOpen}일`} />
                <MiniStat label="Time-to-Fill" value={detail.ttf != null ? `${detail.ttf}일` : "진행중"} />
              </div>

              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <MiniStat label="담당 채용담당자" value={detail.recruiterName || "미정"} />
                <MiniStat label="1차 인터뷰어" value={detail.interviewer1st || "미정"} />
                <MiniStat label="2차 인터뷰어" value={detail.interviewer2nd || "해당없음"} />
              </div>

              <div className="mt-4">
                <p className="mb-2 text-[13px] font-semibold text-gray-900">채용 공고 (JD)</p>
                {detail.notionUrl ? (
                  <a
                    href={detail.notionUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between rounded-lg bg-gray-50 px-4 py-3 text-[13px] font-semibold text-blue-600 hover:bg-gray-100"
                  >
                    노션에서 JD 보기 →
                  </a>
                ) : detail.jdSummary ? (
                  <div className="max-h-[160px] overflow-y-auto rounded-lg bg-gray-50 px-4 py-3 text-[13px] leading-relaxed text-gray-600">
                    {detail.jdSummary}
                  </div>
                ) : (
                  <EmptyState title="아직 JD가 입력되지 않았습니다" />
                )}
              </div>

              <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
                <div>
                  <p className="mb-2 text-[13px] font-semibold text-gray-900">진행 단계 분포 (진행중 {detail.activeCount}명)</p>
                  {activePipelineLabels.length ? (
                    <HBarList items={activePipelineLabels.map(([label, count]) => ({ label, value: count, valueLabel: `${count}명` }))} />
                  ) : (
                    <EmptyState title="현재 진행중인 지원자가 없습니다" />
                  )}
                </div>
                <div>
                  <p className="mb-2 text-[13px] font-semibold text-gray-900">채널별 지원자</p>
                  {channelEntries.length ? (
                    <HBarList barClassName="bg-orange-500" items={channelEntries.map(([label, count]) => ({ label, value: count, valueLabel: `${count}명` }))} />
                  ) : (
                    <EmptyState title="지원자가 없습니다" />
                  )}
                </div>
              </div>

              <div className="mt-5">
                <p className="mb-2 text-[13px] font-semibold text-gray-900">예정 면접 일정</p>
                {detail.upcomingInterviews.length ? (
                  <div className="flex flex-col gap-2">
                    {detail.upcomingInterviews.map((iv) => (
                      <div
                        key={iv.id}
                        className="flex items-center justify-between gap-3 rounded-lg bg-gray-50 px-3 py-2.5"
                      >
                        <div>
                          <div className="text-[13px] font-semibold text-gray-900">{iv.applicantName}</div>
                          <div className="mt-0.5 text-[12px] text-gray-500">
                            {iv.round}차면접 · 면접관 {iv.interviewerNames.join(", ") || "미정"}
                          </div>
                        </div>
                        <Badge tone="blue">
                          {fmtDate(iv.scheduledAt)}
                          {iv.scheduledTime ? ` ${iv.scheduledTime}` : ""} · {iv.room ?? "장소 미정"}
                        </Badge>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState title="예정된 면접이 없습니다" detail="아직 면접 일정 실데이터가 입력되지 않았습니다." />
                )}
              </div>

              <div className="mt-5">
                <p className="mb-2 text-[13px] font-semibold text-gray-900">과거 채용 내역</p>
                {detail.pastApplicants.length ? (
                  <div className="max-h-[320px] overflow-y-auto overflow-x-auto">
                    <table className="w-full border-collapse text-[13px]">
                      <thead>
                        <tr className="border-b border-gray-200 text-left text-[11.5px] font-semibold text-gray-400">
                          <th className="pb-2 pr-3">이름</th>
                          <th className="pb-2 pr-3">지원 플랫폼</th>
                          <th className="pb-2 pr-3">지원일</th>
                          <th className="pb-2 pr-3">결과</th>
                          <th className="pb-2 pr-3">종료일</th>
                          <th className="pb-2">사유</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detail.pastApplicants.map((a) => (
                          <tr key={a.applicantId} className="border-b border-gray-100 last:border-none">
                            <td className="py-2.5 pr-3 font-medium text-gray-900">{a.name}</td>
                            <td className="py-2.5 pr-3 text-gray-500">{a.channel}</td>
                            <td className="py-2.5 pr-3 tabular-nums text-gray-500">{fmtDate(a.appliedAt)}</td>
                            <td className="py-2.5 pr-3">
                              <Badge tone={a.status === "hired" ? "emerald" : "gray"}>{a.status === "hired" ? "입사" : "불합격"}</Badge>
                            </td>
                            <td className="py-2.5 pr-3 tabular-nums text-gray-500">{a.resultDate ? fmtDate(a.resultDate) : "—"}</td>
                            <td className="py-2.5 text-gray-500">{a.rejectReasonCategory ?? "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <EmptyState title="아직 결론이 난 지원자가 없습니다" />
                )}
              </div>
              </div>
            </Card>
          )}
        </div>
      )}

      {showNewPosition && (
        <Modal title="새 포지션 등록" onClose={() => setShowNewPosition(false)}>
          <div className="flex flex-col gap-3">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-gray-600">포지션명 *</label>
              <input
                className={clsx(selectClass, "w-full")}
                value={newPosForm.title}
                onChange={(e) => setNewPosForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="예: 브랜드 매니저"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-gray-600">부서</label>
              <DepartmentSelect
                value={newPosForm.department}
                onChange={(department) => setNewPosForm((f) => ({ ...f, department }))}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-gray-600">경력 레벨</label>
                <select
                  className={clsx(selectClass, "w-full")}
                  value={newPosForm.level}
                  onChange={(e) => setNewPosForm((f) => ({ ...f, level: e.target.value }))}
                >
                  <option value="">선택 안 함</option>
                  {Object.keys(LEVEL_YEAR_RANGE).map((l) => (
                    <option key={l} value={l}>
                      {l} ({LEVEL_YEAR_RANGE[l]})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-gray-600">고용형태</label>
                <select
                  className={clsx(selectClass, "w-full")}
                  value={newPosForm.employmentType}
                  onChange={(e) => setNewPosForm((f) => ({ ...f, employmentType: e.target.value }))}
                >
                  <option value="정규직">정규직</option>
                  <option value="파트타임">파트타임</option>
                  <option value="인턴">인턴</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-gray-600">모집 구분</label>
                <select
                  className={clsx(selectClass, "w-full")}
                  value={newPosForm.recruitmentType}
                  onChange={(e) => setNewPosForm((f) => ({ ...f, recruitmentType: e.target.value }))}
                >
                  {RECRUITMENT_TYPE_OPTIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-gray-600">채용 인원(선택)</label>
                <input
                  type="number"
                  min="1"
                  className={clsx(selectClass, "w-full")}
                  value={newPosForm.headcount}
                  onChange={(e) => setNewPosForm((f) => ({ ...f, headcount: e.target.value }))}
                  placeholder="상시채용이면 비워두세요"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-gray-600">노션 JD 링크(선택)</label>
              <input
                className={clsx(selectClass, "w-full")}
                value={newPosForm.notionUrl}
                onChange={(e) => setNewPosForm((f) => ({ ...f, notionUrl: e.target.value }))}
                placeholder="https://notion.so/..."
              />
            </div>
            {newPosError && <p className="text-[12.5px] text-red-500">{newPosError}</p>}
            <div className="mt-1 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewPosition(false)}
                className="rounded-lg border border-gray-200 px-3 py-1.5 text-[12.5px] font-semibold text-gray-500 hover:bg-gray-50"
              >
                취소
              </button>
              <button
                type="button"
                disabled={newPosBusy || !newPosForm.title.trim()}
                onClick={handleCreateNewPosition}
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {newPosBusy ? "등록 중…" : "등록"}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {editingPositionId && editForm && (
        <Modal title="포지션 수정" onClose={() => setEditingPositionId(null)}>
          <div className="flex flex-col gap-3">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-gray-600">포지션명 *</label>
              <input
                className={clsx(selectClass, "w-full")}
                value={editForm.title}
                onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))}
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-gray-600">부서</label>
              <DepartmentSelect
                value={editForm.department}
                onChange={(department) => setEditForm((f) => ({ ...f, department }))}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-gray-600">경력 레벨</label>
                <select
                  className={clsx(selectClass, "w-full")}
                  value={editForm.level}
                  onChange={(e) => setEditForm((f) => ({ ...f, level: e.target.value }))}
                >
                  <option value="">선택 안 함</option>
                  {Object.keys(LEVEL_YEAR_RANGE).map((l) => (
                    <option key={l} value={l}>
                      {l} ({LEVEL_YEAR_RANGE[l]})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-gray-600">고용형태</label>
                <select
                  className={clsx(selectClass, "w-full")}
                  value={editForm.employmentType}
                  onChange={(e) => setEditForm((f) => ({ ...f, employmentType: e.target.value }))}
                >
                  <option value="정규직">정규직</option>
                  <option value="파트타임">파트타임</option>
                  <option value="인턴">인턴</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-gray-600">모집 구분</label>
                <select
                  className={clsx(selectClass, "w-full")}
                  value={editForm.recruitmentType}
                  onChange={(e) => setEditForm((f) => ({ ...f, recruitmentType: e.target.value }))}
                >
                  {RECRUITMENT_TYPE_OPTIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-gray-600">상태</label>
                <select
                  className={clsx(selectClass, "w-full")}
                  value={editForm.status}
                  onChange={(e) => setEditForm((f) => ({ ...f, status: e.target.value }))}
                >
                  {POSITION_EDIT_STATUS_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-gray-600">채용 인원(선택)</label>
                <input
                  type="number"
                  min="1"
                  className={clsx(selectClass, "w-full")}
                  value={editForm.headcount}
                  onChange={(e) => setEditForm((f) => ({ ...f, headcount: e.target.value }))}
                  placeholder="상시채용이면 비워두세요"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-gray-600">오픈일</label>
                <input
                  type="date"
                  className={clsx(selectClass, "w-full")}
                  value={editForm.openDate}
                  onChange={(e) => setEditForm((f) => ({ ...f, openDate: e.target.value }))}
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-gray-600">담당 채용담당자</label>
              <input
                className={clsx(selectClass, "w-full")}
                value={editForm.recruiterName}
                onChange={(e) => setEditForm((f) => ({ ...f, recruiterName: e.target.value }))}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-gray-600">1차 인터뷰어</label>
                <input
                  className={clsx(selectClass, "w-full")}
                  value={editForm.interviewer1st}
                  onChange={(e) => setEditForm((f) => ({ ...f, interviewer1st: e.target.value }))}
                  placeholder="여러 명이면 쉼표로 구분"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-gray-600">2차 인터뷰어(선택)</label>
                <input
                  className={clsx(selectClass, "w-full")}
                  value={editForm.interviewer2nd}
                  onChange={(e) => setEditForm((f) => ({ ...f, interviewer2nd: e.target.value }))}
                  placeholder="GYM 등 1차만 있으면 비워두세요"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-gray-600">노션 JD 링크(선택)</label>
              <input
                className={clsx(selectClass, "w-full")}
                value={editForm.notionUrl}
                onChange={(e) => setEditForm((f) => ({ ...f, notionUrl: e.target.value }))}
                placeholder="https://notion.so/..."
              />
            </div>
            {editError && <p className="text-[12.5px] text-red-500">{editError}</p>}
            <div className="mt-1 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingPositionId(null)}
                className="rounded-lg border border-gray-200 px-3 py-1.5 text-[12.5px] font-semibold text-gray-500 hover:bg-gray-50"
              >
                취소
              </button>
              <button
                type="button"
                disabled={editBusy || !editForm.title.trim()}
                onClick={handleUpdatePosition}
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {editBusy ? "저장 중…" : "저장"}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

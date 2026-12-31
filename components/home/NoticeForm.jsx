"use client";

import { useState } from "react";
import { Field, inputClass } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";

const SEVERITY_OPTIONS = [
  ["critical", "🔴 긴급"],
  ["warning", "🟡 주의"],
  ["info", "🔵 안내"],
];

// 채용 이슈 메모 — 자유 텍스트 한 줄 + 심각도 표시만 갖는 단순한 메모 폼
export function NoticeForm({ initial, onSubmit, onCancel, onDelete }) {
  const [severity, setSeverity] = useState(initial?.severity ?? "info");
  const [text, setText] = useState(initial?.text ?? "");

  function handleSubmit(e) {
    e.preventDefault();
    if (!text.trim()) return;
    onSubmit({ severity, text: text.trim() });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
      <Field label="심각도" required>
        <select className={inputClass} value={severity} onChange={(e) => setSeverity(e.target.value)}>
          {SEVERITY_OPTIONS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </Field>
      <Field label="메모 내용" required>
        <textarea
          className={inputClass}
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="자유롭게 메모를 남겨주세요. 예: OO 포지션 면접관 변경 필요"
          required
        />
      </Field>
      <div className="mt-2 flex items-center justify-between gap-2">
        {onDelete ? (
          <button type="button" onClick={onDelete} className="text-[12.5px] font-semibold text-red-600 hover:underline">
            삭제
          </button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button type="button" variant="ghost" onClick={onCancel}>
            취소
          </Button>
          <Button type="submit">저장</Button>
        </div>
      </div>
    </form>
  );
}

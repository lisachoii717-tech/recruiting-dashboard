// 포지션 드롭다운용 부서별 묶음. 같은 이름의 포지션이 연차별·시기별로 여러 공고로 열린
// 경우가 있어서 연차를 같이 보여주고, 연차까지 같으면 공고 오픈 시기와 마감 여부로 한 번 더
// 구분합니다. positions: normalize()의 결과
export function groupPositionOptions(positions) {
  const labelBase = (p) => (p.level ? `${p.title} · ${p.level}` : p.title);
  const baseCount = new Map();
  positions.forEach((p) => {
    const key = `${p.department}|${labelBase(p)}`;
    baseCount.set(key, (baseCount.get(key) || 0) + 1);
  });
  const map = new Map();
  positions.forEach((p) => {
    const dept = p.department || "부서 미지정";
    let label = labelBase(p);
    if (baseCount.get(`${p.department}|${label}`) > 1 && p.openDate) {
      const [y, mo] = p.openDate.split("-");
      label += ` (${y.slice(2)}.${mo} 오픈)`;
    }
    if (p.status === "마감") label += " · 마감";
    if (!map.has(dept)) map.set(dept, []);
    map.get(dept).push({ id: p.id, title: p.title, label, openDate: p.openDate ?? "" });
  });
  return [...map.entries()]
    .map(([dept, opts]) => [dept, opts.sort((a, b) => a.title.localeCompare(b.title) || b.openDate.localeCompare(a.openDate))])
    .sort((a, b) => a[0].localeCompare(b[0]));
}

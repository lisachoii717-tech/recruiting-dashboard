// 실 채널 데이터(channels.channel_name)가 영문으로 들어있는 경우를 위한 한국어 표기
// 매핑입니다. 매핑에 없는 이름은 원래 값을 그대로 보여줍니다 — 새 채널이 추가되면
// 여기에 항목을 더해주세요.
const KOREAN_CHANNEL_NAME = {
  // 그리팅(ATS) 기본 지원 경로 분류 — 외부 채용 플랫폼이 아니라 후보자가
  // 지원 페이지에 어떻게 도달했는지를 나타내는 값입니다.
  direct: "다이렉트",
  company: "자사 페이지",
  community: "커뮤니티",
  other: "기타",
  wanted: "원티드",
  remember: "리멤버",
  groupby: "그룹바이",
  "group by": "그룹바이",
  referral: "리퍼럴",
  headhunting: "헤드헌팅",
  "head hunting": "헤드헌팅",
  saramin: "사람인",
  jobkorea: "잡코리아",
  "job korea": "잡코리아",
  linkedin: "링크드인",
  programmers: "프로그래머스",
  "company page": "자사페이지",
  "career page": "자사페이지",
  "career site": "자사페이지",
  instagram: "인스타그램",
  facebook: "페이스북",
  indeed: "인디드",
  rocketpunch: "로켓펀치",
  "rocket punch": "로켓펀치",
  jobplanet: "잡플래닛",
  kakao: "카카오",
};

export function koreanChannelName(name) {
  if (!name) return name;
  const key = name.trim().toLowerCase();
  return KOREAN_CHANNEL_NAME[key] || name;
}

// 피플팀 확인 기준: 실제로 그리팅(ATS)을 통해 들어온 건 "자사 채용 페이지"뿐이라,
// 이것만 "그리팅"으로 집계합니다. 커뮤니티/기타는 출처가 불분명한 캐치올 성격이라
// 묶어서 "기타"로, 다이렉트는 성격이 달라 따로 "다이렉트"로 분리해서 보여줍니다.
const GREETING_CHANNEL_IDS = new Set(["ch-company"]);
const ETC_GROUP_CHANNEL_IDS = new Set(["ch-community", "ch-other"]);

// 채널을 화면에 묶어서 보여줄 때 쓰는 그룹 키 + 라벨.
export function resolveChannelGroup(channelId, channelName) {
  const id = channelId ? channelId.toLowerCase() : null;
  if (id && GREETING_CHANNEL_IDS.has(id)) {
    return { key: "greeting", label: "그리팅" };
  }
  if (id && ETC_GROUP_CHANNEL_IDS.has(id)) {
    return { key: "etc", label: "기타" };
  }
  return { key: channelId, label: koreanChannelName(channelName) };
}

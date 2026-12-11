window.KICKERS_DATA = {
  // Firebase Realtime Database URL (연동 시 아래 따옴표 안에 주소 입력)
  firebaseDbUrl: "https://kickers-futsal-default-rtdb.asia-southeast1.firebasedatabase.app",

  clubInfo: {
    name: "kickers",
    schedule: "매주 토요일 06:00 - 08:00",
    stadium: "모란구장",
    president: "한진호",
    treasurer: "유효선",
    shadowVip: "바비"
  },

  // 8개 등급표 (최상위 S++ 20점 기준)
  grades: [
    { id: "S++", label: "1등급 (S++)", score: 20, css: "grade-Spp", desc: "최상위" },
    { id: "S+",  label: "2등급 (S+)",  score: 18, css: "grade-Sp",  desc: "최상" },
    { id: "S",   label: "3등급 (S)",   score: 16, css: "grade-S",   desc: "상상" },
    { id: "A+",  label: "4등급 (A+)",  score: 14, css: "grade-Ap",  desc: "상" },
    { id: "A",   label: "5등급 (A)",   score: 12, css: "grade-A",   desc: "중상" },
    { id: "B+",  label: "6등급 (B+)",  score: 10, css: "grade-Bp",  desc: "중" },
    { id: "B",   label: "7등급 (B)",   score: 8,  css: "grade-B",   desc: "중하" },
    { id: "C",   label: "8등급 (C)",   score: 6,  css: "grade-C",   desc: "기본" }
  ],

  // 정회원 32명 명단
  defaultMembers: [
    { id: "m01", name: "임진영", role: "",       gradeId: "S++", position: "ALA",  isRegular: true },
    { id: "m02", name: "나병철", role: "",       gradeId: "S++", position: "ALA",  isRegular: true },
    { id: "m03", name: "장두진", role: "",       gradeId: "S++", position: "PIVO", isRegular: true },
    { id: "m04", name: "채석훈", role: "",       gradeId: "S++", position: "FIXO", isRegular: true },
    { id: "m05", name: "김근형", role: "",       gradeId: "S++", position: "ALA",  isRegular: true },
    { id: "m06", name: "김신덕", role: "",       gradeId: "S++", position: "PIVO", isRegular: true },
    { id: "m07", name: "박성윤", role: "",       gradeId: "S+",  position: "ALA",  isRegular: true },
    { id: "m08", name: "이준",   role: "",       gradeId: "S+",  position: "FIXO", isRegular: true },
    { id: "m09", name: "김정만", role: "",       gradeId: "S+",  position: "PIVO", isRegular: true },
    { id: "m10", name: "박태호", role: "",       gradeId: "S+",  position: "ALA",  isRegular: true },
    { id: "m11", name: "한진호", role: "회장",   gradeId: "S+",  position: "ALA",  isRegular: true },
    { id: "m12", name: "김동인", role: "",       gradeId: "S+",  position: "FIXO", isRegular: true },
    { id: "m13", name: "이기준", role: "",       gradeId: "S+",  position: "ALA",  isRegular: true },
    { id: "m14", name: "김진욱", role: "",       gradeId: "S+",  position: "PIVO", isRegular: true },
    { id: "m15", name: "재휘",   role: "",       gradeId: "S",   position: "ALA",  isRegular: true },
    { id: "m16", name: "유효선", role: "총무",   gradeId: "S",   position: "FIXO", isRegular: true },
    { id: "m17", name: "양희규", role: "",       gradeId: "S",   position: "ALA",  isRegular: true },
    { id: "m18", name: "영정",   role: "",       gradeId: "S",   position: "PIVO", isRegular: true },
    { id: "m19", name: "임지수", role: "",       gradeId: "S",   position: "ALA",  isRegular: true },
    { id: "m20", name: "이준영", role: "",       gradeId: "S",   position: "FIXO", isRegular: true },
    { id: "m21", name: "김혁진", role: "",       gradeId: "S",   position: "ALA",  isRegular: true },
    { id: "m22", name: "김재원", role: "",       gradeId: "A+",  position: "ALA",  isRegular: true },
    { id: "m23", name: "김태영", role: "",       gradeId: "A+",  position: "FIXO", isRegular: true },
    { id: "m24", name: "엄정빈", role: "",       gradeId: "A+",  position: "PIVO", isRegular: true },
    { id: "m25", name: "김민규", role: "",       gradeId: "A+",  position: "ALA",  isRegular: true },
    { id: "m26", name: "바비",   role: "비선실세", gradeId: "A+", position: "PIVO", isRegular: true },
    { id: "m27", name: "신덕게", role: "",       gradeId: "A+",  position: "ALA",  isRegular: true },
    { id: "m28", name: "손승보", role: "",       gradeId: "A",   position: "FIXO", isRegular: true },
    { id: "m29", name: "허철",   role: "",       gradeId: "A",   position: "ALA",  isRegular: true },
    { id: "m30", name: "싸노",   role: "",       gradeId: "B+",  position: "ALA",  isRegular: true },
    { id: "m31", name: "안우상", role: "",       gradeId: "B+",  position: "FIXO", isRegular: true },
    { id: "m32", name: "이현용", role: "",       gradeId: "C",   position: "ALA",  isRegular: true }
  ],

  defaultMatches: []
};

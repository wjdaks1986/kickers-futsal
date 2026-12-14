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

  // 8개 등급표 (5대 역량 총점 50점 만점 기준)
  grades: [
    { id: "S++", label: "1등급 (S++)", min: 45, max: 50, score: 47, rangeText: "45~50점", css: "grade-Spp", desc: "45~50점" },
    { id: "S+",  label: "2등급 (S+)",  min: 40, max: 44, score: 42, rangeText: "40~44점", css: "grade-Sp",  desc: "40~44점" },
    { id: "S",   label: "3등급 (S)",   min: 35, max: 39, score: 37, rangeText: "35~39점", css: "grade-S",   desc: "35~39점" },
    { id: "A+",  label: "4등급 (A+)",  min: 30, max: 34, score: 32, rangeText: "30~34점", css: "grade-Ap",  desc: "30~34점" },
    { id: "A",   label: "5등급 (A)",   min: 25, max: 29, score: 27, rangeText: "25~29점", css: "grade-A",   desc: "25~29점" },
    { id: "B+",  label: "6등급 (B+)",  min: 20, max: 24, score: 22, rangeText: "20~24점", css: "grade-Bp",  desc: "20~24점" },
    { id: "B",   label: "7등급 (B)",   min: 15, max: 19, score: 17, rangeText: "15~19점", css: "grade-B",   desc: "15~19점" },
    { id: "C",   label: "8등급 (C)",   min: 0,  max: 14, score: 10, rangeText: "14점 이하", css: "grade-C", desc: "14점 이하" }
  ],

  // 정회원 32명 명단 + 5대 역량 스탯 (각 1~10점)
  defaultMembers: [
    { id: "m01", name: "임진영", role: "",         gradeId: "S++", position: "ALA",  isRegular: true, stats: { stamina: 10, speed: 10, teamwork: 9,  attack: 10, defense: 10 } },
    { id: "m02", name: "나병철", role: "",         gradeId: "S++", position: "ALA",  isRegular: true, stats: { stamina: 10, speed: 10, teamwork: 10, attack: 9,  defense: 9  } },
    { id: "m03", name: "장두진", role: "",         gradeId: "S++", position: "PIVO", isRegular: true, stats: { stamina: 10, speed: 10, teamwork: 9,  attack: 9,  defense: 9  } },
    { id: "m04", name: "채석훈", role: "",         gradeId: "S++", position: "FIXO", isRegular: true, stats: { stamina: 10, speed: 9,  teamwork: 9,  attack: 9,  defense: 9  } },
    { id: "m05", name: "김근형", role: "",         gradeId: "S++", position: "ALA",  isRegular: true, stats: { stamina: 10, speed: 10, teamwork: 8,  attack: 9,  defense: 8  } },
    { id: "m06", name: "김신덕", role: "",         gradeId: "S++", position: "PIVO", isRegular: true, stats: { stamina: 8,  speed: 9,  teamwork: 9,  attack: 10, defense: 9  } },
    { id: "m07", name: "박성윤", role: "",         gradeId: "S+",  position: "ALA",  isRegular: true, stats: { stamina: 8,  speed: 9,  teamwork: 9,  attack: 9,  defense: 9  } },
    { id: "m08", name: "이준",   role: "",         gradeId: "S+",  position: "FIXO", isRegular: true, stats: { stamina: 9,  speed: 8,  teamwork: 8,  attack: 8,  defense: 10 } },
    { id: "m09", name: "김정만", role: "",         gradeId: "S+",  position: "PIVO", isRegular: true, stats: { stamina: 8,  speed: 8,  teamwork: 9,  attack: 10, defense: 8  } },
    { id: "m10", name: "하태호", role: "",         gradeId: "S+",  position: "ALA",  isRegular: true, stats: { stamina: 9,  speed: 9,  teamwork: 8,  attack: 9,  defense: 8  } },
    { id: "m11", name: "한진호", role: "회장",     gradeId: "S+",  position: "ALA",  isRegular: true, stats: { stamina: 9,  speed: 7,  teamwork: 9,  attack: 8,  defense: 8  } },
    { id: "m12", name: "김동인", role: "",         gradeId: "S+",  position: "FIXO", isRegular: true, stats: { stamina: 9,  speed: 7,  teamwork: 9,  attack: 8,  defense: 8  } },
    { id: "m13", name: "이기준", role: "",         gradeId: "S+",  position: "ALA",  isRegular: true, stats: { stamina: 9,  speed: 7,  teamwork: 9,  attack: 8,  defense: 8  } },
    { id: "m14", name: "김진욱", role: "",         gradeId: "S+",  position: "PIVO", isRegular: true, stats: { stamina: 8,  speed: 8,  teamwork: 7,  attack: 9,  defense: 8  } },
    { id: "m15", name: "권재휘", role: "",         gradeId: "S",   position: "ALA",  isRegular: true, stats: { stamina: 10, speed: 8,  teamwork: 7,  attack: 6,  defense: 7  } },
    { id: "m16", name: "유효선", role: "총무",     gradeId: "S",   position: "FIXO", isRegular: true, stats: { stamina: 7,  speed: 8,  teamwork: 7,  attack: 8,  defense: 7  } },
    { id: "m17", name: "양희규", role: "",         gradeId: "S",   position: "ALA",  isRegular: true, stats: { stamina: 8,  speed: 7,  teamwork: 7,  attack: 7,  defense: 6  } },
    { id: "m18", name: "이영정", role: "",         gradeId: "S",   position: "PIVO", isRegular: true, stats: { stamina: 7,  speed: 7,  teamwork: 7,  attack: 7,  defense: 7  } },
    { id: "m19", name: "임지수", role: "",         gradeId: "S",   position: "ALA",  isRegular: true, stats: { stamina: 7,  speed: 7,  teamwork: 8,  attack: 7,  defense: 6  } },
    { id: "m20", name: "이준영", role: "",         gradeId: "S",   position: "FIXO", isRegular: true, stats: { stamina: 6,  speed: 7,  teamwork: 7,  attack: 7,  defense: 8  } },
    { id: "m21", name: "김혁진", role: "",         gradeId: "S",   position: "ALA",  isRegular: true, stats: { stamina: 7,  speed: 6,  teamwork: 7,  attack: 7,  defense: 8  } },
    { id: "m22", name: "김재원", role: "",         gradeId: "A+",  position: "ALA",  isRegular: true, stats: { stamina: 8,  speed: 8,  teamwork: 5,  attack: 6,  defense: 7  } },
    { id: "m23", name: "김태영", role: "",         gradeId: "A+",  position: "FIXO", isRegular: true, stats: { stamina: 8,  speed: 8,  teamwork: 5,  attack: 6,  defense: 7  } },
    { id: "m24", name: "엄정빈", role: "",         gradeId: "A+",  position: "PIVO", isRegular: true, stats: { stamina: 7,  speed: 7,  teamwork: 5,  attack: 7,  defense: 6  } },
    { id: "m25", name: "김민규", role: "",         gradeId: "A+",  position: "ALA",  isRegular: true, stats: { stamina: 6,  speed: 6,  teamwork: 7,  attack: 7,  defense: 7  } },
    { id: "m26", name: "바비",   role: "비선실세", gradeId: "A+",  position: "PIVO", isRegular: true, stats: { stamina: 6,  speed: 6,  teamwork: 6,  attack: 6,  defense: 6  } },
    { id: "m27", name: "신덕게", role: "",         gradeId: "A+",  position: "ALA",  isRegular: true, stats: { stamina: 6,  speed: 6,  teamwork: 6,  attack: 6,  defense: 7  } },
    { id: "m28", name: "손승보", role: "",         gradeId: "A",   position: "FIXO", isRegular: true, stats: { stamina: 5,  speed: 4,  teamwork: 6,  attack: 5,  defense: 7  } },
    { id: "m29", name: "허철",   role: "",         gradeId: "A",   position: "ALA",  isRegular: true, stats: { stamina: 5,  speed: 5,  teamwork: 5,  attack: 6,  defense: 4  } },
    { id: "m30", name: "싸노",   role: "",         gradeId: "B+",  position: "ALA",  isRegular: true, stats: { stamina: 4,  speed: 4,  teamwork: 4,  attack: 5,  defense: 7  } },
    { id: "m31", name: "안우상", role: "",         gradeId: "B+",  position: "FIXO", isRegular: true, stats: { stamina: 4,  speed: 4,  teamwork: 3,  attack: 7,  defense: 2  } },
    { id: "m32", name: "이현용", role: "",         gradeId: "C",   position: "ALA",  isRegular: true, stats: { stamina: 1,  speed: 1,  teamwork: 1,  attack: 1,  defense: 2  } }
  ],

  defaultMatches: []
};

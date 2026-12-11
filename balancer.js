window.TeamBalancer = (function () {
  const TEAM_NAMES = ["A팀 (형광)", "B팀 (블루)", "C팀 (오렌지)"];

  function calcSpread(teams) {
    const totals = teams.map(t => t.players.reduce((sum, p) => sum + p.score, 0));
    const max = Math.max(...totals);
    const min = Math.min(...totals);
    const avg = totals.reduce((a, b) => a + b, 0) / teams.length;
    const variance = totals.reduce((acc, v) => acc + Math.pow(v - avg, 2), 0);
    return { totals, max, min, spread: max - min, variance };
  }

  /**
   * 2팀 또는 3팀 밸런스 자동 편성
   * @param {Array} participants - [{ id, name, gradeId, score, isGuest, role, position }]
   * @param {number} teamCount - 2 or 3
   * @param {boolean} randomizeTies - true면 동점자 순서를 섞어 새로운 조합 생성
   */
  function balance(participants, teamCount = 2, randomizeTies = true) {
    if (!participants || participants.length < teamCount) {
      return null;
    }

    const n = participants.length;
    const baseSize = Math.floor(n / teamCount);
    const extra = n % teamCount;

    // 각 팀의 목표 인원 수 (최대 1명 차이)
    const targetSizes = Array.from({ length: teamCount }, (_, i) =>
      i < extra ? baseSize + 1 : baseSize
    );

    // 점수 내림차순 정렬 (동점자는 랜덤 셔플 옵션)
    const sorted = [...participants].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return randomizeTies ? Math.random() - 0.5 : 0;
    });

    const teams = Array.from({ length: teamCount }, (_, i) => ({
      name: TEAM_NAMES[i] || `${i + 1}팀`,
      players: [],
      score: 0
    }));

    // 1단계: 목표 인원 제한 내에서 현재 총점이 가장 낮은 팀에 우선 배정
    for (const player of sorted) {
      let bestIdx = -1;
      let bestTotal = Infinity;
      let bestLen = Infinity;

      for (let i = 0; i < teamCount; i++) {
        if (teams[i].players.length >= targetSizes[i]) continue;
        const currentTotal = teams[i].players.reduce((s, p) => s + p.score, 0);
        if (
          currentTotal < bestTotal ||
          (currentTotal === bestTotal && teams[i].players.length < bestLen)
        ) {
          bestTotal = currentTotal;
          bestLen = teams[i].players.length;
          bestIdx = i;
        }
      }
      teams[bestIdx].players.push(player);
    }

    // 2단계: Pairwise Swap 로컬 최적화로 팀 간 총점 편차 최소화
    let improved = true;
    let guard = 0;
    while (improved && guard < 200) {
      improved = false;
      guard++;
      let current = calcSpread(teams);

      for (let i = 0; i < teamCount; i++) {
        for (let j = i + 1; j < teamCount; j++) {
          for (let pi = 0; pi < teams[i].players.length; pi++) {
            for (let pj = 0; pj < teams[j].players.length; pj++) {
              const pA = teams[i].players[pi];
              const pB = teams[j].players[pj];
              if (pA.score === pB.score) continue;

              // 스왑 시도
              teams[i].players[pi] = pB;
              teams[j].players[pj] = pA;
              const next = calcSpread(teams);

              if (
                next.spread < current.spread ||
                (next.spread === current.spread && next.variance < current.variance - 1e-6)
              ) {
                current = next;
                improved = true;
              } else {
                // 원복
                teams[i].players[pi] = pA;
                teams[j].players[pj] = pB;
              }
            }
          }
        }
      }
    }

    // 각 팀 내부도 점수 내림차순 정렬
    teams.forEach(t => {
      t.players.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, "ko"));
    });

    return teams;
  }

  return {
    balance,
    calcSpread
  };
})();

window.TeamBalancer = (function () {
  const TEAM_NAMES = ["A팀 (형광)", "B팀 (블루)", "C팀 (오렌지)"];

  function calcSpread(teams) {
    const totals = teams.map(t => t.players.reduce((sum, p) => sum + p.score, 0));
    const sizes = teams.map(t => t.players.length);
    const averages = teams.map((t, i) => (sizes[i] > 0 ? totals[i] / sizes[i] : 0));
    const isEqualSize = sizes.every(s => s === sizes[0]);

    const sppCounts = teams.map(t => t.players.filter(p => p.gradeId === "S++").length);
    const sppSpread = Math.max(...sppCounts) - Math.min(...sppCounts);

    const max = Math.max(...totals);
    const min = Math.min(...totals);
    const avg = totals.reduce((a, b) => a + b, 0) / teams.length;
    const variance = totals.reduce((acc, v) => acc + Math.pow(v - avg, 2), 0);

    const maxAvg = Math.max(...averages);
    const minAvg = Math.min(...averages);
    const avgSpread = maxAvg - minAvg;
    const meanOfAverages = averages.reduce((a, b) => a + b, 0) / teams.length;
    const avgVariance = averages.reduce((acc, v) => acc + Math.pow(v - meanOfAverages, 2), 0);

    return {
      totals,
      sizes,
      averages,
      isEqualSize,
      sppCounts,
      sppSpread,
      max,
      min,
      spread: max - min,
      variance,
      avgSpread,
      avgVariance
    };
  }

  function calcPairMisses(teams, activePairs) {
    if (!activePairs || activePairs.length === 0) return 0;
    const teamOf = {};
    teams.forEach((t, idx) => {
      t.players.forEach(p => {
        teamOf[p.id] = idx;
      });
    });
    let misses = 0;
    for (const pair of activePairs) {
      if (teamOf[pair.a] !== undefined && teamOf[pair.b] !== undefined && teamOf[pair.a] !== teamOf[pair.b]) {
        misses++;
      }
    }
    return misses;
  }

  /**
   * 2팀 또는 3팀 밸런스 자동 편성
   * @param {Array} participants - [{ id, name, gradeId, score, isGuest, role, position }]
   * @param {number} teamCount - 2 or 3
   * @param {boolean} randomizeTies - true면 동점자 순서를 섞어 새로운 조합 생성
   * @param {Object} options - { pairRequests: [{ a, b }] }
   */
  function balance(participants, teamCount = 2, randomizeTies = true, options = {}) {
    if (!participants || participants.length < teamCount) {
      return null;
    }

    const participantIds = new Set(participants.map(p => p.id));
    const activePairs = Array.isArray(options?.pairRequests)
      ? options.pairRequests.filter(
          pr => pr && pr.a && pr.b && pr.a !== pr.b && participantIds.has(pr.a) && participantIds.has(pr.b)
        )
      : [];

    const n = participants.length;
    const baseSize = Math.floor(n / teamCount);
    const extra = n % teamCount;

    // 각 팀의 목표 인원 수 (최대 1명 차이)
    const targetSizes = Array.from({ length: teamCount }, (_, i) =>
      i < extra ? baseSize + 1 : baseSize
    );

    // S++ 등급 우선 분리 후, 점수 내림차순 정렬 (동점자는 랜덤 셔플 옵션)
    const sortByScore = (a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return randomizeTies ? Math.random() - 0.5 : 0;
    };
    const sppPlayers = participants.filter(p => p.gradeId === "S++").sort(sortByScore);
    const otherPlayers = participants.filter(p => p.gradeId !== "S++").sort(sortByScore);

    const teams = Array.from({ length: teamCount }, (_, i) => ({
      name: TEAM_NAMES[i] || `${i + 1}팀`,
      players: [],
      score: 0
    }));

    // 1단계-A: S++ 등급은 팀별로 최대한 균등하게 분산 배정
    for (const player of sppPlayers) {
      let bestIdx = -1;
      let bestSpp = Infinity;
      let bestRatio = Infinity;
      let bestLenRatio = Infinity;

      for (let i = 0; i < teamCount; i++) {
        if (teams[i].players.length >= targetSizes[i]) continue;
        const sppCount = teams[i].players.filter(p => p.gradeId === "S++").length;
        const currentTotal = teams[i].players.reduce((s, p) => s + p.score, 0);
        const ratio = currentTotal / targetSizes[i];
        const lenRatio = teams[i].players.length / targetSizes[i];
        if (
          sppCount < bestSpp ||
          (sppCount === bestSpp && ratio < bestRatio - 1e-9) ||
          (sppCount === bestSpp &&
            Math.abs(ratio - bestRatio) <= 1e-9 &&
            lenRatio < bestLenRatio - 1e-9)
        ) {
          bestSpp = sppCount;
          bestRatio = ratio;
          bestLenRatio = lenRatio;
          bestIdx = i;
        }
      }
      teams[bestIdx].players.push(player);
    }

    // 1단계-B: 나머지 선수는 목표 인원 대비 현재 점수 비율(총점 / 목표인원)이 가장 낮은 팀에 배정
    for (const player of otherPlayers) {
      let bestIdx = -1;
      let bestRatio = Infinity;
      let bestLenRatio = Infinity;

      for (let i = 0; i < teamCount; i++) {
        if (teams[i].players.length >= targetSizes[i]) continue;
        const currentTotal = teams[i].players.reduce((s, p) => s + p.score, 0);
        const ratio = currentTotal / targetSizes[i];
        const lenRatio = teams[i].players.length / targetSizes[i];
        if (
          ratio < bestRatio - 1e-9 ||
          (Math.abs(ratio - bestRatio) <= 1e-9 && lenRatio < bestLenRatio - 1e-9)
        ) {
          bestRatio = ratio;
          bestLenRatio = lenRatio;
          bestIdx = i;
        }
      }
      teams[bestIdx].players.push(player);
    }

    // 2단계: Pairwise Swap 로컬 최적화로 S++ 분산 & 희망 한팀 요청을 유지하면서 팀 간 점수 편차 최소화
    const getMetric = info =>
      info.isEqualSize
        ? { spread: info.spread, variance: info.variance }
        : { spread: info.avgSpread, variance: info.avgVariance };

    let improved = true;
    let guard = 0;
    while (improved && guard < 200) {
      improved = false;
      guard++;
      let current = calcSpread(teams);
      let currentMisses = calcPairMisses(teams, activePairs);

      for (let i = 0; i < teamCount; i++) {
        for (let j = i + 1; j < teamCount; j++) {
          for (let pi = 0; pi < teams[i].players.length; pi++) {
            for (let pj = 0; pj < teams[j].players.length; pj++) {
              const pA = teams[i].players[pi];
              const pB = teams[j].players[pj];
              if (pA.score === pB.score && pA.gradeId === pB.gradeId && activePairs.length === 0) continue;

              // 스왑 시도
              teams[i].players[pi] = pB;
              teams[j].players[pj] = pA;
              const next = calcSpread(teams);
              const nextMisses = calcPairMisses(teams, activePairs);

              const curMetric = getMetric(current);
              const nextMetric = getMetric(next);

              const betterSpp = next.sppSpread < current.sppSpread;
              const sameSpp = next.sppSpread === current.sppSpread;
              const betterPairs = nextMisses < currentMisses;
              const samePairs = nextMisses === currentMisses;
              const betterScore =
                nextMetric.spread < curMetric.spread - 1e-9 ||
                (Math.abs(nextMetric.spread - curMetric.spread) <= 1e-9 &&
                  nextMetric.variance < curMetric.variance - 1e-9);

              if (
                betterSpp ||
                (sameSpp && betterPairs) ||
                (sameSpp && samePairs && betterScore)
              ) {
                current = next;
                currentMisses = nextMisses;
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

    // 각 팀 내부는 가나다순 정렬
    teams.forEach(t => {
      t.players.sort((a, b) => a.name.localeCompare(b.name, "ko"));
    });

    return teams;
  }

  return {
    balance,
    calcSpread
  };
})();

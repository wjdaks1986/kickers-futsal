(function () {
  const STORAGE_KEY = "kickers_futsal_v2";
  const ADMIN_SESSION_KEY = "kickers_admin_v1";
  const ADMIN_CODE = "20261101";
  const { grades, defaultMembers, defaultMatches, clubInfo, firebaseDbUrl } = window.KICKERS_DATA;
  const CLOUD_URL = (firebaseDbUrl || "").trim().replace(/\/+$/, "");

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getGrade(gradeId) {
    return grades.find(g => g.id === gradeId) || grades[grades.length - 1];
  }

  function getGradeByTotal(total) {
    const t = Number(total) || 0;
    return grades.find(g => t >= g.min && t <= g.max) || grades[grades.length - 1];
  }

  function getMemberGradeAndScore(member) {
    const st = getPlayerStats(member);
    const total = st.stamina + st.speed + st.teamwork + st.attack + st.defense;
    return { grade: getGradeByTotal(total), score: total };
  }

  function getNextSaturday() {
    const now = new Date();
    const day = now.getDay(); // 6 = Sat
    const diff = day === 6 ? 0 : (6 - day + 7) % 7;
    const target = new Date(now);
    target.setDate(now.getDate() + diff);
    const y = target.getFullYear();
    const m = String(target.getMonth() + 1).padStart(2, "0");
    const d = String(target.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function normalizeDues(rawDues) {
    const d = rawDues && typeof rawDues === "object" ? rawDues : {};
    const paid2027 = {};
    if (d.paid2027 && typeof d.paid2027 === "object") {
      Object.entries(d.paid2027).forEach(([k, v]) => {
        const amt = Number(v) || 0;
        if (amt > 0) paid2027[k] = amt;
      });
    } else if (d.paid && d.paid["2027"] && typeof d.paid["2027"] === "object") {
      Object.entries(d.paid["2027"]).forEach(([k, v]) => {
        if (v === true) paid2027[k] = 70000;
        else if (Number(v) > 0) paid2027[k] = Number(v);
      });
    }
    return {
      carryOver2026: Number(d.carryOver2026) || 0,
      paid2027,
      ledger: Array.isArray(d.ledger) ? d.ledger : []
    };
  }

  function mergeMemberStats(members) {
    return members.map(m => {
      if (m.stats && typeof m.stats === "object") return m;
      const def = defaultMembers.find(d => d.id === m.id || d.name === m.name);
      return {
        ...m,
        stats: def
          ? { ...def.stats }
          : { stamina: 6, speed: 6, teamwork: 6, attack: 6, defense: 6 }
      };
    });
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.members) && Array.isArray(parsed.matches)) {
          return {
            members: mergeMemberStats(parsed.members),
            matches: parsed.matches,
            dues: normalizeDues(parsed.dues),
            teamRequests: Array.isArray(parsed.teamRequests) ? parsed.teamRequests : []
          };
        }
      }
    } catch (e) {
      console.warn("Failed to load state:", e);
    }
    return {
      members: JSON.parse(JSON.stringify(defaultMembers)),
      matches: JSON.parse(JSON.stringify(defaultMatches)),
      dues: normalizeDues(null),
      teamRequests: []
    };
  }

  let persisted = loadState();

  function setSyncBadge(text, ok = true) {
    if (!el.syncStatusBadge) return;
    el.syncStatusBadge.textContent = text;
    el.syncStatusBadge.style.borderColor = ok ? "rgba(16, 185, 129, 0.4)" : "rgba(244, 63, 94, 0.5)";
  }

  async function pushToCloud() {
    if (!CLOUD_URL) return;
    setSyncBadge("☁️ 저장 중...");
    try {
      const res = await fetch(`${CLOUD_URL}/kickers.json`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(persisted)
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setSyncBadge("☁️ 실시간 연동됨", true);
    } catch (err) {
      console.warn("Cloud push failed:", err);
      setSyncBadge("⚠️ 클라우드 오류", false);
      showToast("클라우드 저장에 실패했습니다. DB 권한/URL을 확인해 주세요.");
    }
  }

  async function syncFromCloud() {
    if (!CLOUD_URL) {
      setSyncBadge("💾 로컬 모드", true);
      return;
    }
    setSyncBadge("☁️ 불러오는 중...");
    try {
      const res = await fetch(`${CLOUD_URL}/kickers.json?t=${Date.now()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data && Array.isArray(data.members)) {
        persisted = {
          members: mergeMemberStats(data.members),
          matches: Array.isArray(data.matches) ? data.matches : [],
          dues: normalizeDues(data.dues),
          teamRequests: Array.isArray(data.teamRequests) ? data.teamRequests : []
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
        updateBadges();
        renderAttendance();
        renderHistory();
        renderStats();
        renderDues();
        renderTeamRequestSelectors();
        renderTeamRequests();
        setSyncBadge("☁️ 실시간 연동됨", true);
      } else {
        // DB가 비어 있으면 초기 32명 명단 업로드
        await pushToCloud();
      }
    } catch (err) {
      console.warn("Cloud sync failed:", err);
      setSyncBadge("⚠️ 연결 오류 (로컬)", false);
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
    updateBadges();
    if (CLOUD_URL) {
      pushToCloud();
    }
  }

  // Runtime UI State
  const ui = {
    isAdmin: sessionStorage.getItem(ADMIN_SESSION_KEY) === "1",
    activeTab: sessionStorage.getItem(ADMIN_SESSION_KEY) === "1" ? "builder" : "history",
    teamCount: 2,
    selectedMemberIds: new Set(),
    guests: [], // { id, name, gradeId, score, isGuest: true }
    currentTeams: null, // [{ name, score, players }]
    drinkDuty: null, // { mode: 'officers' | 'random', assignees: [{ id, name, role }] }
    currentGoals: {}, // { playerId: number }
    currentAssists: {}, // { playerId: number }
    editingMatchId: null,
    expandedMatchIds: new Set(),
    attendanceSearch: "",
    attendanceGrade: "ALL",
    statsSearch: "",
    duesSearch: "",
    duesFilter: "all" // 'all' | 'paid' | 'unpaid'
  };

  // DOM Elements
  const el = {
    matchDate: document.getElementById("matchDate"),
    matchStadium: document.getElementById("matchStadium"),
    teamCountToggle: document.getElementById("teamCountToggle"),
    btnBalance: document.getElementById("btnBalance"),
    btnShuffle: document.getElementById("btnShuffle"),
    btnSelectAll: document.getElementById("btnSelectAll"),
    btnClearAll: document.getElementById("btnClearAll"),
    attendanceSearch: document.getElementById("attendanceSearch"),
    attendanceGradeFilter: document.getElementById("attendanceGradeFilter"),
    attendanceGrid: document.getElementById("attendanceGrid"),
    selectedCountBadge: document.getElementById("selectedCountBadge"),
    guestNameInput: document.getElementById("guestNameInput"),
    guestGradeSelect: document.getElementById("guestGradeSelect"),
    btnAddGuest: document.getElementById("btnAddGuest"),
    guestList: document.getElementById("guestList"),
    teamsOutputArea: document.getElementById("teamsOutputArea"),
    btnExportImage: document.getElementById("btnExportImage"),
    btnCopyKakao: document.getElementById("btnCopyKakao"),
    fixPanel: document.getElementById("fixPanel"),
    teamScoreInputs: document.getElementById("teamScoreInputs"),
    goalPickerList: document.getElementById("goalPickerList"),
    assistPickerList: document.getElementById("assistPickerList"),
    matchMemo: document.getElementById("matchMemo"),
    btnSaveFixedOnly: document.getElementById("btnSaveFixedOnly"),
    btnSaveMatch: document.getElementById("btnSaveMatch"),
    editingMatchBanner: document.getElementById("editingMatchBanner"),
    editingMatchLabel: document.getElementById("editingMatchLabel"),
    btnCancelEditMatch: document.getElementById("btnCancelEditMatch"),
    historyList: document.getElementById("historyList"),
    historyCountBadge: document.getElementById("historyCountBadge"),
    memberCountBadge: document.getElementById("memberCountBadge"),
    headerMemberCount: document.getElementById("headerMemberCount"),
    statsHighlights: document.getElementById("statsHighlights"),
    gradeLegendGrid: document.getElementById("gradeLegendGrid"),
    statsSearch: document.getElementById("statsSearch"),
    statsTableBody: document.getElementById("statsTableBody"),
    btnNewMember: document.getElementById("btnNewMember"),
    btnExportData: document.getElementById("btnExportData"),
    importDataInput: document.getElementById("importDataInput"),
    btnResetData: document.getElementById("btnResetData"),
    memberModal: document.getElementById("memberModal"),
    memberModalTitle: document.getElementById("memberModalTitle"),
    memberForm: document.getElementById("memberForm"),
    editMemberId: document.getElementById("editMemberId"),
    editMemberName: document.getElementById("editMemberName"),
    editMemberGrade: document.getElementById("editMemberGrade"),
    editMemberPosition: document.getElementById("editMemberPosition"),
    editMemberRole: document.getElementById("editMemberRole"),
    editStatStamina: document.getElementById("editStatStamina"),
    editStatSpeed: document.getElementById("editStatSpeed"),
    editStatTeamwork: document.getElementById("editStatTeamwork"),
    editStatAttack: document.getElementById("editStatAttack"),
    editStatDefense: document.getElementById("editStatDefense"),
    editStatTotalLabel: document.getElementById("editStatTotalLabel"),
    statRadarModal: document.getElementById("statRadarModal"),
    statRadarTitle: document.getElementById("statRadarTitle"),
    statRadarBody: document.getElementById("statRadarBody"),
    btnCloseStatRadar: document.getElementById("btnCloseStatRadar"),
    btnDeleteMember: document.getElementById("btnDeleteMember"),
    btnCloseModal: document.getElementById("btnCloseModal"),
    btnCancelModal: document.getElementById("btnCancelModal"),
    btnAdminAuth: document.getElementById("btnAdminAuth"),
    syncStatusBadge: document.getElementById("syncStatusBadge"),
    btnBannerAdminLogin: document.getElementById("btnBannerAdminLogin"),
    adminModal: document.getElementById("adminModal"),
    adminLoginForm: document.getElementById("adminLoginForm"),
    adminCodeInput: document.getElementById("adminCodeInput"),
    adminCodeError: document.getElementById("adminCodeError"),
    btnCloseAdminModal: document.getElementById("btnCloseAdminModal"),
    btnCancelAdminModal: document.getElementById("btnCancelAdminModal"),
    btnCopyBankAccount: document.getElementById("btnCopyBankAccount"),
    duesSummaryCards: document.getElementById("duesSummaryCards"),
    duesPaidSummaryLabel: document.getElementById("duesPaidSummaryLabel"),
    duesSearch: document.getElementById("duesSearch"),
    duesMemberTableBody: document.getElementById("duesMemberTableBody"),
    duesLedgerForm: document.getElementById("duesLedgerForm"),
    ledgerDate: document.getElementById("ledgerDate"),
    ledgerType: document.getElementById("ledgerType"),
    ledgerAmount: document.getElementById("ledgerAmount"),
    ledgerMemo: document.getElementById("ledgerMemo"),
    duesLedgerTableBody: document.getElementById("duesLedgerTableBody"),
    toast: document.getElementById("toast")
  };

  let toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove("show"), 2600);
  }

  function updateBadges() {
    el.historyCountBadge.textContent = persisted.matches.length;
    el.memberCountBadge.textContent = persisted.members.length;
    el.headerMemberCount.textContent = persisted.members.length;
    const reqBadge = document.getElementById("requestsCountBadge");
    if (reqBadge) {
      reqBadge.textContent = (persisted.teamRequests || []).length;
    }
  }

  const STAT_AXES = [
    { key: "stamina",  label: "활동량" },
    { key: "speed",    label: "순발력" },
    { key: "attack",   label: "공격" },
    { key: "defense",  label: "수비" },
    { key: "teamwork", label: "팀웍" }
  ];

  function getPlayerStats(player) {
    const member = persisted.members.find(m => m.id === player.id);
    if (member && member.stats) {
      return {
        stamina: Number(member.stats.stamina) || 6,
        speed: Number(member.stats.speed) || 6,
        teamwork: Number(member.stats.teamwork) || 6,
        attack: Number(member.stats.attack) || 6,
        defense: Number(member.stats.defense) || 6
      };
    }
    const base = Math.max(1, Math.min(10, (Number(player.score) || 30) / 5));
    return { stamina: base, speed: base, teamwork: base, attack: base, defense: base };
  }

  function calcTeamAvgStats(players) {
    if (!players || players.length === 0) {
      return { stamina: 0, speed: 0, teamwork: 0, attack: 0, defense: 0, totalAvg: 0 };
    }
    const sum = { stamina: 0, speed: 0, teamwork: 0, attack: 0, defense: 0 };
    players.forEach(p => {
      const st = getPlayerStats(p);
      sum.stamina += st.stamina;
      sum.speed += st.speed;
      sum.teamwork += st.teamwork;
      sum.attack += st.attack;
      sum.defense += st.defense;
    });
    const n = players.length;
    const avg = {
      stamina: sum.stamina / n,
      speed: sum.speed / n,
      teamwork: sum.teamwork / n,
      attack: sum.attack / n,
      defense: sum.defense / n
    };
    avg.totalAvg = avg.stamina + avg.speed + avg.teamwork + avg.attack + avg.defense;
    return avg;
  }

  function buildPentagonSvg(datasets, size = 240, showAxisNumbers = false) {
    const cx = size / 2;
    const cy = size / 2 + 4;
    const r = size * 0.34;
    const maxVal = 10;

    const pt = (idx, ratio) => {
      const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / 5;
      return [cx + r * ratio * Math.cos(angle), cy + r * ratio * Math.sin(angle)];
    };

    const rings = [0.2, 0.4, 0.6, 0.8, 1.0]
      .map(ratio => {
        const pts = STAT_AXES.map((_, i) => pt(i, ratio).map(v => v.toFixed(1)).join(",")).join(" ");
        return `<polygon points="${pts}" fill="none" stroke="#cbd5e1" stroke-width="1" />`;
      })
      .join("");

    const spokes = STAT_AXES.map((_, i) => {
      const [x, y] = pt(i, 1);
      return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#cbd5e1" stroke-width="1" />`;
    }).join("");

    const labels = STAT_AXES.map((ax, i) => {
      const [x, y] = pt(i, 1.24);
      const valText =
        showAxisNumbers && datasets.length === 1
          ? ` (${Number(datasets[0].values[i]).toFixed(0)})`
          : "";
      return `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle" fill="#334155" font-size="${size < 200 ? 10 : 11.5}" font-weight="700">${ax.label}${valText}</text>`;
    }).join("");

    const polys = datasets
      .map(ds => {
        const pts = ds.values
          .map((val, i) => {
            const ratio = Math.max(0.05, Math.min(1, val / maxVal));
            return pt(i, ratio).map(v => v.toFixed(1)).join(",");
          })
          .join(" ");
        const dots = ds.values
          .map((val, i) => {
            const ratio = Math.max(0.05, Math.min(1, val / maxVal));
            const [dx, dy] = pt(i, ratio);
            return `<circle cx="${dx.toFixed(1)}" cy="${dy.toFixed(1)}" r="${size < 200 ? 2.5 : 3.5}" fill="${ds.color}" />`;
          })
          .join("");
        return `<polygon points="${pts}" fill="${ds.fill}" stroke="${ds.color}" stroke-width="2" stroke-linejoin="round" />${dots}`;
      })
      .join("");

    return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="display:block; max-width:100%; height:auto;">
      ${rings}
      ${spokes}
      ${polys}
      ${labels}
    </svg>`;
  }

  function openStatRadarModal(memberId) {
    const m = persisted.members.find(x => x.id === memberId);
    if (!m || !ui.isAdmin) return;
    const { grade: g, score: total } = getMemberGradeAndScore(m);
    const st = getPlayerStats(m);

    el.statRadarTitle.innerHTML = `📊 ${escapeHtml(m.name)} <span class="grade-badge ${g.css}" style="margin-left:6px;">${g.id}</span>`;
    const values = STAT_AXES.map(ax => st[ax.key]);
    const svg = buildPentagonSvg(
      [{ label: m.name, color: "#c8102e", fill: "rgba(200, 16, 46, 0.2)", values }],
      270,
      true
    );

    const pills = [
      { name: "활동량(체력)", val: st.stamina },
      { name: "순발력(스피드)", val: st.speed },
      { name: "팀웍(패스)", val: st.teamwork },
      { name: "공격(결정력)", val: st.attack },
      { name: "수비(마킹)", val: st.defense }
    ]
      .map(
        item =>
          `<div style="background: var(--bg-card); border: 1px solid var(--border-color); border-radius: 8px; padding: 6px 10px; font-size: 0.8rem; display: flex; justify-content: space-between;">
            <span style="color: var(--text-secondary);">${item.name}</span>
            <strong style="color: var(--accent-emerald);">${item.val} / 10</strong>
          </div>`
      )
      .join("");

    el.statRadarBody.innerHTML = `
      <div style="font-size: 0.86rem; color: var(--text-secondary);">
        포지션: <strong style="color: var(--text-primary);">${escapeHtml(m.position)}</strong> ·
        5대 역량 총점: <strong style="color: var(--accent-gold);">${total} / 50점</strong>
      </div>
      ${svg}
      <div style="width: 100%; display: grid; grid-template-columns: 1fr 1fr; gap: 6px;">${pills}</div>
    `;
    el.statRadarModal.classList.add("open");
  }

  // Populate Grade Selects & Legend
  function initGradeUI() {
    const filterOpts = ['<option value="ALL">전체 등급</option>']
      .concat(grades.map(g => `<option value="${g.id}">${g.label} (${g.rangeText || g.desc})</option>`))
      .join("");
    el.attendanceGradeFilter.innerHTML = filterOpts;

    const gradeOpts = grades
      .map(g => `<option value="${g.id}">${g.label} (${g.rangeText || g.desc})</option>`)
      .join("");
    el.guestGradeSelect.innerHTML = gradeOpts;
    el.guestGradeSelect.value = "A";
    el.editMemberGrade.innerHTML = gradeOpts;

    el.gradeLegendGrid.innerHTML = grades
      .map(
        g => `
      <div class="grade-legend-item">
        <span class="grade-badge ${g.css}">${g.id}</span>
        <strong style="font-size: 0.82rem;">${g.rangeText || g.desc}</strong>
      </div>`
      )
      .join("");
  }

  // Tab Navigation
  function switchTab(tabName) {
    ui.activeTab = tabName;
    document.querySelectorAll(".nav-tab").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.tab === tabName);
    });
    document.querySelectorAll(".tab-panel").forEach(panel => {
      panel.classList.toggle("active", panel.id === `tab-${tabName}`);
    });
    if (tabName === "history") renderHistory();
    if (tabName === "stats") renderStats();
    if (tabName === "dues") renderDues();
  }

  // Render Attendance Grid
  function renderAttendance() {
    const query = ui.attendanceSearch.trim().toLowerCase();
    const gradeFilter = ui.attendanceGrade;

    const filtered = persisted.members
      .filter(m => {
        const { grade: g } = getMemberGradeAndScore(m);
        const matchName =
          !query ||
          m.name.toLowerCase().includes(query) ||
          (m.role && m.role.toLowerCase().includes(query));
        const matchGrade = gradeFilter === "ALL" || g.id === gradeFilter;
        return matchName && matchGrade;
      })
      .sort((a, b) => a.name.localeCompare(b.name, "ko"));

    el.attendanceGrid.innerHTML = filtered
      .map(m => {
        const { grade: g, score } = getMemberGradeAndScore(m);
        const selected = ui.selectedMemberIds.has(m.id);
        return `
        <div class="player-chip ${selected ? "selected" : ""}" data-member-id="${escapeHtml(m.id)}">
          <div class="player-chip-info">
            <div class="player-chip-name">
              ${escapeHtml(m.name)}
              ${m.role ? `<span class="role-tag">${escapeHtml(m.role)}</span>` : ""}
            </div>
            <div class="player-chip-sub">${escapeHtml(m.position)}${ui.isAdmin ? ` · ${score}점` : ""}</div>
          </div>
          ${ui.isAdmin ? `<span class="grade-badge ${g.css}">${g.id}</span>` : ""}
        </div>`;
      })
      .join("");

    const totalSelected = ui.selectedMemberIds.size + ui.guests.length;
    el.selectedCountBadge.textContent =
      ui.guests.length > 0
        ? `총 ${totalSelected}명 (정회원 ${ui.selectedMemberIds.size} + 게스트 ${ui.guests.length})`
        : `${totalSelected}명 선택`;
    if (el.btnBalance) {
      el.btnBalance.textContent = `⚖️ 자동 밸런스 편성 (${totalSelected}명)`;
    }
  }

  function renderGuests() {
    if (ui.guests.length === 0) {
      el.guestList.innerHTML = `<span style="font-size: 0.78rem; color: var(--text-muted);">추가된 게스트가 없습니다.</span>`;
      return;
    }
    el.guestList.innerHTML = ui.guests
      .map((guest, idx) => {
        const g = getGrade(guest.gradeId);
        return `
        <span class="goal-chip">
          <span class="guest-tag">게스트</span>
          <strong>${escapeHtml(guest.name)}</strong>
          <span class="grade-badge ${g.css}">${g.id} (${g.score})</span>
          <button type="button" data-remove-guest="${idx}" title="삭제">✕</button>
        </span>`;
      })
      .join("");
  }

  function getSelectedParticipants() {
    const regulars = persisted.members
      .filter(m => ui.selectedMemberIds.has(m.id))
      .map(m => {
        const { grade: g, score } = getMemberGradeAndScore(m);
        return {
          id: m.id,
          name: m.name,
          role: m.role,
          position: m.position,
          gradeId: g.id,
          score,
          isGuest: false
        };
      });
    return [...regulars, ...ui.guests];
  }

  function getRequestPairs(req) {
    if (Array.isArray(req.partners) && req.partners.length > 0) {
      return req.partners.map(p => ({ a: req.playerId, b: p.id }));
    }
    if (req.partnerId) {
      return [{ a: req.playerId, b: req.partnerId }];
    }
    return [];
  }

  function pickDrinkDuty(participants) {
    const regulars = (participants || []).filter(p => !p.isGuest);
    if (regulars.length === 0) return null;
    const officers = regulars.filter(p => p.role === "회장" || p.role === "총무");
    if (officers.length > 0) {
      return {
        mode: "officers",
        assignees: officers.map(o => ({ id: o.id, name: o.name, role: o.role || "" }))
      };
    }
    const pick = regulars[Math.floor(Math.random() * regulars.length)];
    return {
      mode: "random",
      assignees: [{ id: pick.id, name: pick.name, role: pick.role || "" }]
    };
  }

  // Run Balancer
  function runBalance(randomizeTies) {
    const participants = getSelectedParticipants();
    if (participants.length < ui.teamCount) {
      showToast(`최소 ${ui.teamCount}명 이상 선택해야 합니다.`);
      return;
    }
    const matchDate = el.matchDate.value || getNextSaturday();
    const pairRequests = (persisted.teamRequests || [])
      .filter(r => r.date === matchDate)
      .flatMap(getRequestPairs);
    const balanced = window.TeamBalancer.balance(participants, ui.teamCount, randomizeTies, {
      pairRequests
    });
    ui.currentTeams = balanced;
    ui.drinkDuty = pickDrinkDuty(participants);
    ui.currentGoals = {};
    ui.currentAssists = {};
    renderTeams();
  }

  const TEAM_PALETTE = [
    { color: "#059669", fill: "rgba(5, 150, 105, 0.2)" },
    { color: "#2563eb", fill: "rgba(37, 99, 235, 0.2)" },
    { color: "#d97706", fill: "rgba(217, 119, 6, 0.2)" }
  ];

  function buildComparisonRadarHtml(teams, marginBottom = 14) {
    if (!teams || teams.length === 0) return "";
    const teamStatAverages = teams.map(t => calcTeamAvgStats(t.players));
    const datasets = teams.map((t, idx) => ({
      label: t.name,
      color: TEAM_PALETTE[idx]?.color || "#10b981",
      fill: TEAM_PALETTE[idx]?.fill || "rgba(16, 185, 129, 0.2)",
      values: STAT_AXES.map(ax => teamStatAverages[idx][ax.key])
    }));
    const legendHtml = teams
      .map((t, idx) => {
        const col = TEAM_PALETTE[idx]?.color || "#10b981";
        return `<span style="display:inline-flex; align-items:center; gap:5px; font-size:0.78rem; font-weight:700;">
          <span style="width:10px; height:10px; border-radius:50%; background:${col}; display:inline-block;"></span>
          ${escapeHtml(t.name)} (평균 ${teamStatAverages[idx].totalAvg.toFixed(1)}/50)
        </span>`;
      })
      .join("");
    return `
    <div style="background: var(--bg-card); border: 1px solid var(--border-color); border-radius: 12px; padding: 12px; margin-bottom: ${marginBottom}px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-around; gap: 12px;">
      <div style="display: flex; flex-direction: column; gap: 6px;">
        <strong style="font-size: 0.9rem;">📊 팀별 5대 역량 밸런스 비교</strong>
        <span style="font-size: 0.76rem; color: var(--text-secondary);">팀원 평균(10점 만점) 기준 오각형 비교</span>
        <div style="display: flex; flex-direction: column; gap: 4px; margin-top: 4px;">${legendHtml}</div>
      </div>
      ${buildPentagonSvg(datasets, 200, false)}
    </div>`;
  }

  function renderTeams() {
    if (!ui.currentTeams) {
      el.teamsOutputArea.innerHTML = `
        <div class="empty-state">
          왼쪽에서 오늘 참석할 팀원(및 게스트)을 선택한 뒤<br />
          <strong>[⚖️ 자동 밸런스 편성]</strong> 버튼을 눌러주세요.
        </div>`;
      el.fixPanel.style.display = "none";
      el.btnShuffle.disabled = true;
      el.btnCopyKakao.disabled = true;
      el.btnExportImage.disabled = true;
      return;
    }

    el.btnShuffle.disabled = false;
    el.btnCopyKakao.disabled = false;
    el.btnExportImage.disabled = false;
    el.fixPanel.style.display = ui.isAdmin ? "block" : "none";

    // 팀 내부 선수 목록 가나다순 유지
    ui.currentTeams.forEach(t => {
      t.players.sort((a, b) => a.name.localeCompare(b.name, "ko"));
    });

    const spreadInfo = window.TeamBalancer.calcSpread(ui.currentTeams);
    const qualityLabel = spreadInfo.isEqualSize
      ? spreadInfo.spread === 0
        ? "🔥 완벽 밸런스 (편차 0점)"
        : spreadInfo.spread <= 2
        ? `✅ 최상 밸런스 (편차 ${spreadInfo.spread}점)`
        : spreadInfo.spread <= 4
        ? `👍 양호 밸런스 (편차 ${spreadInfo.spread}점)`
        : `⚠️ 점수 편차 ${spreadInfo.spread}점`
      : spreadInfo.avgSpread <= 0.3
      ? `🔥 완벽 밸런스 (평균 편차 ${spreadInfo.avgSpread.toFixed(1)}점)`
      : spreadInfo.avgSpread <= 1.0
      ? `✅ 최상 밸런스 (평균 편차 ${spreadInfo.avgSpread.toFixed(1)}점)`
      : spreadInfo.avgSpread <= 2.0
      ? `👍 양호 밸런스 (평균 편차 ${spreadInfo.avgSpread.toFixed(1)}점)`
      : `⚠️ 평균 점수 편차 ${spreadInfo.avgSpread.toFixed(1)}점`;

    const matchDate = el.matchDate.value || getNextSaturday();
    const participantIds = new Set(ui.currentTeams.flatMap(t => t.players.map(p => p.id)));
    const activeReqCount = (persisted.teamRequests || []).filter(r => {
      if (r.date !== matchDate || !participantIds.has(r.playerId)) return false;
      return getRequestPairs(r).some(pr => participantIds.has(pr.b));
    }).length;

    const scoreSummaryText = spreadInfo.isEqualSize
      ? `팀별 총점: ${spreadInfo.totals.join(" / ")}점`
      : `팀별 평균: ${spreadInfo.averages.map(a => a.toFixed(1)).join(" / ")}점 (총점: ${spreadInfo.totals.join(" / ")}점)`;

    const summaryHtml = ui.isAdmin
      ? `
      <div class="balance-summary">
        <strong>${qualityLabel}</strong>
        <span style="color: var(--text-secondary);">
          총 참여 ${ui.currentTeams.reduce((s, t) => s + t.players.length, 0)}명 ·
          ${scoreSummaryText}${activeReqCount > 0 ? ` · 💬 배정의견 ${activeReqCount}건 반영` : ""}
        </span>
      </div>`
      : "";

    const teamPalette = TEAM_PALETTE;
    const teamStatAverages = ui.currentTeams.map(t => calcTeamAvgStats(t.players));

    const comparisonRadarHtml = ui.isAdmin ? buildComparisonRadarHtml(ui.currentTeams, 14) : "";

    const teamCardsHtml = ui.currentTeams
      .map((team, tIdx) => {
        const total = team.players.reduce((s, p) => s + p.score, 0);
        const avg = team.players.length ? (total / team.players.length).toFixed(1) : "0.0";
        const tAvg = teamStatAverages[tIdx];
        const pal = teamPalette[tIdx] || teamPalette[0];

        const teamRadarBlock = ui.isAdmin
          ? `<div style="display: flex; align-items: center; gap: 8px; background: var(--bg-secondary); border: 1px solid var(--border-color); border-radius: 8px; padding: 6px 8px; margin-bottom: 8px;">
              ${buildPentagonSvg(
                [{ label: team.name, color: pal.color, fill: pal.fill, values: STAT_AXES.map(ax => tAvg[ax.key]) }],
                120,
                false
              )}
              <div style="font-size: 0.72rem; color: var(--text-secondary); line-height: 1.55; flex: 1;">
                <div><strong style="color: var(--text-primary);">역량 평균</strong> <span style="color: ${pal.color}; font-weight: 800;">${tAvg.totalAvg.toFixed(1)}/50</span></div>
                <div>체력 <strong>${tAvg.stamina.toFixed(1)}</strong> · 스피드 <strong>${tAvg.speed.toFixed(1)}</strong></div>
                <div>팀웍 <strong>${tAvg.teamwork.toFixed(1)}</strong> · 공격 <strong>${tAvg.attack.toFixed(1)}</strong></div>
                <div>수비 <strong>${tAvg.defense.toFixed(1)}</strong></div>
              </div>
            </div>`
          : "";

        const playersHtml = team.players
          .map((p, pIdx) => {
            const g = getGrade(p.gradeId);
            const moveButtons = ui.isAdmin
              ? ui.currentTeams
                  .map((_, targetIdx) => {
                    if (targetIdx === tIdx) return "";
                    const label = ["A", "B", "C"][targetIdx] || `${targetIdx + 1}`;
                    return `<button type="button" class="move-btn" data-move-from="${tIdx}" data-move-player="${pIdx}" data-move-to="${targetIdx}" title="${label}팀으로 이동">→${label}</button>`;
                  })
                  .join("")
              : "";

            return `
            <div class="team-player-item" ${ui.isAdmin ? `draggable="true" data-drag-team="${tIdx}" data-drag-player="${pIdx}"` : ""}>
              <div style="display: flex; align-items: center; gap: 6px; min-width: 0;">
                ${ui.isAdmin ? `<span class="drag-handle" title="드래그하여 팀 이동">⋮⋮</span><span class="grade-badge ${g.css}">${g.id}</span>` : ""}
                <span style="font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(p.name)}</span>
                ${p.isGuest ? `<span class="guest-tag">게스트</span>` : ""}
              </div>
              ${
                ui.isAdmin
                  ? `<div style="display: flex; align-items: center; gap: 6px;">
                      <span style="font-size: 0.75rem; color: var(--text-muted);">${p.score}</span>
                      <div class="move-btns">${moveButtons}<button type="button" class="move-btn" style="color: #dc2626; border-color: rgba(220,38,38,0.3);" data-remove-from-team="${tIdx}" data-remove-player="${pIdx}" title="불참 제외">✕</button></div>
                    </div>`
                  : ""
              }
            </div>`;
          })
          .join("");

        return `
        <div class="team-card team-${tIdx}" data-drop-team="${tIdx}">
          <div class="team-card-head">
            <span class="team-name">${escapeHtml(team.name)}</span>
            <span class="team-stats">${team.players.length}명${ui.isAdmin ? ` · ${total}점 (평균 ${avg})` : ""}</span>
          </div>
          ${teamRadarBlock}
          <div class="team-player-list">${playersHtml}</div>
        </div>`;
      })
      .join("");

    const drinkDutyHtml = ui.drinkDuty && ui.drinkDuty.assignees?.length
      ? (() => {
          const namesText = ui.drinkDuty.assignees
            .map(a => `${a.role ? `[${escapeHtml(a.role)}] ` : ""}${escapeHtml(a.name)}`)
            .join(" · ");
          const descText =
            ui.drinkDuty.mode === "officers"
              ? "회장/총무 참석으로 자동 선정"
              : "회장·총무 미참으로 정회원 중 랜덤 선정";
          const rerollBtn =
            ui.drinkDuty.mode === "random" && ui.isAdmin
              ? `<button type="button" class="btn btn-sm" data-reroll-drink>🎲 다시 뽑기</button>`
              : "";
          return `
          <div style="margin-top: 12px; background: var(--bg-card); border: 1px solid var(--border-color); border-radius: 10px; padding: 10px 14px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px;">
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <strong style="font-size: 0.88rem;">🥤 물/음료 준비 담당</strong>
              <span class="brand-badge" style="font-size: 0.8rem; padding: 3px 10px;">${namesText}</span>
              <span style="font-size: 0.76rem; color: var(--text-secondary);">(${descText})</span>
            </div>
            ${rerollBtn}
          </div>`;
        })()
      : "";

    el.teamsOutputArea.innerHTML =
      summaryHtml + comparisonRadarHtml + `<div class="teams-container">${teamCardsHtml}</div>` + drinkDutyHtml;
    if (ui.isAdmin) renderFixPanel();
  }

  function renderFixPanel() {
    if (!ui.currentTeams) return;

    el.teamScoreInputs.innerHTML = ui.currentTeams
      .map(
        (t, idx) => `
      <div class="score-box">
        <span style="font-size: 0.84rem; font-weight: 700;">${escapeHtml(t.name)}</span>
        <input type="number" min="0" class="input team-score-input" data-team-idx="${idx}" value="${t.score ?? 0}" />
        <span style="font-size: 0.78rem; color: var(--text-secondary);">골</span>
      </div>`
      )
      .join("");

    const allPlayers = ui.currentTeams.flatMap((t, tIdx) =>
      t.players.map(p => ({ ...p, teamLabel: ["A", "B", "C"][tIdx] }))
    );

    el.goalPickerList.innerHTML = allPlayers
      .map(p => {
        const count = ui.currentGoals[p.id] || 0;
        return `
        <div class="goal-chip" style="${count > 0 ? "border-color: var(--accent-emerald); background: var(--accent-emerald-dim);" : ""}">
          <span style="font-size: 0.7rem; color: var(--text-secondary);">[${p.teamLabel}]</span>
          <span>${escapeHtml(p.name)}</span>
          <button type="button" data-goal-dec="${escapeHtml(p.id)}">-</button>
          <strong style="min-width: 14px; text-align: center;">${count}</strong>
          <button type="button" data-goal-inc="${escapeHtml(p.id)}">+</button>
        </div>`;
      })
      .join("");

    if (el.assistPickerList) {
      el.assistPickerList.innerHTML = allPlayers
        .map(p => {
          const count = ui.currentAssists[p.id] || 0;
          return `
          <div class="goal-chip" style="${count > 0 ? "border-color: var(--accent-blue); background: var(--accent-blue-dim);" : ""}">
            <span style="font-size: 0.7rem; color: var(--text-secondary);">[${p.teamLabel}]</span>
            <span>${escapeHtml(p.name)}</span>
            <button type="button" data-assist-dec="${escapeHtml(p.id)}">-</button>
            <strong style="min-width: 14px; text-align: center;">${count}</strong>
            <button type="button" data-assist-inc="${escapeHtml(p.id)}">+</button>
          </div>`;
        })
        .join("");
    }
  }

  function copyMatchText(matchObj) {
    if (!matchObj || !matchObj.teams || matchObj.teams.length === 0) return;
    const date = matchObj.date || getNextSaturday();
    const stadium = matchObj.stadium || clubInfo.stadium;
    const isCompleted = matchObj.status === "completed";
    const lines = [
      `⚽ [kickers] ${date} 풋살 팀 편성${isCompleted ? " 및 결과" : ""}`,
      `📍 구장: ${stadium} (06:00 - 08:00)`,
      ""
    ];

    matchObj.teams.forEach(t => {
      const sorted = [...t.players].sort((a, b) => a.name.localeCompare(b.name, "ko"));
      const names = sorted.map(p => `${p.name}${p.isGuest ? "(게)" : ""}`).join(", ");
      const scoreText = isCompleted ? ` · ${Number(t.score) || 0}골` : "";
      lines.push(`▶ ${t.name} (${t.players.length}명${scoreText})`);
      lines.push(`   ${names}`);
      lines.push("");
    });

    if (matchObj.drinkDuty && Array.isArray(matchObj.drinkDuty.assignees) && matchObj.drinkDuty.assignees.length > 0) {
      const dutyText = matchObj.drinkDuty.assignees
        .map(a => `${a.role ? `[${a.role}] ` : ""}${a.name}`)
        .join(", ");
      lines.push(`🥤 물/음료 준비: ${dutyText}`);
    }

    const text = lines.join("\n").trim();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast("카톡 공유용 팀 편성이 복사되었습니다!"),
        () => fallbackCopy(text)
      );
    } else {
      fallbackCopy(text);
    }
  }

  function copyKakaoFormat() {
    if (!ui.currentTeams) return;
    copyMatchText({
      date: el.matchDate.value || getNextSaturday(),
      stadium: el.matchStadium.value.trim() || clubInfo.stadium,
      teams: ui.currentTeams,
      drinkDuty: ui.drinkDuty,
      status: "fixed"
    });
  }

  function fallbackCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
    showToast("카톡 공유용 팀 편성이 복사되었습니다!");
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawCanvasPentagon(ctx, cx, cy, radius, values, strokeColor, fillColor) {
    const n = STAT_AXES.length;
    const angleFor = i => -Math.PI / 2 + (i * 2 * Math.PI) / n;

    // Grid rings
    ctx.strokeStyle = "rgba(100, 116, 139, 0.28)";
    ctx.lineWidth = 1;
    [0.25, 0.5, 0.75, 1].forEach(level => {
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const a = angleFor(i);
        const px = cx + radius * level * Math.cos(a);
        const py = cy + radius * level * Math.sin(a);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    });

    // Axis spokes & labels
    ctx.fillStyle = "#475569";
    ctx.font = "600 9px Pretendard, 'Noto Sans KR', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < n; i++) {
      const a = angleFor(i);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + radius * Math.cos(a), cy + radius * Math.sin(a));
      ctx.strokeStyle = "rgba(100, 116, 139, 0.28)";
      ctx.stroke();

      const lx = cx + (radius + 11) * Math.cos(a);
      const ly = cy + (radius + 11) * Math.sin(a);
      ctx.fillText(STAT_AXES[i].label, lx, ly);
    }

    // Data polygon
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = angleFor(i);
      const ratio = Math.max(0, Math.min(10, Number(values[i]) || 0)) / 10;
      const px = cx + radius * ratio * Math.cos(a);
      const py = cy + radius * ratio * Math.sin(a);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = fillColor;
    ctx.fill();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Reset text align
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
  }

  function exportMatchImage(matchObj) {
    if (!matchObj || !matchObj.teams || matchObj.teams.length === 0) return;

    const teams = matchObj.teams;
    const date = matchObj.date || getNextSaturday();
    const stadium = matchObj.stadium || clubInfo.stadium;
    const isCompleted = matchObj.status === "completed";
    const teamCount = teams.length;
    const totalPlayers = teams.reduce((s, t) => s + t.players.length, 0);
    const maxPlayers = Math.max(...teams.map(t => t.players.length), 1);

    const pad = 32;
    const headerH = 104;
    const colGap = 18;
    const colW = teamCount === 2 ? 320 : 250;
    const width = pad * 2 + colW * teamCount + colGap * (teamCount - 1);
    const rowH = 38;
    const cardHeadH = 54;
    const radarBlockH = 124;
    const cardH = cardHeadH + radarBlockH + maxPlayers * rowH + 20;
    const footerH = 36;
    const height = pad + headerH + cardH + footerH + 16;

    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);

    // Background (Clean White + Liverpool Red Header Band)
    ctx.fillStyle = "#f6f7f9";
    ctx.fillRect(0, 0, width, height);

    const headerGrad = ctx.createLinearGradient(0, 0, width, headerH + 12);
    headerGrad.addColorStop(0, "#c8102e");
    headerGrad.addColorStop(1, "#9b0b22");
    ctx.fillStyle = headerGrad;
    ctx.fillRect(0, 0, width, pad + headerH - 12);

    // Header Title
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 26px Pretendard, 'Noto Sans KR', sans-serif";
    ctx.fillText("⚽ kickers FUTSAL", pad, pad + 26);

    ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
    ctx.font = "700 17px Pretendard, 'Noto Sans KR', sans-serif";
    ctx.fillText(`${date} (06:00 - 08:00)`, pad, pad + 56);

    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.font = "500 14px Pretendard, 'Noto Sans KR', sans-serif";
    ctx.fillText(`📍 ${stadium}  ·  총 ${totalPlayers}명 (${teamCount}팀)`, pad, pad + 80);

    const teamColors = ["#059669", "#2563eb", "#d97706"];
    const teamFills = [
      "rgba(5, 150, 105, 0.22)",
      "rgba(37, 99, 235, 0.22)",
      "rgba(217, 119, 6, 0.22)"
    ];
    const startY = pad + headerH + 8;

    teams.forEach((team, idx) => {
      const x = pad + idx * (colW + colGap);
      const accent = teamColors[idx] || "#059669";
      const fill = teamFills[idx] || teamFills[0];

      // Card container
      drawRoundedRect(ctx, x, startY, colW, cardH, 14);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#e2e8f0";
      ctx.stroke();

      // Top accent bar
      ctx.save();
      drawRoundedRect(ctx, x, startY, colW, cardH, 14);
      ctx.clip();
      ctx.fillStyle = accent;
      ctx.fillRect(x, startY, colW, 6);
      ctx.restore();

      // Team name & count (+ score if completed)
      ctx.fillStyle = "#111827";
      ctx.font = "800 18px Pretendard, 'Noto Sans KR', sans-serif";
      ctx.fillText(team.name, x + 16, startY + 34);

      ctx.fillStyle = accent;
      ctx.font = "700 15px Pretendard, 'Noto Sans KR', sans-serif";
      const rightLabel = isCompleted ? `${team.players.length}명 · ${Number(team.score) || 0}골` : `${team.players.length}명`;
      const rightW = ctx.measureText(rightLabel).width;
      ctx.fillText(rightLabel, x + colW - 16 - rightW, startY + 34);

      // Divider
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 14, startY + cardHeadH - 6);
      ctx.lineTo(x + colW - 14, startY + cardHeadH - 6);
      ctx.stroke();

      // Team Pentagon Power & Total/Average Score Block
      const boxX = x + 12;
      const boxY = startY + cardHeadH;
      const boxW = colW - 24;
      const boxH = radarBlockH - 10;
      drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 10);
      ctx.fillStyle = "#f8fafc";
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = "#e2e8f0";
      ctx.stroke();

      const tAvg = calcTeamAvgStats(team.players);
      const totalScore = team.players.reduce((s, p) => s + (Number(p.score) || 0), 0);
      const avgScore = team.players.length ? (totalScore / team.players.length).toFixed(1) : "0.0";

      const pentagonCx = boxX + (teamCount === 2 ? 56 : 50);
      const pentagonCy = boxY + boxH / 2 + 2;
      const pentagonR = teamCount === 2 ? 32 : 29;
      drawCanvasPentagon(
        ctx,
        pentagonCx,
        pentagonCy,
        pentagonR,
        STAT_AXES.map(ax => tAvg[ax.key]),
        accent,
        fill
      );

      const infoX = boxX + (teamCount === 2 ? 116 : 104);
      ctx.fillStyle = "#64748b";
      ctx.font = "600 11px Pretendard, 'Noto Sans KR', sans-serif";
      ctx.fillText("팀 점수 (합계 / 평균)", infoX, boxY + 21);

      ctx.fillStyle = accent;
      ctx.font = "800 13px Pretendard, 'Noto Sans KR', sans-serif";
      ctx.fillText(`${totalScore}점 (평균 ${avgScore}점)`, infoX, boxY + 39);

      ctx.fillStyle = "#1e293b";
      ctx.font = "700 11px Pretendard, 'Noto Sans KR', sans-serif";
      ctx.fillText(`역량 평균 ${tAvg.totalAvg.toFixed(1)} / 50`, infoX, boxY + 59);

      ctx.fillStyle = "#64748b";
      ctx.font = "500 10.5px Pretendard, 'Noto Sans KR', sans-serif";
      ctx.fillText(`활동 ${tAvg.stamina.toFixed(1)} · 순발 ${tAvg.speed.toFixed(1)}`, infoX, boxY + 75);
      ctx.fillText(`공격 ${tAvg.attack.toFixed(1)} · 수비 ${tAvg.defense.toFixed(1)}`, infoX, boxY + 91);
      ctx.fillText(`팀웍 ${tAvg.teamwork.toFixed(1)}`, infoX, boxY + 107);

      // Players (가나다순)
      const sortedPlayers = [...team.players].sort((a, b) => a.name.localeCompare(b.name, "ko"));
      sortedPlayers.forEach((p, pIdx) => {
        const py = startY + cardHeadH + radarBlockH + pIdx * rowH;

        drawRoundedRect(ctx, x + 12, py + 4, colW - 24, rowH - 8, 8);
        ctx.fillStyle = "#f8fafc";
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = "#e2e8f0";
        ctx.stroke();

        ctx.fillStyle = "#94a3b8";
        ctx.font = "700 13px Pretendard, 'Noto Sans KR', sans-serif";
        ctx.fillText(String(pIdx + 1), x + 24, py + 24);

        ctx.fillStyle = "#111827";
        ctx.font = "700 15px Pretendard, 'Noto Sans KR', sans-serif";
        ctx.fillText(p.name, x + 46, py + 24);

        if (p.isGuest) {
          ctx.fillStyle = "#b45309";
          ctx.font = "700 12px Pretendard, 'Noto Sans KR', sans-serif";
          const gLabel = "게스트";
          const gw = ctx.measureText(gLabel).width;
          ctx.fillText(gLabel, x + colW - 24 - gw, py + 24);
        }
      });
    });

    // Footer
    ctx.fillStyle = "#64748b";
    ctx.font = "500 12px Pretendard, 'Noto Sans KR', sans-serif";
    ctx.fillText("kickers Futsal Club · 매주 토요일 06:00-08:00 모란구장", pad, height - 12);

    canvas.toBlob(blob => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `kickers-팀편성-${date}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast("팀 편성 이미지를 저장했습니다! 카톡방에 올려보세요.");
    }, "image/png");
  }

  function exportTeamsImage() {
    if (!ui.currentTeams || ui.currentTeams.length === 0) return;
    exportMatchImage({
      date: el.matchDate.value || getNextSaturday(),
      stadium: el.matchStadium.value.trim() || clubInfo.stadium,
      teams: ui.currentTeams,
      status: "fixed"
    });
  }

  async function saveCurrentMatch(status = "completed") {
    if (!ui.currentTeams) return;
    const date = el.matchDate.value || getNextSaturday();
    const stadium = el.matchStadium.value.trim() || clubInfo.stadium;
    const memo = el.matchMemo.value.trim();

    // Clean goals & assists > 0
    const goals = {};
    Object.entries(ui.currentGoals).forEach(([pid, count]) => {
      if (count > 0) goals[pid] = count;
    });
    const assists = {};
    Object.entries(ui.currentAssists).forEach(([pid, count]) => {
      if (count > 0) assists[pid] = count;
    });

    // 저장 직전 클라우드 최신 경기 목록 확인 (다른 사람이 먼저 저장했는지 체크)
    let latestMatches = [...persisted.matches];
    if (CLOUD_URL) {
      try {
        const res = await fetch(`${CLOUD_URL}/kickers.json?t=${Date.now()}`);
        if (res.ok) {
          const data = await res.json();
          if (data && Array.isArray(data.matches)) {
            latestMatches = data.matches;
          }
        }
      } catch (err) {
        console.warn("Pre-save cloud check failed, using local matches:", err);
      }
    }

    const duplicateIdx = latestMatches.findIndex(
      m => m.date === date && m.id !== ui.editingMatchId
    );

    let replaceTargetId = ui.editingMatchId;
    if (duplicateIdx !== -1) {
      const ok = confirm("이미 다른사람이 저장했습니다. 해당 편성으로 변경할까요?");
      if (!ok) {
        persisted.matches = latestMatches;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
        updateBadges();
        renderHistory();
        showToast("기존 저장된 편성을 유지했습니다.");
        return;
      }
      replaceTargetId = latestMatches[duplicateIdx].id;
    }

    const existingMatch = replaceTargetId
      ? latestMatches.find(m => m.id === replaceTargetId)
      : null;

    const matchRecord = {
      id: replaceTargetId || `match-${Date.now()}`,
      status,
      date,
      time: "06:00 - 08:00",
      stadium,
      teamCount: ui.currentTeams.length,
      memo,
      teams: ui.currentTeams.map(t => ({
        name: t.name,
        score: status === "fixed" ? 0 : Number(t.score) || 0,
        players: t.players.map(p => ({
          id: p.id,
          name: p.name,
          gradeId: p.gradeId,
          score: p.score,
          isGuest: Boolean(p.isGuest)
        }))
      })),
      goals: status === "fixed" ? {} : goals,
      assists: status === "fixed" ? {} : assists,
      drinkDuty: ui.drinkDuty || null,
      requests: existingMatch && Array.isArray(existingMatch.requests) ? existingMatch.requests : [],
      momVotes:
        existingMatch && existingMatch.momVotes && typeof existingMatch.momVotes === "object"
          ? existingMatch.momVotes
          : {}
    };

    if (replaceTargetId) {
      const idx = latestMatches.findIndex(m => m.id === replaceTargetId);
      if (idx !== -1) {
        latestMatches[idx] = matchRecord;
      } else {
        latestMatches.unshift(matchRecord);
      }
    } else {
      latestMatches.unshift(matchRecord);
    }
    persisted.matches = latestMatches;
    saveState();

    // Reset current builder draft
    ui.editingMatchId = null;
    ui.currentTeams = null;
    ui.drinkDuty = null;
    ui.currentGoals = {};
    ui.currentAssists = {};
    el.matchMemo.value = "";
    el.editingMatchBanner.style.display = "none";
    renderTeams();
    showToast(
      duplicateIdx !== -1
        ? "기존 편성을 새로 편성한 내용으로 변경했습니다."
        : status === "fixed"
        ? "팀 편성이 저장되었습니다! 경기 후 결과를 입력해 주세요."
        : "경기 결과가 저장되었습니다!"
    );
    switchTab("history");
  }

  function loadMatchForEdit(matchId) {
    const match = persisted.matches.find(m => m.id === matchId);
    if (!match) return;

    ui.editingMatchId = match.id;
    el.matchDate.value = match.date || getNextSaturday();
    el.matchStadium.value = match.stadium || clubInfo.stadium;
    el.matchMemo.value = match.memo || "";

    ui.teamCount = match.teamCount || match.teams.length || 2;
    el.teamCountToggle.querySelectorAll("button").forEach(b => {
      b.classList.toggle("active", Number(b.dataset.count) === ui.teamCount);
    });

    ui.selectedMemberIds.clear();
    ui.guests = [];
    match.teams.forEach(t => {
      t.players.forEach(p => {
        if (p.isGuest) {
          ui.guests.push({ ...p });
        } else {
          ui.selectedMemberIds.add(p.id);
        }
      });
    });

    ui.currentTeams = match.teams.map(t => ({
      name: t.name,
      score: Number(t.score) || 0,
      players: t.players.map(p => ({ ...p }))
    }));
    ui.drinkDuty = match.drinkDuty || pickDrinkDuty(getSelectedParticipants());
    ui.currentGoals = { ...(match.goals || {}) };
    ui.currentAssists = { ...(match.assists || {}) };

    el.editingMatchLabel.textContent = `✏️ ${match.date} 경기 편성/결과 수정 중`;
    el.editingMatchBanner.style.display = "flex";

    renderAttendance();
    renderGuests();
    renderTeams();
    switchTab("builder");
    showToast("경기 편성을 불러왔습니다. 수정 후 저장해 주세요.");
  }

  function cancelEditMatch() {
    ui.editingMatchId = null;
    ui.currentTeams = null;
    ui.drinkDuty = null;
    ui.currentGoals = {};
    ui.currentAssists = {};
    el.matchMemo.value = "";
    el.editingMatchBanner.style.display = "none";
    renderTeams();
    showToast("수정을 취소했습니다.");
  }

  // Render History Tab
  function renderHistory() {
    if (persisted.matches.length === 0) {
      el.historyList.innerHTML = `
        <div class="card empty-state">
          아직 저장된 풋살 기록이 없습니다.<br />
          [팀 편성 &amp; 픽스] 탭에서 경기를 확정하고 저장해 보세요.
        </div>`;
      return;
    }

    const sortedMatches = [...persisted.matches].sort((a, b) => b.date.localeCompare(a.date));

    el.historyList.innerHTML = sortedMatches
      .map(match => {
        const totalParticipants = match.teams.reduce((s, t) => s + t.players.length, 0);
        const goalEntries = Object.entries(match.goals || {});
        const assistEntries = Object.entries(match.assists || {});

        // Lookup player name from match teams
        const playerMap = {};
        match.teams.forEach(t =>
          t.players.forEach(p => {
            playerMap[p.id] = p.name;
          })
        );

        const goalSummary =
          goalEntries.length > 0
            ? goalEntries
                .sort((a, b) => b[1] - a[1])
                .map(([pid, cnt]) => `${escapeHtml(playerMap[pid] || "선수")} ${cnt}골`)
                .join(" · ")
            : "득점 기록 없음";

        const assistSummary =
          assistEntries.length > 0
            ? assistEntries
                .sort((a, b) => b[1] - a[1])
                .map(([pid, cnt]) => `${escapeHtml(playerMap[pid] || "선수")} ${cnt}도움`)
                .join(" · ")
            : "도움 기록 없음";

        const teamsHtml = match.teams
          .map((t, idx) => {
            const totalScore = t.players.reduce((s, p) => s + p.score, 0);
            const avgScore = t.players.length ? (totalScore / t.players.length).toFixed(1) : "0.0";
            const namesHtml = t.players
              .map(p => {
                const g = getGrade(p.gradeId);
                return `<span style="display:inline-flex; align-items:center; gap:3px; margin-right:6px; margin-bottom:4px; font-size:0.8rem;">
                  ${ui.isAdmin ? `<span class="grade-badge ${g.css}" style="padding:1px 5px; font-size:0.68rem;">${g.id}</span>` : ""}
                  ${escapeHtml(p.name)}${p.isGuest ? '<span class="guest-tag">게</span>' : ""}
                </span>`;
              })
              .join("");

            return `
            <div class="history-team-box" style="border-top: 3px solid var(${idx === 0 ? "--team-a" : idx === 1 ? "--team-b" : "--team-c"});">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                <strong style="font-size: 0.9rem;">${escapeHtml(t.name)}</strong>
                <span style="font-weight: 800; font-size: 0.95rem; color: var(--accent-emerald);">${t.score}골</span>
              </div>
              <div style="font-size: 0.74rem; color: var(--text-secondary); margin-bottom: 6px;">
                ${t.players.length}명${ui.isAdmin ? ` · 합계 ${totalScore}점 (평균 ${avgScore}점)` : ""}
              </div>
              <div>${namesHtml}</div>
            </div>`;
          })
          .join("");

        const historyRadarHtml = ui.isAdmin ? buildComparisonRadarHtml(match.teams, 12) : "";

        const isFixed = match.status === "fixed";
        const isExpanded = ui.expandedMatchIds.has(match.id);
        const requests = Array.isArray(match.requests) ? match.requests : [];
        const statusBadge = isFixed
          ? `<span class="guest-tag" style="padding: 2px 8px; font-size: 0.72rem;">⏳ 팀 픽스 (결과 대기)</span>`
          : `<span class="brand-badge">✅ 경기 완료</span>`;
        const requestCountBadge =
          ui.isAdmin && requests.length > 0
            ? `<span class="role-tag" style="padding: 2px 8px; font-size: 0.72rem;">💬 배정요청 ${requests.length}건</span>`
            : "";

        const momVotesObj = match.momVotes && typeof match.momVotes === "object" ? match.momVotes : {};
        const momVoteEntries = Object.entries(momVotesObj);
        const momCountBadge =
          ui.isAdmin && momVoteEntries.length > 0
            ? `<span class="guest-tag" style="padding: 2px 8px; font-size: 0.72rem;">🏆 MOM 투표 ${momVoteEntries.length}명</span>`
            : "";

        const matchParticipants = match.teams
          .flatMap(t => t.players)
          .sort((a, b) => a.name.localeCompare(b.name, "ko"));
        const momOptionHtml = matchParticipants
          .map(p => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}${p.isGuest ? " (게)" : ""}</option>`)
          .join("");

        const adminMomSummaryHtml = ui.isAdmin
          ? (() => {
              if (momVoteEntries.length === 0) {
                return `<div style="font-size: 0.78rem; color: var(--text-muted); margin-top: 6px;">아직 등록된 MOM 투표가 없습니다.</div>`;
              }
              const tally = {};
              momVoteEntries.forEach(([, v]) => {
                if (!v || !v.targetId) return;
                if (!tally[v.targetId]) tally[v.targetId] = { name: v.targetName || "선수", count: 0 };
                tally[v.targetId].count += 1;
              });
              const ranking = Object.values(tally).sort((a, b) => b.count - a.count);
              const medals = ["🥇", "🥈", "🥉"];
              const rankingText = ranking
                .map((r, i) => `${medals[i] || "•"} <strong>${escapeHtml(r.name)}</strong> ${r.count}표`)
                .join(" · ");

              const detailRows = momVoteEntries
                .map(([voterId, v]) => {
                  const timeStr = v.votedAt
                    ? new Date(v.votedAt).toLocaleString("ko-KR", {
                        month: "2-digit",
                        day: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit"
                      })
                    : "";
                  return `<div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; background: #ffffff; border: 1px solid var(--border-color); border-radius: 6px; padding: 5px 9px; font-size: 0.78rem;">
                    <div>
                      <strong style="color: var(--lfc-red);">${escapeHtml(v.voterName || "선수")}</strong>
                      <span style="color: var(--text-secondary); margin: 0 4px;">→</span>
                      <strong>${escapeHtml(v.targetName || "선수")}</strong>
                      ${timeStr ? `<span style="color: var(--text-muted); font-size: 0.7rem; margin-left: 6px;">(${escapeHtml(timeStr)})</span>` : ""}
                    </div>
                    <button type="button" class="btn btn-danger btn-sm" style="padding: 1px 6px; font-size: 0.7rem;" data-del-mom-vote="${escapeHtml(match.id)}" data-voter-id="${escapeHtml(voterId)}">삭제</button>
                  </div>`;
                })
                .join("");

              return `
                <div style="margin-top: 8px; padding: 8px 10px; background: var(--bg-card); border: 1px solid var(--border-color); border-radius: 8px;">
                  <div style="font-size: 0.8rem; margin-bottom: 6px;">📊 <strong>득표 현황 (${momVoteEntries.length}명 참여):</strong> ${rankingText}</div>
                  <div style="display: flex; flex-direction: column; gap: 4px;">${detailRows}</div>
                </div>`;
            })()
          : "";

        const momSectionHtml =
          matchParticipants.length >= 2
            ? `<div style="margin-top: 12px; padding-top: 12px; border-top: 1px dashed var(--border-color);">
                <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px; margin-bottom: 8px;">
                  <strong style="font-size: 0.84rem; color: var(--text-primary);">🏆 오늘의 MOM 투표</strong>
                  <span style="font-size: 0.74rem; color: var(--text-secondary);">🔒 투표 결과 및 투표 내역은 관리자만 확인할 수 있습니다</span>
                </div>
                <div class="form-row" style="gap: 6px;">
                  <select class="select" data-mom-voter="${escapeHtml(match.id)}" style="min-width: 125px; padding: 6px 10px; font-size: 0.82rem;">
                    <option value="">-- 본인 선택 --</option>
                    ${momOptionHtml}
                  </select>
                  <select class="select" data-mom-target="${escapeHtml(match.id)}" style="min-width: 145px; flex: 1; padding: 6px 10px; font-size: 0.82rem;">
                    <option value="">-- MOM 선수 선택 --</option>
                    ${momOptionHtml}
                  </select>
                  <button type="button" class="btn btn-primary btn-sm" data-submit-mom="${escapeHtml(match.id)}">🏆 투표하기</button>
                </div>
                ${adminMomSummaryHtml}
              </div>`
            : "";

        const adminRequestsListHtml = ui.isAdmin
          ? requests.length > 0
            ? `<div style="display: flex; flex-direction: column; gap: 6px; margin-top: 8px;">
                ${requests
                  .map(req => {
                    const timeStr = req.createdAt
                      ? new Date(req.createdAt).toLocaleString("ko-KR", {
                          month: "2-digit",
                          day: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit"
                        })
                      : "";
                    return `<div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; background: #ffffff; border: 1px solid var(--border-color); border-radius: 8px; padding: 7px 10px; font-size: 0.8rem;">
                      <div style="min-width: 0;">
                        <strong style="color: var(--lfc-red);">${escapeHtml(req.author || "익명")}</strong>
                        <span style="color: var(--text-primary); margin-left: 6px;">${escapeHtml(req.text)}</span>
                        ${timeStr ? `<span style="color: var(--text-muted); font-size: 0.72rem; margin-left: 6px;">(${escapeHtml(timeStr)})</span>` : ""}
                      </div>
                      <button type="button" class="btn btn-danger btn-sm" style="padding: 2px 7px; font-size: 0.72rem; flex-shrink: 0;" data-del-req="${escapeHtml(match.id)}" data-req-id="${escapeHtml(req.id)}">삭제</button>
                    </div>`;
                  })
                  .join("")}
              </div>`
            : `<div style="font-size: 0.78rem; color: var(--text-muted); margin-top: 6px;">등록된 배정 요청이 없습니다.</div>`
          : "";

        const requestSectionHtml =
          isFixed || (ui.isAdmin && requests.length > 0)
            ? `<div style="margin-top: 12px; padding-top: 12px; border-top: 1px dashed var(--border-color);">
                <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px; margin-bottom: 8px;">
                  <strong style="font-size: 0.84rem; color: var(--text-primary);">💬 팀 배정 요청</strong>
                  <span style="font-size: 0.74rem; color: var(--text-secondary);">🔒 등록된 요청은 관리자만 볼 수 있습니다</span>
                </div>
                ${
                  isFixed
                    ? `<div class="form-row" style="gap: 6px;">
                        <input type="text" class="input" data-req-author="${escapeHtml(match.id)}" placeholder="본인 이름" style="width: 115px; padding: 6px 10px; font-size: 0.82rem;" />
                        <input type="text" class="input" data-req-text="${escapeHtml(match.id)}" placeholder="예: 홍길동님과 한팀으로 뛰고 싶어요" style="flex: 1; min-width: 180px; padding: 6px 10px; font-size: 0.82rem;" />
                        <button type="button" class="btn btn-primary btn-sm" data-submit-req="${escapeHtml(match.id)}">요청 등록</button>
                      </div>`
                    : ""
                }
                ${adminRequestsListHtml}
              </div>`
            : "";

        const teamResultSummary = match.teams
          .map(t => {
            const shortName = t.name.replace(/\s*\(.*?\)/, "");
            return isFixed
              ? `${escapeHtml(shortName)} (${t.players.length}명)`
              : `<strong style="color: var(--text-primary);">${escapeHtml(shortName)}</strong> <span style="color: var(--accent-emerald); font-weight: 800;">${Number(t.score) || 0}골</span>`;
          })
          .join(" <span style=\"color: var(--text-muted);\">·</span> ");

        return `
        <div class="history-card" data-toggle-history="${escapeHtml(match.id)}" style="cursor: pointer;">
          <div class="history-head" style="${isExpanded ? "" : "margin-bottom: 0; padding-bottom: 0; border-bottom: none;"}">
            <div style="flex: 1; min-width: 220px;">
              <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                <strong style="font-size: 1.02rem;">📅 ${escapeHtml(match.date)}</strong>
                ${statusBadge}
                ${requestCountBadge}
                ${momCountBadge}
                <span style="font-size: 0.8rem; color: var(--text-secondary);">📍 ${escapeHtml(match.stadium)} (${escapeHtml(match.time)}) · <strong>${totalParticipants}명</strong></span>
              </div>
              <div style="margin-top: 6px; font-size: 0.86rem; display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                <span>${teamResultSummary}</span>
                <span style="font-size: 0.74rem; color: var(--accent-emerald); font-weight: 600;">${isExpanded ? "접기 ▲" : "세부 참여자 보기 ▼"}</span>
              </div>
              ${match.memo ? `<div style="font-size: 0.78rem; color: var(--text-secondary); margin-top: 4px;">📝 ${escapeHtml(match.memo)}</div>` : ""}
            </div>
            <div style="display: flex; gap: 6px; flex-wrap: wrap;">
              <button type="button" class="btn btn-gold btn-sm" data-export-match="${escapeHtml(match.id)}">🖼️ 이미지 저장</button>
              ${
                ui.isAdmin
                  ? `<button type="button" class="btn btn-sm" data-copy-match="${escapeHtml(match.id)}">📋 텍스트 복사</button>
                     <button type="button" class="btn btn-sm" data-edit-match="${escapeHtml(match.id)}">✏️ ${isFixed ? "결과 입력 / 수정" : "편성/결과 수정"}</button>
                     <button type="button" class="btn btn-danger btn-sm" data-delete-match="${escapeHtml(match.id)}">삭제</button>`
                  : ""
              }
            </div>
          </div>
          <div class="history-details" style="display: ${isExpanded ? "block" : "none"};">
            ${historyRadarHtml}
            <div class="history-teams">${teamsHtml}</div>
            <div style="margin-top: 10px; font-size: 0.82rem; color: var(--text-secondary); display: flex; flex-direction: column; gap: 4px;">
              ${
                match.drinkDuty && Array.isArray(match.drinkDuty.assignees) && match.drinkDuty.assignees.length > 0
                  ? `<div>🥤 <strong>물/음료 준비:</strong> ${match.drinkDuty.assignees
                      .map(a => `${a.role ? `[${escapeHtml(a.role)}] ` : ""}${escapeHtml(a.name)}`)
                      .join(" · ")}</div>`
                  : ""
              }
              <div>⚽ <strong>득점자:</strong> ${isFixed ? "경기 진행 후 결과를 입력해 주세요." : goalSummary}</div>
              ${!isFixed ? `<div>🎯 <strong>도움:</strong> ${assistSummary}</div>` : ""}
            </div>
            ${momSectionHtml}
            ${requestSectionHtml}
          </div>
        </div>`;
      })
      .join("");
  }

  // Compute Stats across all matches (completed matches only)
  function computeMemberStats() {
    const stats = {};
    persisted.members.forEach(m => {
      stats[m.id] = { apps: 0, goals: 0, assists: 0, lastDate: "-" };
    });

    const sortedMatches = [...persisted.matches]
      .filter(m => m.status !== "fixed")
      .sort((a, b) => a.date.localeCompare(b.date));
    sortedMatches.forEach(match => {
      const attended = new Set();
      match.teams.forEach(t => {
        t.players.forEach(p => {
          if (stats[p.id] && !attended.has(p.id)) {
            attended.add(p.id);
            stats[p.id].apps += 1;
            stats[p.id].lastDate = match.date;
          }
        });
      });
      Object.entries(match.goals || {}).forEach(([pid, cnt]) => {
        if (stats[pid]) {
          stats[pid].goals += Number(cnt) || 0;
        }
      });
      Object.entries(match.assists || {}).forEach(([pid, cnt]) => {
        if (stats[pid]) {
          stats[pid].assists += Number(cnt) || 0;
        }
      });
    });

    return stats;
  }

  // Render Stats Tab
  function renderStats() {
    const statsMap = computeMemberStats();
    const completedCount = persisted.matches.filter(m => m.status !== "fixed").length;

    // 1) 득점왕 TOP 3 (공동 순위 포함)
    const scorers = persisted.members
      .map(m => ({ name: m.name, goals: statsMap[m.id]?.goals || 0 }))
      .filter(x => x.goals > 0)
      .sort((a, b) => b.goals - a.goals || a.name.localeCompare(b.name, "ko"));

    const rankGroups = [];
    scorers.forEach(sc => {
      const last = rankGroups[rankGroups.length - 1];
      if (last && last.goals === sc.goals) {
        last.names.push(sc.name);
      } else if (rankGroups.length < 3) {
        rankGroups.push({ goals: sc.goals, names: [sc.name] });
      }
    });

    const medals = ["🥇", "🥈", "🥉"];
    const scorerHtml =
      rankGroups.length > 0
        ? rankGroups
            .map((grp, idx) => {
              const tied = grp.names.length > 1 ? "공동 " : "";
              return `<div style="font-size: 0.84rem; font-weight: 700; line-height: 1.45;">
                ${medals[idx]} ${tied}${idx + 1}위: <span style="color: var(--accent-gold);">${grp.names.map(escapeHtml).join(", ")}</span>
                <span style="color: var(--text-secondary); font-weight: 600;">(${grp.goals}골)</span>
              </div>`;
            })
            .join("")
        : `<div class="stat-kpi-val" style="color: var(--accent-gold);">-</div>`;

    // 2) 최다 출석 (공동 인원 모두 집계)
    const maxApps = Math.max(...persisted.members.map(m => statsMap[m.id]?.apps || 0), 0);
    const topAttendees =
      maxApps > 0
        ? persisted.members
            .filter(m => (statsMap[m.id]?.apps || 0) === maxApps)
            .sort((a, b) => a.name.localeCompare(b.name, "ko"))
        : [];

    const attendanceSummary =
      maxApps === 0
        ? "-"
        : topAttendees.length === 1
        ? `${escapeHtml(topAttendees[0].name)} (${maxApps}회)`
        : `${topAttendees.length}명 (${maxApps}회)`;

    const totalGoals = Object.values(statsMap).reduce((sum, s) => sum + s.goals, 0);
    const totalAssists = Object.values(statsMap).reduce((sum, s) => sum + s.assists, 0);

    // 도움왕 TOP 3 (공동 순위 포함)
    const assisters = persisted.members
      .map(m => ({ name: m.name, assists: statsMap[m.id]?.assists || 0 }))
      .filter(x => x.assists > 0)
      .sort((a, b) => b.assists - a.assists || a.name.localeCompare(b.name, "ko"));

    const assistRankGroups = [];
    assisters.forEach(as => {
      const last = assistRankGroups[assistRankGroups.length - 1];
      if (last && last.assists === as.assists) {
        last.names.push(as.name);
      } else if (assistRankGroups.length < 3) {
        assistRankGroups.push({ assists: as.assists, names: [as.name] });
      }
    });

    const assistHtml =
      assistRankGroups.length > 0
        ? assistRankGroups
            .map((grp, idx) => {
              const tied = grp.names.length > 1 ? "공동 " : "";
              return `<div style="font-size: 0.84rem; font-weight: 700; line-height: 1.45;">
                ${medals[idx]} ${tied}${idx + 1}위: <span style="color: #60a5fa;">${grp.names.map(escapeHtml).join(", ")}</span>
                <span style="color: var(--text-secondary); font-weight: 600;">(${grp.assists}도움)</span>
              </div>`;
            })
            .join("")
        : `<div class="stat-kpi-val" style="color: #60a5fa;">-</div>`;

    el.statsHighlights.innerHTML = `
      <div class="stat-kpi">
        <div class="stat-kpi-label">경기 기록</div>
        <div class="stat-kpi-val">${completedCount}회</div>
      </div>
      <div class="stat-kpi">
        <div class="stat-kpi-label" style="margin-bottom: 6px;">👑 득점왕 TOP 3 (총 ${totalGoals}골)</div>
        ${scorerHtml}
      </div>
      <div class="stat-kpi">
        <div class="stat-kpi-label" style="margin-bottom: 6px;">🎯 도움왕 TOP 3 (총 ${totalAssists}도움)</div>
        ${assistHtml}
      </div>
      <div class="stat-kpi" id="topAttendanceCard" style="${maxApps > 0 ? "cursor: pointer; border-color: rgba(16, 185, 129, 0.4);" : ""}" title="${maxApps > 0 ? "클릭하여 최다 출석 인원 보기" : ""}">
        <div class="stat-kpi-label">🔥 최다 출석 ${maxApps > 0 ? '<span style="color: var(--accent-emerald); font-size: 0.72rem;">(클릭하여 보기 ▼)</span>' : ""}</div>
        <div class="stat-kpi-val" style="color: var(--accent-emerald);">${attendanceSummary}</div>
      </div>
      ${
        maxApps > 0
          ? `<div id="topAttendanceDrawer" class="card" style="display: none; grid-column: 1 / -1; padding: 14px; border-color: rgba(16, 185, 129, 0.35); background: var(--bg-card);">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                <strong style="font-size: 0.9rem;">🔥 최다 출석자 명단 (${maxApps}회 · ${topAttendees.length}명)</strong>
                <button type="button" class="btn btn-sm" id="btnCloseAttendanceDrawer">닫기</button>
              </div>
              <div style="display: flex; flex-wrap: wrap; gap: 6px;">
                ${topAttendees
                  .map(
                    m =>
                      `<span class="brand-badge" style="font-size: 0.82rem; padding: 4px 10px;">${escapeHtml(m.name)}${m.role ? ` (${escapeHtml(m.role)})` : ""}</span>`
                  )
                  .join("")}
              </div>
            </div>`
          : ""
      }`;

    const query = ui.statsSearch.trim().toLowerCase();
    const list = persisted.members
      .map(m => {
        const { grade: g, score } = getMemberGradeAndScore(m);
        const s = statsMap[m.id] || { apps: 0, goals: 0, assists: 0, lastDate: "-" };
        return { ...m, gradeId: g.id, gradeScore: score, gradeCss: g.css, ...s };
      })
      .filter(
        m =>
          !query ||
          m.name.toLowerCase().includes(query) ||
          (m.role && m.role.toLowerCase().includes(query))
      );

    list.sort((a, b) => a.name.localeCompare(b.name, "ko"));

    el.statsTableBody.innerHTML = list
      .map((m, idx) => {
        const gpg = m.apps > 0 ? (m.goals / m.apps).toFixed(2) : "0.00";
        return `
        <tr>
          <td style="color: var(--text-muted);">${idx + 1}</td>
          <td>
            <strong>${escapeHtml(m.name)}</strong>
            ${m.role ? `<span class="role-tag" style="margin-left: 4px;">${escapeHtml(m.role)}</span>` : ""}
          </td>
          <td style="color: var(--text-secondary);">${escapeHtml(m.position)}</td>
          <td class="admin-only-cell">${ui.isAdmin ? `<span class="grade-badge ${m.gradeCss}">${m.gradeId}</span> <span style="color: var(--text-secondary); font-size: 0.78rem;">(${m.gradeScore}점)</span>` : ""}</td>
          <td><strong>${m.apps}</strong>회</td>
          <td><strong style="color: var(--accent-emerald);">${m.goals}</strong>골</td>
          <td><strong style="color: #60a5fa;">${m.assists}</strong>도움</td>
          <td style="color: var(--text-secondary);">${gpg}</td>
          <td style="color: var(--text-secondary);">${escapeHtml(m.lastDate)}</td>
          <td class="admin-only-cell">
            <div style="display: flex; gap: 4px;">
              <button type="button" class="btn btn-gold btn-sm" data-stat-member="${escapeHtml(m.id)}">📊 스탯</button>
              <button type="button" class="btn btn-sm" data-edit-member="${escapeHtml(m.id)}">수정</button>
            </div>
          </td>
        </tr>`;
      })
      .join("");
  }

  // Render Dues Tab (회비 현황)
  function renderDues() {
    if (!el.duesSummaryCards) return;
    persisted.dues = normalizeDues(persisted.dues);
    const { carryOver2026, paid2027, ledger } = persisted.dues;

    const paid27Count = persisted.members.filter(m => (Number(paid2027[m.id]) || 0) > 0).length;
    const annual27Income = persisted.members.reduce((sum, m) => sum + (Number(paid2027[m.id]) || 0), 0);

    let extraIncome = 0;
    let totalExpense = 0;
    ledger.forEach(item => {
      const amt = Number(item.amount) || 0;
      if (item.type === "income") extraIncome += amt;
      else totalExpense += amt;
    });

    const totalIncome27 = annual27Income + extraIncome;
    const balance = carryOver2026 + totalIncome27 - totalExpense;
    const fmt = n => `${Number(n).toLocaleString("ko-KR")}원`;

    el.duesSummaryCards.innerHTML = `
      <div class="stat-kpi">
        <div class="stat-kpi-label">26년 이월 잔액</div>
        <div class="stat-kpi-val" style="color: var(--text-primary);">${fmt(carryOver2026)}</div>
        ${
          ui.isAdmin
            ? `<div style="display: flex; gap: 6px; margin-top: 8px; align-items: center;">
                <input type="number" id="carryOverInput" class="input" value="${carryOver2026}" step="1000" style="width: 110px; padding: 4px 8px; font-size: 0.82rem;" />
                <button type="button" class="btn btn-sm btn-primary" id="btnSaveCarryOver">잔액 저장</button>
              </div>`
            : ""
        }
      </div>
      <div class="stat-kpi">
        <div class="stat-kpi-label">27년 회비 입금액 (회비 ${fmt(annual27Income)}${extraIncome > 0 ? ` + 기타 ${fmt(extraIncome)}` : ""})</div>
        <div class="stat-kpi-val" style="color: var(--accent-emerald);">${fmt(totalIncome27)}</div>
      </div>
      <div class="stat-kpi">
        <div class="stat-kpi-label">총 사용금액</div>
        <div class="stat-kpi-val" style="color: var(--accent-rose);">${fmt(totalExpense)}</div>
      </div>
      <div class="stat-kpi">
        <div class="stat-kpi-label">현재 잔액</div>
        <div class="stat-kpi-val" style="color: ${balance >= 0 ? "var(--accent-gold)" : "var(--accent-rose)"};">${fmt(balance)}</div>
      </div>`;

    el.duesPaidSummaryLabel.textContent = `27년 납부: ${paid27Count}/${persisted.members.length}명 (${fmt(annual27Income)})`;

    const unpaid27Count = persisted.members.length - paid27Count;
    const duesFilterToggle = document.getElementById("duesFilterToggle");
    if (duesFilterToggle) {
      const btnAll = duesFilterToggle.querySelector('[data-dues-filter="all"]');
      const btnPaid = duesFilterToggle.querySelector('[data-dues-filter="paid"]');
      const btnUnpaid = duesFilterToggle.querySelector('[data-dues-filter="unpaid"]');
      if (btnAll) btnAll.textContent = `전체 (${persisted.members.length})`;
      if (btnPaid) btnPaid.textContent = `납부자 (${paid27Count})`;
      if (btnUnpaid) btnUnpaid.textContent = `미납부자 (${unpaid27Count})`;
    }

    const query = ui.duesSearch.trim().toLowerCase();
    const sortedMembers = [...persisted.members]
      .filter(m => {
        const matchesQuery =
          !query || m.name.toLowerCase().includes(query) || (m.role && m.role.toLowerCase().includes(query));
        if (!matchesQuery) return false;
        const amt = Number(paid2027[m.id]) || 0;
        if (ui.duesFilter === "paid") return amt > 0;
        if (ui.duesFilter === "unpaid") return amt === 0;
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name, "ko"));

    if (sortedMembers.length === 0) {
      el.duesMemberTableBody.innerHTML = `<tr><td colspan="4" class="empty-state">해당 조건의 회원이 없습니다.</td></tr>`;
      return;
    }

    el.duesMemberTableBody.innerHTML = sortedMembers
      .map((m, idx) => {
        const amt = Number(paid2027[m.id]) || 0;
        const isPaid = amt > 0;

        const statusBadge = isPaid
          ? `<span class="brand-badge" style="padding: 3px 10px;">✅ 납부</span>`
          : `<span style="font-size: 0.75rem; padding: 3px 10px; border-radius: 999px; background: rgba(148,163,184,0.12); color: var(--text-muted); border: 1px solid var(--border-color);">미납</span>`;

        const statusCell = ui.isAdmin
          ? `<button type="button" class="btn btn-sm" style="background: transparent; border: none; padding: 2px;" data-toggle-dues="${escapeHtml(m.id)}">${statusBadge}</button>`
          : statusBadge;

        const amountCell = ui.isAdmin
          ? `<div style="display: inline-flex; align-items: center; gap: 4px; justify-content: flex-end;">
              <input type="number" class="input dues-amount-input" data-dues-amount="${escapeHtml(m.id)}" value="${amt}" min="0" step="1000" style="width: 92px; text-align: right; padding: 4px 8px; font-size: 0.82rem;" />
              <span style="font-size: 0.78rem; color: var(--text-secondary);">원</span>
            </div>`
          : `<span style="font-weight: 600; color: ${isPaid ? "var(--text-primary)" : "var(--text-muted)"};">${isPaid ? fmt(amt) : "-"}</span>`;

        return `
        <tr>
          <td style="color: var(--text-muted);">${idx + 1}</td>
          <td>
            <strong>${escapeHtml(m.name)}</strong>
            ${m.role ? `<span class="role-tag" style="margin-left: 4px;">${escapeHtml(m.role)}</span>` : ""}
          </td>
          <td style="text-align: center;">${statusCell}</td>
          <td style="text-align: right;">${amountCell}</td>
        </tr>`;
      })
      .join("");

    const sortedLedger = [...ledger].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    if (sortedLedger.length === 0) {
      el.duesLedgerTableBody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-muted); padding: 24px;">등록된 사용/입출금 내역이 없습니다.</td></tr>`;
    } else {
      el.duesLedgerTableBody.innerHTML = sortedLedger
        .map(item => {
          const isIncome = item.type === "income";
          return `
          <tr>
            <td style="color: var(--text-secondary);">${escapeHtml(item.date)}</td>
            <td>${isIncome ? '<span class="brand-badge">입금</span>' : '<span class="guest-tag">사용</span>'}</td>
            <td style="font-weight: 700; color: ${isIncome ? "var(--team-a)" : "#dc2626"};">${isIncome ? "+" : "-"}${fmt(item.amount)}</td>
            <td style="white-space: normal; min-width: 140px;">${escapeHtml(item.memo)}</td>
            <td class="admin-only-cell"><button type="button" class="btn btn-danger btn-sm" data-delete-ledger="${escapeHtml(item.id)}">삭제</button></td>
          </tr>`;
        })
        .join("");
    }
  }

  function updateEditStatTotal() {
    const sum =
      (Number(el.editStatStamina.value) || 0) +
      (Number(el.editStatSpeed.value) || 0) +
      (Number(el.editStatTeamwork.value) || 0) +
      (Number(el.editStatAttack.value) || 0) +
      (Number(el.editStatDefense.value) || 0);
    const derived = getGradeByTotal(sum);
    if (el.editMemberGrade) {
      el.editMemberGrade.value = derived.id;
    }
    if (el.editStatTotalLabel) {
      el.editStatTotalLabel.textContent = `총점 ${sum} / 50 (${derived.id})`;
    }
  }

  // Member Modal
  function openMemberModal(memberId) {
    if (memberId) {
      const m = persisted.members.find(x => x.id === memberId);
      if (!m) return;
      const st = getPlayerStats(m);
      el.memberModalTitle.textContent = "선수 정보 수정";
      el.editMemberId.value = m.id;
      el.editMemberName.value = m.name;
      el.editMemberGrade.value = m.gradeId;
      el.editMemberPosition.value = m.position || "ALA";
      el.editMemberRole.value = m.role || "";
      el.editStatStamina.value = st.stamina;
      el.editStatSpeed.value = st.speed;
      el.editStatTeamwork.value = st.teamwork;
      el.editStatAttack.value = st.attack;
      el.editStatDefense.value = st.defense;
      el.btnDeleteMember.style.display = "inline-flex";
    } else {
      el.memberModalTitle.textContent = "새 정회원 추가";
      el.editMemberId.value = "";
      el.editMemberName.value = "";
      el.editMemberGrade.value = "A";
      el.editMemberPosition.value = "ALA";
      el.editMemberRole.value = "";
      el.editStatStamina.value = 6;
      el.editStatSpeed.value = 6;
      el.editStatTeamwork.value = 6;
      el.editStatAttack.value = 6;
      el.editStatDefense.value = 6;
      el.btnDeleteMember.style.display = "none";
    }
    updateEditStatTotal();
    el.memberModal.classList.add("open");
  }

  function closeMemberModal() {
    el.memberModal.classList.remove("open");
  }

  // Event Bindings
  function bindEvents() {
    document.querySelectorAll(".nav-tab").forEach(btn => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    el.teamCountToggle.addEventListener("click", e => {
      const btn = e.target.closest("button[data-count]");
      if (!btn) return;
      ui.teamCount = Number(btn.dataset.count);
      el.teamCountToggle.querySelectorAll("button").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      if (ui.currentTeams) runBalance(false);
    });

    el.attendanceSearch.addEventListener("input", e => {
      ui.attendanceSearch = e.target.value;
      renderAttendance();
    });

    el.attendanceGradeFilter.addEventListener("change", e => {
      ui.attendanceGrade = e.target.value;
      renderAttendance();
    });

    function removePlayerFromCurrentTeams(playerId) {
      if (!ui.currentTeams) return;
      ui.currentTeams.forEach(t => {
        t.players = t.players.filter(p => p.id !== playerId);
      });
      delete ui.currentGoals[playerId];
      delete ui.currentAssists[playerId];
      renderTeams();
    }

    function addPlayerToCurrentTeams(playerObj) {
      if (!ui.currentTeams || ui.currentTeams.length === 0) return;
      const exists = ui.currentTeams.some(t => t.players.some(p => p.id === playerObj.id));
      if (exists) return;
      let targetIdx = 0;
      let bestCount = Infinity;
      let bestTotal = Infinity;
      ui.currentTeams.forEach((t, idx) => {
        const total = t.players.reduce((s, p) => s + p.score, 0);
        if (t.players.length < bestCount || (t.players.length === bestCount && total < bestTotal)) {
          bestCount = t.players.length;
          bestTotal = total;
          targetIdx = idx;
        }
      });
      ui.currentTeams[targetIdx].players.push(playerObj);
      renderTeams();
    }

    el.attendanceGrid.addEventListener("click", e => {
      const chip = e.target.closest("[data-member-id]");
      if (!chip) return;
      const id = chip.dataset.memberId;
      if (ui.selectedMemberIds.has(id)) {
        ui.selectedMemberIds.delete(id);
        removePlayerFromCurrentTeams(id);
      } else {
        ui.selectedMemberIds.add(id);
        const m = persisted.members.find(x => x.id === id);
        if (m) {
          const { grade: g, score } = getMemberGradeAndScore(m);
          addPlayerToCurrentTeams({
            id: m.id,
            name: m.name,
            role: m.role,
            position: m.position,
            gradeId: g.id,
            score,
            isGuest: false
          });
        }
      }
      renderAttendance();
    });

    el.btnSelectAll.addEventListener("click", () => {
      persisted.members.forEach(m => ui.selectedMemberIds.add(m.id));
      renderAttendance();
    });

    el.btnClearAll.addEventListener("click", () => {
      ui.selectedMemberIds.clear();
      ui.guests = [];
      ui.currentTeams = null;
      renderAttendance();
      renderGuests();
      renderTeams();
    });

    el.btnAddGuest.addEventListener("click", () => {
      const name = el.guestNameInput.value.trim();
      if (!name) {
        showToast("게스트 이름을 입력해 주세요.");
        return;
      }
      const gradeId = el.guestGradeSelect.value;
      const g = getGrade(gradeId);
      const guestObj = {
        id: `guest-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        name,
        gradeId,
        score: g.score,
        isGuest: true
      };
      ui.guests.push(guestObj);
      el.guestNameInput.value = "";
      addPlayerToCurrentTeams({ ...guestObj });
      renderGuests();
      renderAttendance();
    });

    el.guestList.addEventListener("click", e => {
      const btn = e.target.closest("[data-remove-guest]");
      if (!btn) return;
      const idx = Number(btn.dataset.removeGuest);
      const [removed] = ui.guests.splice(idx, 1);
      if (removed) removePlayerFromCurrentTeams(removed.id);
      renderGuests();
      renderAttendance();
    });

    el.btnBalance.addEventListener("click", () => runBalance(false));
    el.btnShuffle.addEventListener("click", () => runBalance(true));
    el.btnCopyKakao.addEventListener("click", copyKakaoFormat);
    el.btnExportImage.addEventListener("click", exportTeamsImage);
    el.btnSaveFixedOnly.addEventListener("click", () => saveCurrentMatch("fixed"));
    el.btnSaveMatch.addEventListener("click", () => saveCurrentMatch("completed"));
    el.btnCancelEditMatch.addEventListener("click", cancelEditMatch);

    // Move or remove player from teams
    el.teamsOutputArea.addEventListener("click", e => {
      const rerollBtn = e.target.closest("[data-reroll-drink]");
      if (rerollBtn) {
        if (!ui.isAdmin) return;
        const participants = getSelectedParticipants();
        ui.drinkDuty = pickDrinkDuty(participants);
        renderTeams();
        showToast("물/음료 준비 담당자를 다시 선정했습니다.");
        return;
      }

      const removeBtn = e.target.closest("[data-remove-from-team]");
      if (removeBtn && ui.currentTeams) {
        const tIdx = Number(removeBtn.dataset.removeFromTeam);
        const pIdx = Number(removeBtn.dataset.removePlayer);
        const [removed] = ui.currentTeams[tIdx].players.splice(pIdx, 1);
        if (removed) {
          if (removed.isGuest) {
            ui.guests = ui.guests.filter(g => g.id !== removed.id);
          } else {
            ui.selectedMemberIds.delete(removed.id);
          }
          delete ui.currentGoals[removed.id];
          delete ui.currentAssists[removed.id];
          if (ui.drinkDuty?.assignees?.some(a => a.id === removed.id)) {
            ui.drinkDuty = pickDrinkDuty(getSelectedParticipants());
          }
          renderAttendance();
          renderGuests();
          renderTeams();
          showToast(`${removed.name} 님을 편성에서 제외했습니다.`);
        }
        return;
      }

      const moveBtn = e.target.closest("[data-move-from]");
      if (!moveBtn || !ui.currentTeams) return;
      const fromIdx = Number(moveBtn.dataset.moveFrom);
      const pIdx = Number(moveBtn.dataset.movePlayer);
      const toIdx = Number(moveBtn.dataset.moveTo);
      const [moved] = ui.currentTeams[fromIdx].players.splice(pIdx, 1);
      if (moved) {
        ui.currentTeams[toIdx].players.push(moved);
        renderTeams();
      }
    });

    // Drag & Drop player between teams
    let dragPayload = null;
    el.teamsOutputArea.addEventListener("dragstart", e => {
      const item = e.target.closest("[data-drag-team]");
      if (!item || !ui.isAdmin) return;
      dragPayload = {
        fromTeam: Number(item.dataset.dragTeam),
        playerIdx: Number(item.dataset.dragPlayer)
      };
      item.classList.add("dragging");
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", JSON.stringify(dragPayload));
      }
    });

    el.teamsOutputArea.addEventListener("dragend", e => {
      const item = e.target.closest("[data-drag-team]");
      if (item) item.classList.remove("dragging");
      el.teamsOutputArea.querySelectorAll(".team-card.drag-over").forEach(c => c.classList.remove("drag-over"));
      dragPayload = null;
    });

    el.teamsOutputArea.addEventListener("dragover", e => {
      if (!dragPayload || !ui.isAdmin) return;
      const card = e.target.closest("[data-drop-team]");
      if (!card) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
      el.teamsOutputArea.querySelectorAll(".team-card.drag-over").forEach(c => {
        if (c !== card) c.classList.remove("drag-over");
      });
      card.classList.add("drag-over");
    });

    el.teamsOutputArea.addEventListener("dragleave", e => {
      const card = e.target.closest("[data-drop-team]");
      if (card && !card.contains(e.relatedTarget)) {
        card.classList.remove("drag-over");
      }
    });

    el.teamsOutputArea.addEventListener("drop", e => {
      if (!dragPayload || !ui.isAdmin || !ui.currentTeams) return;
      const card = e.target.closest("[data-drop-team]");
      if (!card) return;
      e.preventDefault();
      card.classList.remove("drag-over");
      const toTeam = Number(card.dataset.dropTeam);
      const { fromTeam, playerIdx } = dragPayload;
      dragPayload = null;
      if (fromTeam === toTeam) return;
      const [moved] = ui.currentTeams[fromTeam].players.splice(playerIdx, 1);
      if (moved) {
        ui.currentTeams[toTeam].players.push(moved);
        renderTeams();
      }
    });

    el.teamScoreInputs.addEventListener("input", e => {
      const input = e.target.closest(".team-score-input");
      if (!input || !ui.currentTeams) return;
      const idx = Number(input.dataset.teamIdx);
      ui.currentTeams[idx].score = Math.max(0, Number(input.value) || 0);
    });

    el.goalPickerList.addEventListener("click", e => {
      const inc = e.target.closest("[data-goal-inc]");
      const dec = e.target.closest("[data-goal-dec]");
      if (inc) {
        const pid = inc.dataset.goalInc;
        ui.currentGoals[pid] = (ui.currentGoals[pid] || 0) + 1;
        renderFixPanel();
      } else if (dec) {
        const pid = dec.dataset.goalDec;
        ui.currentGoals[pid] = Math.max(0, (ui.currentGoals[pid] || 0) - 1);
        renderFixPanel();
      }
    });

    if (el.assistPickerList) {
      el.assistPickerList.addEventListener("click", e => {
        const inc = e.target.closest("[data-assist-inc]");
        const dec = e.target.closest("[data-assist-dec]");
        if (inc) {
          const pid = inc.dataset.assistInc;
          ui.currentAssists[pid] = (ui.currentAssists[pid] || 0) + 1;
          renderFixPanel();
        } else if (dec) {
          const pid = dec.dataset.assistDec;
          ui.currentAssists[pid] = Math.max(0, (ui.currentAssists[pid] || 0) - 1);
          renderFixPanel();
        }
      });
    }

    async function submitMatchRequest(matchId) {
      const authorEl = el.historyList.querySelector(`[data-req-author="${CSS.escape(matchId)}"]`);
      const textEl = el.historyList.querySelector(`[data-req-text="${CSS.escape(matchId)}"]`);
      const author = (authorEl?.value || "").trim();
      const text = (textEl?.value || "").trim();

      if (!author) {
        showToast("본인 이름을 입력해 주세요.");
        authorEl?.focus();
        return;
      }
      if (!text) {
        showToast("배정 요청 내용을 입력해 주세요.");
        textEl?.focus();
        return;
      }

      // 저장 직전 클라우드 최신 목록 반영 (다른 사람 요청/편성 덮어쓰기 방지)
      if (CLOUD_URL) {
        try {
          const res = await fetch(`${CLOUD_URL}/kickers.json?t=${Date.now()}`);
          if (res.ok) {
            const data = await res.json();
            if (data && Array.isArray(data.matches)) {
              persisted.matches = data.matches;
            }
          }
        } catch (err) {
          console.warn("Request pre-sync failed:", err);
        }
      }

      const match = persisted.matches.find(m => m.id === matchId);
      if (!match) {
        showToast("해당 경기 기록을 찾을 수 없습니다.");
        return;
      }
      if (!Array.isArray(match.requests)) match.requests = [];
      match.requests.push({
        id: `req-${Date.now()}`,
        author,
        text,
        createdAt: new Date().toISOString()
      });

      saveState();
      renderHistory();
      showToast("팀 배정 요청이 관리자에게 전달되었습니다.");
    }

    async function submitMomVote(matchId) {
      const voterEl = el.historyList.querySelector(`[data-mom-voter="${CSS.escape(matchId)}"]`);
      const targetEl = el.historyList.querySelector(`[data-mom-target="${CSS.escape(matchId)}"]`);
      const voterId = voterEl?.value;
      const targetId = targetEl?.value;

      if (!voterId) {
        showToast("본인 이름을 선택해 주세요.");
        voterEl?.focus();
        return;
      }
      if (!targetId) {
        showToast("MOM 후보를 선택해 주세요.");
        targetEl?.focus();
        return;
      }
      if (voterId === targetId) {
        showToast("본인에게는 투표할 수 없습니다.");
        return;
      }

      if (CLOUD_URL) {
        try {
          const res = await fetch(`${CLOUD_URL}/kickers.json?t=${Date.now()}`);
          if (res.ok) {
            const data = await res.json();
            if (data && Array.isArray(data.matches)) {
              persisted.matches = data.matches;
            }
          }
        } catch (err) {
          console.warn("MOM pre-sync failed:", err);
        }
      }

      const match = persisted.matches.find(m => m.id === matchId);
      if (!match) {
        showToast("해당 경기 기록을 찾을 수 없습니다.");
        return;
      }
      const participants = match.teams.flatMap(t => t.players);
      const voterObj = participants.find(p => p.id === voterId);
      const targetObj = participants.find(p => p.id === targetId);
      if (!voterObj || !targetObj) return;

      if (!match.momVotes || typeof match.momVotes !== "object") match.momVotes = {};
      if (match.momVotes[voterId]) {
        showToast("이미 투표를 완료하셨습니다. (1인 1회만 투표 가능)");
        return;
      }
      match.momVotes[voterId] = {
        voterName: voterObj.name,
        targetId: targetObj.id,
        targetName: targetObj.name,
        votedAt: new Date().toISOString()
      };

      saveState();
      renderHistory();
      showToast("MOM 투표가 완료되었습니다! (관리자만 결과 확인 가능)");
    }

    el.historyList.addEventListener("click", e => {
      const submitMomBtn = e.target.closest("[data-submit-mom]");
      if (submitMomBtn) {
        submitMomVote(submitMomBtn.dataset.submitMom);
        return;
      }
      const delMomBtn = e.target.closest("[data-del-mom-vote]");
      if (delMomBtn) {
        if (!ui.isAdmin) return;
        const matchId = delMomBtn.dataset.delMomVote;
        const voterId = delMomBtn.dataset.voterId;
        const match = persisted.matches.find(m => m.id === matchId);
        if (!match || !match.momVotes) return;
        delete match.momVotes[voterId];
        saveState();
        renderHistory();
        showToast("MOM 투표 기록을 삭제했습니다.");
        return;
      }
      const submitReqBtn = e.target.closest("[data-submit-req]");
      if (submitReqBtn) {
        submitMatchRequest(submitReqBtn.dataset.submitReq);
        return;
      }
      const delReqBtn = e.target.closest("[data-del-req]");
      if (delReqBtn) {
        if (!ui.isAdmin) return;
        const matchId = delReqBtn.dataset.delReq;
        const reqId = delReqBtn.dataset.reqId;
        const match = persisted.matches.find(m => m.id === matchId);
        if (!match || !Array.isArray(match.requests)) return;
        match.requests = match.requests.filter(r => r.id !== reqId);
        saveState();
        renderHistory();
        showToast("배정 요청을 삭제했습니다.");
        return;
      }
      const exportBtn = e.target.closest("[data-export-match]");
      if (exportBtn) {
        const m = persisted.matches.find(x => x.id === exportBtn.dataset.exportMatch);
        if (m) exportMatchImage(m);
        return;
      }
      const copyBtn = e.target.closest("[data-copy-match]");
      if (copyBtn) {
        const m = persisted.matches.find(x => x.id === copyBtn.dataset.copyMatch);
        if (m) copyMatchText(m);
        return;
      }
      const editBtn = e.target.closest("[data-edit-match]");
      if (editBtn) {
        loadMatchForEdit(editBtn.dataset.editMatch);
        return;
      }
      const delBtn = e.target.closest("[data-delete-match]");
      if (delBtn) {
        const matchId = delBtn.dataset.deleteMatch;
        if (!confirm("이 경기 기록을 삭제하시겠습니까?")) return;
        persisted.matches = persisted.matches.filter(m => m.id !== matchId);
        ui.expandedMatchIds.delete(matchId);
        saveState();
        renderHistory();
        showToast("경기 기록이 삭제되었습니다.");
        return;
      }

      const card = e.target.closest("[data-toggle-history]");
      if (card && !e.target.closest(".history-details")) {
        const mid = card.dataset.toggleHistory;
        if (ui.expandedMatchIds.has(mid)) ui.expandedMatchIds.delete(mid);
        else ui.expandedMatchIds.add(mid);
        renderHistory();
      }
    });

    el.historyList.addEventListener("keydown", e => {
      if (e.key === "Enter" && e.target.matches("[data-req-text]")) {
        e.preventDefault();
        submitMatchRequest(e.target.dataset.reqText);
      }
    });

    // Collapsible Roster & Dues sections
    const statsHeader = document.getElementById("statsRosterToggleHeader");
    const statsWrap = document.getElementById("statsRosterBodyWrap");
    const statsIcon = document.getElementById("statsRosterToggleIcon");
    if (statsHeader && statsWrap) {
      statsHeader.addEventListener("click", () => {
        const open = statsWrap.style.display === "none";
        statsWrap.style.display = open ? "block" : "none";
        if (statsIcon) statsIcon.textContent = open ? "접기 ▲" : "펼치기 ▼";
      });
    }

    const duesHeader = document.getElementById("duesRosterToggleHeader");
    const duesWrap = document.getElementById("duesRosterBodyWrap");
    const duesIcon = document.getElementById("duesRosterToggleIcon");
    if (duesHeader && duesWrap) {
      duesHeader.addEventListener("click", () => {
        const open = duesWrap.style.display === "none";
        duesWrap.style.display = open ? "block" : "none";
        if (duesIcon) duesIcon.textContent = open ? "접기 ▲" : "펼치기 ▼";
      });
    }

    // Stats Tab
    el.statsHighlights.addEventListener("click", e => {
      const drawer = document.getElementById("topAttendanceDrawer");
      if (!drawer) return;
      if (e.target.closest("#btnCloseAttendanceDrawer")) {
        drawer.style.display = "none";
        return;
      }
      if (e.target.closest("#topAttendanceCard")) {
        drawer.style.display = drawer.style.display === "none" ? "block" : "none";
      }
    });

    el.statsSearch.addEventListener("input", e => {
      ui.statsSearch = e.target.value;
      renderStats();
    });

    el.statsTableBody.addEventListener("click", e => {
      const statBtn = e.target.closest("[data-stat-member]");
      if (statBtn) {
        openStatRadarModal(statBtn.dataset.statMember);
        return;
      }
      const btn = e.target.closest("[data-edit-member]");
      if (!btn) return;
      openMemberModal(btn.dataset.editMember);
    });

    if (el.btnCloseStatRadar) {
      el.btnCloseStatRadar.addEventListener("click", () => el.statRadarModal.classList.remove("open"));
    }
    if (el.statRadarModal) {
      el.statRadarModal.addEventListener("click", e => {
        if (e.target === el.statRadarModal) el.statRadarModal.classList.remove("open");
      });
    }

    el.btnNewMember.addEventListener("click", () => openMemberModal(null));
    el.btnCloseModal.addEventListener("click", closeMemberModal);
    el.btnCancelModal.addEventListener("click", closeMemberModal);

    el.memberForm.addEventListener("input", e => {
      if (e.target.classList.contains("stat-edit-input")) {
        updateEditStatTotal();
      }
    });

    el.memberForm.addEventListener("submit", e => {
      e.preventDefault();
      const id = el.editMemberId.value;
      const name = el.editMemberName.value.trim();
      const gradeId = el.editMemberGrade.value;
      const position = el.editMemberPosition.value;
      const role = el.editMemberRole.value.trim();
      const clampStat = v => Math.max(1, Math.min(10, Number(v) || 6));
      const stats = {
        stamina: clampStat(el.editStatStamina.value),
        speed: clampStat(el.editStatSpeed.value),
        teamwork: clampStat(el.editStatTeamwork.value),
        attack: clampStat(el.editStatAttack.value),
        defense: clampStat(el.editStatDefense.value)
      };
      if (!name) return;

      if (id) {
        const target = persisted.members.find(m => m.id === id);
        if (target) {
          target.name = name;
          target.gradeId = gradeId;
          target.position = position;
          target.role = role;
          target.stats = stats;
        }
        showToast("선수 정보가 수정되었습니다.");
      } else {
        persisted.members.push({
          id: `m-${Date.now()}`,
          name,
          role,
          gradeId,
          position,
          isRegular: true,
          stats
        });
        showToast("새 정회원이 추가되었습니다.");
      }
      saveState();
      closeMemberModal();
      renderStats();
      renderAttendance();
      renderTeams();
    });

    el.btnDeleteMember.addEventListener("click", () => {
      const id = el.editMemberId.value;
      if (!id || !confirm("이 회원을 명단에서 삭제하시겠습니까?")) return;
      persisted.members = persisted.members.filter(m => m.id !== id);
      ui.selectedMemberIds.delete(id);
      saveState();
      closeMemberModal();
      renderStats();
      renderAttendance();
      showToast("회원이 삭제되었습니다.");
    });

    // Dues Tab
    if (el.btnCopyBankAccount) {
      el.btnCopyBankAccount.addEventListener("click", () => {
        const acct = "3333346660578 카카오뱅크 유효선";
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(acct).then(
            () => showToast("입금 계좌가 복사되었습니다!"),
            () => fallbackCopy(acct)
          );
        } else {
          fallbackCopy(acct);
        }
      });
    }

    if (el.duesSearch) {
      el.duesSearch.addEventListener("input", e => {
        ui.duesSearch = e.target.value;
        renderDues();
      });
    }

    const duesFilterToggle = document.getElementById("duesFilterToggle");
    if (duesFilterToggle) {
      duesFilterToggle.addEventListener("click", e => {
        const btn = e.target.closest("[data-dues-filter]");
        if (!btn) return;
        ui.duesFilter = btn.dataset.duesFilter || "all";
        duesFilterToggle.querySelectorAll("button").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        renderDues();
      });
    }

    if (el.duesSummaryCards) {
      el.duesSummaryCards.addEventListener("click", e => {
        if (!ui.isAdmin) return;
        const btn = e.target.closest("#btnSaveCarryOver");
        if (!btn) return;
        const input = document.getElementById("carryOverInput");
        if (!input) return;
        persisted.dues = normalizeDues(persisted.dues);
        persisted.dues.carryOver2026 = Number(input.value) || 0;
        saveState();
        renderDues();
        showToast("26년 이월 잔액이 저장되었습니다.");
      });
    }

    if (el.duesMemberTableBody) {
      el.duesMemberTableBody.addEventListener("click", e => {
        if (!ui.isAdmin) return;
        const btn = e.target.closest("[data-toggle-dues]");
        if (!btn) return;
        const mid = btn.dataset.toggleDues;
        persisted.dues = normalizeDues(persisted.dues);
        const current = Number(persisted.dues.paid2027[mid]) || 0;
        if (current > 0) {
          delete persisted.dues.paid2027[mid];
        } else {
          persisted.dues.paid2027[mid] = 70000;
        }
        saveState();
        renderDues();
      });

      el.duesMemberTableBody.addEventListener("change", e => {
        if (!ui.isAdmin) return;
        const input = e.target.closest(".dues-amount-input");
        if (!input) return;
        const mid = input.dataset.duesAmount;
        const val = Math.max(0, Number(input.value) || 0);
        persisted.dues = normalizeDues(persisted.dues);
        if (val > 0) {
          persisted.dues.paid2027[mid] = val;
        } else {
          delete persisted.dues.paid2027[mid];
        }
        saveState();
        renderDues();
      });
    }

    if (el.duesLedgerForm) {
      el.duesLedgerForm.addEventListener("submit", e => {
        e.preventDefault();
        if (!ui.isAdmin) return;
        const date = el.ledgerDate.value || new Date().toISOString().slice(0, 10);
        const type = el.ledgerType.value;
        const amount = Number(el.ledgerAmount.value);
        const memo = el.ledgerMemo.value.trim();
        if (!amount || amount <= 0 || !memo) return;

        persisted.dues = normalizeDues(persisted.dues);
        persisted.dues.ledger.unshift({
          id: `led-${Date.now()}`,
          date,
          type,
          amount,
          memo
        });
        el.ledgerAmount.value = "";
        el.ledgerMemo.value = "";
        saveState();
        renderDues();
        showToast("회비 내역이 저장되었습니다.");
      });
    }

    if (el.duesLedgerTableBody) {
      el.duesLedgerTableBody.addEventListener("click", e => {
        if (!ui.isAdmin) return;
        const delBtn = e.target.closest("[data-delete-ledger]");
        if (!delBtn) return;
        const id = delBtn.dataset.deleteLedger;
        if (!confirm("이 내역을 삭제하시겠습니까?")) return;
        persisted.dues = normalizeDues(persisted.dues);
        persisted.dues.ledger = persisted.dues.ledger.filter(x => x.id !== id);
        saveState();
        renderDues();
        showToast("내역이 삭제되었습니다.");
      });
    }

    // Backup / Restore / Reset
    el.btnExportData.addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(persisted, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `kickers-backup-${getNextSaturday()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("백업 파일(JSON)을 다운로드했습니다.");
    });

    el.importDataInput.addEventListener("change", e => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = ev => {
        try {
          const imported = JSON.parse(ev.target.result);
          if (!Array.isArray(imported.members) || !Array.isArray(imported.matches)) {
            throw new Error("Invalid format");
          }
          persisted = imported;
          saveState();
          renderAttendance();
          renderStats();
          renderHistory();
          showToast("데이터를 성공적으로 복원했습니다!");
        } catch {
          showToast("올바른 kickers 백업 JSON 파일이 아닙니다.");
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    });

    el.btnResetData.addEventListener("click", () => {
      if (!confirm("모든 경기 기록과 명단을 초기 기본값으로 되돌리시겠습니까?")) return;
      localStorage.removeItem(STORAGE_KEY);
      persisted = loadState();
      ui.selectedMemberIds.clear();
      ui.guests = [];
      ui.currentTeams = null;
      saveState();
      renderAttendance();
      renderGuests();
      renderTeams();
      renderStats();
      renderHistory();
      renderTeamRequestSelectors();
      renderTeamRequests();
      showToast("초기 데이터로 복원되었습니다.");
    });

    // Team Assignment Request Form (배정 의견 신청 - 복수 선택 드롭다운)
    const partnerToggle = document.getElementById("reqPartnerToggle");
    const partnerMenu = document.getElementById("reqPartnerMenu");
    const partnerDropdown = document.getElementById("reqPartnerDropdown");
    const reqPlayerEl = document.getElementById("reqPlayerId");

    if (partnerToggle && partnerMenu) {
      partnerToggle.addEventListener("click", () => {
        const open = partnerMenu.classList.toggle("open");
        partnerToggle.setAttribute("aria-expanded", open ? "true" : "false");
      });

      document.addEventListener("click", e => {
        if (partnerDropdown && !partnerDropdown.contains(e.target)) {
          partnerMenu.classList.remove("open");
          partnerToggle.setAttribute("aria-expanded", "false");
        }
      });

      partnerMenu.addEventListener("change", () => {
        updatePartnerDropdownLabel();
      });
    }

    if (reqPlayerEl) {
      reqPlayerEl.addEventListener("change", () => {
        const selfId = reqPlayerEl.value;
        document.querySelectorAll("[data-req-partner-cb]").forEach(cb => {
          if (cb.value === selfId) cb.checked = false;
        });
        updatePartnerDropdownLabel();
      });
    }

    const teamRequestForm = document.getElementById("teamRequestForm");
    if (teamRequestForm) {
      teamRequestForm.addEventListener("submit", async e => {
        e.preventDefault();
        const dateEl = document.getElementById("reqMatchDate");
        const playerEl = document.getElementById("reqPlayerId");
        const noteEl = document.getElementById("reqNote");

        const date = dateEl?.value || getNextSaturday();
        const playerId = playerEl?.value;
        const note = (noteEl?.value || "").trim();
        const partnerIds = Array.from(
          document.querySelectorAll("[data-req-partner-cb]:checked")
        )
          .map(cb => cb.value)
          .filter(id => id && id !== playerId);

        if (!playerId) {
          showToast("신청자(본인)를 선택해 주세요.");
          return;
        }
        if (partnerIds.length === 0) {
          showToast("함께 뛰고 싶은 팀원을 1명 이상 체크해 주세요.");
          if (partnerMenu) partnerMenu.classList.add("open");
          return;
        }

        const playerObj = persisted.members.find(m => m.id === playerId);
        const partnerObjs = partnerIds
          .map(id => persisted.members.find(m => m.id === id))
          .filter(Boolean);
        if (!playerObj || partnerObjs.length === 0) return;

        if (CLOUD_URL) {
          try {
            const res = await fetch(`${CLOUD_URL}/kickers.json?t=${Date.now()}`);
            if (res.ok) {
              const data = await res.json();
              if (data && Array.isArray(data.teamRequests)) {
                persisted.teamRequests = data.teamRequests;
              }
            }
          } catch (err) {
            console.warn("Pre-submit request sync failed:", err);
          }
        }

        if (!Array.isArray(persisted.teamRequests)) persisted.teamRequests = [];
        persisted.teamRequests.unshift({
          id: `treq-${Date.now()}`,
          date,
          playerId: playerObj.id,
          playerName: playerObj.name,
          partners: partnerObjs.map(p => ({ id: p.id, name: p.name })),
          partnerId: partnerObjs[0].id,
          partnerName: partnerObjs.map(p => p.name).join(", "),
          note,
          createdAt: new Date().toISOString()
        });

        saveState();
        if (noteEl) noteEl.value = "";
        document.querySelectorAll("[data-req-partner-cb]").forEach(cb => {
          cb.checked = false;
        });
        updatePartnerDropdownLabel();
        if (partnerMenu) partnerMenu.classList.remove("open");
        renderTeamRequests();
        showToast("팀 배정 의견이 등록되었습니다! (관리자만 확인 가능)");
      });
    }

    const teamRequestsList = document.getElementById("teamRequestsList");
    if (teamRequestsList) {
      teamRequestsList.addEventListener("click", e => {
        const delBtn = e.target.closest("[data-del-team-req]");
        if (!delBtn || !ui.isAdmin) return;
        const reqId = delBtn.dataset.delTeamReq;
        persisted.teamRequests = (persisted.teamRequests || []).filter(r => r.id !== reqId);
        saveState();
        renderTeamRequests();
        showToast("배정 의견을 삭제했습니다.");
      });
    }
  }

  function updatePartnerDropdownLabel() {
    const labelEl = document.getElementById("reqPartnerLabel");
    if (!labelEl) return;
    const checked = Array.from(document.querySelectorAll("[data-req-partner-cb]:checked"));
    if (checked.length === 0) {
      labelEl.textContent = "-- 희망 팀원 선택 (복수 가능) --";
      labelEl.style.color = "var(--text-secondary)";
      return;
    }
    const names = checked.map(cb => cb.dataset.name || "");
    labelEl.style.color = "var(--text-primary)";
    labelEl.textContent =
      names.length <= 2 ? names.join(", ") : `${names[0]} 외 ${names.length - 1}명 (${names.length}명)`;
  }

  function renderTeamRequestSelectors() {
    const playerEl = document.getElementById("reqPlayerId");
    const partnerOptionsEl = document.getElementById("reqPartnerOptions");
    if (!playerEl || !partnerOptionsEl) return;

    const sorted = [...persisted.members].sort((a, b) => a.name.localeCompare(b.name, "ko"));
    const optionsHtml = sorted
      .map(m => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)} (${escapeHtml(m.position)})</option>`)
      .join("");

    const prevPlayer = playerEl.value;
    playerEl.innerHTML = `<option value="">-- 신청자 선택 --</option>${optionsHtml}`;
    if (prevPlayer) playerEl.value = prevPlayer;

    const prevChecked = new Set(
      Array.from(document.querySelectorAll("[data-req-partner-cb]:checked")).map(cb => cb.value)
    );
    partnerOptionsEl.innerHTML = sorted
      .map(
        m => `<label class="multi-check-item">
          <input type="checkbox" data-req-partner-cb value="${escapeHtml(m.id)}" data-name="${escapeHtml(m.name)}" ${prevChecked.has(m.id) ? "checked" : ""} />
          <span><strong>${escapeHtml(m.name)}</strong> <span style="font-size: 0.76rem; color: var(--text-secondary);">(${escapeHtml(m.position)})</span></span>
        </label>`
      )
      .join("");
    updatePartnerDropdownLabel();
  }

  function renderTeamRequests() {
    const listEl = document.getElementById("teamRequestsList");
    if (!listEl || !ui.isAdmin) return;

    const items = [...(persisted.teamRequests || [])].sort((a, b) => b.date.localeCompare(a.date));
    if (items.length === 0) {
      listEl.innerHTML = `<div class="empty-state">아직 접수된 팀 배정 의견이 없습니다.</div>`;
      return;
    }

    const activeMatchDate = el.matchDate?.value || getNextSaturday();
    listEl.innerHTML = items
      .map(r => {
        const isCurrentDate = r.date === activeMatchDate;
        const timeStr = r.createdAt
          ? new Date(r.createdAt).toLocaleString("ko-KR", {
              month: "2-digit",
              day: "2-digit",
              hour: "2-digit",
              minute: "2-digit"
            })
          : "";
        return `
        <div class="history-card" style="padding: 12px 14px; ${isCurrentDate ? "border-color: rgba(200, 16, 46, 0.35);" : ""}">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;">
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <strong style="font-size: 0.9rem;">📅 ${escapeHtml(r.date)}</strong>
              ${isCurrentDate ? `<span class="brand-badge">현재 편성 날짜</span>` : ""}
              <span style="font-size: 0.88rem; font-weight: 700; color: var(--lfc-red);">${escapeHtml(r.playerName)}</span>
              <span style="font-size: 0.82rem; color: var(--text-secondary);">↔</span>
              <span style="font-size: 0.88rem; font-weight: 700; color: var(--text-primary);">${escapeHtml(Array.isArray(r.partners) ? r.partners.map(p => p.name).join(", ") : r.partnerName)}</span>
              <span style="font-size: 0.78rem; color: var(--text-secondary);">한팀 희망</span>
            </div>
            <div style="display: flex; align-items: center; gap: 8px;">
              ${timeStr ? `<span style="font-size: 0.72rem; color: var(--text-muted);">${escapeHtml(timeStr)}</span>` : ""}
              <button type="button" class="btn btn-danger btn-sm" data-del-team-req="${escapeHtml(r.id)}">삭제</button>
            </div>
          </div>
          ${r.note ? `<div style="margin-top: 6px; font-size: 0.8rem; color: var(--text-secondary);">📝 ${escapeHtml(r.note)}</div>` : ""}
        </div>`;
      })
      .join("");
  }

  function applyAdminMode() {
    document.body.classList.toggle("is-admin", ui.isAdmin);
    if (ui.isAdmin) {
      el.btnAdminAuth.textContent = "🔓 관리자 로그아웃";
      el.btnAdminAuth.classList.add("btn-gold");
    } else {
      el.btnAdminAuth.textContent = "🔒 관리자 로그인";
      el.btnAdminAuth.classList.remove("btn-gold");
      if (ui.activeTab === "builder") {
        switchTab("history");
      }
    }
    renderAttendance();
    renderTeams();
    renderHistory();
    renderStats();
    renderDues();
    renderTeamRequests();
  }

  function openAdminModal() {
    el.adminCodeInput.value = "";
    el.adminCodeError.style.display = "none";
    el.adminModal.classList.add("open");
    setTimeout(() => el.adminCodeInput.focus(), 50);
  }

  function closeAdminModal() {
    el.adminModal.classList.remove("open");
  }

  // Init
  function init() {
    el.matchDate.value = getNextSaturday();
    const reqMatchDate = document.getElementById("reqMatchDate");
    if (reqMatchDate) reqMatchDate.value = getNextSaturday();
    if (el.ledgerDate) el.ledgerDate.value = new Date().toISOString().slice(0, 10);
    initGradeUI();
    updateBadges();
    renderGuests();
    renderTeamRequestSelectors();
    bindEvents();
    applyAdminMode();
    switchTab(ui.activeTab);
    syncFromCloud();

    el.btnAdminAuth.addEventListener("click", () => {
      if (ui.isAdmin) {
        ui.isAdmin = false;
        sessionStorage.removeItem(ADMIN_SESSION_KEY);
        applyAdminMode();
        showToast("관리자 모드에서 로그아웃했습니다.");
      } else {
        openAdminModal();
      }
    });

    el.btnBannerAdminLogin.addEventListener("click", openAdminModal);
    el.btnCloseAdminModal.addEventListener("click", closeAdminModal);
    el.btnCancelAdminModal.addEventListener("click", closeAdminModal);

    const btnRefreshApp = document.getElementById("btnRefreshApp");
    if (btnRefreshApp) {
      btnRefreshApp.addEventListener("click", () => {
        const url = new URL(window.location.href);
        url.searchParams.set("_t", String(Date.now()));
        window.location.replace(url.toString());
      });
    }

    el.adminLoginForm.addEventListener("submit", e => {
      e.preventDefault();
      if (el.adminCodeInput.value.trim() === ADMIN_CODE) {
        ui.isAdmin = true;
        sessionStorage.setItem(ADMIN_SESSION_KEY, "1");
        closeAdminModal();
        applyAdminMode();
        showToast("관리자 모드로 로그인되었습니다.");
      } else {
        el.adminCodeError.style.display = "block";
        el.adminCodeInput.select();
      }
    });
  }

  init();
})();

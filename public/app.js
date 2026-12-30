// App State & Logic for "Ôn Thi Trắc Nghiệm Tin Học - Cơ Bản & Nâng Cao"

const app = {
  db: null,
  activeCategory: 'ltnc', // Default to newly added 'ltnc' (Đề Lý Thuyết Nâng Cao)
  activeGroupFilter: 'all',
  activeStatusFilter: 'all', // 'all' | 'in_progress' | 'todo' | 'done'

  progress: {
    setStats: {},           // { [setId]: { attempts: 0, bestScore10: 0, lastScore10: 0, lastCorrect: 0, total: 40 } }
    wrongQuestionIds: [],   // array of question IDs user got wrong
    inProgressSessions: {}, // { [setId]: { questionIds, currentIndex, userAnswers, updatedAt } }
    lastActiveSetId: null
  },

  // Active Quiz Session
  activeSet: null,
  quizQuestions: [],
  currentIndex: 0,
  userAnswers: {},
  shuffleOptions: false,
  resultFilter: 'all',

  async init() {
    await this.loadDatabase();
    await this.loadProgress();

    const savedCat = localStorage.getItem('tn_active_category');
    if (savedCat && this.db.categories && this.db.categories.some(c => c.id === savedCat)) {
      this.activeCategory = savedCat;
    }

    this.setupKeyboardShortcuts();
    this.populateBankFilters();

    document.getElementById('btn-home-logo').addEventListener('click', () => {
      this.showDashboard();
    });

    const chkOpt = document.getElementById('chk-shuffle-options');
    chkOpt.checked = localStorage.getItem('tn_shuffle_options') === 'true';
    this.shuffleOptions = chkOpt.checked;
    chkOpt.addEventListener('change', (e) => {
      this.shuffleOptions = e.target.checked;
      localStorage.setItem('tn_shuffle_options', String(this.shuffleOptions));
    });

    // Restore active quiz if user refreshed or accidentally closed tab mid-quiz
    if (this.progress.lastActiveSetId && this.progress.inProgressSessions[this.progress.lastActiveSetId]) {
      this.resumeSavedSession(this.progress.lastActiveSetId);
    } else {
      this.renderDashboard();
    }
  },

  async loadDatabase() {
    try {
      const res = await fetch('./questions_db.json?v=4');
      if (res.ok) {
        this.db = await res.json();
        return;
      }
      throw new Error('Static fetch failed');
    } catch (err) {
      const res = await fetch('/api/db');
      this.db = await res.json();
    }
  },

  async loadProgress() {
    try {
      const local = localStorage.getItem('tn_user_progress');
      if (local) {
        this.progress = JSON.parse(local);
      } else {
        const res = await fetch('/api/progress');
        if (res.ok) {
          const serverProg = await res.json();
          if (serverProg && serverProg.setStats && Object.keys(serverProg.setStats).length > 0) {
            this.progress = serverProg;
            localStorage.setItem('tn_user_progress', JSON.stringify(this.progress));
          }
        }
      }
    } catch (e) {
      // Ignore offline error
    }
    if (!this.progress.setStats) this.progress.setStats = {};
    if (!Array.isArray(this.progress.wrongQuestionIds)) this.progress.wrongQuestionIds = [];
    if (!this.progress.inProgressSessions) this.progress.inProgressSessions = {};
    this.updateHeaderBadges();
  },

  async saveProgress() {
    localStorage.setItem('tn_user_progress', JSON.stringify(this.progress));
    this.updateHeaderBadges();
    try {
      await fetch('/api/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(this.progress)
      });
    } catch (e) {
      // Ignore if static host
    }
  },

  isFixedSetId(setId) {
    return Boolean(this.db && this.db.sets && this.db.sets.some(s => s.id === setId));
  },

  selectCategory(catId) {
    this.activeCategory = catId;
    this.activeGroupFilter = 'all';
    this.activeStatusFilter = 'all';
    localStorage.setItem('tn_active_category', catId);
    this.renderDashboard();
  },

  setGroupFilter(groupKey) {
    this.activeGroupFilter = groupKey;
    this.renderDashboard();
  },

  setStatusFilter(statusKey) {
    this.activeStatusFilter = statusKey;
    this.renderDashboard();
  },

  getSetStatus(set) {
    const st = this.progress.setStats[set.id];
    const savedSession = this.progress.inProgressSessions && this.progress.inProgressSessions[set.id];
    let answeredInSession = 0;
    if (savedSession && savedSession.userAnswers) {
      answeredInSession = Object.values(savedSession.userAnswers).filter(a => a && a.answered).length;
    }
    const isInProgress = Boolean(savedSession && answeredInSession > 0 && answeredInSession < set.questionIds.length);
    const isDone = Boolean(st && st.attempts > 0);
    let status = 'todo';
    if (isInProgress) status = 'in_progress';
    else if (isDone) status = 'done';

    return {
      status,
      isInProgress,
      isDone,
      answeredInSession,
      attempts: st ? (st.attempts || 0) : 0,
      bestScore10: st ? (st.bestScore10 || 0) : 0,
      bestCorrect: st ? (st.bestCorrect || 0) : 0,
      lastScore10: st ? (st.lastScore10 || 0) : 0,
      total: (st && st.total) ? st.total : set.questionIds.length
    };
  },

  saveCurrentQuizSession() {
    if (!this.activeSet || !this.quizQuestions || this.quizQuestions.length === 0) return;
    const setId = this.activeSet.id;
    this.progress.inProgressSessions[setId] = {
      setMeta: {
        id: this.activeSet.id,
        category: this.activeSet.category || this.activeCategory,
        number: this.activeSet.number,
        title: this.activeSet.title,
        badge: this.activeSet.badge
      },
      questionIds: this.quizQuestions.map(q => q.id),
      currentIndex: this.currentIndex,
      userAnswers: this.userAnswers,
      updatedAt: Date.now()
    };
    this.progress.lastActiveSetId = setId;
    this.saveProgress();
  },

  clearSavedQuizSession(setId) {
    if (setId && this.progress.inProgressSessions && this.progress.inProgressSessions[setId]) {
      delete this.progress.inProgressSessions[setId];
    }
    if (this.progress.lastActiveSetId === setId) {
      this.progress.lastActiveSetId = null;
    }
    this.saveProgress();
  },

  resumeSavedSession(setId) {
    const saved = this.progress.inProgressSessions[setId];
    if (!saved || !saved.questionIds || saved.questionIds.length === 0) {
      this.showDashboard();
      return;
    }

    const foundSet = this.db.sets.find(s => s.id === setId) || saved.setMeta;
    if (!foundSet) {
      this.showDashboard();
      return;
    }

    if (foundSet.category) {
      this.activeCategory = foundSet.category;
      localStorage.setItem('tn_active_category', this.activeCategory);
    }

    this.activeSet = foundSet;
    this.quizQuestions = saved.questionIds.map(id => this.db.questions[id]).filter(Boolean);
    this.currentIndex = Math.min(saved.currentIndex || 0, this.quizQuestions.length - 1);
    this.userAnswers = saved.userAnswers || {};
    this.progress.lastActiveSetId = setId;
    this.saveProgress();

    this.openQuizView();
  },

  updateHeaderBadges() {
    const wrongBadge = document.getElementById('wrong-count-badge');
    if (wrongBadge) {
      wrongBadge.textContent = this.progress.wrongQuestionIds.length;
    }
    if (!this.db) return;

    const catSets = this.db.sets.filter(s => (s.category || 'thcb') === this.activeCategory);
    const catStats = catSets
      .map(s => this.progress.setStats[s.id])
      .filter(st => st && st.attempts > 0);

    const completedCount = catStats.length;
    const elCompleted = document.getElementById('stat-completed-sets');
    if (elCompleted) elCompleted.textContent = `${completedCount}/${catSets.length}`;

    const elAvg = document.getElementById('stat-avg-score');
    if (elAvg) {
      if (completedCount === 0) {
        elAvg.textContent = '--';
      } else {
        const sum = catStats.reduce((acc, s) => acc + (s.bestScore10 || 0), 0);
        elAvg.textContent = (sum / completedCount).toFixed(1);
      }
    }
  },

  shuffleArray(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  },

  setActiveNav(navId) {
    ['nav-sets', 'nav-wrong', 'nav-bank'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle('active', id === navId);
    });
  },

  switchView(viewId) {
    ['view-dashboard', 'view-quiz', 'view-result', 'view-bank'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle('hidden', id !== viewId);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },

  showDashboard() {
    this.progress.lastActiveSetId = null;
    this.saveProgress();
    this.setActiveNav('nav-sets');
    this.renderDashboard();
    this.switchView('view-dashboard');
  },

  getCategoryMeta(catId) {
    if (catId === 'ltnc') {
      return { label: 'Đề Lý Thuyết Nâng Cao', icon: '📘', pillClass: 'type-ltnc' };
    }
    if (catId === 'thnc') {
      return { label: 'Đề Nâng Cao', icon: '🚀', pillClass: 'type-thnc' };
    }
    return { label: 'Đề Thi THCB', icon: '💻', pillClass: 'type-thcb' };
  },

  getSetSubGroup(set) {
    if (set.category === 'ltnc') {
      if (set.number <= 3) return 'orig';
      return 'synth';
    }
    if (set.category === 'thnc') {
      if (set.number <= 4) return 'orig';
      if (set.number <= 6) return 'outline';
      if (set.number <= 10) return 'topic';
      return 'mock';
    } else {
      if (set.number <= 3) return 'orig';
      if (set.number <= 7) return 'synth';
      return 'topic';
    }
  },

  renderCategoryTabs() {
    const wrap = document.getElementById('category-tabs');
    if (!wrap || !this.db || !this.db.categories) return;

    wrap.innerHTML = this.db.categories.map(cat => {
      const isActive = cat.id === this.activeCategory;
      const catSets = this.db.sets.filter(s => (s.category || 'thcb') === cat.id);
      const doneCount = catSets.filter(s => this.progress.setStats[s.id] && this.progress.setStats[s.id].attempts > 0).length;

      return `
        <button class="cat-tab-btn cat-${cat.id} ${isActive ? 'active' : ''}" onclick="app.selectCategory('${cat.id}')">
          <div class="cat-tab-icon">${cat.icon}</div>
          <div class="cat-tab-info">
            <div class="cat-tab-top">
              <span class="cat-tab-title">${cat.name}</span>
              <span class="cat-tab-badge">${cat.badge}</span>
            </div>
            <div class="cat-tab-meta">
              Đã luyện: <b>${doneCount}/${catSets.length} bộ đề</b> • Nhấn để chọn chủ đề này
            </div>
          </div>
        </button>
      `;
    }).join('');
  },

  renderHeroAndPdfs() {
    if (!this.db || !this.db.categories) return;
    const cat = this.db.categories.find(c => c.id === this.activeCategory) || this.db.categories[0];

    const heroCard = document.getElementById('hero-card');
    heroCard.classList.toggle('hero-thnc', cat.id === 'thnc');
    heroCard.classList.toggle('hero-ltnc', cat.id === 'ltnc');

    const meta = this.getCategoryMeta(cat.id);
    const heroTagMap = {
      ltnc: '📘 ĐỀ LÝ THUYẾT NÂNG CAO • TỪ THƯ MỤC LYTHUYET_UPDATE • ĐÃ CHUẨN HÓA ĐÁP ÁN',
      thnc: '🚀 ĐỀ NÂNG CAO • CHỨNG CHỈ CNTT NÂNG CAO • CHUẨN ĐÁP ÁN 100%',
      thcb: '💻 ĐỀ THI THCB • CHỨNG CHỈ CNTT CƠ BẢN • CHUẨN ĐÁP ÁN 100%'
    };
    document.getElementById('hero-tag').textContent = heroTagMap[cat.id] || heroTagMap.thcb;
    document.getElementById('hero-title').textContent = `Danh Sách ${meta.label}`;
    document.getElementById('hero-desc').textContent = cat.description;

    document.getElementById('stat-total-sets').textContent = cat.totalSets;
    document.getElementById('stat-total-questions').textContent = cat.totalQuestions;
    document.getElementById('sets-section-heading').textContent = `Phân Loại ${cat.totalSets} ${meta.label}`;

    document.getElementById('pdf-card-title').textContent = cat.id === 'ltnc'
      ? '📁 Nguồn đề Đề Lý Thuyết Nâng Cao'
      : `📄 Tài liệu PDF gốc - ${cat.shortName}`;
    const pdfWrap = document.getElementById('pdf-links-container');
    if (cat.pdfs && cat.pdfs.length > 0) {
      pdfWrap.innerHTML = cat.pdfs.map(p =>
        `<a href="${p.file}" target="_blank" class="pdf-btn">${this.escapeHtml(p.label)}</a>`
      ).join('');
    } else {
      pdfWrap.innerHTML = `<span class="pdf-btn" style="cursor:default;">📁 Thư mục: lythuyet_update (ketquade1, ketquade2, ketquade3)</span>`;
    }
  },

  renderSubGroupFilters(catSets) {
    const filterEl = document.getElementById('set-group-filters');
    if (!filterEl) return;

    const groups = this.activeCategory === 'ltnc'
      ? [
          { key: 'all', label: `Tất cả (${catSets.length} bộ đề)` },
          { key: 'orig', label: '📄 3 Đề Gốc (ketquade1, 2, 3)' },
          { key: 'synth', label: '🌟 Tổng Hợp 60 Câu Không Trùng' }
        ]
      : this.activeCategory === 'thnc'
      ? [
          { key: 'all', label: `Tất cả (${catSets.length} bộ đề)` },
          { key: 'orig', label: '📄 4 Đề Thi Gốc NC' },
          { key: 'outline', label: '📘 2 Đề Cương Ôn Tập NC' },
          { key: 'topic', label: '🎯 4 Bộ Chuyên Đề (Excel / Project / PPT / Word)' },
          { key: 'mock', label: '🏆 2 Đề Thi Thử Tổng Hợp' }
        ]
      : [
          { key: 'all', label: `Tất cả (${catSets.length} bộ đề)` },
          { key: 'orig', label: '📄 3 Đề Gốc (Ca 1, Ca 2, Ca 3)' },
          { key: 'synth', label: '📚 4 Đề Tổng Hợp Toàn Diện' },
          { key: 'topic', label: '🎯 3 Đề Trọng Tâm & Thi Thử' }
        ];

    filterEl.innerHTML = groups.map(g =>
      `<button class="group-pill ${this.activeGroupFilter === g.key ? 'active' : ''}" onclick="app.setGroupFilter('${g.key}')">${g.label}</button>`
    ).join('');
  },

  renderStatusFilters(catSets) {
    const el = document.getElementById('set-status-filters');
    if (!el) return;

    const counts = { all: catSets.length, in_progress: 0, todo: 0, done: 0 };
    catSets.forEach(s => {
      const info = this.getSetStatus(s);
      counts[info.status]++;
    });

    const items = [
      { key: 'all', cls: 'st-all', label: `📋 Tất cả (${counts.all})` },
      { key: 'todo', cls: 'st-todo', label: `🆕 Chưa làm (${counts.todo})` },
      { key: 'in_progress', cls: 'st-progress', label: `⏳ Đang làm dở (${counts.in_progress})` },
      { key: 'done', cls: 'st-done', label: `✅ Đã làm rồi (${counts.done})` }
    ];

    el.innerHTML = items.map(it => `
      <button
        class="status-pill ${it.cls} ${this.activeStatusFilter === it.key ? 'active' : ''}"
        onclick="app.setStatusFilter('${it.key}')"
      >
        ${it.label}
      </button>
    `).join('');
  },

  renderSetCard(set) {
    const info = this.getSetStatus(set);
    const questions = set.questionIds.map(id => this.db.questions[id]).filter(Boolean);
    const meta = this.getCategoryMeta(set.category);
    const typeLabel = meta.label;
    const numPadded = String(set.number).padStart(2, '0');

    const topicCounts = {};
    questions.forEach(q => {
      topicCounts[q.topic] = (topicCounts[q.topic] || 0) + 1;
    });
    const topicChipsHtml = Object.entries(topicCounts)
      .map(([topic, cnt]) => `<span class="topic-chip">${topic}: <b>${cnt}</b></span>`)
      .join('');

    let statusBadgeHtml = `<span class="set-status-badge badge-todo">🆕 Chưa làm</span>`;
    let cardStatusClass = 'status-todo';
    let statsHtml = `
      <span>Trạng thái: <strong>Chưa làm lần nào</strong></span>
      <span><strong>${set.questionIds.length} câu cố định</strong></span>
    `;
    let actionsHtml = `
      <button class="btn-start-set" onclick="app.startFixedSet('${set.id}')">
        ▶️ Vào Làm Đề
      </button>
      <button class="btn-preview-set" onclick="app.openSetPreview('${set.id}')" title="Xem danh sách câu cố định của đề này">
        👁️ Xem Đề
      </button>
    `;

    if (info.status === 'in_progress') {
      cardStatusClass = 'status-in-progress';
      statusBadgeHtml = `<span class="set-status-badge badge-progress">⏳ Đang làm ${info.answeredInSession}/${set.questionIds.length}</span>`;
      statsHtml = `
        <span style="color: var(--warning); font-weight: 700;">⏳ Đang làm dở: ${info.answeredInSession}/${set.questionIds.length} câu</span>
        <span>${info.isDone ? `Cao nhất: <b>${info.bestScore10.toFixed(1)}/10</b>` : `<strong>${set.questionIds.length} câu</strong>`}</span>
      `;
      actionsHtml = `
        <button class="btn-start-set btn-continue" onclick="app.resumeSavedSession('${set.id}')" title="Làm tiếp từ câu ${info.answeredInSession + 1} đang làm dở">
          ▶️ Làm Tiếp (${info.answeredInSession}/${set.questionIds.length})
        </button>
        <button class="btn-preview-set" onclick="app.startFixedSet('${set.id}', true)" title="Xáo lại câu hỏi và làm mới từ câu 1">
          🔀 Làm Mới
        </button>
        <button class="btn-preview-set" onclick="app.openSetPreview('${set.id}')" title="Xem danh sách câu cố định của đề này">
          👁️
        </button>
      `;
    } else if (info.status === 'done') {
      cardStatusClass = 'status-done';
      statusBadgeHtml = `<span class="set-status-badge badge-done">✅ Đã làm (${info.attempts} lần)</span>`;
      statsHtml = `
        <span style="color: var(--success); font-weight: 700;">✅ Đã hoàn thành</span>
        <span>Cao nhất: <strong style="color: var(--success)">${info.bestScore10.toFixed(1)}/10</strong> (${info.bestCorrect}/${info.total} câu)</span>
      `;
      actionsHtml = `
        <button class="btn-start-set btn-retry" onclick="app.startFixedSet('${set.id}')">
          🔄 Làm Lại Đề (Đã Làm)
        </button>
        <button class="btn-preview-set" onclick="app.openSetPreview('${set.id}')" title="Xem danh sách câu cố định của đề này">
          👁️ Xem Đề
        </button>
      `;
    }

    return `
      <article class="set-card ${cardStatusClass}">
        <div class="set-card-top">
          <div class="set-badges-row">
            <span class="set-type-pill ${meta.pillClass}">
              ${meta.icon} ${typeLabel} ${numPadded}
            </span>
            ${statusBadgeHtml}
          </div>
          <h4 class="set-title">${this.escapeHtml(set.title)}</h4>
          <p class="set-subtitle">${this.escapeHtml(set.subtitle)}</p>
          <div class="set-topic-chips">${topicChipsHtml}</div>
        </div>

        <div>
          <div class="set-stats-bar">${statsHtml}</div>
          <div class="set-card-actions">
            ${actionsHtml}
          </div>
        </div>
      </article>
    `;
  },

  renderDashboard() {
    if (!this.db) return;
    this.renderCategoryTabs();
    this.renderHeroAndPdfs();
    this.updateHeaderBadges();

    const catSets = this.db.sets.filter(s => (s.category || 'thcb') === this.activeCategory);
    this.renderStatusFilters(catSets);
    this.renderSubGroupFilters(catSets);

    const groupFiltered = this.activeGroupFilter === 'all'
      ? catSets
      : catSets.filter(s => this.getSetSubGroup(s) === this.activeGroupFilter);

    const inProgressSets = groupFiltered.filter(s => this.getSetStatus(s).status === 'in_progress');
    const todoSets = groupFiltered.filter(s => this.getSetStatus(s).status === 'todo');
    const doneSets = groupFiltered.filter(s => this.getSetStatus(s).status === 'done');

    const grid = document.getElementById('sets-grid');
    if (!grid) return;

    const sections = [
      {
        key: 'in_progress',
        title: '⏳ Đề Đang Làm Dở',
        desc: 'Tiếp tục hoàn thành các bài đang làm dở trước khi sang đề mới',
        cls: 'sec-progress',
        sets: inProgressSets
      },
      {
        key: 'todo',
        title: '🆕 Đề Chưa Làm',
        desc: 'Các đề mới tinh chưa làm lần nào — hãy ưu tiên chọn trong mục này',
        cls: 'sec-todo',
        sets: todoSets
      },
      {
        key: 'done',
        title: '✅ Đề Đã Làm Rồi',
        desc: 'Tách riêng ra đây để bạn không bị chọn nhầm đề đã hoàn thành',
        cls: 'sec-done',
        sets: doneSets
      }
    ];

    const visibleSections = sections.filter(sec => {
      if (this.activeStatusFilter !== 'all') {
        return sec.key === this.activeStatusFilter;
      }
      return sec.sets.length > 0;
    });

    if (visibleSections.length === 0 || visibleSections.every(s => s.sets.length === 0)) {
      grid.innerHTML = `
        <div class="empty-section-state">
          <div style="font-size: 2rem; margin-bottom: 6px;">📭</div>
          <strong>Không có đề thi nào trong mục lọc này.</strong>
          <p>Hãy chuyển sang bộ lọc trạng thái khác hoặc nhấn <b>"Tất cả"</b> để xem đầy đủ danh sách đề.</p>
        </div>
      `;
      return;
    }

    grid.innerHTML = visibleSections.map(sec => `
      <div class="sets-section-block ${sec.cls}">
        <div class="sets-section-header">
          <div>
            <h4 class="sets-section-title">${sec.title} <span class="sets-section-count">${sec.sets.length} đề</span></h4>
            <p class="sets-section-desc">${sec.desc}</p>
          </div>
        </div>
        <div class="sets-grid">
          ${sec.sets.map(s => this.renderSetCard(s)).join('')}
        </div>
      </div>
    `).join('');
  },

  startFixedSet(setId, confirmResetIfInProgress = false) {
    const foundSet = this.db.sets.find(s => s.id === setId);
    if (!foundSet) return;

    if (confirmResetIfInProgress) {
      const saved = this.progress.inProgressSessions[setId];
      const answeredCount = saved && saved.userAnswers
        ? Object.values(saved.userAnswers).filter(a => a && a.answered).length
        : 0;
      if (answeredCount > 0) {
        if (!confirm(`Bạn đang làm dở ${answeredCount}/${foundSet.questionIds.length} câu ở đề này. Bạn có muốn xáo câu làm mới lại từ câu 1 không?`)) {
          return;
        }
      }
    }

    this.closeSetPreview();
    this.activeSet = foundSet;
    if (foundSet.category) {
      this.activeCategory = foundSet.category;
      localStorage.setItem('tn_active_category', this.activeCategory);
    }

    const fixedQuestions = foundSet.questionIds
      .map(id => this.db.questions[id])
      .filter(Boolean);

    this.quizQuestions = this.shuffleArray(fixedQuestions);
    this.currentIndex = 0;
    this.userAnswers = {};

    this.saveCurrentQuizSession();
    this.openQuizView();
  },

  startWrongReview() {
    const wrongIds = this.progress.wrongQuestionIds;
    if (!wrongIds || wrongIds.length === 0) {
      alert('🎉 Tuyệt vời! Hiện tại bạn chưa có câu trả lời sai nào cần ôn lại. Hãy chọn một bộ đề để bắt đầu luyện tập nhé!');
      return;
    }

    // Prefer wrong questions in the active category if any exist, or offer all
    const allWrongQs = wrongIds.map(id => this.db.questions[id]).filter(Boolean);
    const catWrongQs = allWrongQs.filter(q => (q.category || 'thcb') === this.activeCategory);
    const targetQs = catWrongQs.length > 0 ? catWrongQs : allWrongQs;
    const catLabel = catWrongQs.length > 0
      ? this.getCategoryMeta(this.activeCategory).label
      : 'Tất Cả Đề';

    this.activeSet = {
      id: 'wrong_review',
      category: this.activeCategory,
      number: '🔥',
      title: `Ôn Tập Câu Hay Sai - ${catLabel} (${targetQs.length} câu)`,
      badge: 'Ôn Câu Sai'
    };

    this.quizQuestions = this.shuffleArray(targetQs);
    this.currentIndex = 0;
    this.userAnswers = {};
    this.saveCurrentQuizSession();
    this.setActiveNav('nav-wrong');
    this.openQuizView();
  },

  openQuizView() {
    document.getElementById('quiz-set-badge').textContent = this.activeSet.badge || `Bộ Đề ${this.activeSet.number}`;
    document.getElementById('quiz-set-title').textContent = this.activeSet.title;
    document.getElementById('q-total-num').textContent = this.quizQuestions.length;

    this.switchView('view-quiz');
    this.renderCurrentQuestion();
  },

  getDisplayedOptionsForIndex(index, q) {
    if (this.userAnswers[index] && this.userAnswers[index].displayedOptions) {
      return this.userAnswers[index].displayedOptions;
    }
    const letters = ['A', 'B', 'C', 'D'];
    let items = letters.map(origLetter => ({
      origLetter,
      text: q.options[origLetter]
    }));

    if (this.shuffleOptions) {
      items = this.shuffleArray(items);
    }

    const displayed = items.map((item, idx) => ({
      displayLetter: letters[idx],
      origLetter: item.origLetter,
      text: item.text
    }));

    if (!this.userAnswers[index]) {
      this.userAnswers[index] = {
        answered: false,
        selectedDisplayLetter: null,
        selectedOrigLetter: null,
        isCorrect: false,
        displayedOptions: displayed
      };
    } else {
      this.userAnswers[index].displayedOptions = displayed;
    }

    return displayed;
  },

  renderCurrentQuestion() {
    const q = this.quizQuestions[this.currentIndex];
    if (!q) return;

    const total = this.quizQuestions.length;
    const displayedOptions = this.getDisplayedOptionsForIndex(this.currentIndex, q);
    const ansState = this.userAnswers[this.currentIndex];

    document.getElementById('q-current-num').textContent = this.currentIndex + 1;
    const pct = ((this.currentIndex + 1) / total) * 100;
    document.getElementById('quiz-progress-fill').style.width = `${pct}%`;

    this.updateLiveScoreCounters();
    this.renderQuestionDots();

    const meta = this.getCategoryMeta(q.category);
    const catTag = `${meta.icon} ${meta.label}`;
    document.getElementById('q-topic-tag').textContent = `${catTag} • ${q.topic}`;
    document.getElementById('q-source-tag').textContent = `Nguồn: ${q.source} • Câu ${q.num}`;
    document.getElementById('q-text').textContent = `Câu ${this.currentIndex + 1}: ${q.question}`;

    const imgWrap = document.getElementById('q-image-wrap');
    const imgEl = document.getElementById('q-image');
    if (q.image) {
      imgEl.src = q.image.startsWith('/') ? `.${q.image}` : q.image;
      imgWrap.classList.remove('hidden');
    } else {
      imgEl.src = '';
      imgWrap.classList.add('hidden');
    }

    const optContainer = document.getElementById('options-container');
    optContainer.innerHTML = displayedOptions.map(opt => {
      let btnClass = 'option-btn';
      let statusTagHtml = '';

      if (ansState && ansState.answered) {
        btnClass += ' disabled';
        const isThisCorrect = opt.origLetter === q.answer;
        const isThisSelected = opt.displayLetter === ansState.selectedDisplayLetter;

        if (isThisCorrect) {
          btnClass += ' is-correct';
          statusTagHtml = `<span class="option-status-tag" style="background:#dcfce7;color:#15803d;">✓ Đáp án đúng</span>`;
        } else if (isThisSelected && !isThisCorrect) {
          btnClass += ' is-wrong';
          statusTagHtml = `<span class="option-status-tag" style="background:#fee2e2;color:#b91c1c;">✗ Bạn đã chọn</span>`;
        }
      }

      return `
        <button
          class="${btnClass}"
          onclick="app.selectOption('${opt.displayLetter}')"
          ${ansState && ansState.answered ? 'disabled' : ''}
        >
          <span class="option-letter">${opt.displayLetter}</span>
          <span class="option-content">${this.escapeHtml(opt.text)}</span>
          ${statusTagHtml}
        </button>
      `;
    }).join('');

    const expBox = document.getElementById('explanation-box');
    const btnNext = document.getElementById('btn-next-q');
    const btnPrev = document.getElementById('btn-prev-q');
    const hintText = document.getElementById('quiz-hint-text');

    btnPrev.disabled = this.currentIndex === 0;

    if (ansState && ansState.answered) {
      const correctOpt = displayedOptions.find(o => o.origLetter === q.answer);
      expBox.classList.remove('hidden', 'exp-correct', 'exp-wrong');
      expBox.classList.add(ansState.isCorrect ? 'exp-correct' : 'exp-wrong');

      document.getElementById('exp-icon').textContent = ansState.isCorrect ? '✅' : '❌';
      const statusTitle = document.getElementById('exp-status-title');
      if (ansState.isCorrect) {
        statusTitle.textContent = 'Chính xác! Bạn đã chọn đúng đáp án.';
        statusTitle.style.color = '#15803d';
      } else {
        statusTitle.textContent = `Chưa chính xác! Bạn đã chọn ${ansState.selectedDisplayLetter}.`;
        statusTitle.style.color = '#b91c1c';
      }

      document.getElementById('exp-correct-answer-line').innerHTML =
        `Đáp án đúng là: <strong>${correctOpt.displayLetter}. ${this.escapeHtml(correctOpt.text)}</strong>`;
      document.getElementById('exp-text').textContent = q.explanation;

      btnNext.disabled = false;
      btnNext.textContent = (this.currentIndex === total - 1)
        ? '🏁 Hoàn thành & Xem kết quả →'
        : 'Câu tiếp theo (Enter) →';
      hintText.innerHTML = '✨ Đã lưu tự động! Nhấn <b>Câu tiếp theo</b> hoặc phím <b>Enter / Mũi tên phải</b> để qua câu mới.';
    } else {
      expBox.classList.add('hidden');
      btnNext.disabled = true;
      btnNext.textContent = (this.currentIndex === total - 1)
        ? '🔒 Chọn đáp án để hoàn thành'
        : '🔒 Chọn đáp án để qua câu mới →';
      hintText.innerHTML = '💡 Hãy tick chọn 1 đáp án (hoặc nhấn phím <b>A, B, C, D</b>) để xem giải thích lý thuyết';
    }
  },

  selectOption(displayLetter) {
    const ansState = this.userAnswers[this.currentIndex];
    if (!ansState || ansState.answered) return;

    const q = this.quizQuestions[this.currentIndex];
    const chosenOpt = ansState.displayedOptions.find(o => o.displayLetter === displayLetter);
    if (!chosenOpt) return;

    const isCorrect = chosenOpt.origLetter === q.answer;
    ansState.answered = true;
    ansState.selectedDisplayLetter = displayLetter;
    ansState.selectedOrigLetter = chosenOpt.origLetter;
    ansState.isCorrect = isCorrect;

    const wrongIdx = this.progress.wrongQuestionIds.indexOf(q.id);
    if (!isCorrect && wrongIdx === -1) {
      this.progress.wrongQuestionIds.push(q.id);
    } else if (isCorrect && this.activeSet && this.activeSet.id === 'wrong_review' && wrongIdx !== -1) {
      this.progress.wrongQuestionIds.splice(wrongIdx, 1);
    }

    this.saveCurrentQuizSession();
    this.renderCurrentQuestion();
  },

  nextQuestion() {
    const ansState = this.userAnswers[this.currentIndex];
    if (!ansState || !ansState.answered) return;

    if (this.currentIndex < this.quizQuestions.length - 1) {
      this.currentIndex++;
      this.saveCurrentQuizSession();
      this.renderCurrentQuestion();
    } else {
      this.finishQuiz();
    }
  },

  prevQuestion() {
    if (this.currentIndex > 0) {
      this.currentIndex--;
      this.saveCurrentQuizSession();
      this.renderCurrentQuestion();
    }
  },

  jumpToQuestion(targetIndex) {
    let firstUnanswered = 0;
    while (
      firstUnanswered < this.quizQuestions.length &&
      this.userAnswers[firstUnanswered] &&
      this.userAnswers[firstUnanswered].answered
    ) {
      firstUnanswered++;
    }

    if (targetIndex <= firstUnanswered && targetIndex < this.quizQuestions.length) {
      this.currentIndex = targetIndex;
      this.saveCurrentQuizSession();
      this.renderCurrentQuestion();
    }
  },

  renderQuestionDots() {
    const dotsWrap = document.getElementById('question-dots');
    if (!dotsWrap) return;

    let firstUnanswered = 0;
    while (
      firstUnanswered < this.quizQuestions.length &&
      this.userAnswers[firstUnanswered] &&
      this.userAnswers[firstUnanswered].answered
    ) {
      firstUnanswered++;
    }

    dotsWrap.innerHTML = this.quizQuestions.map((q, idx) => {
      const st = this.userAnswers[idx];
      let cls = 'q-dot';
      if (idx === this.currentIndex) cls += ' current';
      if (st && st.answered) {
        cls += st.isCorrect ? ' answered-correct' : ' answered-wrong';
      } else if (idx > firstUnanswered) {
        cls += ' locked';
      }
      const title = (idx > firstUnanswered)
        ? `Hãy hoàn thành câu ${firstUnanswered + 1} trước khi chuyển sang câu ${idx + 1}`
        : `Câu ${idx + 1}`;
      return `<button class="${cls}" onclick="app.jumpToQuestion(${idx})" title="${title}">${idx + 1}</button>`;
    }).join('');
  },

  updateLiveScoreCounters() {
    const total = this.quizQuestions.length;
    let correct = 0;
    let wrong = 0;
    Object.values(this.userAnswers).forEach(a => {
      if (a && a.answered) {
        if (a.isCorrect) correct++;
        else wrong++;
      }
    });

    const score10 = total > 0 ? ((correct / total) * 10).toFixed(1) : '0.0';
    document.getElementById('count-correct').textContent = correct;
    document.getElementById('count-wrong').textContent = wrong;
    document.getElementById('live-score').textContent = score10;
  },

  finishQuiz() {
    const total = this.quizQuestions.length;
    let correct = 0;
    let wrong = 0;
    Object.values(this.userAnswers).forEach(a => {
      if (a && a.answered) {
        if (a.isCorrect) correct++;
        else wrong++;
      }
    });

    const score10 = total > 0 ? Number(((correct / total) * 10).toFixed(2)) : 0;
    const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;

    if (this.activeSet) {
      this.clearSavedQuizSession(this.activeSet.id);
    }

    // Save set stats for any fixed set (both Tin Học Cơ Bản de_* and Tin Học Nâng Cao nc_de_*)
    if (this.activeSet && this.isFixedSetId(this.activeSet.id)) {
      const prev = this.progress.setStats[this.activeSet.id] || {
        attempts: 0,
        bestScore10: 0,
        bestCorrect: 0,
        total
      };
      const isBetter = score10 >= (prev.bestScore10 || 0);
      this.progress.setStats[this.activeSet.id] = {
        attempts: (prev.attempts || 0) + 1,
        bestScore10: isBetter ? score10 : prev.bestScore10,
        bestCorrect: isBetter ? correct : (prev.bestCorrect || correct),
        lastScore10: score10,
        lastCorrect: correct,
        total
      };
      this.saveProgress();
    }

    document.getElementById('res-set-name').textContent = this.activeSet.title;
    document.getElementById('res-score-10').textContent = score10.toFixed(1);
    document.getElementById('res-correct').textContent = `${correct}/${total}`;
    document.getElementById('res-wrong').textContent = wrong;
    document.getElementById('res-accuracy').textContent = `${accuracy}%`;

    const emojiEl = document.getElementById('res-emoji');
    const titleEl = document.getElementById('res-title');
    if (score10 >= 9) {
      emojiEl.textContent = '🏆';
      titleEl.textContent = 'Xuất Sắc! Bạn Nắm Rất Chắc Kiến Thức!';
    } else if (score10 >= 7) {
      emojiEl.textContent = '🎉';
      titleEl.textContent = 'Khá Tốt! Chỉ Cần Ôn Thêm Vài Câu Sai!';
    } else if (score10 >= 5) {
      emojiEl.textContent = '💪';
      titleEl.textContent = 'Đạt Yêu Cầu! Hãy Xem Kỹ Giải Thích Bên Dưới Nhé!';
    } else {
      emojiEl.textContent = '📚';
      titleEl.textContent = 'Cần Cố Gắng Thêm! Hãy Luyện Lại Đề Này Nhé!';
    }

    const btnRetryWrong = document.getElementById('btn-retry-wrong-in-set');
    document.getElementById('res-wrong-btn-count').textContent = wrong;
    btnRetryWrong.style.display = wrong > 0 ? 'inline-flex' : 'none';

    this.resultFilter = 'all';
    this.renderResultReviewList();
    this.switchView('view-result');
  },

  filterResultReview(filterType) {
    this.resultFilter = filterType;
    ['flt-all', 'flt-wrong', 'flt-correct'].forEach(id => {
      document.getElementById(id).classList.toggle('active', id === `flt-${filterType}`);
    });
    this.renderResultReviewList();
  },

  renderResultReviewList() {
    const container = document.getElementById('result-review-container');
    if (!container) return;

    const itemsHtml = this.quizQuestions.map((q, idx) => {
      const ans = this.userAnswers[idx];
      const isCorrect = ans && ans.isCorrect;

      if (this.resultFilter === 'wrong' && isCorrect) return '';
      if (this.resultFilter === 'correct' && !isCorrect) return '';

      const displayedOpts = (ans && ans.displayedOptions) || ['A', 'B', 'C', 'D'].map(l => ({
        displayLetter: l,
        origLetter: l,
        text: q.options[l]
      }));

      const optsHtml = displayedOpts.map(opt => {
        const isRight = opt.origLetter === q.answer;
        const isUserWrong = ans && ans.selectedDisplayLetter === opt.displayLetter && !isRight;
        let cls = 'ri-opt';
        if (isRight) cls += ' opt-correct';
        else if (isUserWrong) cls += ' opt-user-wrong';

        return `<div class="${cls}">
          <b>${opt.displayLetter}.</b> ${this.escapeHtml(opt.text)}
          ${isRight ? ' ✓ (Đáp án đúng)' : ''}
          ${isUserWrong ? ' ✗ (Bạn chọn)' : ''}
        </div>`;
      }).join('');

      return `
        <div class="review-item ${isCorrect ? 'item-correct' : 'item-wrong'}">
          <div class="ri-top">
            <span class="q-topic-tag">${isCorrect ? '✅ Đúng' : '❌ Sai'} • Câu ${idx + 1} (${q.topic})</span>
            <span class="q-source-tag">Nguồn: ${q.source} - Câu ${q.num}</span>
          </div>
          <div class="ri-qtitle">${this.escapeHtml(q.question)}</div>
          ${q.image ? `<div class="q-image-wrap"><img src="${q.image.startsWith('/') ? '.' + q.image : q.image}" alt="Hình minh họa" /></div>` : ''}
          <div class="ri-options">${optsHtml}</div>
          <div class="ri-exp"><strong>📘 Giải thích lý thuyết:</strong> ${this.escapeHtml(q.explanation)}</div>
        </div>
      `;
    }).filter(Boolean).join('');

    container.innerHTML = itemsHtml || `<div class="review-item">Không có câu hỏi nào trong mục lọc này.</div>`;
  },

  restartCurrentQuiz(reshuffle = true) {
    if (!this.activeSet) return;
    if (this.isFixedSetId(this.activeSet.id)) {
      this.startFixedSet(this.activeSet.id, false);
    } else {
      if (reshuffle) {
        this.quizQuestions = this.shuffleArray(this.quizQuestions);
      }
      this.currentIndex = 0;
      this.userAnswers = {};
      this.saveCurrentQuizSession();
      this.openQuizView();
    }
  },

  retryWrongInCurrentSet() {
    const wrongQuestions = this.quizQuestions.filter((q, idx) => {
      const a = this.userAnswers[idx];
      return a && !a.isCorrect;
    });
    if (wrongQuestions.length === 0) return;

    this.activeSet = {
      id: 'retry_wrong_subset',
      category: this.activeCategory,
      number: '🔥',
      title: `Làm Lại ${wrongQuestions.length} Câu Vừa Sai (${this.activeSet.title})`,
      badge: 'Luyện Câu Sai'
    };
    this.quizQuestions = this.shuffleArray(wrongQuestions);
    this.currentIndex = 0;
    this.userAnswers = {};
    this.saveCurrentQuizSession();
    this.openQuizView();
  },

  confirmExitQuiz() {
    this.saveCurrentQuizSession();
    this.showDashboard();
  },

  openSetPreview(setId) {
    const set = this.db.sets.find(s => s.id === setId);
    if (!set) return;

    const meta = this.getCategoryMeta(set.category);
    document.getElementById('preview-set-badge').textContent = `${meta.label} ${String(set.number).padStart(2, '0')}`;
    document.getElementById('preview-set-title').textContent = set.title;

    const btnStart = document.getElementById('preview-start-btn');
    btnStart.onclick = () => this.startFixedSet(set.id);

    const listEl = document.getElementById('preview-questions-list');
    listEl.innerHTML = set.questionIds.map((qid, idx) => {
      const q = this.db.questions[qid];
      if (!q) return '';
      return `
        <div class="preview-q-row">
          <div style="display:flex;justify-content:space-between;margin-bottom:4px;font-size:0.78rem;color:var(--text-muted);">
            <span><b>Câu cố định #${idx + 1}</b> • Chủ đề: ${q.topic}</span>
            <span>Nguồn gốc: ${q.source} (Câu ${q.num})</span>
          </div>
          <div style="font-weight:700;margin-bottom:6px;">${this.escapeHtml(q.question)}</div>
          <div style="font-size:0.83rem;color:var(--success);font-weight:600;">
            ✓ Đáp án đúng: ${q.answer}. ${this.escapeHtml(q.options[q.answer])}
          </div>
        </div>
      `;
    }).join('');

    document.getElementById('modal-set-preview').classList.remove('hidden');
  },

  closeSetPreview() {
    document.getElementById('modal-set-preview').classList.add('hidden');
  },

  populateBankFilters() {
    if (!this.db) return;
    const catSel = document.getElementById('bank-category-filter');
    if (catSel) {
      catSel.value = 'all';
    }
    this.refreshBankSetAndTopicOptions();
  },

  onBankCategoryChange() {
    this.refreshBankSetAndTopicOptions();
    this.renderQuestionBank();
  },

  refreshBankSetAndTopicOptions() {
    if (!this.db) return;
    const catVal = document.getElementById('bank-category-filter').value;
    const setSel = document.getElementById('bank-set-filter');
    const topicSel = document.getElementById('bank-topic-filter');

    const setsPool = catVal === 'all'
      ? this.db.sets
      : this.db.sets.filter(s => (s.category || 'thcb') === catVal);

    setSel.innerHTML = `
      <option value="all">Tất cả bộ đề (${setsPool.length} đề)</option>
      ${setsPool.map(s => `<option value="${s.id}">📌 ${s.title} (${s.questionIds.length} câu)</option>`).join('')}
    `;

    const qPool = catVal === 'all'
      ? this.db.questionsList
      : this.db.questionsList.filter(q => (q.category || 'thcb') === catVal);

    const topics = [...new Set(qPool.map(q => q.topic))];
    topicSel.innerHTML = `
      <option value="all">Tất cả mảng kiến thức (${topics.length} mảng)</option>
      ${topics.map(t => `<option value="${t}">${t}</option>`).join('')}
    `;
  },

  showQuestionBank() {
    this.progress.lastActiveSetId = null;
    this.saveProgress();
    this.setActiveNav('nav-bank');
    const catSel = document.getElementById('bank-category-filter');
    if (catSel) {
      catSel.value = this.activeCategory;
      this.refreshBankSetAndTopicOptions();
    }
    this.renderQuestionBank();
    this.switchView('view-bank');
  },

  renderQuestionBank() {
    if (!this.db) return;
    const keyword = (document.getElementById('bank-search-input').value || '').trim().toLowerCase();
    const catFilter = document.getElementById('bank-category-filter').value;
    const setFilter = document.getElementById('bank-set-filter').value;
    const topicFilter = document.getElementById('bank-topic-filter').value;

    let pool = this.db.questionsList;
    if (catFilter !== 'all') {
      pool = pool.filter(q => (q.category || 'thcb') === catFilter);
    }
    if (setFilter !== 'all') {
      const foundSet = this.db.sets.find(s => s.id === setFilter);
      if (foundSet) {
        pool = foundSet.questionIds.map(id => this.db.questions[id]).filter(Boolean);
      }
    }

    const filtered = pool.filter(q => {
      if (topicFilter !== 'all' && q.topic !== topicFilter) return false;
      if (!keyword) return true;
      const haystack = `${q.question} ${q.options.A} ${q.options.B} ${q.options.C} ${q.options.D} ${q.explanation} ${q.source} ${q.topic}`.toLowerCase();
      return haystack.includes(keyword);
    });

    document.getElementById('bank-match-count').textContent = filtered.length;
    const container = document.getElementById('bank-list-container');

    container.innerHTML = filtered.map((q, idx) => {
      const optsHtml = ['A', 'B', 'C', 'D'].map(letter => {
        const isRight = letter === q.answer;
        return `<div class="ri-opt ${isRight ? 'opt-correct' : ''}">
          <b>${letter}.</b> ${this.escapeHtml(q.options[letter])}
          ${isRight ? ' ✓' : ''}
        </div>`;
      }).join('');

      const meta = this.getCategoryMeta(q.category);
    const catTag = `${meta.icon} ${meta.label}`;

      return `
        <div class="review-item item-correct">
          <div class="ri-top">
            <span class="q-topic-tag">#${idx + 1} • ${catTag} • ${q.topic}</span>
            <span class="q-source-tag">Nguồn: ${q.source} • Câu ${q.num}</span>
          </div>
          <div class="ri-qtitle">${this.escapeHtml(q.question)}</div>
          ${q.image ? `<div class="q-image-wrap"><img src="${q.image.startsWith('/') ? '.' + q.image : q.image}" alt="Hình minh họa" /></div>` : ''}
          <div class="ri-options">${optsHtml}</div>
          <div class="ri-exp"><strong>📘 Giải thích lý thuyết:</strong> ${this.escapeHtml(q.explanation)}</div>
        </div>
      `;
    }).join('');
  },

  async resetAllProgress() {
    if (!confirm('Bạn có chắc muốn xóa toàn bộ lịch sử điểm số, tiến độ đang làm dở và danh sách câu sai để làm lại từ đầu không?')) {
      return;
    }
    this.progress = {
      setStats: {},
      wrongQuestionIds: [],
      inProgressSessions: {},
      lastActiveSetId: null
    };
    await this.saveProgress();
    this.renderDashboard();
  },

  setupKeyboardShortcuts() {
    window.addEventListener('keydown', (e) => {
      const quizView = document.getElementById('view-quiz');
      if (!quizView || quizView.classList.contains('hidden')) return;

      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;

      const key = e.key.toUpperCase();
      const ansState = this.userAnswers[this.currentIndex];

      if (!ansState || !ansState.answered) {
        const keyMap = { 'A': 'A', 'B': 'B', 'C': 'C', 'D': 'D', '1': 'A', '2': 'B', '3': 'C', '4': 'D' };
        if (keyMap[key]) {
          e.preventDefault();
          this.selectOption(keyMap[key]);
          return;
        }
      } else {
        if (e.key === 'Enter' || e.key === 'ArrowRight' || e.key === ' ') {
          e.preventDefault();
          this.nextQuestion();
          return;
        }
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this.prevQuestion();
      }
    });
  },

  escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
};

window.addEventListener('DOMContentLoaded', () => {
  app.init();
});

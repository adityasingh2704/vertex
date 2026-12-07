'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { clsx } from 'clsx';
import { questionApi, examApi, extractList } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/components/ui/Toast';
import Modal from '@/components/ui/Modal';
import { TableSkeleton, StatCardSkeleton } from '@/components/ui/LoadingSkeleton';

interface Question {
  id: string;
  title: string;
  body?: string;
  type: string;
  difficulty: string;
  tags: { tag: string }[] | string[];
  category?: { name: string } | null;
  points: number;
  isActive: boolean;
  usageCount: number;
  createdAt: string;
}

const difficultyColors: Record<string, string> = {
  EASY: 'badge-success',
  MEDIUM: 'badge-cta',
  HARD: 'badge-warning',
  EXPERT: 'badge-danger',
};

const typeColors: Record<string, string> = {
  MCQ: 'badge-primary',
  MRQ: 'badge-primary',
  TRUE_FALSE: 'badge-primary',
  PROGRAMMING: 'bg-blue-50 text-blue-700',
  SHORT_ANSWER: 'badge-primary',
  ESSAY: 'bg-purple-50 text-purple-700',
};

export default function QuestionBankPage() {
  const router = useRouter();
  const { addToast } = useToastStore();

  const [questions, setQuestions] = useState<Question[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState('All');
  const [selectedDifficulty, setSelectedDifficulty] = useState('All');
  const [selectedQuestions, setSelectedQuestions] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  
  const { user } = useAuthStore();
  const effectiveUser = (user as any)?.user || user;
  const tenantId = effectiveUser?.tenantId;

  // Delete confirmation modal
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Question | null>(null);

  // Edit modal
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editForm, setEditForm] = useState({ id: '', title: '', body: '', difficulty: 'MEDIUM', points: 5 });
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Add to Exam modal
  const [addToExamOpen, setAddToExamOpen] = useState(false);
  const [availableExams, setAvailableExams] = useState<any[]>([]);
  const [targetExamId, setTargetExamId] = useState('');
  const [isAddingToExam, setIsAddingToExam] = useState(false);

  const fetchQuestions = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const activeTenantId = tenantId || effectiveUser?.tenantId;
      const params: Record<string, unknown> = { page, limit };
      if (activeTenantId && activeTenantId !== 'undefined' && activeTenantId !== 'null' && activeTenantId !== 'all') {
        params.tenantId = activeTenantId;
      }
      if (searchQuery) params.search = searchQuery;
      if (selectedType !== 'All') params.type = selectedType;
      if (selectedDifficulty !== 'All') params.difficulty = selectedDifficulty;

      const response = await questionApi.list(params);
      const resObj = response.data;
      let list: any[] = [];
      let total = 0;

      if (Array.isArray(resObj)) {
        list = resObj;
      } else if (Array.isArray(resObj?.data?.data)) {
        list = resObj.data.data;
      } else if (Array.isArray(resObj?.data?.items)) {
        list = resObj.data.items;
      } else if (Array.isArray(resObj?.data?.questions)) {
        list = resObj.data.questions;
      } else if (Array.isArray(resObj?.data)) {
        list = resObj.data;
      } else if (Array.isArray(resObj?.items)) {
        list = resObj.items;
      } else if (Array.isArray(resObj?.questions)) {
        list = resObj.questions;
      }

      total = resObj?.data?.meta?.total ?? resObj?.meta?.total ?? list.length;

      // If tenant returned 0 questions and tenantId was specified, fallback query without tenant filter
      if (list.length === 0 && params.tenantId) {
        try {
          const fallbackRes = await questionApi.list({ page, limit, ...(searchQuery && { search: searchQuery }) });
          const fbObj = fallbackRes.data;
          let fbList: any[] = [];
          if (Array.isArray(fbObj)) fbList = fbObj;
          else if (Array.isArray(fbObj?.data?.data)) fbList = fbObj.data.data;
          else if (Array.isArray(fbObj?.data?.items)) fbList = fbObj.data.items;
          else if (Array.isArray(fbObj?.data?.questions)) fbList = fbObj.data.questions;
          else if (Array.isArray(fbObj?.data)) fbList = fbObj.data;
          else if (Array.isArray(fbObj?.items)) fbList = fbObj.items;
          else if (Array.isArray(fbObj?.questions)) fbList = fbObj.questions;
          if (fbList.length > 0) {
            list = fbList;
            total = fbObj?.data?.meta?.total ?? fbObj?.meta?.total ?? fbList.length;
          }
        } catch {
          // ignore fallback
        }
      }

      setQuestions(list);
      setTotalCount(total);
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Failed to load questions';
      setError(msg);
      setQuestions([]);
    } finally {
      setIsLoading(false);
    }
  }, [page, limit, tenantId, effectiveUser?.tenantId, searchQuery, selectedType, selectedDifficulty]);

  useEffect(() => {
    fetchQuestions();
  }, [fetchQuestions]);

  // Debounced search
  const [searchTimeout, setSearchTimeout] = useState<ReturnType<typeof setTimeout>>();
  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    if (searchTimeout) clearTimeout(searchTimeout);
    setSearchTimeout(setTimeout(() => setPage(1), 400));
  };

  const toggleSelect = (id: string) => {
    setSelectedQuestions((prev) =>
      prev.includes(id) ? prev.filter((q) => q !== id) : [...prev, id],
    );
  };

  const toggleSelectAll = () => {
    if (selectedQuestions.length === questions.length) {
      setSelectedQuestions([]);
    } else {
      setSelectedQuestions(questions.map((q) => q.id));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await questionApi.delete(deleteTarget.id);
      addToast('Question deleted successfully', 'success');
      setDeleteModalOpen(false);
      setDeleteTarget(null);
      fetchQuestions();
    } catch {
      addToast('Failed to delete question', 'error');
    }
  };

  const handleBulkDelete = async () => {
    try {
      await Promise.all(selectedQuestions.map((id) => questionApi.delete(id)));
      addToast(`${selectedQuestions.length} questions deleted`, 'success');
      setSelectedQuestions([]);
      fetchQuestions();
    } catch {
      addToast('Failed to delete some questions', 'error');
    }
  };

  const handleOpenEdit = (q: Question) => {
    setEditForm({
      id: q.id,
      title: q.title || '',
      body: q.body || '',
      difficulty: q.difficulty || 'MEDIUM',
      points: q.points || 5,
    });
    setEditModalOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!editForm.title.trim()) {
      addToast('Question title is required', 'warning');
      return;
    }
    setIsSavingEdit(true);
    try {
      await questionApi.update(editForm.id, {
        title: editForm.title,
        body: editForm.body,
        difficulty: editForm.difficulty,
        points: Number(editForm.points) || 1,
      });
      addToast('Question updated successfully', 'success');
      setEditModalOpen(false);
      fetchQuestions();
    } catch {
      addToast('Failed to update question', 'error');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleExportSelected = () => {
    const selected = questions.filter((q) => selectedQuestions.includes(q.id));
    if (selected.length === 0) return;
    const headers = ['Title', 'Body', 'Type', 'Difficulty', 'Points'];
    const rows = selected.map((q) =>
      [q.title, q.body || '', q.type, q.difficulty, String(q.points)]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(','),
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `questions-export-${Date.now()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    addToast(`Exported ${selected.length} question(s)`, 'success');
  };

  const handleOpenAddToExam = async () => {
    setAddToExamOpen(true);
    try {
      const res = await examApi.list({ tenantId: tenantId || effectiveUser?.tenantId, limit: 100 });
      const list = extractList(res.data);
      setAvailableExams(list);
      if (list.length > 0 && !targetExamId) {
        setTargetExamId(list[0].id);
      }
    } catch {
      addToast('Failed to load exams list', 'error');
    }
  };

  const handleConfirmAddToExam = async () => {
    if (!targetExamId || selectedQuestions.length === 0) return;
    setIsAddingToExam(true);
    try {
      const examRes = await examApi.getById(targetExamId);
      const examData = examRes.data?.data || examRes.data;
      let sectionId = examData?.sections?.[0]?.id;
      if (!sectionId) {
        const secRes = await examApi.addSection(targetExamId, {
          title: 'General Assessment',
          description: 'Added from Question Bank',
          order: 1,
        });
        sectionId = (secRes.data?.data || secRes.data)?.id;
      }
      if (!sectionId) throw new Error('No section available');
      await examApi.addQuestion(targetExamId, sectionId, { questionIds: selectedQuestions });
      addToast(`Added ${selectedQuestions.length} question(s) to exam`, 'success');
      setAddToExamOpen(false);
      setSelectedQuestions([]);
    } catch (err: any) {
      addToast(err.response?.data?.message || 'Failed to add questions to exam', 'error');
    } finally {
      setIsAddingToExam(false);
    }
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    addToast('Parsing and importing questions CSV...', 'info');
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const text = evt.target?.result as string;
        const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
        if (lines.length <= 1) {
          addToast('CSV is empty or missing data rows', 'warning');
          return;
        }
        const headers = lines[0].toLowerCase().split(',').map((h) => h.trim());
        const titleIdx = headers.indexOf('title');
        const bodyIdx = headers.indexOf('body');
        const typeIdx = headers.indexOf('type');
        const diffIdx = headers.indexOf('difficulty');
        const ptsIdx = headers.indexOf('points');

        if (titleIdx === -1) {
          addToast('CSV must contain a "title" column', 'error');
          return;
        }

        let created = 0;
        for (let i = 1; i < lines.length; i++) {
          const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
          if (!cols[titleIdx]) continue;
          try {
            await questionApi.create({
              tenantId: tenantId || effectiveUser?.tenantId,
              createdBy: effectiveUser?.id,
              title: cols[titleIdx],
              body: bodyIdx !== -1 && cols[bodyIdx] ? cols[bodyIdx] : cols[titleIdx],
              type: typeIdx !== -1 && cols[typeIdx] ? cols[typeIdx].toUpperCase() : 'ESSAY',
              difficulty: diffIdx !== -1 && cols[diffIdx] ? cols[diffIdx].toUpperCase() : 'MEDIUM',
              points: ptsIdx !== -1 && cols[ptsIdx] ? parseInt(cols[ptsIdx]) || 5 : 5,
            });
            created++;
          } catch {
            // skip invalid row
          }
        }
        addToast(`Imported ${created} question(s) successfully`, 'success');
        fetchQuestions();
      } catch {
        addToast('Failed to parse CSV file', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const getTags = (q: Question): string[] => {
    if (!q.tags) return [];
    return q.tags.map((t: any) => (typeof t === 'string' ? t : t.tag));
  };

  const formatDate = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleDateString('en-US', {
        month: 'short', day: 'numeric', year: 'numeric',
      });
    } catch { return dateStr; }
  };

  // Stats
  const mcqCount = questions.filter((q) => q.type === 'MCQ' || q.type === 'MRQ').length;
  const progCount = questions.filter((q) => q.type === 'PROGRAMMING').length;
  const categories = new Set(questions.map((q) => q.category?.name).filter(Boolean));

  const totalPages = Math.max(1, Math.ceil(totalCount / limit));

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-headline-xl font-bold text-text-primary">Question Bank</h1>
          <p className="text-body-sm text-text-muted mt-1">
            Manage your examination questions across all categories.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label className="btn-secondary cursor-pointer">
            <span className="material-symbols-outlined text-lg">upload_file</span>
            Import
            <input type="file" className="hidden" accept=".csv" onChange={handleImportCsv} />
          </label>
          <button className="btn-cta" onClick={() => router.push('/dashboard/questions/create')}>
            <span className="material-symbols-outlined text-lg">add</span>
            Create Question
          </button>
        </div>
      </div>

      {/* Stats */}
      {isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => <StatCardSkeleton key={i} />)}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: 'Total Questions', value: totalCount.toString(), icon: 'help_center', color: 'primary' },
            { label: 'MCQ / MRQ', value: mcqCount.toString(), icon: 'radio_button_checked', color: 'emerald' },
            { label: 'Programming', value: progCount.toString(), icon: 'code', color: 'cta' },
            { label: 'Categories', value: categories.size.toString(), icon: 'folder', color: 'primary' },
          ].map((stat) => (
            <div key={stat.label} className="card-flat flex items-center gap-3 !p-4">
              <div className={clsx(
                'w-10 h-10 rounded-xl flex items-center justify-center',
                stat.color === 'primary' ? 'bg-info-bg' : stat.color === 'emerald' ? 'bg-success-bg' : 'bg-cta-light',
              )}>
                <span className={clsx(
                  'material-symbols-outlined',
                  stat.color === 'primary' ? 'text-primary' : stat.color === 'emerald' ? 'text-emerald' : 'text-cta',
                )}>
                  {stat.icon}
                </span>
              </div>
              <div>
                <p className="text-xl font-bold text-text-primary">{stat.value}</p>
                <p className="text-caption-xs text-text-muted">{stat.label}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Filters Bar */}
      <div className="card-flat !p-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="relative flex-1 min-w-[240px]">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-text-muted text-lg">
              search
            </span>
            <input
              type="text"
              placeholder="Search questions by title, tag, or category..."
              className="input !pl-10"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
            />
          </div>
          <select
            className="input !w-auto !min-w-[140px]"
            value={selectedType}
            onChange={(e) => { setSelectedType(e.target.value); setPage(1); }}
          >
            <option value="All" className="bg-surface-card text-text-primary">All Types</option>
            <option value="MCQ" className="bg-surface-card text-text-primary">MCQ</option>
            <option value="MRQ" className="bg-surface-card text-text-primary">MRQ</option>
            <option value="TRUE_FALSE" className="bg-surface-card text-text-primary">True/False</option>
            <option value="PROGRAMMING" className="bg-surface-card text-text-primary">Programming</option>
            <option value="ESSAY" className="bg-surface-card text-text-primary">Essay</option>
          </select>
          <select
            className="input !w-auto !min-w-[150px]"
            value={selectedDifficulty}
            onChange={(e) => { setSelectedDifficulty(e.target.value); setPage(1); }}
          >
            <option value="All" className="bg-surface-card text-text-primary">All Difficulties</option>
            <option value="EASY" className="bg-surface-card text-text-primary">Easy</option>
            <option value="MEDIUM" className="bg-surface-card text-text-primary">Medium</option>
            <option value="HARD" className="bg-surface-card text-text-primary">Hard</option>
            <option value="EXPERT" className="bg-surface-card text-text-primary">Expert</option>
          </select>
          <div className="flex items-center border border-border rounded-xl overflow-hidden">
            <button
              onClick={() => setViewMode('table')}
              className={clsx(
                'px-3 py-2 text-sm transition-colors',
                viewMode === 'table' ? 'bg-primary text-white' : 'text-text-muted hover:bg-surface-page',
              )}
            >
              <span className="material-symbols-outlined text-lg">view_list</span>
            </button>
            <button
              onClick={() => setViewMode('grid')}
              className={clsx(
                'px-3 py-2 text-sm transition-colors',
                viewMode === 'grid' ? 'bg-primary text-white' : 'text-text-muted hover:bg-surface-page',
              )}
            >
              <span className="material-symbols-outlined text-lg">grid_view</span>
            </button>
          </div>
        </div>

        {/* Selected Actions */}
        {selectedQuestions.length > 0 && (
          <div className="flex items-center gap-4 mt-4 pt-4 border-t border-border animate-slide-up">
            <span className="text-sm text-text-secondary">
              <strong>{selectedQuestions.length}</strong> selected
            </span>
            <button className="text-sm text-cta font-medium hover:text-cta-hover" onClick={handleOpenAddToExam}>
              Add to Exam
            </button>
            <button className="text-sm text-primary font-medium hover:text-primary-bright" onClick={handleExportSelected}>
              Export
            </button>
            <button
              className="text-sm text-danger font-medium hover:opacity-80"
              onClick={handleBulkDelete}
            >
              Delete
            </button>
            <button
              className="text-sm text-text-muted ml-auto"
              onClick={() => setSelectedQuestions([])}
            >
              Clear selection
            </button>
          </div>
        )}
      </div>

      {/* Error State */}
      {error && (
        <div className="p-4 rounded-xl bg-danger-bg border border-red-200 text-danger text-sm">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-lg">error</span>
            {error}
            <button onClick={fetchQuestions} className="ml-auto text-xs font-medium underline">Retry</button>
          </div>
        </div>
      )}

      {/* Loading State */}
      {isLoading ? (
        <TableSkeleton rows={6} cols={7} />
      ) : questions.length === 0 ? (
        /* Empty State */
        <div className="card text-center py-12">
          <span className="material-symbols-outlined text-5xl text-text-muted mb-4">quiz</span>
          <h3 className="text-lg font-semibold text-text-primary mb-2">No questions found</h3>
          <p className="text-body-sm text-text-muted mb-6">
            {searchQuery || selectedType !== 'All' || selectedDifficulty !== 'All'
              ? 'Try adjusting your filters or search query.'
              : 'Get started by creating your first question.'}
          </p>
          <button className="btn-cta" onClick={() => router.push('/dashboard/questions/create')}>
            <span className="material-symbols-outlined text-lg">add</span>
            Create Question
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        /* Questions Grid */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {questions.map((q) => (
            <div
              key={q.id}
              className={clsx(
                'card flex flex-col justify-between gap-3 transition-all',
                selectedQuestions.includes(q.id) && 'ring-2 ring-primary/50 bg-info-bg/20',
              )}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <input
                    type="checkbox"
                    checked={selectedQuestions.includes(q.id)}
                    onChange={() => toggleSelect(q.id)}
                    className="w-4 h-4 rounded border-border text-primary mt-1"
                  />
                  <div className="flex items-center gap-1.5 ml-auto">
                    <span className={clsx('badge text-[10px]', typeColors[q.type] || 'badge-primary')}>
                      {q.type}
                    </span>
                    <span className={clsx('badge text-[10px]', difficultyColors[q.difficulty])}>
                      {q.difficulty?.charAt(0) + q.difficulty?.slice(1).toLowerCase()}
                    </span>
                  </div>
                </div>
                <h3 className="text-sm font-semibold text-text-primary line-clamp-2">{q.title}</h3>
                {q.body && <p className="text-xs text-text-muted line-clamp-2">{q.body}</p>}
                <div className="flex flex-wrap gap-1">
                  {getTags(q).slice(0, 3).map((tag) => (
                    <span key={tag} className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-surface-page text-text-muted">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-border text-xs text-text-muted">
                <span className="font-semibold text-primary">{q.points} pts</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleOpenEdit(q)}
                    className="text-text-secondary hover:text-primary transition-colors"
                    title="Edit"
                  >
                    <span className="material-symbols-outlined text-base">edit</span>
                  </button>
                  <button
                    onClick={() => { setDeleteTarget(q); setDeleteModalOpen(true); }}
                    className="text-text-secondary hover:text-danger transition-colors"
                    title="Delete"
                  >
                    <span className="material-symbols-outlined text-base">delete</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* Questions Table */
        <div className="card !p-0 overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="table-header border-b border-border">
                <th className="table-cell w-10">
                  <input
                    type="checkbox"
                    checked={selectedQuestions.length === questions.length && questions.length > 0}
                    onChange={toggleSelectAll}
                    className="w-4 h-4 rounded border-border text-primary"
                  />
                </th>
                <th className="table-cell text-left font-medium">Question</th>
                <th className="table-cell text-left font-medium w-24">Type</th>
                <th className="table-cell text-left font-medium w-28">Difficulty</th>
                <th className="table-cell text-center font-medium w-20">Points</th>
                <th className="table-cell text-center font-medium w-24">Used In</th>
                <th className="table-cell text-left font-medium w-32">Created</th>
                <th className="table-cell w-12"></th>
              </tr>
            </thead>
            <tbody>
              {questions.map((q) => (
                <tr
                  key={q.id}
                  className={clsx(
                    'table-row cursor-pointer',
                    selectedQuestions.includes(q.id) && 'bg-info-bg/30',
                  )}
                >
                  <td className="table-cell">
                    <input
                      type="checkbox"
                      checked={selectedQuestions.includes(q.id)}
                      onChange={() => toggleSelect(q.id)}
                      className="w-4 h-4 rounded border-border text-primary"
                    />
                  </td>
                  <td className="table-cell">
                    <div>
                      <p className="font-medium text-text-primary text-sm leading-snug">{q.title}</p>
                      <div className="flex items-center gap-1.5 mt-1.5">
                        {getTags(q).slice(0, 3).map((tag) => (
                          <span key={tag} className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-surface-page text-text-muted">
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  </td>
                  <td className="table-cell">
                    <span className={clsx('badge text-xs', typeColors[q.type] || 'badge-primary')}>
                      {q.type}
                    </span>
                  </td>
                  <td className="table-cell">
                    <span className={clsx('badge text-xs', difficultyColors[q.difficulty])}>
                      {q.difficulty?.charAt(0) + q.difficulty?.slice(1).toLowerCase()}
                    </span>
                  </td>
                  <td className="table-cell text-center font-medium">{q.points}</td>
                  <td className="table-cell text-center">
                    <span className="text-sm text-text-muted">{q.usageCount} exams</span>
                  </td>
                  <td className="table-cell text-sm text-text-muted">{formatDate(q.createdAt)}</td>
                  <td className="table-cell">
                    <div className="relative group">
                      <button className="p-1 rounded-lg hover:bg-surface-page transition-colors">
                        <span className="material-symbols-outlined text-text-muted text-lg">more_vert</span>
                      </button>
                      {/* Dropdown */}
                      <div className="absolute right-0 top-full mt-1 w-36 bg-surface-card rounded-xl shadow-lg border border-border opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-10">
                        <button
                          className="w-full flex items-center gap-2 px-3 py-2 text-sm text-text-primary hover:bg-surface-page rounded-t-xl"
                          onClick={() => handleOpenEdit(q)}
                        >
                          <span className="material-symbols-outlined text-base">edit</span> Edit
                        </button>
                        <button
                          className="w-full flex items-center gap-2 px-3 py-2 text-sm text-danger hover:bg-danger-bg rounded-b-xl"
                          onClick={() => { setDeleteTarget(q); setDeleteModalOpen(true); }}
                        >
                          <span className="material-symbols-outlined text-base">delete</span> Delete
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Pagination */}
          <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-surface-page/50">
            <span className="text-sm text-text-muted">
              Showing {questions.length} of {totalCount} questions
            </span>
            <div className="flex items-center gap-1">
              <button
                className="px-3 py-1.5 rounded-lg text-sm text-text-muted hover:bg-surface-card transition-colors disabled:opacity-50"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
              >
                Previous
              </button>
              {Array.from({ length: Math.min(totalPages, 5) }).map((_, i) => (
                <button
                  key={i}
                  onClick={() => setPage(i + 1)}
                  className={clsx(
                    'px-3 py-1.5 rounded-lg text-sm font-medium',
                    page === i + 1 ? 'bg-primary text-white' : 'text-text-muted hover:bg-surface-card',
                  )}
                >
                  {i + 1}
                </button>
              ))}
              <button
                className="px-3 py-1.5 rounded-lg text-sm text-text-muted hover:bg-surface-card transition-colors disabled:opacity-50"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Question Modal */}
      <Modal
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        title="Edit Question"
        description="Update question details."
        footer={
          <>
            <button className="btn-secondary" onClick={() => setEditModalOpen(false)}>Cancel</button>
            <button className="btn-cta" onClick={handleSaveEdit} disabled={isSavingEdit}>
              {isSavingEdit ? 'Saving...' : 'Save Changes'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="input-label">Title</label>
            <input
              className="input"
              value={editForm.title}
              onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
            />
          </div>
          <div>
            <label className="input-label">Body / Prompt</label>
            <textarea
              className="input min-h-[100px]"
              value={editForm.body}
              onChange={(e) => setEditForm({ ...editForm, body: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="input-label">Difficulty</label>
              <select
                className="input"
                value={editForm.difficulty}
                onChange={(e) => setEditForm({ ...editForm, difficulty: e.target.value })}
              >
                <option value="EASY">Easy</option>
                <option value="MEDIUM">Medium</option>
                <option value="HARD">Hard</option>
                <option value="EXPERT">Expert</option>
              </select>
            </div>
            <div>
              <label className="input-label">Points</label>
              <input
                type="number"
                min={1}
                className="input"
                value={editForm.points}
                onChange={(e) => setEditForm({ ...editForm, points: parseInt(e.target.value) || 1 })}
              />
            </div>
          </div>
        </div>
      </Modal>

      {/* Add to Exam Modal */}
      <Modal
        open={addToExamOpen}
        onClose={() => setAddToExamOpen(false)}
        title="Add Selected Questions to Exam"
        description={`Link ${selectedQuestions.length} selected question(s) to an existing exam.`}
        footer={
          <>
            <button className="btn-secondary" onClick={() => setAddToExamOpen(false)}>Cancel</button>
            <button className="btn-cta" onClick={handleConfirmAddToExam} disabled={isAddingToExam || !targetExamId}>
              {isAddingToExam ? 'Adding...' : 'Add to Exam'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <label className="input-label">Select Target Exam</label>
          {availableExams.length === 0 ? (
            <p className="text-sm text-text-muted">No exams available. Create an exam first.</p>
          ) : (
            <select
              className="input"
              value={targetExamId}
              onChange={(e) => setTargetExamId(e.target.value)}
            >
              {availableExams.map((ex) => (
                <option key={ex.id} value={ex.id}>{ex.title} ({ex.status})</option>
              ))}
            </select>
          )}
        </div>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={deleteModalOpen}
        onClose={() => { setDeleteModalOpen(false); setDeleteTarget(null); }}
        title="Delete Question"
        description="This action cannot be undone."
        size="sm"
        footer={
          <>
            <button className="btn-secondary" onClick={() => setDeleteModalOpen(false)}>Cancel</button>
            <button className="btn-cta !bg-danger hover:!bg-red-800" onClick={handleDelete}>
              Delete Question
            </button>
          </>
        }
      >
        <p className="text-sm text-text-secondary">
          Are you sure you want to delete <strong>{deleteTarget?.title}</strong>?
          This will permanently remove it from the question bank.
        </p>
      </Modal>
    </div>
  );
}

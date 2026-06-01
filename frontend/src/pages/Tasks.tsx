import { useState, useRef, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Trash2, ChevronDown } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { tasksApi } from '../api/tasks';
import { projectsApi } from '../api/projects';
import { usersApi } from '../api/users';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { Spinner } from '../components/ui/Spinner';
import { Pagination } from '../components/ui/Pagination';
import { PriorityBadge } from '../components/ui/Badge';
import type { Task, TaskStatus, Priority, Role } from '../types';

const STATUSES: TaskStatus[] = ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'BLOCKED'];
const PRIORITIES: Priority[] = ['LOW', 'MEDIUM', 'HIGH'];

const TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  TODO: ['IN_PROGRESS', 'BLOCKED'],
  IN_PROGRESS: ['IN_REVIEW', 'BLOCKED'],
  IN_REVIEW: ['DONE', 'IN_PROGRESS', 'BLOCKED'],
  DONE: [],
  BLOCKED: ['TODO', 'IN_PROGRESS'],
};

const STATUS_LABELS: Record<TaskStatus, string> = {
  TODO: 'To Do',
  IN_PROGRESS: 'In Progress',
  IN_REVIEW: 'In Review',
  DONE: 'Done',
  BLOCKED: 'Blocked',
};

const STATUS_COLORS: Record<TaskStatus, string> = {
  TODO: 'bg-gray-100 text-gray-700 border-gray-200',
  IN_PROGRESS: 'bg-blue-100 text-blue-700 border-blue-200',
  IN_REVIEW: 'bg-yellow-100 text-yellow-700 border-yellow-200',
  DONE: 'bg-green-100 text-green-700 border-green-200',
  BLOCKED: 'bg-red-100 text-red-700 border-red-200',
};

const schema = z.object({
  title: z.string().min(1, 'Title is required'),
  description: z.string().optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).default('MEDIUM'),
  projectId: z.string().min(1, 'Project is required'),
  assigneeId: z.string().optional(),
  dueDate: z.string().optional(),
});
type Form = z.infer<typeof schema>;

export function Tasks() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<{ status?: TaskStatus; priority?: Priority; projectId?: string }>({});
  const [modal, setModal] = useState<{ open: boolean; task?: Task }>({ open: false });
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['tasks', page, filters],
    queryFn: () => tasksApi.list({ page, ...filters }),
  });

  const { data: projects } = useQuery({
    queryKey: ['projects', 'all'],
    queryFn: () => projectsApi.list(1, 100),
  });

  const { data: usersData } = useQuery({
    queryKey: ['users', 'all'],
    queryFn: () => usersApi.list(1, 100),
    enabled: user?.role === 'ADMIN' || user?.role === 'MANAGER',
  });

  const { register, handleSubmit, reset, setValue, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { priority: 'MEDIUM' },
  });

  const openCreate = () => { reset({ priority: 'MEDIUM' }); setModal({ open: true }); };
  const openEdit = (t: Task) => {
    setValue('title', t.title);
    setValue('description', t.description ?? '');
    setValue('priority', t.priority);
    setValue('projectId', t.project?.id ?? '');
    setValue('assigneeId', t.assignee?.id ?? '');
    setValue('dueDate', t.dueDate ? new Date(t.dueDate).toISOString().split('T')[0] : '');
    setModal({ open: true, task: t });
  };
  const closeModal = () => { reset(); setModal({ open: false }); };

  const saveMutation = useMutation({
    mutationFn: (data: Form) => {
      const payload = {
        ...data,
        assigneeId: data.assigneeId || undefined,
        dueDate: data.dueDate ? new Date(data.dueDate).toISOString() : undefined,
      };
      return modal.task
        ? tasksApi.update(modal.task.id, payload)
        : tasksApi.create(payload as Parameters<typeof tasksApi.create>[0]);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['tasks'] }); closeModal(); },
  });

  const deleteMutation = useMutation({
    mutationFn: tasksApi.delete,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['tasks'] }); setDeleteId(null); },
  });

  const transitionMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: TaskStatus }) => tasksApi.transition(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tasks'] }),
  });

  const canEdit = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  return (
    <div className="p-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Tasks</h1>
          <p className="text-sm text-gray-500">{data?.pagination.total ?? 0} total</p>
        </div>
        {canEdit && (
          <Button onClick={openCreate}><Plus size={16} /> New Task</Button>
        )}
      </div>

      {/* Filters */}
      <div className="mb-5 flex flex-wrap gap-3">
        <select
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
          value={filters.status ?? ''}
          onChange={(e) => { setFilters((f) => ({ ...f, status: (e.target.value as TaskStatus) || undefined })); setPage(1); }}
        >
          <option value="">All Statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
        </select>
        <select
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
          value={filters.priority ?? ''}
          onChange={(e) => { setFilters((f) => ({ ...f, priority: (e.target.value as Priority) || undefined })); setPage(1); }}
        >
          <option value="">All Priorities</option>
          {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <select
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
          value={filters.projectId ?? ''}
          onChange={(e) => { setFilters((f) => ({ ...f, projectId: e.target.value || undefined })); setPage(1); }}
        >
          <option value="">All Projects</option>
          {projects?.data.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        {Object.values(filters).some(Boolean) && (
          <Button variant="ghost" size="sm" onClick={() => { setFilters({}); setPage(1); }}>
            Clear filters
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner size="lg" /></div>
      ) : data?.data.length === 0 ? (
        <div className="flex flex-col items-center py-20 text-gray-400">
          <p className="text-lg font-medium">No tasks found</p>
        </div>
      ) : (
        <>
          <div className="rounded-xl border bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead className="border-b bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-5 py-3 text-left">Title</th>
                  <th className="px-5 py-3 text-left">Project</th>
                  <th className="px-5 py-3 text-left">Status</th>
                  <th className="px-5 py-3 text-left">Priority</th>
                  <th className="px-5 py-3 text-left">Assignee</th>
                  <th className="px-5 py-3 text-left">Due</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {data?.data.map((task) => (
                  <tr key={task.id} className="hover:bg-gray-50">
                    <td className="px-5 py-3">
                      <p className="font-medium text-gray-900 max-w-xs truncate">{task.title}</p>
                      {task.description && (
                        <p className="text-xs text-gray-400 truncate max-w-xs">{task.description}</p>
                      )}
                    </td>
                    <td className="px-5 py-3 text-gray-600">{task.project?.name ?? '-'}</td>
                    <td className="px-5 py-3">
                      <StatusDropdown
                        task={task}
                        userId={user!.id}
                        userRole={user!.role}
                        onTransition={(id, status) => transitionMutation.mutate({ id, status })}
                        loading={transitionMutation.isPending}
                      />
                    </td>
                    <td className="px-5 py-3"><PriorityBadge priority={task.priority} /></td>
                    <td className="px-5 py-3 text-gray-600">{task.assignee?.name ?? '-'}</td>
                    <td className="px-5 py-3 text-gray-600">
                      {task.dueDate ? (
                        <span className={new Date(task.dueDate) < new Date() && task.status !== 'DONE' ? 'text-red-500 font-medium' : ''}>
                          {new Date(task.dueDate).toLocaleDateString()}
                        </span>
                      ) : '-'}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-1">
                        {canEdit && (
                          <button onClick={() => openEdit(task)} className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-indigo-600">
                            <Pencil size={15} />
                          </button>
                        )}
                        {canEdit && (
                          <button onClick={() => setDeleteId(task.id)} className="rounded p-1 text-gray-400 hover:bg-red-50 hover:text-red-600">
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={data?.pagination.totalPages ?? 1} onPageChange={setPage} />
        </>
      )}

      {/* Create / Edit modal */}
      <Modal open={modal.open} onClose={closeModal} title={modal.task ? 'Edit Task' : 'New Task'} size="lg">
        <form onSubmit={handleSubmit((d) => saveMutation.mutate(d))} className="space-y-4">
          <Input label="Title" error={errors.title?.message} {...register('title')} />
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700">Description</label>
            <textarea
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 resize-none"
              rows={3}
              {...register('description')}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700">Priority</label>
              <select className="rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-indigo-500" {...register('priority')}>
                {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700">Project *</label>
              <select
                className={`rounded-lg border px-3 py-2 text-sm outline-none focus:border-indigo-500 ${errors.projectId ? 'border-red-400' : 'border-gray-300'}`}
                {...register('projectId')}
              >
                <option value="">Select project</option>
                {projects?.data.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              {errors.projectId && <p className="text-xs text-red-500">{errors.projectId.message}</p>}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {canEdit && (
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-gray-700">Assignee</label>
                <select className="rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-indigo-500" {...register('assigneeId')}>
                  <option value="">Unassigned</option>
                  {usersData?.data.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              </div>
            )}
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700">Due date</label>
              <input type="date" className="rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-indigo-500" {...register('dueDate')} />
            </div>
          </div>
          {saveMutation.isError && (
            <p className="text-sm text-red-500">
              {(saveMutation.error as { response?: { data?: { message?: string } } })?.response?.data?.message || 'An error occurred'}
            </p>
          )}
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" type="button" onClick={closeModal}>Cancel</Button>
            <Button type="submit" loading={isSubmitting || saveMutation.isPending}>
              {modal.task ? 'Save changes' : 'Create task'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete modal */}
      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Task" size="sm">
        <p className="text-sm text-gray-600 mb-6">Are you sure? This cannot be undone.</p>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button>
          <Button variant="danger" loading={deleteMutation.isPending} onClick={() => deleteId && deleteMutation.mutate(deleteId)}>
            Delete
          </Button>
        </div>
      </Modal>
    </div>
  );
}

// ── Inline status dropdown ───────────────────────────────────────────────────

interface StatusDropdownProps {
  task: Task;
  userId: string;
  userRole: Role;
  onTransition: (id: string, status: TaskStatus) => void;
  loading: boolean;
}

function StatusDropdown({ task, userId, userRole, onTransition, loading }: StatusDropdownProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const nextStatuses = TRANSITIONS[task.status];

  // A MEMBER can only change status of tasks assigned to them
  const canChange =
    userRole === 'ADMIN' ||
    userRole === 'MANAGER' ||
    (userRole === 'MEMBER' && task.assignee?.id === userId);

  if (!canChange || nextStatuses.length === 0) {
    return (
      <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_COLORS[task.status]}`}>
        {STATUS_LABELS[task.status]}
      </span>
    );
  }

  return (
    <div ref={ref} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        disabled={loading}
        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-opacity hover:opacity-80 disabled:opacity-50 ${STATUS_COLORS[task.status]}`}
      >
        {STATUS_LABELS[task.status]}
        <ChevronDown size={11} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute left-0 top-full z-50 mt-1.5 w-44 rounded-xl border border-gray-200 bg-white py-1.5 shadow-xl">
          <p className="px-3 pb-1 pt-0.5 text-[10px] font-semibold uppercase tracking-widest text-gray-400">
            Move to
          </p>
          <div className="mx-2 mb-1 border-t border-gray-100" />
          {nextStatuses.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => { onTransition(task.id, s); setOpen(false); }}
              className="flex w-[calc(100%-8px)] items-center gap-2.5 rounded-lg mx-1 px-2.5 py-2 text-sm text-gray-700 hover:bg-indigo-50 hover:text-indigo-700 transition-colors"
            >
              <span className={`inline-flex h-2.5 w-2.5 shrink-0 rounded-full border ${STATUS_COLORS[s]}`} />
              {STATUS_LABELS[s]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

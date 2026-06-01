import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Trash2, FolderKanban } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { projectsApi } from '../api/projects';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { Spinner } from '../components/ui/Spinner';
import { Pagination } from '../components/ui/Pagination';
import type { Project } from '../types';

const schema = z.object({
  name: z.string().min(1, 'Name is required'),
  description: z.string().optional(),
});
type Form = z.infer<typeof schema>;

export function Projects() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState<{ open: boolean; project?: Project }>({ open: false });
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['projects', page],
    queryFn: () => projectsApi.list(page),
  });

  const { register, handleSubmit, reset, setValue, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema),
  });

  const openCreate = () => { reset(); setModal({ open: true }); };
  const openEdit = (p: Project) => {
    setValue('name', p.name);
    setValue('description', p.description ?? '');
    setModal({ open: true, project: p });
  };
  const closeModal = () => { reset(); setModal({ open: false }); };

  const saveMutation = useMutation({
    mutationFn: (data: Form) =>
      modal.project ? projectsApi.update(modal.project.id, data) : projectsApi.create(data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['projects'] }); closeModal(); },
  });

  const deleteMutation = useMutation({
    mutationFn: projectsApi.delete,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['projects'] }); setDeleteId(null); },
  });

  const canEdit = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  return (
    <div className="p-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Projects</h1>
          <p className="text-sm text-gray-500">{data?.pagination.total ?? 0} total</p>
        </div>
        {canEdit && (
          <Button onClick={openCreate}>
            <Plus size={16} /> New Project
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner size="lg" /></div>
      ) : data?.data.length === 0 ? (
        <div className="flex flex-col items-center py-20 text-gray-400">
          <FolderKanban size={48} className="mb-4" />
          <p className="text-lg font-medium">No projects yet</p>
          {canEdit && <p className="text-sm">Create your first project to get started</p>}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data?.data.map((project) => (
              <div key={project.id} className="rounded-xl border bg-white p-5 shadow-sm hover:shadow-md transition-shadow">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-gray-900 truncate">{project.name}</h3>
                    {project.description && (
                      <p className="mt-1 text-sm text-gray-500 line-clamp-2">{project.description}</p>
                    )}
                  </div>
                  {canEdit && (
                    <div className="flex gap-1 shrink-0">
                      <button onClick={() => openEdit(project)} className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-indigo-600">
                        <Pencil size={15} />
                      </button>
                      <button onClick={() => setDeleteId(project.id)} className="rounded p-1 text-gray-400 hover:bg-red-50 hover:text-red-600">
                        <Trash2 size={15} />
                      </button>
                    </div>
                  )}
                </div>
                <div className="mt-4 flex items-center gap-2 text-xs text-gray-500">
                  <span>{project.taskCount} tasks</span>
                  <span>·</span>
                  <span>{new Date(project.createdAt).toLocaleDateString()}</span>
                </div>
              </div>
            ))}
          </div>
          <Pagination page={page} totalPages={data?.pagination.totalPages ?? 1} onPageChange={setPage} />
        </>
      )}

      <Modal
        open={modal.open}
        onClose={closeModal}
        title={modal.project ? 'Edit Project' : 'New Project'}
      >
        <form onSubmit={handleSubmit((d) => saveMutation.mutate(d))} className="space-y-4">
          <Input label="Project name" error={errors.name?.message} {...register('name')} />
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700">Description (optional)</label>
            <textarea
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 resize-none"
              rows={3}
              {...register('description')}
            />
          </div>
          {saveMutation.isError && (
            <p className="text-sm text-red-500">
              {(saveMutation.error as { response?: { data?: { message?: string } } })?.response?.data?.message || 'An error occurred'}
            </p>
          )}
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" type="button" onClick={closeModal}>Cancel</Button>
            <Button type="submit" loading={isSubmitting || saveMutation.isPending}>
              {modal.project ? 'Save changes' : 'Create project'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Project" size="sm">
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
